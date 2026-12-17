import {localDay} from './domain.mjs'

export function rank<T extends {name:string; score:number}>(rows:T[]) {
  let rank=0
  return [...rows].sort((a,b)=>b.score-a.score || a.name.localeCompare(b.name,'pt-BR')).map((row,i,sorted)=>{
    if(!i || sorted[i-1].score!==row.score) rank=i+1
    return {...row,rank}
  })
}

export type Published = {
  athlete:string; workoutId:string; completed:number; sport:string; distance:number; seconds:number
  caption:string; trace:string; published:number
}

export function leaders(posts:Published[],members:Map<string,number>,month:string,zone:string,label:(id:string)=>string) {
  const counts=new Map<string,Set<string>>()
  for (const p of posts) {
    const since=members.get(p.athlete)
    if(since===undefined || p.published<since || localDay(new Date(p.completed),zone).slice(0,7)!==month) continue
    if(!counts.has(p.athlete)) counts.set(p.athlete,new Set())
    counts.get(p.athlete)!.add(p.workoutId)
  }
  return rank([...counts].map(([id,ids])=>({id,name:label(id),score:ids.size})))
}
