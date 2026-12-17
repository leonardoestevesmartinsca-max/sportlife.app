import { useState, type CSSProperties } from 'react'
import { Activity, CalendarDays, Clock3, Droplet, Flame, HeartPulse, Plus, Route, Trophy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { usePremiumAccess } from './premium'
import { hasHealthConsent, readiness } from './wellness.mjs'
import { offsetDay, sportTracksDistance, streakFor } from './domain.mjs'
import { km, number, shortDate, shortTime, workoutDay, type Workout } from './model'
import { useSport, waterTotal } from './store'
import { useSchedule } from './schedule-store'
import { Empty, Heading, LinkButton, Select, SportIcon } from './ui'

const longDate = new Intl.DateTimeFormat('pt-BR', {weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC'})
const shortWeekday = new Intl.DateTimeFormat('pt-BR', {weekday: 'short', timeZone: 'UTC'})

export function WaterCard({expanded = false}: {expanded?: boolean}) {
  const {state, today, addWater, undoWater, change} = useSport()
  const total = waterTotal(state, today)
  return <HydrationCard expanded={expanded} total={total} target={state.settings.waterTarget} add={addWater} undo={undoWater}
    saveTarget={waterTarget=>change(s=>({...s,settings:{...s.settings,waterTarget}}))}/>
}

export function HydrationCard({expanded=false,total,target,add,undo,saveTarget}:{expanded?:boolean;total:number;target:number;
  add:(ml:number)=>void;undo:()=>void;saveTarget:(ml:number)=>void}) {
  const percent = Math.round(total / target * 100)
  const progress = Math.min(100, percent)
  return <section className="panel light-panel water-card" aria-labelledby={expanded ? 'water-expanded' : 'water'}>
    <div className="panel-heading"><div className="caption-icon"><span className="icon-tile blue"><Droplet size={20}/></span><div><h2 id={expanded ? 'water-expanded' : 'water'}>Hidratação</h2><p>Seu consumo de hoje</p></div></div><strong className="water-percentage">{percent}%</strong></div>
    <div className="water-amount"><strong>{number(total)}</strong><span> / {number(target)} ml</span></div>
    <div className="progress water-progress" role="progressbar" aria-label="Meta de hidratação" aria-valuenow={progress}><span style={{width: `${progress}%`}}/></div>
    <div className="water-actions">{(expanded ? [250, 500, 750, 1000] : [250, 500]).map(ml => <button key={ml} className="button water-button" onClick={() => add(ml)}><Plus size={15}/>{number(ml)} ml</button>)}</div>
    {expanded && <>
      <form className="inline-form" onSubmit={e => { e.preventDefault(); const form = e.currentTarget; add(Number(new FormData(form).get('ml'))); form.reset() }}>
        <label>Outro volume (ml)<input type="number" inputMode="numeric" name="ml" min={1} max={100000} step={1} required placeholder="Ex. 300"/></label>
        <button className="button secondary">Registrar</button>
      </form>
      <form className="inline-form" onSubmit={e => { e.preventDefault(); const value = Number(new FormData(e.currentTarget).get('goal')); saveTarget(value) }}>
        <label>Meta diária (ml)<input name="goal" type="number" inputMode="numeric" min={1} max={100000} key={target} defaultValue={target} required/></label>
        <button className="button secondary">Salvar meta</button>
      </form>
      <button className="text-button" disabled={!total} onClick={undo}>Desfazer último registro</button>
    </>}
  </section>
}

export function WorkoutRows({rows}: {rows: Workout[]}) {
  if (!rows.length) return <Empty icon={Activity} title="Nenhuma atividade neste período" action={<Link className="button primary" to="/workout">Gravar treino</Link>}/>
  return <div className="workout-rows">{rows.map(w => <Link key={w.id} to={`/history/${w.id}`} className="workout-row"><SportIcon sport={w.sport} size={19}/><span><strong>{w.title}</strong><small>{w.sport} · {shortDate(w.date)}</small></span><span>{sportTracksDistance(w.sport) ? <><strong>{km(w.distance)} km</strong><small>{shortTime(w.seconds)}</small></> : <strong>{shortTime(w.seconds)}</strong>}</span></Link>)}</div>
}

export function WeeklyChart({rows, zone, end, length = 7}: {rows: Workout[]; zone: string; end: string; length?: number}) {
  const start = offsetDay(end, 1 - length)
  const distances = new Map<string, number>()
  for (const workout of rows) {
    const date = workoutDay(workout.date, zone)
    if (date >= start && date <= end) distances.set(date, (distances.get(date) ?? 0) + workout.distance)
  }
  const buckets = Array.from({length}, (_, index) => {
    const date = offsetDay(end, index - length + 1)
    return {date, distance: distances.get(date) ?? 0}
  })
  const max = Math.max(4000, Math.ceil(Math.max(...buckets.map(b => b.distance)) / 4000) * 4000)
  const summary = buckets.map(({date, distance}) => `${shortDate(date)}, ${km(distance)} km`).join('. ')
  return <div className="bar-chart" role="img" aria-label={`Distância por dia. ${summary}`}>
    <div className="chart-scale" aria-hidden="true">{[max, max * .75, max * .5, max * .25, 0].map(value => <span key={value}>{value / 1000} km</span>)}</div>
    <div className="chart-body">
      <div className="chart-lines" aria-hidden="true"><span/><span/><span/><span/><span/></div>
      <div className="bars">{buckets.map(({date, distance}) => <div key={date} className="bar-wrap" title={`${shortDate(date)} · ${km(distance)} km`}><div className={'bar' + (date === end ? ' bar-today' : '')} style={{'--bar-height': `${distance / max * 100}%`} as CSSProperties}/><small>{shortWeekday.format(new Date(date + 'T12:00:00Z')).replace('.', '')}</small></div>)}</div>
    </div>
  </div>
}

export function Dashboard() {
  const {state, today} = useSport()
  const agenda = useSchedule()
  const premium=usePremiumAccess()==='premium'
  const zone = state.settings.zone
  const [period, setPeriod] = useState('7')
  const name = state.settings.name.trim().split(/\s+/)[0] || 'atleta'
  const start = offsetDay(today, -6)
  const week = state.workouts.filter(w => {
    const date = workoutDay(w.date, zone)
    return date >= start && date <= today
  })
  const distance = week.reduce((n, w) => n + w.distance, 0)
  const seconds = week.reduce((n, w) => n + w.seconds, 0)
  const streak = streakFor(state.workouts, zone, today)
  const next = agenda.items
    .filter(session => !session.done && session.day >= agenda.today)
    .sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time))[0]
  const stats = [
    {label: 'Distância total', value: km(distance), unit: 'km', icon: Route, color: 'rose'},
    {label: 'Tempo ativo', value: shortTime(seconds), unit: '', icon: Clock3, color: 'violet'},
    {label: 'Atividades', value: week.length, unit: week.length === 1 ? 'treino' : 'treinos', icon: Activity, color: 'green'},
    {label: 'Sequência', value: streak, unit: streak === 1 ? 'dia' : 'dias', icon: Flame, color: 'amber'},
  ]
  const healthAllowed = hasHealthConsent(state.settings)
  const score = healthAllowed ? readiness(state.checkins, today, {
    sleepGoal: state.settings.healthSleepGoal,
    waterGoal: state.settings.waterTarget,
  }, waterTotal(state, today)) : null
  const hasReadinessResult = (premium && score?.value != null) || score?.level === 'critical'
  const healthStatus = score?.level === 'critical' ? 'Sinais de alerta'
    : premium && score?.value != null ? `Prontidão ${score.value}/100` : 'Check-in de saúde'
  return <div className="dashboard">
    <Heading title={`Olá, ${name}!`} subtitle="Resumo de treinos e saúde" action={<span className="header-date"><CalendarDays size={16}/>{longDate.format(new Date(today + 'T12:00:00Z'))}</span>}/>
    <div className="dashboard-top">
      <section className="hero">
        <div className="hero-photo" aria-hidden="true"/>
        <div className="hero-content"><div className="hero-label">TREINO LIVRE</div><h2>O SEU RITMO.<br/><em className="text-gradient">A SUA EVOLUÇÃO.</em></h2><p>Registre seus treinos e acompanhe seu progresso.</p><Link className="button primary glow-primary hero-button" to="/workout"><Plus size={19}/> Iniciar treino</Link></div>
      </section>
      <div className="right-stack">
        <WaterCard/>
        <section className="panel readiness"><div className="caption-icon"><span className="icon-tile rose"><HeartPulse size={21}/></span><div><h2>Saúde hoje</h2><p>{healthStatus}</p></div></div><LinkButton to={hasReadinessResult?'/wellness':'/wellness?checkin=1'}>{hasReadinessResult?'Ver':'Check-in'}</LinkButton></section>
      </div>
    </div>
    <section className="weekly">
      <div className="section-title"><h2>Esta semana</h2><span>Últimos 7 dias</span></div>
      <div className="stat-grid">{stats.map(({label, value, unit, icon: Icon, color}) => <article key={label} className="panel light-panel stat"><span className={`icon-tile ${color}`}><Icon size={19}/></span><div><p>{label}</p><div><strong>{value}</strong>{unit && <small>{unit}</small>}</div>{label==='Sequência'&&<small>Dias seguidos com pelo menos um treino.</small>}</div></article>)}</div>
    </section>
    <div className="dashboard-lower">
      <section className="panel chart-panel"><div className="panel-heading"><div><h2>Distância percorrida</h2><p>Quilômetros por dia</p></div><Select aria-label="Período da distância" value={period} onChange={e => setPeriod(e.target.value)}><option value="7">7 dias</option><option value="14">14 dias</option></Select></div><WeeklyChart zone={zone} end={today} length={Number(period)} rows={state.workouts}/></section>
      <section className="panel recent-panel"><div className="panel-heading"><h2>Atividades recentes</h2><LinkButton to="/history">Ver histórico</LinkButton></div><WorkoutRows rows={state.workouts.slice(0, 3)}/></section>
    </div>
    <div className="dashboard-lower dashboard-tail">
      <section className="panel"><div className="panel-heading"><div className="caption-icon"><span className="icon-tile violet"><CalendarDays size={20}/></span><div><h2>Próximo treino</h2><p>{next ? `${shortDate(next.day)} · ${next.time}` : 'Sem sessões agendadas'}</p></div></div><LinkButton to="/schedule">Agenda</LinkButton></div>{next && <div className="tail-detail">{next.title} <span>{next.minutes} min</span></div>}</section>
      <section className="panel"><div className="panel-heading"><div className="caption-icon"><span className="icon-tile amber"><Trophy size={20}/></span><div><h2>Desafios globais</h2><p>Desafio mensal de corrida</p></div></div><LinkButton to="/challenges">Explorar</LinkButton></div></section>
    </div>
  </div>
}
