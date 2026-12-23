import type { community } from './cloud-social'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { normalizeCheckin } from './wellness.mjs'
import { isProfileWeight } from './domain.mjs'
import { day, initialState, uid, type Saved, type State, type Workout } from './model'

const storageKey = 'sportlife-demo-v2'

function load(): State {
  try {
    const cached = localStorage.getItem(storageKey)
    const defaults=initialState()
    if(!cached)return defaults
    const prior=JSON.parse(cached)
    const {workoutWeightKg, ...settings} = prior.settings ?? {}
    const weight = settings.profileWeightKg === undefined ? workoutWeightKg : settings.profileWeightKg
    return {...defaults,...prior,settings:{...defaults.settings,...settings,profileWeightKg:isProfileWeight(weight)?weight:null},
      checkins:Array.isArray(prior.checkins)?prior.checkins.map(normalizeCheckin).filter(Boolean):[]}
  } catch {
    return initialState()
  }
}

type Store = {
  community?: ReturnType<typeof community>
  cloudUid?: string
  accountEmail?:string
  signOut?:()=>Promise<void>
  state: State
  change: (change: (state: State) => State) => void
  confirmChange: (change: (state: State) => State) => Promise<void>
  message: (message: string) => void
  today: string
  addWater: (ml: number) => void
  undoWater: () => void
  toggleSaved: (item: Saved) => void
  saveWorkout: (workout: Workout) => Promise<void>
}
const Context = createContext<Store | null>(null)

type CloudStore = {email?:string;signOut?:()=>Promise<void>;community?:ReturnType<typeof community>;uid:string; state:State; save:(before:State,after:State,workoutId?:string,confirm?:boolean)=>void|Promise<void>}
export function SportProvider({children,cloud}: {children: ReactNode;cloud?:CloudStore}) {
  const [local, setLocal] = useState(() => cloud?.state ?? load())
  const state = cloud?.state ?? local
  function setState(update:(current:State)=>State) {
    if (cloud) cloud.save(state,update(state))
    else setLocal(update)
  }
  async function confirmChange(update:(current:State)=>State) {
    if(cloud)await cloud.save(state,update(state),undefined,true)
    else setLocal(update)
  }
  const [notice, message] = useState('')
  const [today, setToday] = useState(() => day(0, state.settings.zone))
  const [offline, setOffline] = useState(!navigator.onLine)
  useEffect(() => {
    if (cloud) return
    try { localStorage.setItem(storageKey, JSON.stringify(state)) }
    catch { message('O armazenamento local está indisponível. Mantenha esta aba aberta.') }
  }, [state])
  useEffect(()=>{
    if (cloud) return
    const synchronize=(event:StorageEvent)=>{
      if(event.storageArea===localStorage&&event.key===storageKey)setLocal(load())
    }
    window.addEventListener('storage',synchronize)
    return ()=>window.removeEventListener('storage',synchronize)
  },[])
  useEffect(() => {
    const update = () => setToday(day(0, state.settings.zone))
    update()
    const timer = window.setInterval(update, 30000)
    document.addEventListener('visibilitychange', update)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', update) }
  }, [state.settings.zone])
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update) }
  }, [])
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => message(''), 3000)
    return () => window.clearTimeout(timer)
  }, [notice])

  function addWater(ml: number) {
    if (!Number.isInteger(ml) || ml <= 0 || ml > 100000) return
    const entry = {id: uid(), day: today, ml}
    setState(value => ({...value, water: [...value.water, entry]}))
    message('Hidratação registrada.')
  }
  function undoWater() {
    const id = state.water.filter(log => log.day === today && !log.reversed).at(-1)?.id
    if (!id) return
    setState(value => ({...value, water: value.water.map(log => log.id === id ? {...log, reversed: true} : log)}))
    message('Último registro desfeito.')
  }
  function toggleSaved(item: Saved) {
    const exists = (value: Saved) => value.id === item.id && value.type === item.type
    setState(value => ({...value, saved: value.saved.some(exists) ? value.saved.filter(i => !exists(i)) : [...value.saved, item]}))
  }

  async function saveWorkout(workout: Workout) {
    const value = cloud?.state ?? load()
    const next = {...value, workouts: [workout, ...value.workouts.filter(item => item.id !== workout.id)]}
    if (cloud) await cloud.save(value,next,workout.id)
    else {
      localStorage.setItem(storageKey, JSON.stringify(next))
      setLocal(next)
    }
  }

  return <Context.Provider value={{community:cloud?.community,cloudUid:cloud?.uid,accountEmail:cloud?.email,signOut:cloud?.signOut,state, change: setState, confirmChange, message, today, addWater, undoWater, toggleSaved, saveWorkout}}>
    {offline && !cloud && <div className="offline" role="status">Sem conexão. A demonstração usa os registros deste navegador.</div>}
    {children}
    {notice && <div className="toast" role="status">{notice}</div>}
  </Context.Provider>
}

export function useCloudProfile() {
  const store = useContext(Context)
  return store?.cloudUid ? store : null
}

export function useSport() {
  const store = useContext(Context)
  if (!store) throw new Error('SportProvider ausente')
  return store
}

export function waterTotal(state: State, today: string) {
  return state.water.filter(i => i.day === today && !i.reversed).reduce((sum, i) => sum + i.ml, 0)
}
