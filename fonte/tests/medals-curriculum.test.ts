import {expect,it} from 'vitest'
import {medalsFor} from '../src/medal-art'
import {curriculum} from '../src/training-curriculum'
import {exerciseDrafts} from '../src/exercise-library'
import type {Workout} from '../src/model'

it('gives every existing milestone a stable unique ID and preserves eligibility',()=>{
  const workout:Workout={id:'test',title:'Teste',sport:'Corrida',date:'2026-12-24T12:00:00Z',seconds:1200,distance:3200,quality:'verified',ascent:null,points:[],splits:[]}
  const all=medalsFor([]).flatMap(g=>g.medals)
  expect(all.length).toBeGreaterThan(168)
  expect(new Set(all.map(m=>m.id)).size).toBe(all.length)
  expect(all.every(m=>!m.date)).toBe(true)
  const earned=medalsFor([workout]).flatMap(g=>g.medals).filter(m=>m.date)
  expect(earned.map(m=>m.id)).toEqual(['sl-1-frequency-1','sl-1-distance-1','sl-1-time-15'])
  expect(earned.every(m=>m.date===workout.date)).toBe(true)
  expect(medalsFor([{...workout,quality:'manual'}]).flatMap(g=>g.medals).some(m=>m.date)).toBe(false)
})
it('covers complete draft calendars and 12 distinct exercise drafts',()=>{
  expect(curriculum.filter(p=>p.sport==='Corrida').map(p=>p.weeks.length)).toEqual([9,10,12,14,16,20])
  for(const sport of ['Ciclismo','Caminhada'])expect(curriculum.filter(p=>p.sport===sport)).toHaveLength(3)
  for(const p of curriculum)for(const week of p.weeks){
    expect(week.days).toHaveLength(7)
    expect(new Set(week.days.map(d=>d.id)).size).toBe(7)
    expect(week.days.filter(d=>d.type==='workout')).toHaveLength(p.frequency)
    expect(week.days.some(d=>d.type==='rest')).toBe(true)
    expect(week.days.every(d=>d.description.length>0)).toBe(true)
  }
  expect(new Set(exerciseDrafts.map(e=>e.id)).size).toBe(12)
})

it('conta natação manual uma vez e ignora atividades em revisão',()=>{
  const swim:Workout={id:'swim',title:'Piscina',sport:'Natação',date:'2026-12-24T12:00:00Z',seconds:1200,distance:1000,quality:'manual',ascent:null,points:[],splits:[]}
  const review={...swim,id:'review',distance:99990,quality:'review' as const}
  const marks=medalsFor([swim,swim,review]).filter(g=>g.group.startsWith('Natação'))
  expect(marks.map(g=>g.value)).toEqual([1,1,20])
  expect(marks.map(g=>g.medals.filter(m=>m.date).length)).toEqual([1,1,1])
  expect(medalsFor([{...swim,sport:'Corrida'}]).flatMap(g=>g.medals).some(m=>m.date)).toBe(false)
  expect(medalsFor([{...swim,distance:0}]).find(g=>g.group==='Natação · Distância acumulada')?.value).toBe(0)
})

it.each(['Corrida','Caminhada'] as const)('exige GPS verificado e pelo menos 1 km em cada treino de %s',sport=>{
  const workout:Workout={id:'valid',title:'Teste',sport,date:'2026-12-24T12:00:00Z',seconds:1200,distance:1000,quality:'verified',ascent:null,points:[],splits:[]}
  const short={...workout,id:'short',distance:999}
  const shortTwo={...short,id:'short-two'}
  const manual={...workout,id:'manual',quality:'manual' as const}
  const marks=medalsFor([short,shortTwo,manual,workout]).filter(g=>g.group.startsWith(sport+' ·'))
  expect(marks.map(g=>g.value)).toEqual([1,1,20])
  expect(marks.flatMap(g=>g.medals).every(m=>m.minDistanceMetres===1000)).toBe(true)
})

it('cada exercício das rotinas publicadas tem um MP4 feminino estático',async()=>{
  const {existsSync}=await import('node:fs')
  const {routines}=await import('../src/model')
  const {exerciseClips}=await import('../src/exercise-library')
  expect(routines.flatMap(r=>r.exercises)).toHaveLength(11)
  for(const routine of routines)for(let i=0;i<routine.exercises.length;i++){
    const path=exerciseClips[routine.id+'-'+(i+1)]?.feminine
    expect(path).toBeTruthy()
    expect(existsSync('public/'+path)).toBe(true)
  }
})
