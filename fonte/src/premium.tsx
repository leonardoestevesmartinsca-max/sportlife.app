import { LockKeyhole } from 'lucide-react'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { accountRequest, AccountRequestError } from './account-client'
import type { Sport } from './model'
import { SkeletonLoad, SkeletonRows } from './skeleton'
import { Heading } from './ui'

export type TrainingPlan = {
  id: string
  title: string
  sport: Sport
  level: string
  description: string
  sessions: [number, string, number][]
}
export type Recipe = {
  id: string
  title: string
  category: string
  duration: string
  icon: string
  image?:string
  thumbnail?:string
  portions: number
  items: [string, number][]
  steps: string[]
}
export type NutritionCatalog = {
  recipes: Recipe[]
  foods: Record<string,{label:string;kcal?:number;protein?:number;carbs?:number;fat?:number}>
}
export type TrainingCatalog = {plans:TrainingPlan[]}

type Access = 'loading' | 'guest' | 'free' | 'premium' | 'unavailable'
const AccessContext = createContext<Access>('guest')

// Temporary release policy for the verified Firebase session on GitHub Pages.
export const pagesOpenTesting = import.meta.env.MODE==='github-pages'


export function PremiumAccessProvider({children,openTesting=false}:{children:ReactNode;openTesting?:boolean}) {
  const {pathname}=useLocation()
  const [access,setAccess]=useState<Access>(location.protocol==='file:'?'unavailable':'loading')

  useEffect(()=>{

    if (openTesting || location.protocol==='file:') return
    let request:AbortController|undefined
    function check() {
      request?.abort()
      const controller=new AbortController()
      request=controller
      const result=import.meta.env.MODE==='github-pages'
        ? import('./firebase-premium').then(async api=>({premium:await api.access()}))
        : accountRequest<{premium:boolean}>('premium/access','GET',undefined,controller.signal)
      result
        .then(value=>{
          if (!controller.signal.aborted) setAccess(value.premium===true?'premium':value.premium===false?'free':'unavailable')
        })
        .catch(error=>{
          if (!controller.signal.aborted) setAccess(error instanceof AccountRequestError && error.status===401?'guest':'unavailable')
        })
    }
    check()
    window.addEventListener('focus',check)
    window.addEventListener('online',check)
    const interval=window.setInterval(()=>{if(document.visibilityState==='visible')check()},30000)
    return ()=>{
      request?.abort()
      window.removeEventListener('focus',check)
      window.removeEventListener('online',check)
      window.clearInterval(interval)
    }
  },[pathname,openTesting])

  return <AccessContext.Provider value={openTesting?'premium':access}>{children}</AccessContext.Provider>
}

export const usePremiumAccess = () => useContext(AccessContext)

export function PremiumNotice({title,access}:{title:string;access:Access}) {
  if (access==='loading') return <SkeletonLoad label="Verificando acesso ao Premium…"><SkeletonRows count={2}/></SkeletonLoad>
  const unavailable=access==='unavailable'
  return <section className="panel roomy stack" aria-label={title}>
    <div className="caption-icon"><span className="icon-tile rose"><LockKeyhole size={20}/></span>
      <div><h2>{title}</h2><p>{unavailable?'Não foi possível confirmar o acesso ao plano.':'Disponível no SportLife Premium.'}</p></div>
    </div>
    <div className="actions">
      <Link className="button secondary" to="/subscription">Ver planos</Link>
      {access==='guest' && <Link className="button primary" to="/login">Entrar na conta</Link>}
    </div>
  </section>
}

type Catalog = {
  training: TrainingCatalog
  nutrition: NutritionCatalog
}
type CatalogState<T> =
  | {kind:'loading'}
  | {kind:'ready';data:T}
  | {kind:'error';access:Access}

export function usePremiumCatalog<K extends keyof Catalog>(kind:K,enabled:boolean) {
  const [state,setState]=useState<CatalogState<Catalog[K]>>({kind:'loading'})
  useEffect(()=>{
    if (!enabled) {
      setState({kind:'loading'})
      return
    }
    const controller=new AbortController()
    const result=pagesOpenTesting
      ? import('./testing-catalog').then(api=>api.catalog[kind])
      : import.meta.env.MODE==='github-pages'
        ? import('./firebase-premium').then(api=>api.catalog(kind))
        : accountRequest<Catalog[K]>('premium/'+kind,'GET',undefined,controller.signal)
    result.then(data=>{
      if (!controller.signal.aborted) setState({kind:'ready',data})
    }).catch(error=>{
      if (controller.signal.aborted) return
      const status=error instanceof AccountRequestError?error.status:0
      setState({kind:'error',access:status===401?'guest':status===403?'free':'unavailable'})
    })
    return ()=>controller.abort()
  },[kind,enabled])
  return state
}

export function PremiumPage<K extends keyof Catalog>({kind,title,children}:{
  kind:K;title:string;children:(data:Catalog[K])=>ReactNode
}) {
  const access=usePremiumAccess()
  const catalog=usePremiumCatalog(kind,access==='premium')
  if (access==='premium' && catalog.kind==='ready') return children(catalog.data)
  const notice=access!=='premium'?access:catalog.kind==='error'?catalog.access:'loading'
  return <><Heading title={title}/><PremiumNotice title="Recurso Premium" access={notice}/></>
}
