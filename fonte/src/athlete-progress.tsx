import {useMemo,useState} from 'react'
import {ArrowLeft} from 'lucide-react'
import {Link} from 'react-router-dom'
import {sports} from './domain.mjs'
import {personalMarks,weeklyProgress} from './athlete-progress-data'
import {formatClock,km,number,shortDate} from './model'
import {useSport} from './store'
import {PillTabs,Select,SportIcon} from './ui'
import {goalStatus,statsFor} from './athlete'

const metrics=['Distância','Tempo ativo','Elevação positiva'] as const
const weekdays=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom']

export function AthleteProgress(){
  const {state,today}=useSport()
  const [sport,setSport]=useState('Todas')
  const [metric,setMetric]=useState<(typeof metrics)[number]>('Distância')
  const {workouts,settings,goals}=state
  const days=useMemo(()=>weeklyProgress(workouts,settings.zone,today,sport),[workouts,settings.zone,today,sport])
  const practiced=useMemo(()=>[...new Set(workouts.map(w=>w.sport))].map(sport=>({sport,marks:personalMarks(workouts,sport,settings.zone)})),[workouts,settings.zone])
  const weekly=useMemo(()=>weeklyProgress(workouts,settings.zone,today,'Todas').reduce((n,d)=>n+d.count,0),[workouts,settings.zone,today])
  const count=days.reduce((n,d)=>n+d.count,0)
  const seconds=days.reduce((n,d)=>n+d.seconds,0)
  const ascents=days.flatMap(d=>d.ascent===null?[]:[d.ascent])
  const values=days.map(d=>metric==='Distância'?d.distance/1000:metric==='Tempo ativo'?d.seconds/60:d.ascent)
  const unit=metric==='Distância'?'km':metric==='Tempo ativo'?'min':'m'
  const max=Math.max(1,...values.map(n=>n??0))
  return <div className="athlete-profile stack">
    <Link className="text-button" to="/profile"><ArrowLeft size={17}/>Voltar ao perfil</Link>
    <h1>Meu progresso</h1>
    <section className="panel roomy stack">
      <h2>Esta semana</h2><small>{shortDate(days[0].date)} a {shortDate(days[6].date)} · {settings.zone}</small>
      <label>Modalidade<Select value={sport} onChange={e=>setSport(e.target.value)}><option>Todas</option>{sports.map(s=><option key={s}>{s}</option>)}</Select></label>
      <div className="athlete-numbers">
        <div><strong>{km(days.reduce((n,d)=>n+d.distance,0))} km</strong><small>Distância</small></div>
        <div><strong>{Math.floor(seconds/3600)}h {Math.floor(seconds/60)%60}min</strong><small>Tempo ativo</small></div>
        <div><strong>{ascents.length?number(ascents.reduce((n,m)=>n+m,0),0)+' m':'Não disponível'}</strong><small>Elevação positiva</small></div>
      </div>
      {!count&&<p className="muted">Nenhum treino nesta semana para a seleção.</p>}
      <PillTabs items={metrics} value={metric} set={setMetric} label="Métrica do gráfico"/>
      <figure className="progress-week"><figcaption>{metric} por dia ({unit})</figcaption><div className="progress-bars">
        {values.map((v,i)=><div key={days[i].date}><div className="progress-track" aria-hidden="true"><span style={{height:((v??0)/max*100)+'%'}}/></div><strong>{weekdays[i]}</strong><small>{v===null?'—':number(v,metric==='Distância'?2:1)}</small><span className="sr-only">{v===null?' sem dado de elevação':' '+unit}</span></div>)}
      </div></figure>
    </section>
    <section className="panel roomy stack"><h2>Meus recordes pessoais</h2>
      {!practiced.length&&<p>Registre um treino para acompanhar suas marcas.</p>}
      {practiced.map(({sport,marks})=><div className="stack compact" key={sport}><h3 className="caption-icon"><SportIcon sport={sport}/>{sport}</h3>
        {marks.map(r=><div className="line-row" key={r.label}><div>{r.label}<small>{shortDate(r.date)}{r.manual?' · Registro manual':''}</small></div><strong>{r.workout?<Link to={'/history/'+encodeURIComponent(r.workout.id)}>{markValue(r)}</Link>:markValue(r)}</strong></div>)}
        {marks.length<3&&<small>Novas marcas aparecerão conforme seus treinos.</small>}
      </div>)}
    </section>
    <section className="panel roomy stack"><h2>Minhas metas</h2>
      {settings.weeklySessions?<p>Meta semanal: {weekly} de {settings.weeklySessions} treinos</p>:<p>Você ainda não definiu uma meta semanal.</p>}
      {goals.map(goal=>{
        const {criteria}=statsFor(goal,workouts,settings.zone)
        const progress=criteria.length?Math.round(Math.min(100,...criteria.map(c=>100*c.value/c.target))):0
        return <div className="line-row" key={goal.id}><div>{goal.title}<small>{shortDate(goal.start)} a {shortDate(goal.end)} · {goalStatus(goal,criteria,today)}</small></div><strong>{progress}%</strong></div>
      })}
      <Link className="button secondary" to="/goals">Gerenciar minhas metas</Link>
    </section>
  </div>
}

function markValue(r:ReturnType<typeof personalMarks>[number]){
  return r.unit==='time'?formatClock(r.value):r.unit==='km'?km(r.value)+' km':number(r.value,0)+' '+r.unit
}
