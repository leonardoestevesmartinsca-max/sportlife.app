import {useState} from 'react'
import {Award} from 'lucide-react'
import {Modal} from './ui'
import {shortDate,type Workout} from './model'
import {sportTracksDistance,sports} from './domain.mjs'

const tiers=[1,3,5,10,20,35,50]
const measures=[
  {key:'frequency',label:'Frequência',unit:'treinos',levels:tiers,amount:(_:Workout)=>1},
  {key:'distance',label:'Distância acumulada',unit:'km',levels:[1,5,10,25,50,75,100],amount:(w:Workout)=>w.distance},
  {key:'time',label:'Tempo acumulado',unit:'min',levels:[15,30,60,90,120,300,600],amount:(w:Workout)=>w.seconds},
]
export function medalsFor(workouts:Workout[]){
  return sports.flatMap((sport,sportIndex)=>{
    const distance=sportTracksDistance(sport)
    const rows=workouts.filter(w=>w.sport===sport&&(w.quality==='verified'||(!distance&&w.quality==='manual')))
      .sort((a,b)=>(a.savedAt||a.date).localeCompare(b.savedAt||b.date)||a.id.localeCompare(b.id))
    return measures.filter(m=>m.key!=='distance'||distance).map(m=>{
      const divisor=m.key==='distance'?1000:m.key==='time'?60:1
      let value=0
      const dates:Record<number,string>={}
      for(const w of rows){
        value+=m.amount(w)
        for(const n of m.levels)if(!dates[n]&&value>=n*divisor)dates[n]=w.savedAt||w.date
      }
      const group=sport+' · '+m.label
      return {group,value:value/divisor,unit:m.unit,levels:m.levels,medals:m.levels.map(n=>({
        id:'sl-'+(sportIndex+1)+'-'+m.key+'-'+n,sport,group,measure:m.key,unit:m.unit,n,date:dates[n],
      }))}
    })
  })
}
type Medal=ReturnType<typeof medalsFor>[number]['medals'][number]

export function MedalArt({medal}:{medal:Medal}){
  const ring=medal.date?'hsl(var(--primary))':'hsl(var(--muted-foreground))'
  const mark=medal.measure==='frequency'?'M15 20h18M15 25h18M15 30h10':medal.measure==='distance'?'M14 29l19-10m-17 0h17v12':'M24 17v8l6 4m-6-13a10 10 0 1 0 0 20 10 10 0 0 0 0-20'
  return <svg className={'medal-art '+(medal.date?'earned':'locked')} viewBox="0 0 48 56" aria-hidden="true">
    <path d="M12 35 9 54l10-5 5 5 8-5 8 5-4-19" fill={ring} opacity=".55"/>
    <path d="M24 2 43 12v22L24 45 5 34V12Z" fill="hsl(var(--background))" stroke={ring} strokeWidth="2.5"/>
    <path d="M24 6 39 14v18L24 41 9 32V14Z" fill={ring} opacity=".14"/>
    <text x="24" y="13" fill={ring} textAnchor="middle" fontSize="4.8" fontWeight="800">{({'Corrida':'COR','Caminhada':'CAM','Ciclismo':'CIC','Natação':'NAT','Trilha':'TRI','Musculação':'MUS','Yoga':'YOG','Pilates':'PIL','Futebol':'FUT','Tênis':'TÊN','Dança':'DAN','Treino funcional':'FUN'} as Record<string,string>)[medal.sport]}</text>
    <path d={mark} fill="none" stroke={ring} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity=".55"/>
    <text x="24" y="28" fill={ring} textAnchor="middle" paintOrder="stroke" stroke="hsl(var(--background))" strokeWidth="3" fontSize={medal.n>99?12:15} fontWeight="800">{medal.n}</text>
  </svg>
}

export function MedalCollection({groups,compact=false}:{groups:ReturnType<typeof medalsFor>;compact?:boolean}){
  const [selected,setSelected]=useState<Medal>()
  return <><div className={compact?'stack':'card-grid'}>{groups.map(g=><section className={compact?'stack compact':'panel roomy'} key={g.group}>
    <h3>{g.group} · {g.medals.filter(m=>m.date).length}/{g.levels.length}</h3>
    <div className="medal-art-grid">{g.medals.map(m=><button key={m.id} type="button" className="medal-art-button" onClick={()=>setSelected(m)} aria-label={m.group+' '+m.n+' '+m.unit+' · '+(m.date?'Conquistada':'Bloqueada')}><MedalArt medal={m}/><small>{m.n} {m.unit}</small></button>)}</div>
  </section>)}</div>
  {selected&&<Modal title={selected.group} close={()=>setSelected(undefined)}><div className="medal-detail stack"><MedalArt medal={selected}/><p>Critério: acumular {selected.n} {selected.unit} em atividades elegíveis de {selected.sport.toLowerCase()}.</p><p><Award size={16}/> {selected.date?'Conquistada em '+shortDate(selected.date)+' de '+selected.date.slice(0,4):'Bloqueada'}</p></div></Modal>}</>
}
