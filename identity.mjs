import { createHash, randomBytes, scrypt as deriveKey, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(deriveKey)
const currentVersion = 'scrypt-v2'
const currentCost = {N: 2 ** 17, r: 8, p: 1, maxmem: 160 * 1024 * 1024}
const legacyCost = {N: 2 ** 14, r: 8, p: 1, maxmem: 32 * 1024 * 1024}
const dummySalt = '00'.repeat(16)
const dummyHash = '00'.repeat(64)
let activeDerivations = 0

export class AuthenticationBusy extends Error {}

async function derive(password, salt, cost) {
  if (activeDerivations >= 2) throw new AuthenticationBusy('Capacidade de autenticação temporariamente atingida.')
  activeDerivations++
  try { return await scrypt(password, salt, 64, cost) }
  finally { activeDerivations-- }
}

export const digestToken = value => createHash('sha256').update(value).digest('hex')
export const newToken = () => randomBytes(32).toString('base64url')

export async function passwordDigest(password) {
  const salt = randomBytes(16).toString('hex')
  const hash = await derive(password, salt, currentCost)
  return `${currentVersion}:${salt}:${hash.toString('hex')}`
}

export const legacyPasswordDigest = value => typeof value === 'string' && /^[a-f0-9]{32}:[a-f0-9]{128}$/.test(value)

export async function verifyPassword(password, passwordHash) {
  const current = /^scrypt-v2:([a-f0-9]{32}):([a-f0-9]{128})$/.exec(passwordHash ?? '')
  const legacy = legacyPasswordDigest(passwordHash)
  const [salt, expected] = current ? current.slice(1) : legacy ? passwordHash.split(':') : [dummySalt, dummyHash]
  const actual = await derive(password, salt, legacy ? legacyCost : currentCost)
  const matches = timingSafeEqual(actual, Buffer.from(expected, 'hex'))
  // Reject failed legacy logins after also paying the current cost.
  if (legacy && !matches) await derive(password, dummySalt, currentCost)
  return matches && Boolean(current || legacy)
}

export function currentAccountStatus(status, until, now = new Date()) {
  return status === 'suspended' && until <= now ? 'active' : status
}
