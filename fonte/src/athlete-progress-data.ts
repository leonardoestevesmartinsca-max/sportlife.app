import {bestContinuous,measure,sportTracksDistance} from './domain.mjs'
import {workoutDay,type Workout} from './model'

export function ageOn(birth:string,today:string){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(birth)||birth>today)return undefined
  const date=new Date(birth+'T12:00:00Z')
  if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==birth)return undefined
  const age=Number(today.slice(0,4))-Number(birth.slice(0,4))-Number(today.slice(5)<birth.slice(5))
  return age>=0&&age<=125?age:undefined
}

export function weekStart(day:string){
  const d=new Date(day+'T12:00:00Z')
  d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7)
  return d.toISOString().slice(0,10)
}

export function weeklyProgress(workouts:Workout[],zone:string,today:string,sport:string){
  const monday=new Date(weekStart(today)+'T12:00:00Z')
  const days=Array.from({length:7},(_,i)=>({
    date:new Date(+monday+i*86400000).toISOString().slice(0,10),distance:0,seconds:0,ascent:null as number|null,count:0
  }))
  for(const workout of workouts){
    if(sport!=='Todas'&&workout.sport!==sport)continue
    const bucket=days.find(d=>d.date===workoutDay(workout.date,zone))
    if(!bucket)continue
    bucket.count++
    bucket.seconds+=positive(workout.seconds)
    if(sportTracksDistance(workout.sport)){
      bucket.distance+=positive(workout.distance)
      if(validAscent(workout.ascent))bucket.ascent=(bucket.ascent??0)+workout.ascent
    }
  }
  return days
}

const positive=(value:number)=>Number.isFinite(value)&&value>0?value:0
const validAscent=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value)&&value>=0
type RecordMark={label:string;value:number;unit:'time'|'km'|'m'|'treinos';workout?:Workout;date:string;manual?:boolean}

export function personalMarks(workouts:Workout[],sport:Workout['sport'],zone:string):RecordMark[]{
  const eligible=workouts.filter(w=>w.sport===sport&&(w.quality==='verified'||w.quality==='manual')).sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id))
  const marks:RecordMark[]=[]
  function maximum(label:string,unit:RecordMark['unit'],valueOf:(w:Workout)=>number){
    let winner:Workout|undefined
    let value=0
    for(const w of eligible){
      const current=positive(valueOf(w))
      if(current>value){winner=w;value=current}
    }
    if(winner)marks.push({label,unit,value,workout:winner,date:workoutDay(winner.date,zone),manual:winner.quality==='manual'})
  }
  if(sport==='Corrida'){
    const candidates=eligible.filter(w=>w.quality==='verified'&&w.points.length>1&&w.distance>=1000)
      .map(w=>({w,time:bestContinuous(measure(w.sport,w.points).sections,1000)}))
      .filter(r=>r.time!==null&&positive(r.time)>0).sort((a,b)=>a.time!-b.time!)
    const best=candidates[0]
    if(best)marks.push({label:'Melhor tempo em 1 km',value:best.time!,unit:'time',workout:best.w,date:workoutDay(best.w.date,zone)})
  }
  if(sportTracksDistance(sport)){
    maximum('Maior distância','km',w=>w.distance)
    maximum('Maior ganho de elevação','m',w=>validAscent(w.ascent)?w.ascent:0)
  }
  maximum('Sessão mais longa','time',w=>w.seconds)
  if(!sportTracksDistance(sport)){
    const weeks=new Map<string,{count:number;seconds:number;manual:boolean}>()
    for(const w of eligible){
      const monday=weekStart(workoutDay(w.date,zone))
      const bucket=weeks.get(monday)||{count:0,seconds:0,manual:false}
      bucket.count++;bucket.seconds+=positive(w.seconds);bucket.manual ||= w.quality==='manual'
      weeks.set(monday,bucket)
    }
    for(const [key,label,unit] of [['seconds','Maior tempo ativo em uma semana','time'],['count','Mais sessões em uma semana','treinos']] as const){
      const best=[...weeks].sort((a,b)=>b[1][key]-a[1][key]||a[0].localeCompare(b[0]))[0]
      if(best&&best[1][key]>0)marks.push({label,unit,value:best[1][key],date:best[0],manual:best[1].manual})
    }
  }
  return marks.slice(0,3)
}
