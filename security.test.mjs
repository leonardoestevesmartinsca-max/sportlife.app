import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'
import { athleteCsp, cspMeta, embeddedPanelOrigins, portableCsp, trustedProxyAddresses, validateDeployment } from '../backend/http-security.mjs'
import { openFirestore } from '../backend/firestore/documents.mjs'

describe('configuração de segurança', () => {
  it('restringe a confiança do proxy a endereços e redes explícitos', () => {
    expect(trustedProxyAddresses(undefined)).toBe(false)
    expect(trustedProxyAddresses('192.0.2.3, 2001:db8::/64')).toEqual(['192.0.2.3','2001:db8::/64'])
    for (const value of ['true','1','loopback','192.0.2.3/33','0.0.0.0/0','::/0','192.0.2.3,']) {
      expect(() => trustedProxyAddresses(value)).toThrow('proxies confiáveis')
    }
  })

  it('exige origem, cookies seguros e TLS verificado para banco remoto em produção', () => {
    expect(() => validateDeployment({secure:true,host:'127.0.0.1',production:true})).toThrow()
    expect(() => validateDeployment({origin:'https://example.invalid',secure:false,host:'127.0.0.1',production:true})).toThrow()
    expect(() => validateDeployment({origin:'https://example.invalid/conta',secure:true,host:'127.0.0.1',production:true})).toThrow()
    expect(() => validateDeployment({origin:'https://example.invalid',secure:true,host:'127.0.0.1',production:true})).not.toThrow()
    expect(() => openFirestore(undefined,{production:true})).toThrow(/FIREBASE_PROJECT_ID/)
    try {
      vi.stubEnv('FIRESTORE_EMULATOR_HOST','127.0.0.1:8180')
      expect(() => openFirestore('demo-security',{production:true})).toThrow(/TLS verificado/)
      vi.stubEnv('FIRESTORE_EMULATOR_HOST',undefined)
      vi.stubEnv('NODE_TLS_REJECT_UNAUTHORIZED','0')
      expect(() => openFirestore('demo-security',{production:true})).toThrow(/TLS verificado/)
    } finally { vi.unstubAllEnvs() }
  })

  it('mantém o CSP portátil limitado ao hash do script gerado', () => {
    expect(athleteCsp).toContain("script-src 'self'")
    expect(cspMeta(athleteCsp)).not.toContain('frame-ancestors')
    const first=portableCsp('console.info("fixture")')
    expect(first).toMatch(/script-src 'self' 'sha256-[A-Za-z0-9+/=]+'/)
    expect(first).not.toBe(portableCsp('console.info("another fixture")'))
  })

  it('aceita apenas origens explícitas e isoladas para o painel integrado', () => {
    const options = {enabled:true,production:true,appOrigin:'https://app.test.invalid',adminOrigin:'https://admin.test.invalid'}
    expect(embeddedPanelOrigins(options)).toEqual({appOrigin:options.appOrigin,adminOrigin:options.adminOrigin})
    expect(embeddedPanelOrigins({enabled:false})).toBeUndefined()
    expect(() => embeddedPanelOrigins({...options,adminOrigin:options.appOrigin})).toThrow()
    expect(() => embeddedPanelOrigins({...options,adminOrigin:options.appOrigin+':8789'})).toThrow()
    expect(() => embeddedPanelOrigins({...options,adminOrigin:'https://*.test.invalid'})).toThrow()
    expect(() => embeddedPanelOrigins({...options,adminOrigin:'http://localhost:8789'})).toThrow()
  })
})

describe('cache da PWA', () => {
  function worker(overrides = {}) {
    const listeners = new Map()
    const stored = new Map()
    const cache = {put:async (path,response)=>stored.set(path,response),match:async path=>stored.get(path)}
    const asset='/assets/app-aegis.js'
    runInNewContext(readFileSync('public/sw.js','utf8'),{
      URL, Response, Promise,
      self:{location:{origin:'https://example.invalid'},addEventListener:(name,callback)=>listeners.set(name,callback),skipWaiting:async()=>{}},
      caches:{open:async()=>cache},
      fetch:async (path, options)=>{
        if (typeof path !== 'string') return overrides.navigate(path, options)
        if (path==='/') return overrides.shell ?? new Response(`<div id="root"></div><script src="${asset}"></script>`,{headers:{'Content-Type':'text/html'}})
        if (path==='/precache.json') return new Response(JSON.stringify(overrides.manifest ?? [asset]))
        return new Response('fixture')
      },
    })
    return {listeners, stored, asset}
  }

  it('restringe a instalação a artefatos declarados e respeita no-store', async () => {
    const valid = worker()
    let pending
    valid.listeners.get('install')({waitUntil:value=>{pending=value}})
    await pending
    expect([...valid.stored.keys()].sort()).toEqual(['/',valid.asset])
    const privateShell=worker({shell:new Response('Private',{headers:{'Cache-Control':'no-store','Content-Type':'text/html'}})})
    privateShell.listeners.get('install')({waitUntil:value=>{pending=value}})
    await expect(pending).rejects.toThrow('App shell unavailable')
    expect(privateShell.stored.size).toBe(0)
  })

  it('não intercepta navegação para APIs nem origens externas', () => {
    const {listeners}=worker()
    let handled=false
    for (const url of ['https://example.invalid/API/profile','https://example.invalid/%61pi/profile','https://example.invalid/api/staff-panel/view','https://example.invalid/admin/v1/audit','https://external.example.invalid/']) {
      listeners.get('fetch')({request:{url,method:'GET',mode:'navigate'},respondWith:()=>{handled=true}})
    }
    expect(handled).toBe(false)
  })

  it('abre a versão offline ativa sem reaproveitar uma página antiga do cache HTTP', async () => {
    const {listeners, stored} = worker({
      navigate: (_request, options) => {
        if (options?.cache === 'no-store') throw new TypeError('Rede indisponível')
        return new Response('Versão antiga no cache HTTP')
      },
    })
    stored.set('/', new Response('Versão atual no cache da PWA'))
    let response
    listeners.get('fetch')({
      request:{url:'https://example.invalid/history/',method:'GET',mode:'navigate'},
      respondWith: pending => { response = pending },
    })
    expect(await (await response).text()).toBe('Versão atual no cache da PWA')
  })
})
