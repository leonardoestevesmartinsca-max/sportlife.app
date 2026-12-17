import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import * as OTPAuth from 'otpauth'
import { digestToken, newToken } from '../identity.mjs'
import { transaction } from '../db.mjs'

export class AdminError extends Error {
  constructor(status,code,message) { super(message); this.status=status; this.code=code }
}
export const denied = () => new AdminError(403,'ACCESS_DENIED','A operação exige uma permissão que seu perfil não possui.')
export const unauthenticated = () => new AdminError(401,'SESSION_INVALID','Entre com uma sessão administrativa válida.')
export const missing = () => new AdminError(404,'NOT_FOUND','Registro indisponível.')
export const conflict = () => new AdminError(409,'VERSION_CONFLICT','O registro mudou. Atualize a página e confira a versão atual.')
export const nowSeconds = () => Math.floor(Date.now() / 1000)
const roles = {
  super_admin: ['*'],
  admin: ['users:account:read','users:account:suspend','users:account:block','users:account:reactivate','users:session:revoke','activities:activity:read','billing:plan:read','billing:plan:update','billing:benefit:grant','moderation:post:read','moderation:post:decide','platform:flag:read','platform:flag:update','platform:setting:read','platform:setting:update','security:audit:read'],
  operations: ['users:account:read','users:account:suspend','users:account:block','users:account:reactivate','activities:activity:read','billing:plan:read','billing:benefit:grant','moderation:post:read','moderation:post:decide','platform:flag:read'],
  moderator: ['users:account:read','users:account:suspend','activities:activity:read','moderation:post:read','moderation:post:decide'],
  support: ['users:account:read','activities:activity:read','billing:plan:read'],
  analyst: ['billing:plan:read','platform:flag:read'],
  finance: ['users:account:read','billing:plan:read','billing:benefit:grant'],
  marketing: ['billing:plan:read'],
}
export const roleNames = Object.keys(roles)
export function allows(role, permission) {
  if (!Object.hasOwn(roles,role) || !permission) return false
  return permission === 'identity:self:read' || permission === 'dashboard:overview:read' ||
    roles[role].includes('*') || roles[role].includes(permission)
}
export function serializedPermissions(role) {
  return ['identity:self:read','dashboard:overview:read',...(Object.hasOwn(roles,role)?roles[role]:[])]
}
export function totpKey(value) {
  const key = Buffer.from(value ?? '', 'base64')
  if (key.length !== 32) throw new Error('Configure ADMIN_TOTP_KEY com uma chave de 32 bytes em base64.')
  return key
}
export function encryptSeed(seed,key) {
  const iv=randomBytes(12)
  const cipher=createCipheriv('aes-256-gcm',key,iv)
  const encrypted=Buffer.concat([cipher.update(seed,'utf8'),cipher.final()])
  return [iv,cipher.getAuthTag(),encrypted].map(x=>x.toString('base64url')).join('.')
}
function decryptSeed(secret,key) {
  const [iv,tag,ciphertext]=secret.split('.').map(x=>Buffer.from(x,'base64url'))
  const cipher=createDecipheriv('aes-256-gcm',key,iv)
  cipher.setAuthTag(tag)
  return Buffer.concat([cipher.update(ciphertext),cipher.final()]).toString()
}
export const newSeed = () => new OTPAuth.Secret({size:20}).base32

export const adminTx = (database, operation) => transaction(database, 'admin', operation)

export async function consumeOtp(db,principal,code,key,seconds=nowSeconds()) {
  const verifier=new OTPAuth.TOTP({secret:decryptSeed(principal.totp_secret,key),period:30,digits:6,algorithm:'SHA1'})
  const delta=verifier.validate({token:code,window:1,timestamp:seconds*1000})
  if (delta===null) return false
  const counter=Math.floor(seconds/30)+delta
  const r=await db.execute("otpConsume",[principal.id,counter])
  return r.rowCount===1
}
export async function appendAudit(db,req,{action,target=null,before=null,after=null,reason=null,result='success'}) {
  const actor=req.admin
  const {rows}=await db.execute("auditAppend",
    [actor?.id??null,actor?.role??null,action,target,before,after,reason,result,req.adminRequestId])
  return rows[0].id
}
export async function createAdminSession(db,principalId) {
  const access=newToken(), refresh=newToken()
  const {rows}=await db.execute("adminSessionCreate",[principalId,digestToken(access)])
  await db.execute("refreshCreate",[digestToken(refresh),rows[0].id])
  return {access,refresh}
}
