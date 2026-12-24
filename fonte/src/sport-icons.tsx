import { BicepsFlexed, CircleDot, Dumbbell, Footprints, PersonStanding, Zap, createLucideIcon, type LucideIcon } from 'lucide-react'
import type { Sport } from './model'

const Running = createLucideIcon('SportRunning', [
  ['circle',{cx:'17',cy:'4',r:'1.7',key:'head'}],
  ['path',{d:'m6 10 4-3 4 1 3 4h4m-7-4-3 6 5 3 1 4m-6-7-4 4H3M2 5h5M2 13h3',key:'stride'}],
])
const Walking = createLucideIcon('SportWalking', [
  ['circle',{cx:'13',cy:'4',r:'1.8',key:'head'}],
  ['path',{d:'m5 13 4-4 4-1 3 4 4 1m-7-5-2 7 5 3 1 3m-6-6-3 4-4 2',key:'step'}],
])
const Cycling = createLucideIcon('SportCycling', [
  ['circle',{cx:'5',cy:'17',r:'3.5',key:'rear'}],
  ['circle',{cx:'19',cy:'17',r:'3.5',key:'front'}],
  ['path',{d:'M5 17 9 8l5 9H5m9 0 4-9-2-3h-2M7 8h4m7 0 1 9',key:'frame'}],
])
const Swimming = createLucideIcon('SportSwimming', [
  ['circle',{cx:'17.5',cy:'8',r:'1.8',key:'head'}],
  ['path',{d:'m4 12 5-1 4-4-3-3H7m6 3 3 5M2 16q2.5-2 5 0t5 0t5 0t5 0M2 21q2.5-2 5 0t5 0t5 0t5 0',key:'stroke'}],
])
const Trail = createLucideIcon('SportTrail', [
  ['path',{d:'m2 18 7-11 4 6 3-5 6 10M7 10l2 1 2-1m-7 11h16m-7-3c-5-2 4-3 3-5',key:'trail'}],
  ['circle',{cx:'17',cy:'4',r:'1.4',key:'sun'}],
])
const Yoga = createLucideIcon('SportYoga', [
  ['circle',{cx:'12',cy:'5',r:'1.8',key:'head'}],
  ['path',{d:'M12 9v6m0-6-4 4H4m8-4 4 4h4M12 15l-6 2-2 3h6l2-2 2 2h6l-2-3-6-2',key:'pose'}],
])
const Pilates = createLucideIcon('SportPilates', [
  ['circle',{cx:'5',cy:'15',r:'1.7',key:'head'}],
  ['path',{d:'M2 20h20M7 17l6-3 5 4h3m-8-4 3-7 4-3M7 17h6',key:'mat'}],
])
const Football = createLucideIcon('SportFootball', [
  ['circle',{cx:'12',cy:'12',r:'9',key:'ball'}],
  ['path',{d:'m12 8 4 3-1.6 4.5H9.6L8 11l4-3V3m4 8 4.5-1.5m-6.1 6 3 4.1m-7.8-4.1-3 4.1M8 11 3.5 9.5',key:'panels'}],
])
const Tennis = createLucideIcon('SportTennis', [
  ['ellipse',{cx:'15',cy:'8',rx:'4.5',ry:'6',transform:'rotate(40 15 8)',key:'racket'}],
  ['path',{d:'m11 13-5 7m3-9 8-2m-5-4 5 7',key:'handle'}],
  ['circle',{cx:'5',cy:'6',r:'1.7',key:'ball'}],
])
const Dance = createLucideIcon('SportDance', [
  ['circle',{cx:'13',cy:'5',r:'1.7',key:'head'}],
  ['path',{d:'m3 8 5 3 5-2 4 1 4-4m-8 3-2 6 4 3v3m-4-6-4 5H3m17-8h2',key:'movement'}],
])
const Functional = createLucideIcon('SportFunctional', [
  ['path',{d:'M8 9 7 6a2 2 0 0 1 2-3h6a2 2 0 0 1 2 3l-1 3m-4-1a7 7 0 0 0-4 13h8a7 7 0 0 0-4-13Zm-3 6h6m-3-3v6',key:'weight'}],
])
const Lifting = createLucideIcon('SportLifting', [
  ['circle',{cx:'12',cy:'7',r:'1.7',key:'head'}],
  ['path',{d:'M3 3v5m18-5v5M1 5.5h5m12 0h5M6 5.5l2 5.5 4 1 4-1 2-5.5m-6 6.5v4l-4 5m4-5 4 5',key:'lift'}],
])

const icons: Record<Sport,LucideIcon> = {
  Corrida:Running,Caminhada:Walking,Ciclismo:Cycling,Natação:Swimming,
  Trilha:Trail,Musculação:Lifting,Yoga,Pilates,Futebol:Football,
  Tênis:Tennis,Dança:Dance,'Treino funcional':Functional,
}
const stretches:Record<string,LucideIcon> = {
  Ombros:BicepsFlexed,Quadris:PersonStanding,Tornozelos:Footprints,
  Panturrilhas:Footprints,Quadríceps:PersonStanding,
}
export function SportIcon({sport,size=21}:{sport:string;size?:number}){
  const Icon=Object.hasOwn(icons,sport)?icons[sport as Sport]:CircleDot
  return <span className="icon-tile modality-icon"><Icon size={size} strokeWidth={1.85} aria-hidden="true"/></span>
}
export function ExerciseIcon({area}:{area:string}){
  const Icon=Object.hasOwn(stretches,area)?stretches[area]:area==='Aquecimento'?Zap:Dumbbell
  return <span className="icon-tile modality-icon"><Icon size={21} strokeWidth={1.85} aria-hidden="true"/></span>
}
