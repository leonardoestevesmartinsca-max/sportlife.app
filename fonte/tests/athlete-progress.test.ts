import {describe,expect,it} from 'vitest'
import type {Workout} from '../src/model'
import {ageOn,personalMarks,weeklyProgress} from '../src/athlete-progress-data'

const base:Workout={id:'a',title:'Treino',sport:'Corrida',date:'2026-12-21T02:59:00Z',seconds:1200,distance:3200,quality:'manual',points:[],ascent:null,splits:[]}
describe('Progresso do atleta',()=>{
  it('começa na segunda local, distingue elevação zero e filtra modalidades',()=>{
    const workouts=[base,{...base,id:'b',date:'2026-12-21T03:00:00Z',ascent:0},{...base,id:'c',date:'2026-12-22T12:00:00Z',sport:'Musculação' as const}]
    const days=weeklyProgress(workouts,'America/Sao_Paulo','2026-12-24','Todas')
    expect(days.map(d=>d.date)).toEqual(['2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-25','2026-12-26','2026-12-27'])
    expect(days[0]).toMatchObject({distance:3200,seconds:1200,ascent:0,count:1})
    expect(days[1]).toMatchObject({distance:0,seconds:1200,ascent:null})
    expect(weeklyProgress(workouts,'America/Sao_Paulo','2026-12-24','Corrida')[1].count).toBe(0)
  })
  it('desempata pela primeira marca e não apresenta manual ou revisão como velocidade GPS',()=>{
    const rows=[{...base,id:'b',date:'2026-12-24T12:00:00Z'},{...base,id:'c',quality:'review' as const,distance:99999},base]
    const marks=personalMarks(rows,'Corrida','UTC')
    expect(marks.map(r=>r.label)).toEqual(['Maior distância','Sessão mais longa'])
    expect(marks[0]).toMatchObject({value:3200,workout:{id:'a'},manual:true})
    expect(personalMarks(rows.filter(w=>w.id!=='a'),'Corrida','UTC')[0].workout?.id).toBe('b')
  })
  it('valida calendário e usa primeiro de março para aniversários em 29 de fevereiro',()=>{
    expect(ageOn('2000-02-29','2025-02-28')).toBe(24)
    expect(ageOn('2000-02-29','2025-03-01')).toBe(25)
    expect(ageOn('2000-02-29','2024-02-29')).toBe(24)
    expect(ageOn('2001-02-29','2026-12-24')).toBeUndefined()
    expect(ageOn('2027-01-01','2026-12-24')).toBeUndefined()
  })
})
