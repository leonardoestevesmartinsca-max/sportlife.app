import { describe, expect, it } from 'vitest'
import { healthDefaults, lastDays, lowMoodStreak, monthDays, normalizeCheckin, painGuidance, readiness, sleepMinutes, sleepTrainingContrast, weeklyDebt } from '../src/wellness.mjs'

const today='2026-11-24'
const sleep=(minutes=480)=>({bed:'23:00',wake:'07:00',minutes,rested:5,tags:[]})
const mood=(rating=5)=>({rating,tags:[]})
const pain=(intensity=0,region=intensity?'Joelho':null,side=intensity?'Esquerdo':null,flags=[])=>({intensity,region,side,flags,note:''})
const checkin=(on=today)=>({day:on,sleep:sleep(),mood:mood(),pain:pain()})

describe('Saúde SportLife',()=>{
  it('calcula a duração atravessando a meia-noite e preserva check-ins anteriores',()=>{
    expect(sleepMinutes('23:30','07:00')).toBe(450)
    expect(sleepMinutes('16:00','17:00')).toBe(60)
    expect(sleepMinutes('25:00','07:00')).toBeNull()
    expect(normalizeCheckin({day:today,bed:'22:00',wake:'06:00',hours:8,mood:2,pain:5,region:'Coxa',side:'Bilateral'})).toMatchObject({
      sleep:{minutes:480},mood:{rating:2},pain:{region:'Coxa',side:'Ambos',intensity:5},
    })
  })
  it('acende o suporte somente com três notas Mal em dias consecutivos',()=>{
    const consecutive=lastDays(today,3).map(day=>({day,mood:mood(1)}))
    expect(lowMoodStreak(consecutive,today)).toBe(3)
    expect(lowMoodStreak(consecutive.slice(1),today)).toBe(2)
    expect(lowMoodStreak([consecutive[0],consecutive[2]],today)).toBe(1)
    expect(lowMoodStreak([{day:today,mood:mood(2)}],today)).toBe(0)
  })
  it('identifica persistência com 8 dias da mesma região e lado',()=>{
    const week=lastDays(today,8).map(day=>({day,pain:pain(2)}))
    expect(painGuidance(week,today,pain(2))).toBe('persistent')
    expect(painGuidance(week.slice(1),today,pain(2))).toBe('none')
    expect(painGuidance(week,today,pain(2,'Joelho','Direito'))).toBe('none')
  })
  it('mantém alertas críticos acima do score e diferencia prontidão de dados faltantes',()=>{
    expect(readiness([checkin()],today,healthDefaults,2500)).toMatchObject({value:100,level:'high'})
    expect(readiness([checkin()],today,healthDefaults,0).value).toBe(90)
    expect(readiness([{...checkin(),pain:pain(3)}],today,healthDefaults,2500)).toMatchObject({value:74,level:'medium'})
    expect(readiness([{...checkin(),sleep:sleep(270)}],today,healthDefaults,2500)).toMatchObject({level:'low'})
    expect(readiness([{day:today,pain:pain(0,null,null,['exertion'])}],today,healthDefaults,0)).toMatchObject({level:'critical',value:null})
    expect(readiness([{...checkin(),pain:pain(8)}],today,healthDefaults,2500)).toMatchObject({level:'critical',value:49})
    expect(readiness([],today,healthDefaults,2500)).toMatchObject({level:'incomplete',value:null})
  })
  it('soma dívida apenas em noites registradas e compara dias de corrida com amostra mínima',()=>{
    const days=lastDays(today,4)
    const records=days.map((day,i)=>({day,sleep:sleep(i<2?420:350)}))
    expect(weeklyDebt(records,today,480)).toEqual({nights:4,minutes:380})
    const workouts=days.map((day,i)=>({day,metres:i<2?4000:2500}))
    expect(sleepTrainingContrast(records,workouts,days)).toEqual({rested:{n:2,metres:8000},short:{n:2,metres:5000}})
    expect(sleepTrainingContrast(records,workouts.slice(0,3),days)).toBeNull()
    expect(monthDays('2024-02').at(-1)).toBe('2024-02-29')
  })
})
