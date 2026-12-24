import {useState} from 'react'
import {Award,Check,LockKeyhole} from 'lucide-react'
import {Modal} from './ui'
import {number,shortDate,type Workout} from './model'
import {sportSupportsGps,sportTracksDistance,sports} from './domain.mjs'

const tiers=[1,3,5,10,20,35,50]
const measures=[
  {key:'frequency',label:'Frequência',unit:'treinos',levels:tiers,amount:(_:Workout)=>1},
  {key:'distance',label:'Distância acumulada',unit:'km',levels:[1,5,10,25,50,75,100],amount:(w:Workout)=>w.distance},
  {key:'time',label:'Tempo acumulado',unit:'min',levels:[15,30,60,90,120,300,600],amount:(w:Workout)=>w.seconds},
]
export function medalsFor(workouts:Workout[]){
  return sports.flatMap((sport,sportIndex)=>{
    const distance=sportTracksDistance(sport)
    const gps=sportSupportsGps(sport)
    const minDistanceMetres=sport==='Corrida'||sport==='Caminhada'?1000:0
    const seen=new Set<string>()
    const rows=workouts.filter(w=>w.sport===sport&&
      (w.quality==='verified'||(!gps&&w.quality==='manual'))&&
      Number.isFinite(w.seconds)&&w.seconds>0&&
      (!minDistanceMetres||(Number.isFinite(w.distance)&&w.distance>=minDistanceMetres)))
      .sort((a,b)=>(a.savedAt||a.date).localeCompare(b.savedAt||b.date)||a.id.localeCompare(b.id))
      .filter(w=>{if(seen.has(w.id))return false;seen.add(w.id);return true})
    return measures.filter(m=>m.key!=='distance'||distance).map(m=>{
      const divisor=m.key==='distance'?1000:m.key==='time'?60:1
      let value=0
      const dates:Record<number,string>={}
      for(const w of rows){
        const amount=m.amount(w)
        if(!Number.isFinite(amount)||amount<=0)continue
        value+=amount
        for(const n of m.levels)if(!dates[n]&&value>=n*divisor)dates[n]=w.savedAt||w.date
      }
      const group=sport+' · '+m.label
      return {group,value:value/divisor,unit:m.unit,levels:m.levels,medals:m.levels.map(n=>({
        id:'sl-'+(sportIndex+1)+'-'+m.key+'-'+n,sport,group,measure:m.key,unit:m.unit,n,date:dates[n],value:value/divisor,gps,minDistanceMetres,
      }))}
    })
  })
}
export type Medal=ReturnType<typeof medalsFor>[number]['medals'][number]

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

function medalTitle(m:Medal){
  return m.sport+' · '+m.n+' '+(m.n===1&&m.unit==='treinos'?'treino':m.unit)
}

function formatProgress(value:number,unit:string){
  return unit==='treinos'?number(value)+(value===1?' treino':' treinos'):unit==='km'&&value>0&&value<.01?number(value*1000)+' m':
    unit==='min'&&value>0&&value<1?number(value*60)+' s':
    number(value,Number.isInteger(value)?0:2)+' '+unit
}

export function MedalButton({medal,onOpen,showSport=false}:{medal:Medal;onOpen:(medal:Medal)=>void;showSport?:boolean}){
  return <button type="button" className="medal-art-button" onClick={()=>onOpen(medal)} aria-haspopup="dialog"
    aria-label={medalTitle(medal)+' · '+(medal.date?'Conquistada':'Bloqueada')}>
    <MedalArt medal={medal}/><small>{showSport?medalTitle(medal):medal.n+' '+medal.unit}</small>
  </button>
}

export function MedalRuleCard({medal,close}:{medal:Medal;close:()=>void}){
  const remaining=Math.max(0,medal.n-medal.value)
  const Icon=medal.date?Check:LockKeyhole
  const metric=medal.measure==='frequency'?'Cada treino elegível soma uma unidade.':
    medal.measure==='distance'?'A distância registrada nos treinos é somada. Treinos sem distância não avançam esta medalha.':
    'Some o tempo ativo de cada treino. Pausas ficam fora da contagem.'
  return <Modal title={medalTitle(medal)} close={close} className="medal-rule-dialog">
    <div className="medal-rule-card stack compact">
      <div className="caption-icon"><MedalArt medal={medal}/><div><strong>{medal.group.split(' · ')[1]}</strong><span className="medal-rule-status"><Icon size={15} aria-hidden="true"/>{medal.date?'Conquistada':'Bloqueada'}</span></div></div>
      <div className="line-row"><span>Seu progresso</span><strong>{formatProgress(medal.value,medal.unit)} / {medal.n} {medal.unit}</strong></div>
      <progress max={medal.n} value={Math.min(medal.n,medal.value)} aria-label="Progresso da medalha"/>
      <small>{medal.date?'Conquistada em '+shortDate(medal.date)+' de '+medal.date.slice(0,4):'Falta '+formatProgress(remaining,medal.unit)}</small>
      <h3>O que conta</h3>
      <p>Treinos concluídos e salvos no histórico, na modalidade {medal.sport}. {medal.gps?'Use o GPS e conclua a gravação para que o treino seja verificado.':'Registros manuais desta modalidade também contam.'} {medal.minDistanceMetres>0&&'Cada treino precisa ter pelo menos '+number(medal.minDistanceMetres/1000)+' km para contar.'}</p>
      <p>{metric} Atividades em revisão e sessões que só foram planejadas não contam.</p>
    </div>
  </Modal>
}

export function MedalCollection({groups,compact=false}:{groups:ReturnType<typeof medalsFor>;compact?:boolean}){
  const [selected,setSelected]=useState<Medal>()
  return <><div className={compact?'stack':'card-grid'}>{groups.map(g=><section className={compact?'stack compact':'panel roomy'} key={g.group}>
    <h3>{g.group} · {g.medals.filter(m=>m.date).length}/{g.levels.length}</h3>
    <div className="medal-art-grid">{g.medals.map(m=><MedalButton key={m.id} medal={m} onOpen={setSelected}/>)}</div>
  </section>)}</div>
  {selected&&<MedalRuleCard medal={selected} close={()=>setSelected(undefined)}/>}</>
}
