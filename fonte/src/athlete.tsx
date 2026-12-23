import {Region} from './region'
import { FavoriteSport, favorite } from './favorite-sport'
import { clearProfilePhoto, ProfileAvatar, ProfilePhotoEditor } from './profile-photo'
import { useState, type FormEvent } from 'react'
import { Activity, Award, Bell, Check, Crown, Dumbbell, HeartPulse, History, Plus, Settings, Target, UserRound, Utensils, Zap } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { pagesOpenTesting, usePremiumAccess } from './premium'
import { premiumOffer, priceInReais } from './plan-pricing.mjs'
import { isProfileWeight, sports, sportTracksDistance, streakFor, weeklyCount } from './domain.mjs'
import { WorkoutRows } from './dashboard'
import { day, initialState, km, number, shortDate, uid, workoutDay, type Goal, type Sport, type Workout } from './model'
import { useSport } from './store'
import { dataOf, Empty, Heading, Modal, ProfileWeightField, Select, SportIcon } from './ui'

function statsFor(goal: Goal, workouts: Workout[], zone: string) {
  const tracksDistance = sportTracksDistance(goal.sport)
  const eligible = workouts.filter(w => {
    const date = workoutDay(w.date, zone)
    return (w.quality === 'verified' || (!tracksDistance && w.quality === 'manual')) && w.sport === goal.sport && date >= goal.start && date <= goal.end
  })
  const distance = eligible.reduce((n, w) => n + w.distance, 0)
  const seconds = eligible.reduce((n, w) => n + w.seconds, 0)
  return {eligible, criteria: [
    {label: 'Distância', value: distance / 1000, target: goal.km, unit: 'km'},
    {label: 'Atividades', value: eligible.length, target: goal.count, unit: 'treinos'},
    {label: 'Tempo ativo', value: seconds / 60, target: goal.minutes, unit: 'min'},
  ].filter(x => x.target > 0)}
}

export function GoalsPage() {
  const {state, change, today, message} = useSport()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [goalSport, setGoalSport] = useState<Sport>('Corrida')
  function save(e: FormEvent<HTMLFormElement>) {
    const values = dataOf(e)
    const goal: Goal = {id: uid(), title: String(values.get('title')).trim(), sport: String(values.get('sport')) as Sport, start: String(values.get('start')), end: String(values.get('end')), km: Number(values.get('km')), count: Number(values.get('count')), minutes: Number(values.get('minutes'))}
    if (!goal.title || goal.start > goal.end || !(goal.km || goal.count || goal.minutes)) {setError('Preencha um título, um período válido e ao menos um critério positivo.'); return}
    change(s => ({...s, goals: [goal, ...s.goals]}))
    setOpen(false)
    message('Meta criada.')
  }
  return <><Heading title="Metas e conquistas" subtitle="Acompanhe suas metas de distância, tempo e frequência." action={<div className="actions"><Link className="button secondary" to="/medals"><Award size={18}/>Medalhas</Link><button className="button primary" onClick={() => {setError(''); setGoalSport('Corrida'); setOpen(true)}}><Plus size={18}/>Nova meta</button></div>}/>
    <form className="panel roomy stack compact" onSubmit={e=>{
      const count=Number(dataOf(e).get('weekly'))
      if(Number.isInteger(count)&&count>0&&count<=100){change(s=>({...s,settings:{...s.settings,weeklySessions:count}}));message('Meta semanal salva.')}
    }}><h2>Meta semanal</h2><p>{weeklyCount(state.workouts,state.settings.zone,today)} treinos concluídos{state.settings.weeklySessions?' de '+state.settings.weeklySessions:''} · segunda a domingo</p>
      <label>Treinos por semana<input name="weekly" type="number" min="1" max="100" required defaultValue={state.settings.weeklySessions}/></label><button className="button secondary">Salvar meta semanal</button></form>
    {!state.goals.length && <Empty icon={Target} title="Você ainda não tem metas" detail="Crie uma meta por esporte, período e distância, frequência ou tempo ativo."/>}
    <div className="card-grid">{state.goals.map(goal => {
      const {eligible, criteria} = statsFor(goal, state.workouts, state.settings.zone)
      const status = goal.canceled ? 'Cancelada' : criteria.every(c => c.value >= c.target) ? 'Concluída' : today > goal.end ? 'Expirada' : today < goal.start ? 'Programada' : 'Ativa'
      return <article className="panel roomy" key={goal.id}><div className="panel-heading"><SportIcon sport={goal.sport}/><span className="badge">{status}</span></div><h2>{goal.title}</h2><p className="muted">{shortDate(goal.start)} a {shortDate(goal.end)}</p>
        {criteria.map(c => <div className="goal-progress" key={c.label}><div className="line-row"><span>{c.label}</span><strong>{number(c.value, c.label === 'Distância' ? 1 : 0)} / {number(c.target)} {c.unit}</strong></div><div className="progress" role="progressbar" aria-label={c.label} aria-valuenow={Math.round(Math.min(100, c.value / c.target * 100))}><span style={{width: `${Math.min(100,c.value/c.target*100)}%`}}/></div></div>)}
        <details><summary>{eligible.length} treinos contribuíram</summary>{eligible.length > 0 && <WorkoutRows rows={eligible}/>}</details>{status === 'Ativa' && <button className="text-button" onClick={() => change(s => ({...s, goals: s.goals.map(g => g.id === goal.id ? {...g, canceled: true} : g)}))}>Cancelar meta</button>}
      </article>
    })}</div>
    {open && <Modal title="Nova meta esportiva" close={() => setOpen(false)}><form className="stack" onSubmit={save}><label>Título<input name="title" required maxLength={80} placeholder="Ex. Correr 30 km no mês"/></label><label>Modalidade<Select name="sport" value={goalSport} onChange={event=>setGoalSport(event.target.value as Sport)}>{sports.map(s => <option key={s}>{s}</option>)}</Select></label><div className="form-grid"><label>Início<input type="date" name="start" defaultValue={today} required/></label><label>Fim<input type="date" name="end" defaultValue={day(30, state.settings.zone)} required/></label></div><div className="form-grid three">{sportTracksDistance(goalSport) && <label>Distância (km)<input name="km" type="number" min="0" step=".1"/></label>}<label>Treinos<input name="count" type="number" min="0" step="1"/></label><label>Tempo (min)<input name="minutes" type="number" min="0" step="1"/></label></div>{error && <p className="info danger" role="alert">{error}</p>}<div className="actions"><button className="button secondary" type="button" onClick={() => setOpen(false)}>Cancelar</button><button className="button primary">Criar meta</button></div></form></Modal>}
  </>
}

function medalsFor(workouts: Workout[]) {
  return sports.flatMap(sport => {
    const tracksDistance = sportTracksDistance(sport)
    const valid = workouts.filter(w => w.sport === sport && (w.quality === 'verified' || (!tracksDistance && w.quality === 'manual')))
    const distance = valid.reduce((v,w) => v + w.distance, 0) / 1000
    const time = valid.reduce((v,w) => v + w.seconds, 0) / 60
    return [
      {group: `${sport} · Frequência`, value: valid.length, unit: 'treinos', levels: [1, 3, 5, 10, 20, 35, 50]},
      ...(tracksDistance ? [{group: `${sport} · Distância acumulada`, value: distance, unit: 'km', levels: [1, 5, 10, 25, 50, 75, 100]}] : []),
      {group: `${sport} · Tempo acumulado`, value: time, unit: 'min', levels: [15, 30, 60, 90, 120, 300, 600]},
    ]
  })
}

export function MedalsPage() {
  const {state} = useSport()
  const groups = medalsFor(state.workouts)
  const unlocked = groups.reduce((count, g) => count + g.levels.filter(l => l <= g.value).length, 0)
  const total = groups.reduce((count, group) => count + group.levels.length, 0)
  return <><Heading title="Medalhas" subtitle={`${unlocked} de ${total} medalhas conquistadas`} action={<Link className="button secondary" to="/goals">Minhas metas</Link>}/><div className="card-grid">{groups.map(g => <section className="panel roomy" key={g.group}><h2>{g.group}</h2><div className="medal-list">{g.levels.map(n => <div key={n} className={g.value >= n ? 'unlocked' : ''}><Award size={24}/><small>{n} {g.unit}</small><span className="sr-only">{g.value >= n ? 'Desbloqueada' : 'Bloqueada'}</span></div>)}</div></section>)}</div></>
}

export function ProfilePage() {
  const {name} = useParams()
  const premium = usePremiumAccess() === 'premium'
  const {state, change, today} = useSport()
  if (name) {
    const author = state.posts.find(p => p.author === name && !p.mine && !state.blocked.includes(name))
    if (!author) return <Empty icon={UserRound} title="Perfil indisponível"/>
    const following = state.following.includes(name)
    return <><Heading title={name} subtitle="Comunidade SportLife"/><section className="panel roomy"><div className="caption-icon"><div className="avatar large">{author.initials}</div><div><h2>{name}</h2><p>Atleta SportLife</p></div></div><div className="actions"><button className="button primary" onClick={() => change(s => ({...s, following: following ? s.following.filter(a => a !== name) : [...s.following, name]}))}>{following ? 'Deixar de seguir' : 'Seguir atleta'}</button></div></section></>
  }
  const groups = medalsFor(state.workouts)
  const medals = groups.flatMap(g => g.levels.filter(n => n <= g.value).map(n => ({name: g.group, label: `${n} ${g.unit}`}))).slice(0,5)
  const initials = state.settings.name.split(/\s+/).map(x => x[0]).slice(0,2).join('').toUpperCase()
  return <><Heading title="Meu perfil" subtitle="Dados pessoais e conquistas" action={<Link className="button secondary" to="/settings"><Settings size={18}/>Configurações</Link>}/><div className="detail-grid">
    <section className="panel roomy"><div className="caption-icon"><ProfileAvatar initials={initials} large/><div><h2>{state.settings.name}</h2><p>{pagesOpenTesting?'Acesso de teste':premium ? 'Plano Premium' : 'Plano Gratuito'} · {state.settings.private ? 'Perfil privado' : 'Perfil público'}</p></div></div><ProfilePhotoEditor/><div className="recording-metrics"><div><strong>{state.workouts.length}</strong><span>Treinos</span></div><div><strong>{km(state.workouts.reduce((n,w) => n + w.distance, 0))} km</strong><span>Distância</span></div><div><strong>{streakFor(state.workouts, state.settings.zone, today)}</strong><span>Dias seguidos</span></div></div><div className="actions"><Link className="button secondary" to="/history">Ver histórico</Link><Link className="button secondary" to="/records">Ver recordes</Link></div></section>
    <section className="panel roomy"><div className="panel-heading"><h2>Medalhas</h2><Link className="text-button" to="/medals">Ver coleção</Link></div>{medals.length ? medals.map(m => <div className="line-row" key={m.name+m.label}><span><Award size={17}/> {m.name}</span><strong>{m.label}</strong></div>) : <p className="muted">Nenhuma medalha desbloqueada.</p>}</section>
  </div></>
}

export function SettingsPage() {
  const {state, change, message} = useSport()
  const [reset, setReset] = useState(false)
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], {type: 'application/json'}))
    const a = document.createElement('a')
    a.href = url
    a.download = 'sportlife-meus-dados.json'
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  function updateProfile(event: FormEvent<HTMLFormElement>) {
    const form = dataOf(event)
    const name = String(form.get('name')).trim()
    if (!name) return
    const entered = form.get('weight_kg')
    const profileWeightKg = entered ? Number(entered) : null
    if (profileWeightKg !== null && !isProfileWeight(profileWeightKg)) {
      message('Informe um peso dentro dos limites indicados.')
      return
    }
    const zone = String(form.get('zone'))
    const nav = form.get('nav') === 'top' ? 'top' : 'bottom'
    change(s => ({...s, settings: {...s.settings, name, zone, nav, profileWeightKg, region:{country:String(form.get('country')||''),uf:String(form.get('uf')||''),cityId:String(form.get('cityId')||'')}, favoriteSport:favorite(form.get("favoriteSport"))}}))
    message('Preferências salvas.')
  }
  return <><Heading title="Configurações" subtitle="Preferências e dados pessoais"/><div className="detail-grid">
    <section className="panel roomy"><h2>Perfil e preferências</h2><form className="stack" onSubmit={updateProfile}>
      <label>Nome de exibição<input name="name" defaultValue={state.settings.name} maxLength={60} required/></label><label>Fuso horário<Select name="zone" defaultValue={state.settings.zone}>{['America/Sao_Paulo','America/Manaus','America/Fortaleza','America/Recife','America/Rio_Branco','Europe/Lisbon','UTC'].map(zone => <option key={zone}>{zone}</option>)}</Select></label>
      <ProfileWeightField weightKg={state.settings.profileWeightKg}/><FavoriteSport key={state.settings.favoriteSport} initial={state.settings.favoriteSport}/>
      <Region initial={state.settings.region}/><label>Navegação no celular<Select name="nav" defaultValue={state.settings.nav}><option value="bottom">Inferior</option><option value="top">Superior</option></Select></label><button className="button primary">Salvar preferências</button>
    </form>
    <div className="stack compact">{(['private','audio','vibration','notifications'] as const).map(key => <label className="check-line" key={key}><input type="checkbox" checked={state.settings[key]} onChange={e => change(s => ({...s, settings: {...s.settings, [key]: e.target.checked}}))}/>{{private:'Perfil privado',audio:'Aviso de voz a cada quilômetro',vibration:'Vibração durante o treino',notifications:'Notificações no app'}[key]}</label>)}<label className="check-line"><input type="checkbox" disabled={!state.settings.audio} checked={!!state.settings.announcePace} onChange={e=>{const on=e.target.checked;change(s=>({...s,settings:{...s.settings,announcePace:on}}))}}/>Incluir o pace no aviso por quilômetro</label></div></section>
    <div className="stack"><section className="panel roomy"><h2>Dados de saúde</h2><Link className="text-button" to="/wellness?tab=dados">Abrir consentimento e privacidade</Link></section><section className="panel roomy"><h2>Seus dados</h2><p className="muted">{import.meta.env.MODE==='github-pages' ? 'Seus registros pessoais ficam na sua conta.' : 'A demonstração guarda os registros neste navegador.'}</p><div className="actions"><button className="button secondary" onClick={download}>Exportar JSON</button>{import.meta.env.MODE==='github-pages' ? <Link className="button secondary" to="/account">Minha conta</Link> : <button className="button secondary" onClick={() => setReset(true)}>Limpar dados locais</button>}{location.protocol !== 'file:' && import.meta.env.MODE!=='github-pages' && <>
      <Link className="text-button" to="/login">Entrar na conta</Link>
      {import.meta.env.PROD && <><a className="text-button" href={import.meta.env.BASE_URL + 'SportLife.html'} download>Baixar app para abrir offline</a><a className="text-button" href={import.meta.env.BASE_URL + 'sportlife-fonte.tar.gz'} download>Baixar fonte do app web</a></>}
    </>}</div></section></div>
    </div>{reset && <Modal title="Limpar dados locais?" close={() => setReset(false)}><p>Seus registros e preferências deste navegador serão excluídos. Os dados de exemplo serão repostos.</p><div className="actions"><button className="button secondary" onClick={() => setReset(false)}>Cancelar</button><button className="button primary" onClick={() => {localStorage.removeItem('sportlife-workout-checkpoint'); clearProfilePhoto(); change(() => initialState()); setReset(false); message('Demonstração reiniciada.')}}>Limpar</button></div></Modal>}</>
}

export function NotificationsPage() {
  const {state, change} = useSport()
  return <><Heading title="Notificações" subtitle="Interações e lembretes do SportLife." action={<button className="button secondary" disabled={!state.notices.some(n => !n.read)} onClick={() => change(s => ({...s, notices: s.notices.map(n => ({...n, read: true}))}))}>Marcar todas como lidas</button>}/><section className="panel roomy">{state.notices.length ? state.notices.map(n => <Link key={n.id} to={n.to} className="notice-row" onClick={() => change(s => ({...s, notices: s.notices.map(i => i.id === n.id ? {...i, read: true} : i)}))}><span className="icon-tile rose"><Bell size={18}/></span><span><strong>{n.title}</strong><small>{n.description}</small></span>{!n.read && <span className="badge rose">Nova</span>}</Link>) : <Empty icon={Bell} title="Nenhuma notificação"/>}</section></>
}

const freeFeatures = [
  'Gravação de atividades por GPS',
  'Histórico básico de treinos',
  'Feed da comunidade e clubes públicos',
  'Registro de hidratação',
]

const premiumFeatures = [
  {
    icon: HeartPulse,
    tone: 'rose',
    title: 'Cuidado com sua saúde',
    description: 'Registre sono, humor e dor no check-in diário.',
  },
  {
    icon: Dumbbell,
    tone: 'rose',
    title: 'Planos de treino por modalidade e nível',
    description: 'Escolha um plano e leve as sessões para a Agenda com a duração prevista de cada uma.',
  },
  {
    icon: Utensils,
    tone: 'amber',
    title: 'Nutrição avançada',
    description: 'Ajuste porções, confira calorias e macronutrientes e adicione os alimentos à lista de compras.',
  },
  {
    icon: Zap,
    tone: 'green',
    title: 'Prontidão para treinar',
    description: 'Consulte a estimativa diária de prontidão, de 0 a 100, baseada em sono, humor, dor e hidratação.',
  },
  {
    icon: History,
    tone: 'violet',
    title: 'Histórico completo de saúde',
    description: 'Consulte os últimos 7 ou 30 dias e o arquivo mensal. Compare seus registros de sono com as corridas por GPS.',
  },
]

export function SubscriptionPage() {
  const access=usePremiumAccess()
  return <>
    <Heading title="Gratuito e Premium" subtitle={pagesOpenTesting?"Todos os recursos Premium estão liberados gratuitamente durante os testes.":"Compare os recursos do SportLife."}/>
    <div className="subscription-grid">
      <section className="panel light-panel roomy subscription-plan" aria-labelledby="free-plan-title">
        <div className="subscription-plan-header">
          <span className="icon-tile green"><Activity size={22} aria-hidden="true"/></span>
          <div><h2 id="free-plan-title">Gratuito</h2><p>{access==='premium'?'Recursos essenciais':'Seus recursos gratuitos'}</p></div>
        </div>
        <ul className="subscription-free-list">{freeFeatures.map(feature => <li key={feature}>
          <Check size={17} aria-hidden="true"/><span>{feature}</span>
        </li>)}</ul>
      </section>
      <section className="panel roomy premium-card subscription-plan" aria-labelledby="premium-plan-title">
        <div className="subscription-plan-header">
          <span className="icon-tile amber"><Crown size={22} aria-hidden="true"/></span>
          <div><h2 id="premium-plan-title">SportLife Premium</h2><p>Inclui todos os recursos do Gratuito</p></div>
        </div>
        {!pagesOpenTesting&&<div className="subscription-price">
          <span className="badge rose">Preço promocional</span>
          <p><strong>{priceInReais(premiumOffer.promoCents)}</strong> <span>por mês</span></p>
          <p className="muted">Preço normal <s>{priceInReais(premiumOffer.regularCents)}</s> por mês</p>
        </div>}
        <ul className="subscription-benefits">{premiumFeatures.map(({icon: Icon, tone, title, description}) => <li key={title}>
          <span className={`icon-tile ${tone}`}><Icon size={19} aria-hidden="true"/></span>
          <div><h3>{title}</h3><p>{description}</p></div>
        </li>)}</ul>
        <p className="subscription-status">{pagesOpenTesting?'Acesso gratuito durante os testes.':access==='premium'?'Premium ativo na sua conta.':'A contratação ainda está em preparação.'}</p>
      </section>
    </div>
  </>
}

export { AuthPage } from './auth'
