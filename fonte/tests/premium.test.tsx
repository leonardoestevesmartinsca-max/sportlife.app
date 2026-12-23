// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { SubscriptionPage } from '../src/athlete'
import { PremiumAccessProvider, PremiumPage, pagesOpenTesting } from '../src/premium'

it.skipIf(pagesOpenTesting).each([false,true])('confirma o plano (%s) antes de solicitar o catálogo e exibe a oferta',async premium=>{
  const requests=vi.fn(async (path:string)=>{
    if(path==='/api/premium/access') return Response.json({premium})
    if(path==='/api/premium/training') return Response.json({plans:[{id:'plan1',title:'Treino exclusivo de teste'}]})
    return Response.json({message:'Rota indisponível'},{status:404})
  })
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true)
  vi.stubGlobal('fetch',requests)
  const host=document.createElement('div')
  document.body.append(host)
  const root=createRoot(host)
  try {
    await act(async()=>root.render(<MemoryRouter><PremiumAccessProvider>
      <PremiumPage kind="training" title="Planos de treino">{value=><h2>{value.plans[0].title}</h2>}</PremiumPage>
      <SubscriptionPage/>
    </PremiumAccessProvider></MemoryRouter>))
    expect(host.textContent).toMatch(/R\$\s*4,90/)
    expect(host.textContent).toMatch(/R\$\s*19,90/)
    if(premium){
      expect(host.textContent).toContain('Treino exclusivo de teste')
      expect(host.textContent).toContain('Premium ativo na sua conta.')
    }else{
      expect(host.textContent).toContain('Disponível no SportLife Premium.')
      expect(host.textContent).not.toContain('Treino exclusivo de teste')
      expect(requests.mock.calls.map(([path])=>path)).toEqual(['/api/premium/access'])
    }
  } finally {
    act(()=>root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})

it.runIf(pagesOpenTesting)('abre os catálogos de teste sem consultar assinatura ou cobrar',async ()=>{
  const requests=vi.fn()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true)
  vi.stubGlobal('fetch',requests)
  const host=document.createElement('div')
  document.body.append(host)
  const root=createRoot(host)
  try {
    await act(async()=>root.render(<MemoryRouter><PremiumAccessProvider openTesting>
      <PremiumPage kind="training" title="Planos de treino">{value=><h2>{value.plans[0].title}</h2>}</PremiumPage>
      <PremiumPage kind="nutrition" title="Nutrição">{value=><h2>{value.recipes[0].title}</h2>}</PremiumPage>
      <SubscriptionPage/>
    </PremiumAccessProvider></MemoryRouter>))
    await act(async()=>vi.dynamicImportSettled())
    await vi.waitFor(()=>{
      expect(host.textContent).toContain('Primeiros passos na corrida')
      expect(host.textContent).toContain('Salada de frango e tomate')
    })
    expect(host.textContent).toContain('Acesso gratuito durante os testes.')
    expect(host.textContent).not.toContain('Premium ativo na sua conta.')
    expect(requests).not.toHaveBeenCalled()
  } finally {
    act(()=>root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})
