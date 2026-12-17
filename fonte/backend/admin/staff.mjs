import { randomUUID, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { digestToken, newToken } from '../identity.mjs'
import { conflict } from './security.mjs'

export const staffEmail = z.string().trim().email().max(254).toLowerCase()
export const staffName = z.string().trim().min(2).max(70)
export const staffPassword = z.string().min(12).max(128)

export function staffGateway(expected) {
  const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/).safeParse(expected)
  if (!token.success) throw new Error('Defina ADMIN_GATEWAY_TOKEN com 32 bytes aleatórios codificados em base64url.')
  const digest = Buffer.from(digestToken(token.data), 'hex')
  return (req, res, next) => {
    const received = req.get('X-SportLife-Gateway')
    if (received && timingSafeEqual(Buffer.from(digestToken(received), 'hex'), digest)) return next()
    const requestId = randomUUID()
    res.set({'Cache-Control':'no-store','X-Request-Id':requestId}).status(403).json({
      error:{code:'PRIVATE_GATEWAY_REQUIRED',message:'Acesse o SportLife Admin pelo endereço interno autorizado.',request_id:requestId},
    })
  }
}

export async function issueStaffInvite(db, {email, name, role, author = null, previousId = null}) {
  await db.execute("inviteLock", ['staff-invite', email])
  if (previousId) await db.execute("inviteLock", ['staff-migration', previousId])
  await db.execute("closePriorInvites", [email, previousId])

  if (previousId) {
    const previous = await db.execute("principalMigrationRead", [previousId, role])
    if (!previous.rowCount) throw conflict()
  }

  const existing = await db.execute("staffByEmail", [email])
  if (existing.rowCount) throw conflict()

  const token = newToken()
  const {rows:[invite]} = await db.execute("inviteCreate",
  [email, name, role, author, previousId, digestToken(token)])
  return {...invite, token}
}
