import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import type { ScheduleItem } from './model'
import { isPersonalSession } from './schedule-calendar.mjs'
import { useSport } from './store'

export type ScheduleSnapshot = {
  items: ScheduleItem[]
  today: string
  timezone: string
  push: {publicKey: string | null; available: boolean}
}
type State = {mode:'loading'} | {mode:'device'; signIn:boolean} | {mode:'account'; snapshot:ScheduleSnapshot} | {mode:'error'; message:string}
type Edit = Partial<Omit<ScheduleItem,'id'|'timezone'>>
const syncKey = 'sportlife-schedule-sync'
const sourceKey = 'sportlife-schedule-source'

export class ScheduleError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string, readonly hasApi = true) {
    super(message)
  }
}

export async function scheduleRequest<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  if (import.meta.env.MODE === 'github-pages') throw new ScheduleError('A agenda está disponível neste aparelho.',503,undefined,false)
  const response = await fetch('/api/'+path, {
    method, credentials:'same-origin', redirect:'error', signal,
    headers:body === undefined ? {} : {'Content-Type':'application/json'},
    body:body === undefined ? undefined : JSON.stringify(body),
  })
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new ScheduleError('O servidor da agenda não está disponível.',response.status,undefined,false)
  }
  const value = await response.json()
  if (!response.ok) throw new ScheduleError(value.message ?? 'Não foi possível atualizar a agenda.',response.status,value.code)
  return value
}

function editableFields(item: ScheduleItem) {
  const {id,title,sport,day,time,minutes,done,planId,workoutId} = item
  return {id,title,sport,day,time,minutes,done:done??false,planId:planId??null,workoutId:workoutId??null}
}

type ScheduleStore = {
  state: State
  items: ScheduleItem[]
  localItems: ScheduleItem[]
  today: string
  timezone: string
  refresh: () => Promise<void>
  createItems: (items: ScheduleItem[]) => Promise<number>
  updateItem: (id: string, patch: Edit) => Promise<void>
  removeItem: (id: string) => Promise<void>
}
const Context = createContext<ScheduleStore | null>(null)
const buildMode:State = {mode:'device',signIn:false}

export function ScheduleProvider({children}: {children:ReactNode}) {
  const {state:local,change,today} = useSport()
  const {pathname} = useLocation()
  const [state,setState] = useState<State>(() => (location.protocol==='file:' || import.meta.env.MODE==='github-pages') ? buildMode : {mode:'loading'})
  const reading = useRef<AbortController | null>(null)
  const refresh = useCallback(async () => {
    if ((location.protocol==='file:' || import.meta.env.MODE==='github-pages')) return
    reading.current?.abort()
    const controller = new AbortController()
    reading.current = controller
    try {
      const snapshot = await scheduleRequest<ScheduleSnapshot>('schedule','GET',undefined,controller.signal)
      if (controller.signal.aborted) return
      if (!Array.isArray(snapshot?.items) || typeof snapshot.timezone!=='string' || !snapshot.push) {
        throw new ScheduleError('Resposta inválida do servidor da agenda.',502)
      }
      try {localStorage.setItem(sourceKey,'account')} catch {}
      setState({mode:'account',snapshot})
    } catch (issue) {
      if (controller.signal.aborted) return
      if (issue instanceof ScheduleError && (issue.status===401 || issue.status===404 || (!issue.hasApi && issue.status===200))) {
        try {localStorage.removeItem(sourceKey)} catch {}
        setState(issue.status===401 && issue.hasApi ? {mode:'device',signIn:true} : buildMode)
      } else {
        let lastSource = null
        try {lastSource = localStorage.getItem(sourceKey)} catch {}
        setState(!navigator.onLine && lastSource!=='account' ? buildMode : {
          mode:'error', message:issue instanceof ScheduleError ? issue.message : 'Não foi possível carregar a agenda. Confira a conexão e tente novamente.',
        })
      }
    } finally {
      if (reading.current===controller) reading.current=null
    }
  },[])

  useEffect(() => {
    void refresh()
  },[pathname,refresh])

  useEffect(() => {
    const synchronize = () => {if (document.visibilityState!=='hidden') void refresh()}
    const changed = (event:StorageEvent) => {if (event.key===syncKey) synchronize()}
    window.addEventListener('focus',synchronize)
    window.addEventListener('online',synchronize)
    window.addEventListener('storage',changed)
    document.addEventListener('visibilitychange',synchronize)
    return () => {
      reading.current?.abort()
      window.removeEventListener('focus',synchronize)
      window.removeEventListener('online',synchronize)
      window.removeEventListener('storage',changed)
      document.removeEventListener('visibilitychange',synchronize)
    }
  },[refresh])

  const remote = state.mode==='account' ? state.snapshot : undefined
  const syncAccount = state.mode==='account'
  useEffect(() => {
    if (!syncAccount) return
    const timer=window.setInterval(() => {if (document.visibilityState==='visible' && !reading.current) void refresh()},30000)
    return () => window.clearInterval(timer)
  },[syncAccount,refresh])

  const localItems = local.schedule.filter(isPersonalSession)
  const items = remote?.items ?? (state.mode==='device' ? localItems : [])
  const updateItems = (apply: (items:ScheduleItem[])=>ScheduleItem[]) => {
    // A fetch started before the write may still carry the old snapshot.
    reading.current?.abort()
    setState(previous => previous.mode==='account'
      ? {...previous,snapshot:{...previous.snapshot,items:apply(previous.snapshot.items)}} : previous)
    try {localStorage.setItem(syncKey,crypto.randomUUID())} catch {}
  }
  function requireReady() {
    if (state.mode!=='account' && state.mode!=='device') throw new Error('Aguarde a agenda carregar.')
  }

  async function createItems(next: ScheduleItem[]) {
    requireReady()
    if (state.mode==='account') {
      const {items:added} = await scheduleRequest<{items:ScheduleItem[]}>('schedule/items','POST',{items:next.map(editableFields)})
      updateItems(current => [...current.filter(item=>!added.some(value=>value.id===item.id)),...added])
      return added.length
    }
    const added = next.filter(value=>!items.some(item=>item.id===value.id))
    change(current=>({...current,schedule:[...current.schedule,...added.filter(value=>!current.schedule.some(item=>item.id===value.id))]}))
    return added.length
  }
  async function updateItem(id:string,patch:Edit) {
    requireReady()
    if (state.mode==='account') {
      const item = await scheduleRequest<ScheduleItem>('schedule/items/'+encodeURIComponent(id),'PATCH',patch)
      updateItems(current=>current.map(value=>value.id===id?item:value))
    } else change(current=>({...current,schedule:current.schedule.map(item=>item.id===id?{...item,...patch}:item)}))
  }
  async function removeItem(id:string) {
    requireReady()
    if (state.mode==='account') {
      await scheduleRequest('schedule/items/'+encodeURIComponent(id),'DELETE')
      updateItems(current=>current.filter(item=>item.id!==id))
    } else change(current=>({...current,schedule:current.schedule.filter(item=>item.id!==id)}))
  }

  return <Context.Provider value={{
    state,items,localItems,today:remote?.today ?? today,timezone:remote?.timezone ?? local.settings.zone,
    refresh,createItems,updateItem,removeItem,
  }}>{children}</Context.Provider>
}

export function useSchedule() {
  const store = useContext(Context)
  if (!store) throw new Error('Agenda indisponível.')
  return store
}
