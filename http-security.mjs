import { createHash, randomUUID } from 'node:crypto'
import { isIP } from 'node:net'

const maps = [
  'https://api.mapbox.com',
  'https://tiles.maps.eox.at',
  'https://tile.openstreetmap.org',
].join(' ')

export const athleteCsp = [
  "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
  "font-src 'self'", `img-src 'self' data: blob: https://images.unsplash.com ${maps}`,
  `connect-src 'self' ${maps}`, "worker-src 'self' blob:", "manifest-src 'self'",
  "base-uri 'none'", "object-src 'none'", "frame-ancestors 'none'", "form-action 'self'",
].join('; ')
export function portableCsp(script) {
  const hash = createHash('sha256').update(script).digest('base64')
  return athleteCsp.replace("script-src 'self'",`script-src 'self' 'sha256-${hash}'`)
    .replace("font-src 'self'","font-src 'self' data:")
    .replace("worker-src 'self' blob:","worker-src 'self' blob: data:")
}

export function cspMeta(policy) {
  const supported = policy.split('; ').filter(rule => !rule.startsWith('frame-ancestors ')).join('; ')
  return `<meta http-equiv="Content-Security-Policy" content="${supported}" />`
}

export function securityHeaders({csp, secure, geolocation = false}) {
  return (_req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': geolocation ? 'strict-origin-when-cross-origin' : 'no-referrer',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': csp,
      'Permissions-Policy': `camera=(), microphone=(), geolocation=${geolocation ? '(self)' : '()'}, payment=()`,
      ...(secure ? {'Strict-Transport-Security': 'max-age=31536000'} : {}),
    })
    next()
  }
}

export function embeddedPanelOrigins({enabled, appOrigin, adminOrigin, production}) {
  if (!enabled) return undefined
  if (!appOrigin || !adminOrigin || appOrigin === adminOrigin) {
    throw new Error('O painel integrado exige APP_ORIGIN e ADMIN_ORIGIN distintos.')
  }
  for (const origin of [appOrigin,adminOrigin]) {
    validateDeployment({origin,secure:true,host:'127.0.0.1',production})
    if (new URL(origin).hostname.includes('*')) throw new Error('Informe origens exatas, sem curingas.')
  }
  const app = new URL(appOrigin)
  const admin = new URL(adminOrigin)
  if (app.protocol !== admin.protocol) {
    throw new Error('Configure as duas origens com o mesmo protocolo.')
  }
  if (production && app.hostname === admin.hostname) {
    throw new Error('Use hosts distintos para os cookies do app e do painel.')
  }
  return {appOrigin,adminOrigin}
}

export function privateResponses(component, idField, log = event => console.info(JSON.stringify(event))) {
  return (req, res, next) => {
    const id = randomUUID()
    req[idField] = id
    req.recordSecurity = (event, status) => log({component, event, request_id: id, ...(status === undefined ? {} : {status})})
    res.set({'Cache-Control': 'no-store', 'X-Request-Id': id})
    res.on('finish', () => {
      const event = ({401: 'authentication_denied', 403: 'access_denied', 429: 'rate_limit'})[res.statusCode]
        ?? (res.statusCode >= 500 ? 'service_error' : undefined)
      if (event) req.recordSecurity(event, res.statusCode)
    })
    next()
  }
}

export function checkOrigin(req, origin) {
  const actual = req.get('Origin')
  const site = req.get('Sec-Fetch-Site')
  if (site === 'cross-site' || site === 'same-site') return false
  if (actual) return actual === (origin ?? `${req.protocol}://${req.get('Host')}`)
  return !site || site === 'same-origin'
}

export function trustedProxyAddresses(value) {
  if (!value?.trim()) return false
  const addresses = value.split(',').map(entry=>entry.trim())
  for (const entry of addresses) {
    const [address,prefix,...extra] = entry.split('/')
    const family = isIP(address)
    const bits = family === 4 ? 32 : 128
    if (!family || address.includes('%') || extra.length ||
        (prefix !== undefined && (!/^\d{1,3}$/.test(prefix) || Number(prefix)<1 || Number(prefix)>bits))) {
      throw new Error('Informe endereços IP ou redes CIDR explícitos para os proxies confiáveis.')
    }
  }
  return addresses
}

export function validateDeployment({origin, secure, host, production}) {
  const loopback = ['127.0.0.1', '::1', 'localhost']
  if (!secure && (production || !loopback.includes(host))) throw new Error('Cookies inseguros exigem desenvolvimento em loopback.')
  if (!origin && !production) return
  let url
  try { url = new URL(origin) } catch { throw new Error('Configure uma origem HTTP válida para o serviço.') }
  if (url.origin !== origin || !['https:', 'http:'].includes(url.protocol) ||
      (production && url.protocol !== 'https:') || (url.protocol === 'http:' && !loopback.includes(url.hostname))) {
    throw new Error('Configure a origem exata. HTTPS é obrigatório em produção.')
  }
}

export const httpLimits = {requestTimeout:30_000, headersTimeout:10_000, keepAliveTimeout:5000, maxHeaderSize:16_384}
