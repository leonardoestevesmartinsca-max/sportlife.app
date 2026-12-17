import { Bike, Dumbbell, Footprints, Mountain, createLucideIcon, type LucideIcon } from 'lucide-react'
import type { Sport } from './model'

const Running = createLucideIcon('SportRunning', [
  ['circle', {cx:'17',cy:'4',r:'1.8',key:'head'}],
  ['path', {d:'M4 9h4l4-2 4 5h4M12 7l-3 6 5 2-2 6M9 13l-2 4H3',key:'body'}],
])
const Swimming = createLucideIcon('SportSwimming', [
  ['circle', {cx:'18',cy:'7',r:'2',key:'head'}],
  ['path', {d:'m7 12 5-4-4-3h-4M2 15q2.5-2 5 0t5 0t5 0t5 0M2 20q2.5-2 5 0t5 0t5 0t5 0',key:'water'}],
])
const Yoga = createLucideIcon('SportYoga', [
  ['circle', {cx:'12',cy:'5',r:'2',key:'head'}],
  ['path', {d:'M5 15h2l3-5h4l3 5h2M9 15l-4 3a1.5 1.5 0 0 0 1 3h12a1.5 1.5 0 0 0 1-3l-4-3',key:'pose'}],
])
const Pilates = createLucideIcon('SportPilates', [
  ['circle', {cx:'5',cy:'15',r:'1.8',key:'head'}],
  ['path', {d:'m8 17 6-6 3 2 2 5h3M2 20h20M13 12l-2-3',key:'bridge'}],
])
const Football = createLucideIcon('SportFootball', [
  ['circle', {cx:'12',cy:'12',r:'9',key:'ball'}],
  ['path', {d:'m12 8 3.8 2.8-1.5 4.5H9.7l-1.5-4.5L12 8Zm0 0V3m3.8 7.8 4.9-1.6m-6.4 6.1 2.9 4.1m-7.5-4.1-2.9 4.1m1.4-8.6L3.3 9.2',key:'seams'}],
])
const Tennis = createLucideIcon('SportTennis', [
  ['ellipse', {cx:'15.4',cy:'8.6',rx:'6',ry:'4.7',transform:'rotate(-45 15.4 8.6)',key:'racket'}],
  ['path', {d:'m11 13-3 3m-2-1 3 3-3.5 3.5a2.1 2.1 0 0 1-3-3L6 15ZM13 9l2 2m0-4 2 2m-4 1 4-4',key:'handle'}],
])
const Dance = createLucideIcon('SportDance', [
  ['circle', {cx:'13',cy:'5',r:'1.8',key:'head'}],
  ['path', {d:'m5 6 3 4 4-1 4 3 4-3m-8 0-1 6 5 3 4-1m-9-2-3 5H4',key:'movement'}],
])
const Kettlebell = createLucideIcon('SportKettlebell', [
  ['path', {d:'m8 9-1-3a2 2 0 0 1 2-3h6a2 2 0 0 1 2 3l-1 3m-4-1a7 7 0 0 0-4.5 12.4 2.5 2.5 0 0 0 1.5.6h6a2.5 2.5 0 0 0 1.5-.6A7 7 0 0 0 12 8Z',key:'weight'}],
])

const icons: Record<Sport, LucideIcon> = {
  Corrida:Running, Caminhada:Footprints, Ciclismo:Bike, Natação:Swimming,
  Trilha:Mountain, Musculação:Dumbbell, Yoga, Pilates, Futebol:Football,
  Tênis:Tennis, Dança:Dance, 'Treino funcional':Kettlebell,
}

export function SportIcon({sport, size = 21}: {sport: Sport; size?: number}) {
  const Icon = Object.hasOwn(icons,sport) ? icons[sport] : Running
  return <span className="icon-tile modality-icon"><Icon size={size} strokeWidth={1.85} aria-hidden="true"/></span>
}
