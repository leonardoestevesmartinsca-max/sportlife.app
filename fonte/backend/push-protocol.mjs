import { ECDH } from 'node:crypto'

export function isPushEndpoint(value) {
  if (typeof value !== 'string' || value.length > 2048) return false
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.port || url.username || url.password || url.hash ||
        url.pathname === '/' || url.href !== value) return false

    // Only browser push services are allowed as outbound destinations.
    const host = url.hostname
    return host === 'fcm.googleapis.com' ||
      host === 'push.services.mozilla.com' || host.endsWith('.push.services.mozilla.com') ||
      host === 'web.push.apple.com' || host.endsWith('.web.push.apple.com') ||
      host === 'notify.windows.com' || host.endsWith('.notify.windows.com')
  } catch {
    return false
  }
}

export function isPushPublicKey(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{87}$/.test(value)) return false
  const bytes = Buffer.from(value, 'base64url')
  if (value !== bytes.toString('base64url') || bytes[0] !== 4) return false
  try {
    return ECDH.convertKey(bytes, 'prime256v1', undefined, 'base64url', 'uncompressed') === value
  } catch {
    return false
  }
}

export function pushRuntimeKey(env = process.env) {
  const key = env.PUSH_VAPID_PUBLIC_KEY?.trim()
  if (key && !isPushPublicKey(key)) throw new Error('Configure uma chave pública VAPID válida.')
  return key || null
}
