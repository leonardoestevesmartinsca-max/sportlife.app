import { createHash, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { isProfileWeight } from '../src/domain.mjs'
import { currentAccountStatus, digestToken, newToken, passwordDigest, verifyPassword } from './identity.mjs'
import { emailAddress } from './auth-providers.mjs'

const name = z.string().trim().min(1).max(60)
const sex = z.enum(['feminino','masculino','intersexo','prefiro_nao_informar'])
const height_cm = z.number().min(90).max(250)
const weight_kg = z.number().refine(isProfileWeight)
const discovery_source = z.enum(['site','propaganda','influenciador','outro'])
const discovery_other = z.string().trim().max(120).nullish()
const discoveryValid = data => data.discovery_source === 'outro' ? Boolean(data.discovery_other) : !data.discovery_other
const zone = z.string().max(80).refine(value => {
  try { new Intl.DateTimeFormat('pt-BR',{timeZone:value}); return true } catch { return false }
})
const profileDetails = z.object({sex,height_cm,weight_kg,discovery_source,discovery_other}).strict().refine(discoveryValid)
const newPassword = z.string().min(15).max(128).refine(value => Array.from(value).length >= 15 && value.trim().length > 0)
const registration = z.object({
  email:emailAddress, password:newPassword, name, sex, height_cm, weight_kg, discovery_source, discovery_other, zone:zone.optional(),
}).strict().refine(discoveryValid)
const profilePatch = z.object({
  name, zone, private:z.boolean().optional(), sex:sex.optional(), height_cm:height_cm.optional(),
  weight_kg:weight_kg.nullable().optional(), discovery_source:discovery_source.optional(), discovery_other,
}).strict()
const tokenValue = z.string().regex(/^[A-Za-z0-9_-]{43}$/)
const addressOnly = z.object({email:emailAddress}).strict()
const proof = z.object({token:tokenValue,password:newPassword}).strict()
const flowQuery = z.object({state:tokenValue,code:z.string().min(1).max(2048).optional(),error:z.string().max(128).optional()})
const googleIdentity = z.object({subject:z.string().regex(/^[!-~]{1,255}$/),email:emailAddress,name:z.string().max(2048).optional()})
const flowCookie = 'sportlife_google_state'
const time = {email:30*60_000,password:15*60_000,google:10*60_000,deletion:15*60_000}
const expires = milliseconds => new Date(Date.now()+milliseconds)
const statesMatch = (left,right) => Boolean(left && right && timingSafeEqual(Buffer.from(left),Buffer.from(right)))

export function parseProfileUpdate(body) {
  const input = profilePatch.parse(body)
  const {sex,height_cm,weight_kg,discovery_source,discovery_other} = input
  const details = sex !== undefined || height_cm !== undefined || discovery_source !== undefined || discovery_other != null
    ? profileDetails.parse({sex,height_cm,weight_kg,discovery_source,discovery_other})
    : undefined
  return {input,details}
}

export function installAthleteAuth(router, {authDb, handler, error, throttle, sessionCookie, setSessionCookie, clearSessionCookie, issueSession, origin, mailer, google, secureCookie}) {
  const mailEnabled = Boolean(origin && mailer)
  const googleEnabled = Boolean(origin && google)
  const unavailable = () => error(503,'INTEGRATION_UNAVAILABLE','Esta opção ainda precisa ser configurada no serviço de contas.')
  const invalidLink = (verify=false) => error(400,'INVALID_LINK',verify
    ? 'Este link é inválido, expirou ou a senha do cadastro não corresponde.'
    : 'Este link é inválido, expirou ou já foi utilizado.')
  const accessDenied = () => error(401,'AUTH_REQUIRED','Entre para acessar esta área.')
  const flowOptions = {httpOnly:true,secure:secureCookie,sameSite:'lax',path:'/api/auth/google'}
  const originChecked = mailEnabled || googleEnabled ? new URL(origin) : null
  if (originChecked && (originChecked.origin !== origin || !['https:','http:'].includes(originChecked.protocol))) {
    throw new Error('As integrações de identidade exigem APP_ORIGIN exata.')
  }

  const parseEmailBody = schema => (req,_res,next) => {
    try { req.emailInput = schema.parse(req.body); next() }
    catch (issue) { next(issue) }
  }
  const mailByAddress = throttle(3,{windowMs:15*60_000,keyGenerator:req=>digestToken(req.emailInput.email)})
  const mailByIp = throttle(12,{windowMs:15*60_000})
  const proofByToken = throttle(5,{windowMs:15*60_000,keyGenerator:req=>digestToken(req.passwordProof.token)})
  function parseProof(req,_res,next) {
    try { req.passwordProof = proof.parse(req.body); next() }
    catch (issue) { next(issue) }
  }
  function queueMail(req, message) {
    // Decouple provider response time from the generic API response.
    setImmediate(() => Promise.resolve().then(() => mailer(message)).catch(() => {
      req.recordSecurity('account_email_delivery_failed')
    }))
  }
  function sendEmail(req, to, token, kind) {
    const url = new URL(kind === 'verify' ? '/verify-email' : '/reset-password',origin)
    url.hash = new URLSearchParams({token}).toString()
    queueMail(req,{to,url:url.href,kind})
  }

  router.use((_req,res,next) => {res.set('Referrer-Policy','no-referrer'); next()})
  router.get('/options', (_req,res) => res.json({email:mailEnabled,google:googleEnabled}))

  router.post('/register',mailByIp,parseEmailBody(registration),mailByAddress,handler(async (req,res) => {
    if (!mailEnabled) throw unavailable()
    const {email,password,...profile} = req.emailInput
    const digest = await passwordDigest(password)
    const token = newToken()
    const inserted = await authDb(async db => {
      await db.execute("cleanRegistrations")
      return db.execute("registrationCreate",
      [digestToken(token),email,digest,profile,expires(time.email)])
    })
    if (inserted.rowCount) sendEmail(req,email,token,'verify')
    res.status(202).json({verification_required:true})
  }))
  router.post('/verify-email',parseProof,proofByToken,handler(async (req,res) => {
    const {token,password} = req.passwordProof
    const hash = digestToken(token)
    const {rows:[pending]} = await authDb(db=>db.execute("registrationRead",[hash]))
    if (!pending || !await verifyPassword(password,pending.password_digest)) throw invalidLink(true)
    const created = await authDb(async db => {
      const {rows:[confirmed]} = await db.execute("registrationConsume",[hash])
      if (!confirmed) return false
      const {rows:[account]} = await db.execute("passwordAccountCreate",[confirmed.email,confirmed.password_digest])
      if (!account) return false
      const p = confirmed.profile
      await db.execute("profileComplete",
      [account.id,p.name,p.sex,p.height_cm,p.weight_kg,p.discovery_source,p.discovery_other || null,p.zone ?? null])
      return true
    })
    if (!created) throw invalidLink(true)
    req.recordSecurity('account_email_verified')
    res.json({ok:true})
  }))

  async function cleanExpiredPasswordActions() {
    await authDb(db=>db.execute("passwordActionCleanup"))
  }

  async function passwordAction(db, user, token) {
    await db.execute("passwordActionCreate",[
      digestToken(token),user,expires(time.password),
    ])
  }

  router.post('/reset',mailByIp,parseEmailBody(addressOnly),mailByAddress,handler(async (req,res) => {
    if (!mailEnabled) throw unavailable()
    const {email} = req.emailInput
    const token = newToken()
    await cleanExpiredPasswordActions()
    const eligible = await authDb(async db => {
      const {rows:[account]} = await db.execute("passwordActionAccount",[email])
      if (!account || currentAccountStatus(account.access_status,account.suspended_until) !== 'active') return false
      await passwordAction(db,account.id,token)
      return true
    })
    if (eligible) sendEmail(req,email,token,'password')
    res.status(202).json({ok:true})
  }))

  const changeBySession = throttle(3,{windowMs:15*60_000,keyGenerator:req=>req.passwordSessionHash})
  router.post('/password-change',mailByIp,(req,_res,next) => {
    const session = sessionCookie(req)
    if (!session) return next(accessDenied())
    req.passwordSessionHash = digestToken(session)
    next()
  },changeBySession,handler(async (req,res) => {
    z.object({}).strict().parse(req.body)
    if (!mailEnabled) throw unavailable()
    const token = newToken()
    await cleanExpiredPasswordActions()
    const email = await authDb(async db => {
      const {rows:[account]} = await db.execute("sessionAccount",[req.passwordSessionHash])
      if (!account || currentAccountStatus(account.access_status,account.suspended_until) !== 'active') throw accessDenied()
      if (!account.password_digest) throw error(400,'PASSWORD_NOT_CONFIGURED','Altere a senha na sua Conta Google.')
      await passwordAction(db,account.id,token)
      return account.email
    })
    sendEmail(req,email,token,'password')
    res.status(202).json({ok:true})
  }))

  router.post('/reset/confirm',parseProof,proofByToken,handler(async (req,res) => {
    const {token,password} = req.passwordProof
    const hash = digestToken(token)
    const {rows:[link]} = await authDb(db=>db.execute("passwordActionRead",[hash]))
    if (!link) throw invalidLink()
    const digest = await passwordDigest(password)
    const changed = await authDb(async db => {
      const {rows:[account]} = await db.execute("passwordAccount",[link.user_id])
      if (!account || currentAccountStatus(account.access_status,account.suspended_until) !== 'active') return false
      const used = await db.execute("passwordActionConsume",[hash,link.user_id])
      if (!used.rowCount) return false
      await db.execute("resetPassword",[link.user_id,digest])
      await db.execute("passwordActionsRemove",[link.user_id])
      await db.execute("sessionsRemove",[link.user_id])
      return true
    })
    if (!changed) throw invalidLink()
    req.recordSecurity('account_password_changed')
    clearSessionCookie(res)
    res.json({ok:true})
  }))

  function requireDeletionSession(req,_res,next) {
    const session = sessionCookie(req)
    if (!session) return next(accessDenied())
    req.deletionSession = digestToken(session)
    next()
  }
  const deletionAttempts = throttle(6,{windowMs:15*60_000,keyGenerator:req=>req.deletionSession})
  const deletionByAccount = throttle(3,{windowMs:15*60_000,keyGenerator:req=>req.deletionUser})
  const loadDeletionUser = handler(async (req,_res,next) => {
    const {rows:[session]} = await authDb(db=>db.execute(
      "sessionUser",[req.deletionSession],
    ))
    if (!session) throw accessDenied()
    req.deletionUser = session.user_id
    next()
  })
  router.get('/account-deletion',requireDeletionSession,loadDeletionUser,(req,res) => {
    res.json({available:mailEnabled})
  })
  router.post('/account-deletion',mailByIp,requireDeletionSession,loadDeletionUser,deletionByAccount,handler(async (req,res) => {
    z.object({}).strict().parse(req.body)
    if (!mailEnabled) throw unavailable()
    const code = newToken()
    const email = await authDb(async db => {
      const {rows:[account]} = await db.execute("sessionAccount",[req.deletionSession])
      if (!account || currentAccountStatus(account.access_status,account.suspended_until) !== 'active') throw accessDenied()
      await db.execute("deletionRequest",
      [account.id,req.deletionSession,digestToken(code),expires(time.deletion)])
      return account.email
    })
    queueMail(req,{to:email,code,kind:'deletion'})
    req.recordSecurity('account_deletion_requested')
    res.status(202).json({ok:true})
  }))
  router.post('/account-deletion/confirm',requireDeletionSession,deletionAttempts,handler(async (req,res) => {
    const {code} = z.object({code:tokenValue}).strict().parse(req.body)
    const {rows:[result]} = await authDb(db=>db.execute("deletionConfirm",
      [req.deletionSession,digestToken(code)]))
    if (!result.user_id) throw error(400,'INVALID_DELETION_CODE','Código inválido, expirado ou vinculado a outra sessão.')
    req.recordSecurity('account_deleted')
    clearSessionCookie(res)
    res.json({user_id:result.user_id})
  }))

  router.get('/google',handler(async (req,res) => {
    if (!googleEnabled) throw unavailable()
    if (['same-site','cross-site'].includes(req.get('Sec-Fetch-Site'))) {
      throw error(403,'ACCESS_DENIED','Abra o login do Google pelo SportLife.')
    }
    const state = newToken()
    const verifier = newToken()
    const nonce = newToken()
    const challenge = createHash('sha256').update(verifier).digest('base64url')
    const previous = sessionCookie(req)
    await authDb(async db => {
      await db.execute("googleFlowCleanup")
      await db.execute("googleFlowCreate",[
        digestToken(state),verifier,nonce,expires(time.google),previous ? digestToken(previous) : null,
      ])
    })
    res.cookie(flowCookie,state,{...flowOptions,maxAge:time.google})
    res.redirect(303,google.authorizationUrl({state,challenge,nonce}))
  }))
  router.get('/google/callback',handler(async (req,res) => {
    if (!googleEnabled) throw unavailable()
    const query = flowQuery.safeParse(req.query)
    const candidate = (req.headers.cookie ?? '').split(';').map(part=>part.trim()).find(part=>part.startsWith(flowCookie+'='))?.slice(flowCookie.length+1)
    const parsedCookie = tokenValue.safeParse(candidate)
    const failed = () => res.redirect(303,'/login?google=error')
    if (!query.success || !parsedCookie.success || !statesMatch(query.data.state,parsedCookie.data)) return failed()
    res.clearCookie(flowCookie,flowOptions)
    const {state,code} = query.data
    const {rows:[flow]} = await authDb(db=>db.execute("googleFlowConsume",[digestToken(state)]))
    if (!flow || !code || query.data.error) return failed()
    let identity
    try { identity = googleIdentity.parse(await google.identity({code,verifier:flow.verifier,nonce:flow.nonce})) }
    catch { req.recordSecurity('google_identity_denied'); return failed() }
    const result = await authDb(async db => {
      let {rows:[account]} = await db.execute("googleAccountRead",[identity.subject])
      if (!account) {
        const inserted = await db.execute("googleAccountCreate",[identity.email,identity.subject])
        account = inserted.rows[0]
        if (account) {
          await db.execute("googleProfileCreate",[
            account.id,Array.from(identity.name?.trim() ?? '').slice(0,60).join('') || 'Atleta',
          ])
        } else {
          const existing = await db.execute("googleAccountRead",[identity.subject])
          account = existing.rows[0]
          if (!account) return {collision:true}
        }
      }
      if (currentAccountStatus(account.access_status,account.suspended_until) !== 'active') return {}
      const {rows:[profile]} = await db.execute("googleProfileRead",[account.id])
      if (!profile) return {}
      if (flow.previous_session_hash) await db.execute("sessionDelete",[flow.previous_session_hash])
      return {token:await issueSession(db,account.id),onboarded:profile.onboarded}
    })
    if (result.collision) return res.redirect(303,'/login?google=account')
    if (!result.token) return failed()
    req.recordSecurity('google_sign_in')
    setSessionCookie(res,result.token)
    res.redirect(303,result.onboarded?'/account':'/onboarding')
  }))
}
