import { offsetDay } from './domain.mjs'

export const sleepTags = ['Acordei durante a noite','Dormi tarde','Acordei cansado','Pesadelos','Barulho/ambiente']
export const moodTags = ['Estresse','Ansiedade','Motivação alta','Cansaço','Trabalho','Relacionamento','Tranquilo']
export const wakeLabels = ['Muito ruim','Ruim','Regular','Boa','Excelente']
export const moodLabels = ['Mal','Cansado','Normal','Bem','Muito bem']
export const warningFlags = {
  exertion: 'Dor no peito, falta de ar ou tontura durante a atividade',
  trauma: 'Dor após queda ou trauma',
  swelling: 'Inchaço evidente ou dificuldade para apoiar ou mover a região',
  neurological: 'Formigamento, dormência ou perda de força',
}
export const healthDefaults = {sleepGoal:480,waterGoal:2500,bodyModel:'neutro'}
export const healthConsentVersion = 'health-v2'

const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const clockMinutes = value => Number(value.slice(0,2))*60+Number(value.slice(3))
export function sleepMinutes(bed,wake) {
  if(!clock.test(bed)||!clock.test(wake))return null
  return (clockMinutes(wake)-clockMinutes(bed)+1440)%1440
}
export function durationLabel(mins) {
  const h=Math.floor(mins/60)
  const m=mins%60
  return [h?`${h} h`:'',m||!h?`${m} min`:''].filter(Boolean).join(' ')
}
export function normalizeCheckin(row) {
  if(!row || typeof row.day!=='string') return null
  const out = {day:row.day}
  if(row.sleep)out.sleep=row.sleep
  else if(clock.test(row.bed)&&clock.test(row.wake)){
    const minutes=Number.isFinite(row.hours)&&row.hours>0?Math.round(row.hours*60):sleepMinutes(row.bed,row.wake)
    if(minutes)out.sleep={bed:row.bed,wake:row.wake,minutes,rested:null,tags:[]}
  }
  if(typeof row.mood==='object'&&row.mood)out.mood=row.mood
  else if(Number.isInteger(row.mood) && row.mood>=1&&row.mood<=5)out.mood={rating:row.mood,tags:[]}
  if(typeof row.pain==='object'&&row.pain)out.pain=row.pain
  else if(Number.isInteger(row.pain)&&row.pain>=0&&row.pain<=10){
    out.pain={intensity:row.pain,region:row.region||null,side:row.side==='Bilateral'?'Ambos':row.side||null,flags:[],note:'',persistent:Boolean(row.persistent)}
  }
  return out
}
export function hasHealthConsent(settings) {
  const last=settings.consentEvents?.at(-1)
  return Boolean(settings.healthConsent&&last?.accepted&&last.version===healthConsentVersion)
}
export function lastDays(today,length) {
  return Array.from({length},(_,i)=>offsetDay(today,i-length+1))
}
export function monthDays(month) {
  const start=month+'-01'
  const date=new Date(start+'T12:00:00Z')
  date.setUTCMonth(date.getUTCMonth()+1)
  const count=Number(offsetDay(date.toISOString().slice(0,10),-1).slice(8))
  return Array.from({length:count},(_,i)=>offsetDay(start,i))
}
const recordsByDay = records => new Map(records.map(row=>[row.day,row]))
export function lowMoodStreak(records,today) {
  const byDay=recordsByDay(records)
  let days=0
  while(byDay.get(offsetDay(today,-days))?.mood?.rating===1)days++
  return days
}
function sideMatches(a,b) {
  return !a || !b || a===b || a==='Ambos' || b==='Ambos'
}
export function painGuidance(records,today,pain) {
  if(!pain) return 'none'
  if(pain.intensity>=8 || pain.flags.length) return 'critical'
  if(!pain.intensity || !pain.region) return 'none'
  if(pain.persistent)return 'persistent'
  const byDay=recordsByDay(records)
  for(let offset=1;offset<8;offset++){
    const prior=byDay.get(offsetDay(today,-offset))?.pain
    if(!prior?.intensity || prior.region!==pain.region || !sideMatches(pain.side,prior.side))return 'none'
  }
  return 'persistent'
}
export function readiness(records,today,prefs,waterMl) {
  const current=recordsByDay(records).get(today)
  const alert=painGuidance(records,today,current?.pain)
  if(!current?.sleep||!current.mood||!current.pain){
    return {value:null,level:alert==='critical'?'critical':'incomplete',alert}
  }
  const {sleep,mood,pain}=current
  const sleepCoverage=Math.min(1,sleep.minutes/prefs.sleepGoal)
  const energy=sleep.rested??mood.rating
  const hydration=Math.min(1,Math.max(0,waterMl)/prefs.waterGoal)
  const raw=Math.round(45*sleepCoverage+10*(energy-1)/4+15*(mood.rating-1)/4+20*(10-pain.intensity)/10+10*hydration)
  const cap=alert!=='none'||sleep.minutes<300||pain.intensity>=4?49:sleep.minutes<prefs.sleepGoal||pain.intensity>0?74:100
  const value=Math.min(raw,cap)
  const level=alert==='critical'?'critical':value>=75?'high':value>=50?'medium':'low'
  return {value,level,alert}
}
export function weeklyDebt(records,today,goal) {
  const byDay=recordsByDay(records)
  const sleeps=lastDays(today,7).map(day=>byDay.get(day)?.sleep).filter(Boolean)
  return {minutes:sleeps.reduce((sum,sleep)=>sum+Math.max(0,goal-sleep.minutes),0),nights:sleeps.length}
}
export function sleepTrainingContrast(records,training,days) {
  const included=new Set(days)
  const byDay=recordsByDay(records)
  const distances=new Map()
  for(const workout of training){
    if(included.has(workout.day)&&Number.isFinite(workout.metres)&&workout.metres>0){
      distances.set(workout.day,(distances.get(workout.day)??0)+workout.metres)
    }
  }
  const groups={rested:{n:0,metres:0},short:{n:0,metres:0}}
  for(const [day,metres] of distances){
    const minutes=byDay.get(day)?.sleep?.minutes
    if(minutes==null)continue
    const group=minutes>=420?groups.rested:minutes<360?groups.short:null
    if(group){group.n++;group.metres+=metres}
  }
  return groups.rested.n>=2&&groups.short.n>=2?groups:null
}
