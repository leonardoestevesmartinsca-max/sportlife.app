import { sports } from '../../src/domain.mjs'
import express from 'express'
import rateLimit from 'express-rate-limit'
import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'
import { z } from 'zod'
import { AuthenticationBusy, digestToken, newToken, passwordDigest, verifyPassword } from '../identity.mjs'
import { bootstrapAdmin, serviceDatabase } from '../db.mjs'
import { checkOrigin, embeddedPanelOrigins, httpLimits, privateResponses, securityHeaders, trustedProxyAddresses, validateDeployment } from '../http-security.mjs'
import {
  AdminError, adminTx, allows, appendAudit, conflict, consumeOtp, createAdminSession, denied,
  encryptSeed, missing, newSeed, roleNames, serializedPermissions, totpKey, unauthenticated,
} from './security.mjs'
import { maskEmail } from './domain.mjs'
import { issueStaffInvite, staffEmail, staffGateway, staffName, staffPassword } from './staff.mjs'

const adminCsp = [
  "default-src 'self'", "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'",
].join('; ')
const run=callback=>(req,res,next)=>Promise.resolve().then(()=>callback(req,res)).catch(next)
const id=z.string().uuid()
const reason=z.string().trim().min(8).max(240)
const otp=z.string().regex(/^\d{6}$/)
const tokenInput=z.string().regex(/^[A-Za-z0-9_-]{43}$/)
const key=z.string().regex(/^[a-z][a-z0-9_]{1,47}$/)
const refreshName='sportlife_admin_refresh'
const validDate=z.string().datetime({offset:true})
const pricing={
  name:z.string().trim().min(1).max(70),amount_cents:z.number().int().min(0).max(10000000).nullable(),
  promo_cents:z.number().int().min(0).max(10000000).nullable(),interval_months:z.number().int().min(1).max(12),
  entitlements:z.array(key).max(25),reason,
}
const validPromo=value=>value.promo_cents===null||(value.amount_cents!==null&&value.promo_cents<=value.amount_cents)
const pageFields={limit:z.coerce.number().int().min(1).max(50).default(25),cursor:id.optional()}
const failureCode=error=>error instanceof AdminError?error.code:error instanceof z.ZodError?'INVALID_INPUT':'REQUEST_FAILED'

function refreshCookie(req) {
  return req.get('Cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(refreshName+'='))?.slice(refreshName.length+1)
}
function accountRow(row) {
  return {id:row.id,name:row.display_name,email:maskEmail(row.email),created_at:row.created_at,status:row.status,suspended_until:row.status==='suspended'?row.suspended_until:null,version:row.admin_version}
}
async function readAccess(db,req) {
  const token=tokenInput.safeParse(req.get('Authorization')?.match(/^Bearer (.+)$/)?.[1])
  if (!token.success) throw unauthenticated()
  const {rows:[actor]}=await db.execute("adminAccess",[digestToken(token.data)])
  if (!actor?.active) throw unauthenticated()
  req.admin=actor
  await db.execute("adminIdleBump",[actor.session_id])
  return actor
}
function verifyVersion(req,record) {
  const version=Number(req.get('If-Match')?.replace(/^"|"$/g,''))
  if (!Number.isSafeInteger(version)||version<1) throw new AdminError(400,'VERSION_REQUIRED','Envie a versão atual do registro.')
  if (version!==record.version) throw conflict()
}
function page(rows,limit) {
  const data=rows.slice(0,limit)
  return {data,next_cursor:rows.length>limit?data.at(-1).id:null}
}
function stepUp(actor) {
  if (!actor.step_up_until||actor.step_up_until<=new Date()) throw new AdminError(403,'STEP_UP_REQUIRED','Confirme um código MFA recente para continuar.')
}
async function replay(db,req) {
  const requestKey=id.parse(req.get('Idempotency-Key'))
  const fingerprint=digestToken(JSON.stringify([req.method,req.path,req.get('If-Match'),req.body]))
  const {rows:[record]}=await db.execute("adminReplayRead",[req.admin.id,requestKey])
  if(record && record.fingerprint!==fingerprint) throw new AdminError(409,'IDEMPOTENCY_CONFLICT','A chave de operação já foi usada em outra solicitação.')
  return {requestKey,fingerprint,cached:record?.response}
}

export function createAdminApp(database,{
  key:secretKey,secure=true,origin,environment='desenvolvimento',clock=Date.now,log,gateway,embeddedPanel,
  staticRoot=resolve('admin-dist'),trustedProxies,
}={}) {
  const app=express()
  const api=express.Router()
  const send=(res,data,status=200)=>res.status(status).json(data)
  const cookie={secure,httpOnly:true,sameSite:'strict',path:'/admin/v1/auth'}
  const throttle=(limit,options={})=>rateLimit({windowMs:60_000,limit,standardHeaders:'draft-7',legacyHeaders:false,...options,
    handler:(_req,_res,next)=>next(new AdminError(429,'RATE_LIMIT','Aguarde antes de tentar novamente.'))})
  const authThrottle=throttle(16)
  const identityThrottle=throttle(10,{skipSuccessfulRequests:true,keyGenerator:req=>digestToken(req.credentials.email)})
  app.disable('x-powered-by')
  app.set('query parser','simple')
  app.set('trust proxy',trustedProxyAddresses(trustedProxies))
  app.use(securityHeaders({csp:adminCsp,secure}))
  if (gateway) app.use(gateway)
  api.use(privateResponses('admin','adminRequestId',log),throttle(150),(req,_res,next)=>{
    if (!['GET','HEAD'].includes(req.method)){
      const expected=origin??`${req.protocol}://${req.get('Host')}`
      if(!req.get('Origin') || !checkOrigin(req,expected) || req.get('X-SportLife-Admin')!=='1') {
        req.auditAction='security.request_origin'
        return next(denied())
      }
      if (!req.is('application/json')) return next(new AdminError(415,'CONTENT_TYPE','Envie dados em JSON.'))
    }
    next()
  },express.json({limit:'24kb',inflate:false}))
  app.use('/admin/v1',api)

  const loginSchema=z.object({email:staffEmail,password:staffPassword}).strict()
  api.post('/auth/login',authThrottle,(req,_res,next)=>{
    try { req.credentials=loginSchema.parse(req.body);next() }
    catch (error) { next(error) }
  },identityThrottle,run(async(req,res)=>{
    const input=req.credentials
    const result=await adminTx(database,async db=>{
      const {rows:[principal]}=await db.execute("staffByEmail",[input.email])
      const passwordOk=await verifyPassword(input.password,principal?.password_digest)
      if(!passwordOk || !principal?.active){
        await appendAudit(db,req,{action:'auth.login',result:'denied'})
        return null
      }
      const challenge=newToken()
      await db.execute("expiredChallenges",[principal.id])
      await db.execute("challengeCreate",[digestToken(challenge),principal.id])
      return challenge
    })
    if(!result) throw new AdminError(401,'INVALID_CREDENTIALS','Credenciais administrativas inválidas.')
    send(res,{challenge:result,expires_in:180})
  }))

  api.post('/auth/mfa/verify',authThrottle,run(async(req,res)=>{
    const values=z.object({challenge:tokenInput,code:otp}).strict().parse(req.body)
    const result=await adminTx(database,async db=>{
      const hash=digestToken(values.challenge)
      const {rows:[principal]}=await db.execute("challengePrincipal",[hash])
      if(!principal?.active || !await consumeOtp(db,principal,values.code,secretKey,Math.floor(clock()/1000))){
        if(principal) await db.execute("challengeFail",[hash])
        await appendAudit(db,req,{action:'auth.mfa',result:'denied'})
        return null
      }
      req.admin=principal
      await db.execute("challengeRemove",[hash])
      const session=await createAdminSession(db,principal.id)
      await appendAudit(db,req,{action:'auth.mfa'})
      return session
    })
    if(!result) throw new AdminError(401,'INVALID_MFA','Código inválido, expirado ou já utilizado.')
    res.cookie(refreshName,result.refresh,{...cookie,maxAge:8*60*60*1000})
    send(res,{access_token:result.access,expires_in:900})
  }))

  api.post('/auth/activate',authThrottle,run(async(req,res)=>{
    const input=z.object({invitation:tokenInput,password:staffPassword}).strict().parse(req.body)
    const result=await adminTx(database,async db=>{
      const {rows:[invite]}=await db.execute("invitationRead",[digestToken(input.invitation)])
      if(!invite){
        await appendAudit(db,req,{action:'auth.activate',result:'denied'})
        return null
      }
      const enrollment=newToken(),seed=newSeed()
      await db.execute("invitationEnroll",
      [invite.id,digestToken(enrollment),encryptSeed(seed,secretKey),await passwordDigest(input.password)])
      await appendAudit(db,req,{action:'auth.activate',target:invite.id})
      return {enrollment,seed}
    })
    if(!result) throw new AdminError(401,'INVALID_INVITE','Convite inválido, expirado ou já iniciado. Solicite um novo convite se precisar recomeçar.')
    send(res,result)
  }))

  api.post('/auth/activate/verify',authThrottle,run(async(req,res)=>{
    const input=z.object({enrollment:tokenInput,code:otp}).strict().parse(req.body)
    const result=await adminTx(database,async db=>{
      const {rows:[invite]}=await db.execute("enrollmentRead",[digestToken(input.enrollment)])
      if(!invite){
        await appendAudit(db,req,{action:'auth.activate_verify',result:'denied'})
        return null
      }
      const activation=db.checkpoint()
      const values=[invite.staff_email,invite.display_name,invite.enrollment_password_digest,invite.enrollment_seed,invite.role]
      const {rows:[principal]}=invite.migration_principal_id
        ? await db.execute("staffMigrate",[...values,invite.migration_principal_id])
        : await db.execute("staffCreate",values)
      if(!principal||!await consumeOtp(db,principal,input.code,secretKey,Math.floor(clock()/1000))){
        db.restore(activation)
        await db.execute("invitationFail",[invite.id])
        await appendAudit(db,req,{action:'auth.activate_verify',target:invite.id,result:'denied'})
        return null
      }
      req.admin=principal
      await db.execute("invitationClose",[invite.id])
      await appendAudit(db,req,{action:'auth.activate_verify',target:principal.id,after:{role:principal.role}})
      return createAdminSession(db,principal.id)
    })
    if(!result) throw new AdminError(401,'INVALID_ENROLLMENT','Código ou cadastro MFA inválido ou expirado.')
    res.cookie(refreshName,result.refresh,{...cookie,maxAge:8*60*60*1000})
    send(res,{access_token:result.access,expires_in:900})
  }))

  api.post('/auth/refresh',authThrottle,run(async(req,res)=>{
    const refresh=tokenInput.safeParse(refreshCookie(req))
    if(!refresh.success) throw unauthenticated()
    const result=await adminTx(database,async db=>{
      const hash=digestToken(refresh.data)
      const {rows:[value]}=await db.execute("refreshRead",[hash])
      if(!value?.active || value.revoked_at || value.expires_at<=new Date() || value.idle_until<=new Date()) return null
      req.admin=value
      if(value.used_at){
        await db.execute("adminRevoke",[value.session_id])
        await appendAudit(db,req,{action:'auth.refresh_reuse',result:'denied'})
        return null
      }
      const access=newToken(),nextRefresh=newToken()
      await db.execute("refreshUsed",[hash])
      await db.execute("adminAccessRotate",[value.session_id,digestToken(access)])
      await db.execute("refreshCreate",[digestToken(nextRefresh),value.session_id])
      await appendAudit(db,req,{action:'auth.refresh'})
      return {access,refresh:nextRefresh}
    })
    if(!result){
      res.clearCookie(refreshName,cookie)
      throw unauthenticated()
    }
    res.cookie(refreshName,result.refresh,{...cookie,maxAge:8*60*60*1000})
    send(res,{access_token:result.access,expires_in:900})
  }))

  function route(method,path,permission,operation,options={}) {
    if(!permission) throw new Error(`Permissão obrigatória: ${method} ${path}`)
    api[method](path,...(options.throttle?[authThrottle]:[]),run(async(req,res)=>{
      req.auditAction=permission
      const result=await adminTx(database,async(db)=>{
        const actor=await readAccess(db,req)
        if(!allows(actor.role,permission)) throw denied()
        if(options.critical) stepUp(actor)
        const request=options.idempotent?await replay(db,req):null
        if(request?.cached) return request.cached
        const value=await operation(db,req,res)
        if(options.write || options.auditRead) {
          const audit_id=await appendAudit(db,req,{action:permission,...value.audit})
          if(options.write) value.body={...value.body,audit_id}
        }
        if(request) await db.execute("adminReplayWrite",
          [actor.id,request.requestKey,request.fingerprint,value.body])
        return value.body
      })
      if(options.clearCookie) res.clearCookie(refreshName,cookie)
      send(res,result)
    }))
  }
  route('get','/me','identity:self:read',async(_db,req)=>{
    return {body:{id:req.admin.id,name:req.admin.display_name,role:req.admin.role,permissions:serializedPermissions(req.admin.role),environment,step_up_until:req.admin.step_up_until}}
  })
  route('post','/auth/logout','identity:self:read',async(db,req)=>{
    await db.execute("adminRevoke",[req.admin.session_id])
    return {body:{ok:true},audit:{action:'auth.logout'}}
  },{write:true,clearCookie:true})
  route('post','/auth/step-up','identity:self:read',async(db,req)=>{
    const {code}=z.object({code:otp}).strict().parse(req.body)
    const {rows:[principal]}=await db.execute("principalRead",[req.admin.id])
    if(!await consumeOtp(db,principal,code,secretKey,Math.floor(clock()/1000))) throw new AdminError(403,'INVALID_MFA','Use um código MFA novo e válido.')
    const {rows:[out]}=await db.execute("adminStepUp",[req.admin.session_id])
    return {body:out,audit:{action:'auth.step_up'}}
  },{write:true,throttle:true})
  route('get','/dashboard','dashboard:overview:read',async(db,req)=>{
    const {days}=z.object({days:z.enum(['1','7','30','90']).default('30').transform(Number)}).strict().parse(req.query)
    const accounts=await db.execute("dashboardAccounts",[days])
    const activities=await db.execute("dashboardActivities",[days])
    const flags=allows(req.admin.role,'platform:flag:read')?await db.execute("dashboardFlags"):null
    const posts=allows(req.admin.role,'moderation:post:read')?await db.execute("dashboardReports"):null
    const trend=await db.execute("dashboardTrend",[days])
    const settings=await db.execute("dashboardActive")
    return {body:{accounts:accounts.rows[0],activities:activities.rows,flags:flags?.rows[0]??null,reports:posts?.rows[0]??null,
      trend:trend.rows,active:settings.rows[0].active,updated_at:new Date().toISOString()}}
  })
  route('get','/users','users:account:read',async(db,req)=>{
    const q=z.object({...pageFields,q:z.string().trim().max(100).optional(),status:z.enum(['active','suspended','blocked']).optional()}).strict().parse(req.query)
    const {rows}=await db.execute("adminAccountsList",[q.q||null,q.status,q.cursor,q.limit+1])
    return {body:page(rows.map(accountRow),q.limit)}
  },{auditRead:true})
  route('get','/users/:id','users:account:read',async(db,req)=>{
    const target=id.parse(req.params.id)
    const {rows:[person]}=await db.execute("adminAccountRead",[target])
    if(!person) throw missing()
    const {rows}=await db.execute("adminAccountTimeline",[target])
    return {body:{...accountRow(person),timeline:rows},audit:{target}}
  },{auditRead:true})
  for(const [action,to,critical] of [['suspend','suspended',false],['block','blocked',true],['reactivate','active',true]]){
    route('post',`/users/:id/${action}`,`users:account:${action}`,async(db,req)=>{
      const target=id.parse(req.params.id)
      const value=z.object({reason,suspended_until:validDate.optional()}).strict().parse(req.body)
      if(action==='suspend'){
        const until=Date.parse(value.suspended_until??'')
        if(!Number.isFinite(until)||until<=Date.now()||until>Date.now()+365*86400000) throw new AdminError(422,'INVALID_SUSPENSION','Informe uma data futura no prazo de até um ano.')
      }else if(value.suspended_until) throw new AdminError(422,'INVALID_SUSPENSION','O prazo é exclusivo de suspensões.')
      if(target===req.admin.id) throw denied()
      const {rows:[old]}=await db.execute("adminAccountStatus",[target])
      if(!old) throw missing()
      if(old.administrator) throw denied()
      verifyVersion(req,old)
      if(old.status===to || (action==='suspend'&&old.status!=='active')) throw conflict()
      const {rows:[after]}=await db.execute("adminAccountStateUpdate",[target,to,value.suspended_until??null])
      if(to!=='active') await db.execute("athleteSessionsRevoke",[target])
      return {body:{id:target,...after},audit:{target,before:{status:old.status,suspended_until:old.suspended_until,version:old.version},after,reason:value.reason}}
    },{write:true,critical,idempotent:true})
  }
  route('post','/users/:id/revoke-sessions','users:session:revoke',async(db,req)=>{
    const target=id.parse(req.params.id),value=z.object({reason}).strict().parse(req.body)
    const {rows:[person]}=await db.execute("adminAccountStatus",[target])
    if(!person) throw missing()
    if(person.administrator||target===req.admin.id) throw denied()
    const {rowCount}=await db.execute("athleteSessionsRevoke",[target])
    return {body:{revoked:rowCount},audit:{target,after:{sessions_revoked:rowCount},reason:value.reason}}
  },{write:true,critical:true,idempotent:true})
  route('get','/admins','admins:account:read',async(db)=>{
    const {rows}=await db.execute("principalsList")
    return {body:{data:rows.map(v=>({...v,email:maskEmail(v.email)}))}}
  },{auditRead:true})
  route('get','/roles','admins:role:read',async()=>({body:{data:roleNames.map(role=>({role,permissions:serializedPermissions(role)}))}}))
  route('post','/admins/invite','admins:account:create',async(db,req)=>{
    const input=z.object({email:staffEmail,name:staffName,role:z.enum(roleNames.filter(x=>x!=='super_admin')),reason}).strict().parse(req.body)
    const invite=await issueStaffInvite(db,{...input,author:req.admin.id})
    return {body:{invitation:invite.token,expires_at:invite.expires_at},
      audit:{target:invite.id,after:{role:input.role,expires_at:invite.expires_at},reason:input.reason}}
  },{write:true,critical:true})
  route('patch','/admins/:id','admins:account:update',async(db,req)=>{
    const target=id.parse(req.params.id)
    const values=z.object({role:z.enum(roleNames.filter(x=>x!=='super_admin')),active:z.boolean(),reason}).strict().parse(req.body)
    const {rows:[old]}=await db.execute("editablePrincipal",[target])
    if(!old) throw missing()
    if(target===req.admin.id||old.role==='super_admin') throw denied()
    verifyVersion(req,old)
    const {rows:[after]}=await db.execute("principalUpdate",[target,values.role,values.active])
    await db.execute("principalSessionsRevoke",[target])
    await db.execute("principalChallengesRemove",[target])
    return {body:{id:target,...after},audit:{target,before:old,after,reason:values.reason}}
  },{write:true,critical:true,idempotent:true})
  route('get','/activities','activities:activity:read',async(db,req)=>{
    const q=z.object({...pageFields,sport:z.enum(sports).optional()}).strict().parse(req.query)
    const {rows}=await db.execute("adminActivitiesList",[q.sport,q.cursor,q.limit+1])
    return {body:page(rows,q.limit)}
  },{auditRead:true})
  route('get','/moderation','moderation:post:read',async(db,req)=>{
    const q=z.object({...pageFields,pending:z.enum(['true','false']).default('true').transform(x=>x==='true')}).strict().parse(req.query)
    const {rows}=await db.execute("moderationList",[q.pending,q.cursor,q.limit+1])
    return {body:page(rows,q.limit)}
  },{auditRead:true})
  route('post','/moderation/:id/decision','moderation:post:decide',async(db,req)=>{
    const target=id.parse(req.params.id)
    const {decision,reason:note}=z.object({decision:z.enum(['approve','hide','remove']),reason}).strict().parse(req.body)
    const {rows:[old]}=await db.execute("moderationRead",[target])
    if(!old) throw missing()
    if(old.author_id===req.admin.id) throw denied()
    verifyVersion(req,old)
    if(old.status==='removed') throw conflict()
    const status={approve:'published',hide:'hidden',remove:'removed'}[decision]
    const {rows:[after]}=await db.execute("moderationUpdate",[target,status])
    await db.execute("moderationResolveReports",[target])
    return {body:{id:target,...after},audit:{target,before:{status:old.status,version:old.version},after,reason:note}}
  },{write:true,idempotent:true})

  const resources=[
    {
      url:'flags',table:'flags',area:'platform:flag',
      schema:z.object({description:z.string().trim().min(3).max(200),enabled:z.boolean(),rollout:z.number().int().min(0).max(100),reason}).strict(),
    },
    {
      url:'plans',table:'plans',area:'billing:plan',
      schema:z.object(pricing).strict().refine(validPromo),
    },
    {
      url:'settings',table:'settings',area:'platform:setting',
      schema:z.object({value:z.union([z.number().int().min(1).max(90),z.string().trim().max(300)]),reason}).strict(),
    },
  ]
  for(const resource of resources){
    route('get',`/${resource.url}`,`${resource.area}:read`,async(db)=>{
      const {rows}=await db.execute("resourceList", [resource.table])
      return {body:{data:rows}}
    })
    route('patch',`/${resource.url}/:key`,`${resource.area}:update`,async(db,req)=>{
      const target=key.parse(req.params.key)
      const input=resource.schema.parse(req.body)
      if(resource.url==='settings' && ((target==='active_days'&&typeof input.value!=='number')||(target==='maintenance_message'&&typeof input.value!=='string'))) throw new AdminError(422,'INVALID_SETTING','O tipo do valor não corresponde à configuração.')
      const {rows:[old]}=await db.execute("resourceRead",[resource.table,target])
      if(!old) throw missing()
      verifyVersion(req,old)
      const {rows:[after]}=await db.execute("resourceUpdate",[resource.table,target,input])
      return {body:after,audit:{target,before:old,after,reason:input.reason}}
    },{write:true,critical:true,idempotent:true})
  }
  route('post','/plans','billing:plan:update',async(db,req)=>{
    const input=z.object({key,...pricing}).strict().refine(validPromo).parse(req.body)
    const {rows:[after]}=await db.execute("planCreate",[input.key,input.name,input.amount_cents,input.promo_cents,input.interval_months,input.entitlements])
    if(!after) throw conflict()
    return {body:after,audit:{target:input.key,after,reason:input.reason}}
  },{write:true,critical:true,idempotent:true})
  route('post','/flags','platform:flag:update',async(db,req)=>{
    const {key:flag,description,enabled,rollout,reason:note}=z.object({key,description:z.string().trim().min(3).max(200),enabled:z.boolean(),rollout:z.number().int().min(0).max(100),reason}).strict().parse(req.body)
    const {rows:[after]}=await db.execute("flagCreate",[flag,description,enabled,rollout])
    if(!after) throw conflict()
    return {body:after,audit:{target:flag,after,reason:note}}
  },{write:true,critical:true,idempotent:true})
  route('post','/users/:id/benefits','billing:benefit:grant',async(db,req)=>{
    const user=id.parse(req.params.id)
    if(user===req.admin.id) throw denied()
    const input=z.object({entitlement:key,expires_at:validDate,reason}).strict().parse(req.body)
    const until=Date.parse(input.expires_at)
    if(until<=Date.now()||until>Date.now()+365*86400000) throw new AdminError(422,'INVALID_EXPIRY','Informe uma validade futura de até um ano.')
    const {rows:[target]}=await db.execute("grantAccount",[user])
    if(!target) throw missing()
    const configured=await db.execute("grantConfigured",[input.entitlement])
    if(!configured.rowCount) throw new AdminError(422,'UNKNOWN_ENTITLEMENT','O benefício não consta nos planos configurados.')
    const {rows:[after]}=await db.execute("grantCreate",[user,input.entitlement,req.admin.id,input.expires_at])
    return {body:after,audit:{target:user,after,reason:input.reason}}
  },{write:true,critical:true,idempotent:true})
  route('get','/audit','security:audit:read',async(db,req)=>{
    const q=z.object({...pageFields,result:z.enum(['success','denied','error']).optional()}).strict().parse(req.query)
    const {rows}=await db.execute("auditList",[q.result,q.cursor,q.limit+1,req.admin.role==='super_admin'])
    return {body:page(rows,q.limit)}
  },{auditRead:true})
  api.use(run(async req=>{
    await adminTx(database,db=>readAccess(db,req))
    throw missing()
  }))
  app.use((error,req,res,next)=>{
    if(res.headersSent) return next(error)
    if(error instanceof AuthenticationBusy){
      return res.set('Retry-After','2').status(429).json({error:{code:'RATE_LIMIT',message:'Aguarde antes de tentar novamente.',request_id:req.adminRequestId}})
    }
    const status=error instanceof AdminError?error.status:error instanceof z.ZodError||error.type==='entity.parse.failed'?400:error.status===413?413:error.status===415?415:500
    const message=error instanceof AdminError?error.message:status===400?'Verifique os dados informados.':status===413?'A solicitação é grande demais.':'Não foi possível concluir a operação.'
    const output=()=>res.status(status).json({error:{code:failureCode(error),message,request_id:req.adminRequestId}})
    if(req.auditAction && (status===403||status===500)){
      return adminTx(database,db=>appendAudit(db,req,{action:req.auditAction,result:status===403?'denied':'error',after:{code:failureCode(error)}})).then(output,output)
    }
    output()
  })

  app.get('/embedded', (_req,res)=>{
    if (!embeddedPanel || !existsSync(staticRoot+'/admin.html')) return res.sendStatus(404)
    res.removeHeader('X-Frame-Options')
    res.set({
      'Cache-Control':'no-store',
      'Content-Security-Policy':adminCsp.replace("frame-ancestors 'none'",`frame-ancestors ${embeddedPanel.appOrigin}`),
    }).sendFile(staticRoot+'/admin.html')
  })
  if(existsSync(staticRoot+'/admin.html')){
    app.use(express.static(staticRoot,{index:false}))
    app.get('*',(_req,res)=>res.sendFile(staticRoot+'/admin.html'))
  }
  return app
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const environment=process.env.ADMIN_ENVIRONMENT??'desenvolvimento'
  const production=process.env.NODE_ENV==='production' || environment!=='desenvolvimento'
  const key=totpKey(process.env.ADMIN_TOTP_KEY)
  const origin=process.env.ADMIN_ORIGIN
  const secure=process.env.ADMIN_COOKIE_SECURE!=='false'
  const host=process.env.ADMIN_BIND_HOST??'127.0.0.1'
  if(!origin || (secure && !origin.startsWith('https://'))) {
    throw new Error('Configure a origem administrativa. HTTPS é exigido fora do desenvolvimento local.')
  }
  validateDeployment({origin,secure,host,production})
  if (production && origin === process.env.APP_ORIGIN) throw new Error('Configure uma origem HTTPS exclusiva para o SportLife Admin.')
  const embeddedPanel=embeddedPanelOrigins({
    enabled:process.env.STAFF_PANEL_EMBED==='true',
    appOrigin:process.env.APP_ORIGIN,
    adminOrigin:origin,
    production,
  })
  const gateway=production || process.env.ADMIN_GATEWAY_TOKEN !== undefined ? staffGateway(process.env.ADMIN_GATEWAY_TOKEN) : undefined
  const database=serviceDatabase({production})
  await bootstrapAdmin(database)
  createServer(httpLimits,createAdminApp(database,{key,origin,secure,environment,gateway,embeddedPanel,
    trustedProxies:process.env.ADMIN_TRUSTED_PROXIES})).listen(Number(process.env.ADMIN_PORT??8789),host,()=>console.log(`SportLife Admin em ${origin}`))
}
