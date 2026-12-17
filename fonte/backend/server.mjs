import express from 'express'
import rateLimit from 'express-rate-limit'
import { createServer } from 'node:http'
import { AuthenticationBusy, currentAccountStatus, digestToken as sha, legacyPasswordDigest, newToken, passwordDigest, verifyPassword } from './identity.mjs'
import { serviceDatabase, transaction } from './db.mjs'
import { startFirestoreMaintenance } from './firestore/maintenance.mjs'
import { installAthleteAuth, parseProfileUpdate } from './athlete-auth.mjs'
import { authProviders, emailAddress } from './auth-providers.mjs'
import { athleteCsp, checkOrigin, cspMeta, embeddedPanelOrigins, httpLimits, portableCsp, privateResponses, securityHeaders, trustedProxyAddresses, validateDeployment } from './http-security.mjs'
import { manualWorkoutAllowed, resolvedConfiguration } from './admin/domain.mjs'
import { resolve } from 'node:path'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { registerScheduleRoutes } from './schedule.mjs'
import { pushRuntimeKey } from './push-protocol.mjs'
import { parseOwnerAthleteId, registerPremiumRoutes } from './premium.mjs'
import { registerWellnessRoutes, updateLegacyDetails } from './wellness.mjs'
import { healthConsentVersion } from '../src/wellness.mjs'
import { localDay, measure, sports, sportSupportsGps, sportTracksDistance } from '../src/domain.mjs'

const SESSION = 'sportlife_session'
const duration = 7 * 24 * 60 * 60 * 1000
const todayPattern = /^\d{4}-\d{2}-\d{2}$/
const date = z.string().regex(todayPattern).refine(v => {
  const t = Date.parse(v)
  return Number.isFinite(t) && new Date(t).toISOString().slice(0,10) === v
})
const signedCredentials = z.object({
  email: emailAddress,
  password: z.string().min(12).max(128),
}).strict()
const pointSchema = z.object({
  ts: z.number().int().nonnegative(), lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180),
  accuracy: z.number().nonnegative().max(100000), alt: z.number().min(-12000).max(30000).nullable(),
  segment: z.number().int().nonnegative().max(20000), active: z.number().nonnegative().max(86400),
}).strict()
const workoutSchema = z.object({
  id: z.string().uuid(), title: z.string().trim().min(1).max(80), sport: z.enum(sports),
  date: z.string().datetime({offset:true}), seconds: z.number().int().min(0).max(86400),
  distance: z.number().int().min(0).max(1000000), source: z.enum(['gps','manual']), points: z.array(pointSchema).max(20000),
}).strict()

class HttpError extends Error {
  constructor(status, code, message) {
    super(message); this.status = status; this.code = code
  }
}
const notFound = () => new HttpError(404, 'RESOURCE_UNAVAILABLE', 'Recurso indisponível.')
const conflict = () => new HttpError(409, 'CONFLICT', 'O identificador já está associado a outro registro.')
const permission = () => new HttpError(403,'ACCESS_DENIED','Acesso indisponível para esta sessão.')
const handler = fn => (req,res,next) => Promise.resolve().then(() => fn(req, res, next)).catch(next)

function cookieOptions() {
  return {httpOnly:true,secure:process.env.COOKIE_SECURE !== 'false',sameSite:'strict',path:'/api'}
}
function sessionCookie(req) {
  const token = (req.headers.cookie ?? '').split(';').map(value => value.trim()).find(value => value.startsWith(SESSION+'='))?.slice(SESSION.length+1)
  return /^[A-Za-z0-9_-]{43}$/.test(token ?? '') ? token : undefined
}
async function session(client, user) {
  const token = newToken()
  await client.execute("sessionCreate",[sha(token),user,new Date(Date.now()+duration)])
  return token
}
async function lockProfile(db,user) {
  await db.execute("profileReference",[user])
}
async function consentActive(db,user) {
  const {rows} = await db.execute("consentRead",[user])
  return rows[0]?.action === 'accepted'
}

export function createApp(database, {log, embeddedPanel, staticPath=resolve('dist'), authOrigin=process.env.APP_ORIGIN, authMailer, googleAuth, pushKey = null, ownerAthleteId = null, trustedProxies} = {}) {
  const app = express()
  app.disable('x-powered-by')
  app.set('query parser', 'simple')
  app.set('trust proxy', trustedProxyAddresses(trustedProxies))
  app.use(securityHeaders({csp:athleteCsp, secure:process.env.NODE_ENV==='production', geolocation:true}))
  const throttle = (limit, options = {}) => rateLimit({windowMs:60000,limit,standardHeaders:'draft-7',legacyHeaders:false,...options,
    handler:(_req,_res,next)=>next(new HttpError(429,'RATE_LIMIT','Tente novamente em instantes.'))})
  const authDb = operation => transaction(database, 'auth', operation)
  app.use('/api', privateResponses('athlete', 'requestId', log), (req, _res, next) => {
    if (!['GET','HEAD','OPTIONS'].includes(req.method)) {
      if (!checkOrigin(req, authOrigin)) return next(permission())
      if (req.method !== 'DELETE' && !req.is('application/json')) return next(new HttpError(415,'CONTENT_TYPE','Envie os dados em JSON.'))
    }
    next()
  }, throttle(180))
  app.get('/api/health', handler(async (_req,res) => {await database.doc('sportlife_meta/health').get(); res.json({ok:true})}))
  const auth = express.Router()
  auth.use(throttle(20), express.json({limit:'16kb',inflate:false}))
  const loginThrottle = throttle(12, {skipSuccessfulRequests:true,keyGenerator:req=>sha(req.credentials.email)})
  function parseCredentials(req, _res, next) {
    try { req.credentials = signedCredentials.parse(req.body); next() }
    catch (error) { next(error) }
  }
  installAthleteAuth(auth,{
    authDb,handler,error:(status,code,message)=>new HttpError(status,code,message),throttle,
    sessionCookie,issueSession:session,secureCookie:cookieOptions().secure,
    setSessionCookie:(res,token)=>res.cookie(SESSION,token,{...cookieOptions(),maxAge:duration}),
    clearSessionCookie:res=>res.clearCookie(SESSION,cookieOptions()),
    origin:authOrigin,mailer:authMailer,google:googleAuth,
  })
  auth.post('/login', parseCredentials, loginThrottle, handler(async (req,res) => {
    const {email,password} = req.credentials
    const result = await authDb(db=>db.execute("loginCandidate",[email]))
    const candidate = result.rows[0]
    if (!await verifyPassword(password,candidate?.password_digest)) throw new HttpError(401,'AUTH_REQUIRED','Não foi possível entrar com essas credenciais.')
    const upgraded = legacyPasswordDigest(candidate.password_digest) ? await passwordDigest(password) : null
    const token = await authDb(async db=>{
      const {rows:[account]}=await db.execute("loginAccount",[candidate.id])
      if (!account || currentAccountStatus(account.access_status,account.suspended_until)!=='active') throw new HttpError(403,'ACCOUNT_RESTRICTED','O acesso a esta conta está restrito.')
      if (account.password_digest!==candidate.password_digest && !await verifyPassword(password,account.password_digest)) {
        throw new HttpError(401,'AUTH_REQUIRED','Não foi possível entrar com essas credenciais.')
      }
      if (upgraded && account.password_digest===candidate.password_digest) {
        await db.execute("updatePasswordDigest",[candidate.id,upgraded])
      }
      const previous = sessionCookie(req)
      if (previous) await db.execute("sessionDelete",[sha(previous)])
      return session(db,candidate.id)
    })
    res.cookie(SESSION,token,{...cookieOptions(),maxAge:duration}).json({onboarded:candidate.onboarded})
  }))
  auth.post('/logout', handler(async (req,res) => {
    const token = sessionCookie(req)
    if (token) await authDb(db=>db.execute("sessionDelete",[sha(token)]))
    if (token) req.recordSecurity('session_logout')
    res.clearCookie(SESSION,cookieOptions()).json({ok:true})
  }))
  app.use('/api/auth',auth)

  const privateApi = express.Router()
  privateApi.use(handler(async (req,_res,next) => {
    const token = sessionCookie(req)
    if (!token) throw new HttpError(401,'AUTH_REQUIRED','Entre para acessar esta área.')
    req.sessionHash = sha(token)
    const result = await authDb(db=>db.execute("sessionIdentity",[req.sessionHash]))
    if (!result.rows.length) throw new HttpError(401,'AUTH_REQUIRED','Entre para acessar esta área.')
    if (result.rows[0].profile_required && !/^\/profile\/?$/i.test(req.path)) {
      throw new HttpError(403,'PROFILE_REQUIRED','Complete seu perfil para acessar esta área.')
    }
    req.user = result.rows[0].user_id
    req.data = operation => transaction(database,'athlete',operation,{hash:req.sessionHash,user:req.user,
      denied:()=>new HttpError(401,'AUTH_REQUIRED','Entre para acessar esta área.')})
    next()
  }), throttle(120,{keyGenerator:req=>req.user}))
  const smallJson = express.json({limit:'24kb',inflate:false})
  const workoutJson = express.json({limit:'4mb',inflate:false})
  privateApi.use((req,res,next)=>(req.method==='POST' && ['/workouts','/workouts/'].includes(req.path.toLowerCase()) ? workoutJson : smallJson)(req,res,next))

  const appIndex = staticPath+'/index.html'
  const panelCsp = embeddedPanel && athleteCsp+`; frame-src ${embeddedPanel.adminOrigin}`
  const panelShell = panelCsp && existsSync(appIndex)
    ? readFileSync(appIndex,'utf8').replace(
      /<meta http-equiv="Content-Security-Policy"[^>]*>/i, () => cspMeta(panelCsp),
    ) : null
  const permittedPanel = async (db,user) => Boolean(panelShell && (await db.execute(
    "panelPermission",[user],
  )).rowCount)

  privateApi.get('/configuration',handler(async (req,res)=>{
    const configuration = await req.data(async db => {
      const value = await resolvedConfiguration(db,req.user)
      if (await permittedPanel(db,req.user)) value.staff_panel = true
      return value
    })
    res.json(configuration)
  }))
  privateApi.get('/staff-panel',handler(async (req,res)=>{
    if (!await req.data(db=>permittedPanel(db,req.user))) throw notFound()
    res.json({origin:embeddedPanel.adminOrigin})
  }))
  privateApi.get('/staff-panel/view',handler(async (req,res)=>{
    if (!await req.data(db=>permittedPanel(db,req.user))) throw notFound()
    res.set('Content-Security-Policy',panelCsp).type('html').send(panelShell)
  }))
  privateApi.get('/sessions',handler(async (req,res)=>{
    const {rows}=await req.data(db=>db.execute("sessionsList",[req.user,req.sessionHash]))
    res.json({items:rows})
  }))
  privateApi.delete('/sessions/:id',handler(async (req,res)=>{
    const id=z.string().uuid().parse(req.params.id)
    const {rows:[session]}=await req.data(db=>db.execute("sessionRevoke",[id,req.user,req.sessionHash]))
    if (!session) throw notFound()
    if (session.current) res.clearCookie(SESSION,cookieOptions())
    req.recordSecurity('session_revoked')
    res.json({ok:true})
  }))
  privateApi.get('/posts',handler(async (req,res)=>{
    const result=await req.data(db=>db.execute("postsList"))
    res.json({items:result.rows.map(({author_id,...item})=>({...item,mine:author_id===req.user}))})
  }))
  privateApi.post('/posts',handler(async (req,res)=>{
    const body=z.object({body:z.string().trim().min(1).max(600)}).strict().parse(req.body).body
    const result=await req.data(db=>db.execute("postCreate",[req.user,body]))
    res.status(201).json({...result.rows[0],mine:true})
  }))
  privateApi.post('/posts/:id/reports',handler(async (req,res)=>{
    const post=z.string().uuid().parse(req.params.id)
    const reason=z.object({reason_code:z.enum(['spam','abuse','other'])}).strict().parse(req.body).reason_code
    await req.data(async db=>{
      const {rows}=await db.execute("postReportable",[post,req.user])
      if (!rows.length) throw notFound()
      await db.execute("reportCreate",[post,req.user,reason])
    })
    res.status(201).json({ok:true})
  }))
  privateApi.get('/profile',handler(async (req,res) => {
    const [{rows:[profile]}, {rows:[account]}] = await Promise.all([
      req.data(db=>db.execute("profileDetails",[req.user])),
      authDb(db=>db.execute("passwordConfigured",[req.user])),
    ])
    if (!profile || !account) throw notFound()
    res.json({...profile,...account})
  }))
  privateApi.patch('/profile',handler(async (req,res) => {
    const {input,details} = parseProfileUpdate(req.body)
    const {name,zone,private: isPrivate,weight_kg: weight} = input
    const result = await req.data(db=>db.execute("profileUpdate",
      [req.user,name,zone,isPrivate,weight !== undefined,weight ?? null,details?.sex ?? null,details?.height_cm ?? null,
        details?.discovery_source ?? null,details?.discovery_other || null]))
    if (!result.rowCount) throw new HttpError(400,'VALIDATION','Preencha todos os campos do perfil para continuar.')
    res.json({onboarded:true})
  }))
  privateApi.get('/workouts',handler(async (req,res) => {
    const {cursor,sport} = z.object({cursor:z.string().uuid().optional(),sport:z.enum(sports).optional()}).strict().parse(req.query)
    const {rows} = await req.data(db=>db.execute("workoutsList",[req.user,sport,cursor]))
    res.json({items:rows.slice(0,30),cursor:rows.length>30?rows[29].id:null})
  }))
  privateApi.post('/workouts',handler(async (req,res) => {
    const w = workoutSchema.parse(req.body)
    const started = new Date(w.date)
    if (started.getTime()>Date.now()+60000 || w.points.some(p=>p.active>w.seconds+1 || p.ts<started.getTime()-60000 || p.ts>Date.now()+60000)) throw new HttpError(400,'INVALID_TIME','O horário do treino é inválido.')
    const gps = w.source==='gps' && sportSupportsGps(w.sport)
    const result = measure(w.sport,gps?w.points:[])
    const quality = !gps || !result.distance ? 'manual' : result.suspicious ? 'review' : 'verified'
    const distance = gps ? result.distance : sportTracksDistance(w.sport) ? w.distance : 0
    const hash = sha(JSON.stringify(w))
    const stored = await req.data(async db=>{
      if (!gps && !await manualWorkoutAllowed(db,req.user)) throw new HttpError(403,'FEATURE_DISABLED','O registro manual está temporariamente indisponível.')
      const inserted = await db.execute("workoutCreate",[w.id,req.user,w.sport,w.title,started,w.seconds,distance,result.ascent,gps?'gps':'manual',quality,hash,JSON.stringify(result.splits)])
      if (!inserted.rows.length) {
        const existing = (await db.execute("workoutIdempotency",[w.id,req.user])).rows[0]
        if (!existing || existing.payload_hash!==hash) throw conflict()
        const {payload_hash, ...item} = existing
        return item
      }
      if (gps && w.points.length) await db.execute("workoutPointsCreate",[w.id,req.user,JSON.stringify(w.points)])
      return inserted.rows[0]
    })
    res.status(201).json(stored)
  }))
  privateApi.get('/workouts/:id',handler(async (req,res) => {
    const id = z.string().uuid().parse(req.params.id)
    const result = await req.data(async db=>{
      const item = (await db.execute("workoutRead",[id,req.user])).rows[0]
      if (!item) throw notFound()
      const points = (await db.execute("workoutPointsRead",[id,req.user])).rows
      return {...item,points}
    })
    res.json(result)
  }))
  privateApi.delete('/workouts/:id',handler(async (req,res) => {
    const id = z.string().uuid().parse(req.params.id)
    await req.data(db=>db.execute("workoutDelete",[id,req.user]))
    res.json({ok:true})
  }))
  privateApi.post('/consents',handler(async (req,res) => {
    const {purpose,action,version} = z.object({purpose:z.enum(['health_terms','health_processing']),action:z.enum(['accepted','revoked']),version:z.enum(['dev-v1',healthConsentVersion])}).strict().parse(req.body)
    if (action==='accepted' && process.env.ALLOW_DEMO_HEALTH!=='true') throw new HttpError(503,'INTEGRATION_UNAVAILABLE','O fluxo de saúde requer a configuração do ambiente de demonstração.')
    await req.data(async db=>{
      await lockProfile(db,req.user)
      await db.execute("consentRecord",[req.user,purpose,version,action])
      if (purpose==='health_processing' && action==='revoked') await db.execute("checkinsErase",[req.user])
    })
    res.json({ok:true})
  }))
  const apiError=(status,code,message)=>new HttpError(status,code,message)
  const {hasPremium,requirePremium}=registerPremiumRoutes(privateApi,{
    handler,error:apiError,ownerAthleteId:parseOwnerAthleteId(ownerAthleteId),
  })
  registerWellnessRoutes(privateApi,{handler,error:apiError,lockProfile,date,hasPremium})
  privateApi.route('/wellness/checkins').post(handler(async (req,res) => {
    const values = z.object({day:date,sleepStart:z.string().datetime({offset:true}),sleepEnd:z.string().datetime({offset:true}),
      mood:z.number().int().min(1).max(5),pain:z.number().int().min(0).max(10),region:z.string().trim().min(1).max(45).nullable(),
      side:z.enum(['Esquerdo','Direito','Bilateral','Central']).nullable(),persistent:z.boolean()}).strict().parse(req.body)
    const elapsed = Date.parse(values.sleepEnd)-Date.parse(values.sleepStart)
    const painValid = values.pain>0?values.region&&values.side:!values.region&&!values.side&&!values.persistent
    if (elapsed<=0 || elapsed>86400000 || !painValid) throw new HttpError(400,'VALIDATION','Confira o horário do sono e os campos de dor.')
    await req.data(async db=>{
      await lockProfile(db,req.user)
      if (!await consentActive(db,req.user)) throw permission()
      const details=await updateLegacyDetails(db,req.user,values,elapsed)
      await db.execute("checkinLegacyWrite",
      [req.user,values.day,values.sleepStart,values.sleepEnd,values.mood,values.region,values.side,values.pain,values.persistent,details])
    })
    res.json({ok:true})
  })).get(handler(async (req,res) => {
    const {before} = z.object({before:date.optional()}).strict().parse(req.query)
    const result = await req.data(async db=>{
      if (!await consentActive(db,req.user)) throw permission()
      return db.execute("checkinsLegacyList",[req.user,before])
    })
    res.json({items:result.rows.slice(0,30),cursor:result.rows.length>30?result.rows[29].local_date.toISOString().slice(0,10):null})
  }))
  privateApi.route('/wellness/water').post(handler(async (req,res) => {
    const value = z.object({id:z.string().uuid(),ml:z.number().int().min(1).max(100000),day:date}).strict().parse(req.body)
    const result = await req.data(async db=>{
      const inserted = await db.execute("waterCreate",[value.id,req.user,value.ml,value.day])
      if (inserted.rows.length) return inserted.rows[0]
      const existing = (await db.execute("waterIdempotency",[value.id,req.user])).rows[0]
      if (!existing || existing.amount_ml!==value.ml || existing.day!==value.day) throw conflict()
      return {id:existing.id}
    })
    res.status(201).json(result)
  })).get(handler(async (req,res) => {
    const data = await req.data(async db=>{
      const {rows} = await db.execute("profileZone",[req.user])
      const day = req.query.day === undefined ? localDay(new Date(),rows[0].timezone) : date.parse(req.query.day)
      return db.execute("waterList",[req.user,day])
    })
    res.json({items:data.rows})
  }))
  privateApi.post('/wellness/water/:id/reverse',handler(async (req,res) => {
    const id=z.string().uuid().parse(req.params.id)
    await req.data(db=>db.execute("waterReverse",[id,req.user]))
    res.json({ok:true})
  }))
  registerScheduleRoutes(privateApi,{handler,error:apiError,pushKey,requirePremium})
  privateApi.use('/admin',handler(async ()=>{throw permission()}))
  privateApi.use('/premium',handler(async ()=>{throw permission()}))
  app.use('/api',privateApi)
  app.use('/api',(_req,_res,next)=>next(notFound()))
  app.use((error,req,res,next)=>{
    if (res.headersSent) return next(error)
    if (error instanceof AuthenticationBusy) {
      return res.set('Retry-After','2').status(429).json({code:'RATE_LIMIT',message:'Tente novamente em instantes.',request_id:req.requestId})
    }
    const invalid = error instanceof z.ZodError || error.type==='entity.parse.failed'
    const status = invalid?400:error instanceof HttpError?error.status:error.status===413?413:error.status===415?415:500
    res.status(status).json({code:invalid?'VALIDATION':error.code&&error instanceof HttpError?error.code:'REQUEST_FAILED',
      message:invalid?'Verifique os campos enviados.':error instanceof HttpError?error.message:'Não foi possível concluir a operação.',request_id:req.requestId})
  })
  if (existsSync(appIndex)) {
    const portable = staticPath+'/SportLife.html'
    if (existsSync(portable)) {
      const script = readFileSync(portable,'utf8').split('<script type="module">')[1]?.split('</script>')[0]
      if (script) app.get('/SportLife.html', (_req,res)=>res.set('Content-Security-Policy',portableCsp(script)).sendFile(portable))
    }
    app.use(express.static(staticPath))
    app.get('*',(_req,res)=>res.sendFile(appIndex))
  }
  return app
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const production=process.env.NODE_ENV==='production'
  const host=process.env.BIND_HOST ?? '127.0.0.1'
  validateDeployment({origin:process.env.APP_ORIGIN,secure:cookieOptions().secure,host,production})
  const embeddedPanel=embeddedPanelOrigins({
    enabled:process.env.STAFF_PANEL_EMBED==='true',
    appOrigin:process.env.APP_ORIGIN,
    adminOrigin:process.env.ADMIN_ORIGIN,
    production,
  })
  const database=serviceDatabase({production})
  startFirestoreMaintenance(database)
  const port = Number(process.env.PORT ?? 8788)
  createServer(httpLimits,createApp(database,{embeddedPanel,pushKey:pushRuntimeKey(),ownerAthleteId:process.env.SPORTLIFE_OWNER_ATHLETE_ID,
    trustedProxies:process.env.APP_TRUSTED_PROXIES,...authProviders()})).listen(port,host,()=>console.log(`SportLife API na porta ${port}`))
}
