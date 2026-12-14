import { accountRequest as request, type AccountProfile } from './account-client'
import { useEffect, useState, type FormEvent } from 'react'
import { Activity, Crosshair, Droplet, LockKeyhole, LogOut, Plus, Shield } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Brand } from './brand'
import { takeScheduleReminder } from './schedule-calendar.mjs'
import { localDay, pace, sports, sportTracksDistance } from './domain.mjs'
import { formatClock, km, number, shortDate, shortTime, uid, type Point, type Sport } from './model'
import { dataOf, Empty, Heading, Modal, Select, SportIcon } from './ui'
import { SavedWorkoutMap, WorkoutPage } from './workout'
import { Skeleton, SkeletonHeading, SkeletonLoad, SkeletonRows } from './skeleton'

type RemoteWorkout = {id: string; title: string; sport: Sport; date: string; seconds: number; distance: number; quality: string}
type Water = {id: string; ml: number; reversed_at?: string}
type Configuration = {flags:{manual_workout?:boolean};entitlements:string[];maintenance_message:string;staff_panel?:boolean}
type AccountPost = {id:string;body:string;created_at:string;mine:boolean}
type AccountSession = {id:string;created_at:string|null;expires_at:string;current:boolean}

function AccountLoading() {
  return <SkeletonLoad label="Carregando sua conta…">
    <SkeletonHeading/>
    <div className="detail-grid">
      <div className="panel roomy"><Skeleton width="48%" height={18}/><SkeletonRows/></div>
      <div className="panel roomy skeleton-lines"><Skeleton width="55%" height={18}/><Skeleton width="36%" height={38}/><Skeleton height={42}/></div>
    </div>
  </SkeletonLoad>
}

export function AccountPage() {
  const [account,setAccount] = useState<AccountProfile>()
  const [config,setConfig] = useState<Configuration>()
  const [workouts,setWorkouts] = useState<RemoteWorkout[]>([])
  const [water,setWater] = useState<Water[]>([])
  const [cursor,setCursor] = useState<string|null>(null)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const [loadingMore,setLoadingMore] = useState(false)
  const [adding,setAdding] = useState(false)
  const [manualSport,setManualSport] = useState<Sport>('Corrida')
  const [modalError,setModalError] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    let canceled=false
    async function load() {
      try {
        const profile=await request<AccountProfile>('profile')
        if(canceled)return
        if(!profile.onboarded) {navigate('/onboarding',{replace:true});return}
        const reminder=takeScheduleReminder()
        if(reminder) {navigate(reminder,{replace:true});return}
        const [rows,logs]=await Promise.all([request<{items:RemoteWorkout[];cursor:string|null}>('workouts'),request<{items:Water[]}>('wellness/water')])
        if(canceled)return
        setWorkouts(rows.items);setCursor(rows.cursor);setWater(logs.items);setAccount(profile)
      } catch (issue) {if(!canceled)setError(issue instanceof Error?issue.message:'Conta indisponível.')}
    }
    load()
    return ()=>{canceled=true}
  },[navigate])
  useEffect(()=>{
    if(!account)return
    let canceled=false
    const synchronize=()=>request<Configuration>('configuration').then(value=>{if(!canceled)setConfig(value)}).catch(()=>{
      if(!canceled)setConfig(value=>value?.staff_panel?{...value,staff_panel:false}:value)
    })
    synchronize()
    const timer=window.setInterval(synchronize,30000)
    window.addEventListener('focus',synchronize)
    return ()=>{canceled=true;window.clearInterval(timer);window.removeEventListener('focus',synchronize)}
  },[account])
  const manualEnabled=config?.flags.manual_workout!==false
  async function update(fn:()=>Promise<void>, onError=setError) {
    if(busy)return
    setBusy(true);onError('')
    try {await fn()}
    catch(issue){onError(issue instanceof Error?issue.message:'Tente novamente.')}
    finally {setBusy(false)}
  }
  function addWorkout(e:FormEvent<HTMLFormElement>) {
    const f=dataOf(e)
    update(async()=>{
      const item=await request<RemoteWorkout>('workouts','POST',{id:uid(),title:String(f.get('title')),sport:String(f.get('sport')),date:new Date(String(f.get('date'))).toISOString(),seconds:Number(f.get('minutes'))*60,distance:Math.round(Number(f.get('km'))*1000),source:'manual',points:[]})
      setWorkouts(rows=>[item,...rows].sort((a,b)=>b.date.localeCompare(a.date)))
      setAdding(false)
    },setModalError)
  }
  async function loadMore() {
    if (busy || !cursor) return
    setLoadingMore(true)
    await update(async () => {
      const page = await request<{items:RemoteWorkout[];cursor:string|null}>('workouts?cursor='+encodeURIComponent(cursor))
      setWorkouts(rows => [...rows, ...page.items.filter(item => !rows.some(row => row.id === item.id))])
      setCursor(page.cursor)
    })
    setLoadingMore(false)
  }

  return <div className="account-layout"><header className="account-header"><Brand compact/><Link className="text-button" to="/">Demonstração</Link></header><main className="account-main">
    {!account ? error ? <Empty icon={LockKeyhole} title="Área de conta" detail={error} action={<Link className="button secondary" to="/login">Entrar</Link>}/> : <AccountLoading/> : <>
      <Heading title={account.display_name} subtitle="Resumo da conta" action={<div className="actions"><Link className="button secondary" to="/onboarding">Editar perfil</Link><Link className="button secondary" to="/account/wellness">Saúde</Link><Link className="button secondary" to="/schedule">Agenda</Link><button className="button secondary" disabled={busy} onClick={()=>update(async()=>{await request('auth/logout','POST',{});navigate('/login')})}><LogOut size={17}/>Sair</button></div>}/>
      {error && <p className="info danger" role="alert">{error}</p>}
      {config?.staff_panel===true && <p className="account-staff-shortcut">
        <a className="button secondary" href="/api/staff-panel/view"><Shield size={17} aria-hidden="true"/>Painel administrativo</a>
      </p>}
      {config?.maintenance_message && <p className="info" role="status">{config.maintenance_message}</p>}
      {Boolean(config?.entitlements.length) && <p className="info">Benefícios disponíveis {config?.entitlements.join(', ')}</p>}
      <div className="detail-grid"><section className="panel roomy"><h2>Atividades da conta</h2>
      <div className="actions"><Link className="button primary" to="/account/workout"><Crosshair size={17}/>Gravar com GPS</Link>{manualEnabled&&<button className="button secondary" onClick={()=>{setModalError('');setManualSport('Corrida');setAdding(true)}}><Plus size={17}/>Treino manual</button>}</div>
      {workouts.length?workouts.map(w=><Link to={`/account/workouts/${w.id}`} className="notice-row" key={w.id}><SportIcon sport={w.sport}/><span><strong>{w.title}</strong><small>{shortDate(w.date)} · {sportTracksDistance(w.sport) && `${km(w.distance)} km · `}{shortTime(w.seconds)}</small></span><span className="badge">{w.quality==='manual'?'Manual':w.quality==='verified'?'GPS':'Em revisão'}</span></Link>):<p className="muted">Nenhuma atividade registrada nesta conta.</p>}
      {loadingMore && <SkeletonLoad label="Carregando mais atividades…"><SkeletonRows count={2}/></SkeletonLoad>}
      {cursor && <button className="button secondary" disabled={busy} onClick={loadMore}>Ver mais</button>}
      </section><section className="panel roomy"><div className="caption-icon"><span className="icon-tile blue"><Droplet size={20}/></span><div><h2>Hidratação</h2><p>Registros de hoje</p></div></div><div className="water-amount"><strong>{number(water.filter(v=>!v.reversed_at).reduce((n,v)=>n+v.ml,0))}</strong><span> ml</span></div><div className="actions">{[250,500].map(ml=><button key={ml} className="button water-button" disabled={busy} onClick={()=>update(async()=>{const id=uid();await request('wellness/water','POST',{id,ml,day:localDay(new Date(),account.timezone)});setWater(w=>[{id,ml},...w])})}><Plus size={16}/>{ml} ml</button>)}</div>
      <button className="text-button" disabled={busy || !water.some(w=>!w.reversed_at)} onClick={()=>update(async()=>{const id=water.find(w=>!w.reversed_at)?.id;if(!id)return;await request(`wellness/water/${id}/reverse`,'POST',{});setWater(w=>w.map(v=>v.id===id?{...v,reversed_at:new Date().toISOString()}:v))})}>Desfazer último registro</button></section></div>
      <AccountCommunity/>
      {account.password_login && <AccountPasswordChange/>}
      <AccountSessions/>
      <div className="actions"><Link className="text-button" to="/delete-account">Excluir conta</Link></div>
    </>}
    {adding && <Modal title="Treino manual" close={()=>setAdding(false)}><form className="stack" onSubmit={addWorkout}><label>Título<input name="title" required maxLength={80}/></label><label>Modalidade<Select name="sport" value={manualSport} onChange={event=>setManualSport(event.target.value as Sport)}>{sports.map(s=><option key={s}>{s}</option>)}</Select></label><label>Data e hora<input name="date" type="datetime-local" required/></label><div className="form-grid">{sportTracksDistance(manualSport) && <label>Distância (km)<input type="number" min={0} max={1000} step=".01" inputMode="decimal" name="km" required/></label>}<label>Tempo ativo (min)<input type="number" min={1} max={1440} inputMode="numeric" name="minutes" required/></label></div>{modalError && <p className="info danger" role="alert">{modalError}</p>}<div className="actions"><button type="button" className="button secondary" onClick={()=>setAdding(false)}>Cancelar</button><button className="button primary" disabled={busy}>Salvar treino</button></div></form></Modal>}
  </main></div>
}

export function StaffPanelPage() {
  const [origin,setOrigin] = useState<string | null>()

  useEffect(() => {
    let active = true
    let pending = false
    const check = async () => {
      if (pending) return
      pending = true
      try {
        const result = await request<{origin:string}>('staff-panel')
        const url = new URL(result.origin)
        const allowed = url.origin === result.origin && url.origin !== location.origin && url.protocol === location.protocol
        if (active) setOrigin(allowed ? url.origin : null)
      } catch {
        if (active) setOrigin(null)
      } finally {
        pending = false
      }
    }
    check()
    const timer = window.setInterval(check,30000)
    window.addEventListener('focus',check)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('focus',check)
    }
  },[])

  return <main className="account-layout staff-panel">
    <header className="account-header">
      <Link className="text-button" to="/account">Voltar à conta</Link>
      {origin && <a className="text-button" href={origin} target="_blank" rel="noreferrer">Abrir em outra aba</a>}
    </header>
    {origin
      ? <iframe className="staff-panel-frame" title="SportLife Admin" src={origin+'/embedded'}
          sandbox="allow-forms allow-scripts allow-same-origin" allow="clipboard-write" referrerPolicy="no-referrer"/>
      : <div className="account-main">
          {origin===undefined
            ? <SkeletonLoad label="Verificando acesso…"><SkeletonHeading/><SkeletonRows count={3}/></SkeletonLoad>
            : <Empty icon={LockKeyhole} title="Página indisponível"/>}
        </div>}
  </main>
}

function AccountPasswordChange() {
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState('')
  function close() {
    setOpen(false)
    setError('')
    if (state === 'sent') setState('idle')
  }
  async function send() {
    if (state !== 'idle') return
    setState('sending')
    setError('')
    try {
      await request('auth/password-change','POST',{})
      setState('sent')
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Não foi possível enviar o link.')
      setState('idle')
    }
  }
  return <section className="panel roomy">
    <h2>Segurança da conta</h2>
    <div className="actions"><button type="button" className="button secondary" onClick={()=>setOpen(true)}><LockKeyhole size={17} aria-hidden="true"/>Trocar senha</button></div>
    {open && <Modal title="Trocar senha" close={close}>
      {state === 'sent' ? <p role="status">Confira o e-mail para abrir o link de troca de senha.</p>
        : <p>Enviaremos um link ao e-mail cadastrado na sua conta. As sessões serão encerradas após a troca.</p>}
      {error && <p className="info danger" role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="button secondary" disabled={state === 'sending'} onClick={close}>{state === 'sent' ? 'Concluir' : 'Cancelar'}</button>
        {state !== 'sent' && <button type="button" className="button primary" disabled={state === 'sending'} onClick={send}>{state === 'sending' ? 'Enviando…' : 'Enviar link por e-mail'}</button>}
      </div>
    </Modal>}
  </section>
}

function AccountSessions() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [sessions, setSessions] = useState<AccountSession[]>()
  const [error, setError] = useState('')
  const [pending, setPending] = useState<string>()
  useEffect(() => {
    if (!open) return
    let active = true
    request<{items:AccountSession[]}>('sessions').then(result=>{
      if (active) {setSessions(result.items);setError('')}
    }).catch(issue=>{if(active)setError(issue.message)})
    return ()=>{active=false}
  },[open])
  async function revoke(session: AccountSession) {
    setPending(session.id)
    setError('')
    try {
      await request('sessions/'+encodeURIComponent(session.id),'DELETE')
      if (session.current) navigate('/login')
      else setSessions(value=>value?.filter(item=>item.id!==session.id))
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Não foi possível encerrar a sessão.')
    } finally {setPending(undefined)}
  }
  return <details className="panel roomy account-community" onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>Sessões ativas</summary>
    {open && <>
      {error && <p className="info danger" role="alert">{error}</p>}
      {!sessions && !error && <SkeletonLoad label="Carregando sessões…"><SkeletonRows count={2}/></SkeletonLoad>}
      {sessions?.map(session=><div className="notice-row" key={session.id}>
        <LockKeyhole size={18} aria-hidden="true"/>
        <span><strong>{session.current?'Sessão atual':session.created_at?'Outra sessão':'Sessão anterior'}</strong>
          <small>{session.created_at && `Iniciada em ${shortDate(session.created_at)} · `}Expira em {shortDate(session.expires_at)}</small></span>
        <button type="button" className="button secondary" disabled={Boolean(pending)} onClick={()=>revoke(session)}>{pending===session.id?'Encerrando…':'Encerrar sessão'}</button>
      </div>)}
    </>}
  </details>
}

export function AccountWorkoutRecorder() {
  const [account, setAccount] = useState<AccountProfile>()
  const [error, setError] = useState('')
  const navigate = useNavigate()
  useEffect(() => {
    let active = true
    request<AccountProfile>('profile').then(profile => {
      if (!active) return
      if (profile.onboarded) setAccount(profile)
      else navigate('/onboarding', {replace: true})
    }).catch(issue => { if (active) setError(issue.message) })
    return () => { active = false }
  }, [navigate])
  return <main className="account-main account-recorder">
    <Link className="button secondary account-back" to="/account">Histórico da conta</Link>
    {account ? <WorkoutPage key={account.user_id} account={account}/>
      : error ? <Empty icon={LockKeyhole} title="Área de conta" detail={error} action={<Link className="button secondary" to="/login">Entrar</Link>}/>
      : <SkeletonLoad label="Preparando o gravador de treinos…">
        <SkeletonHeading/>
        <div className="detail-grid">
          <div className="panel roomy">
            <Skeleton width="36%" height={18}/>
            <div className="sport-grid">{sports.slice(0,4).map(sport => <Skeleton key={sport} height={64}/>)}</div>
            <Skeleton width="62%" height={44}/>
          </div>
          <div className="panel roomy skeleton-lines"><Skeleton width="64%" height={18}/><Skeleton width="45%"/><Skeleton width="38%"/></div>
        </div>
      </SkeletonLoad>}
  </main>
}

export function AccountWorkoutDetail() {
  const {id} = useParams()
  const [workout, setWorkout] = useState<RemoteWorkout & {points: Point[]}>()
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    setWorkout(undefined)
    setError('')
    request<RemoteWorkout & {points: Point[]}>(`workouts/${encodeURIComponent(id ?? '')}`).then(value => {
      if (active) setWorkout(value)
    }).catch(issue => { if (active) setError(issue.message) })
    return () => { active = false }
  }, [id])
  const back = <Link className="button secondary" to="/account">Histórico da conta</Link>
  return <main className="account-main">
    {workout ? <>
      <Heading title={workout.title} subtitle={`${workout.sport} · ${shortDate(workout.date)}`} action={back}/>
      <section className="panel roomy">
        <div className="panel-heading"><div className="caption-icon"><SportIcon sport={workout.sport}/><h2>Resumo do treino</h2></div><span className="badge">Privado</span></div>
        <div className="recording-metrics">
          {sportTracksDistance(workout.sport) && <div><strong>{km(workout.distance)} km</strong><span>Distância</span></div>}
          <div><strong>{formatClock(workout.seconds)}</strong><span>Tempo ativo</span></div>
          {sportTracksDistance(workout.sport) && <div><strong>{pace(workout.seconds, workout.distance)}</strong><span>Pace (min/km)</span></div>}
        </div>
        <SavedWorkoutMap sport={workout.sport} points={workout.points}/>
      </section>
    </> : error ? <Empty icon={Activity} title="Atividade indisponível" detail={error} action={back}/>
      : <SkeletonLoad label="Carregando atividade…">
        <SkeletonHeading/>
        <div className="panel roomy">
          <Skeleton width="min(13rem, 55%)" height={18}/>
          <div className="recording-metrics">{[0,1,2].map(metric => <Skeleton key={metric} height={55}/>)}</div>
          <Skeleton height="clamp(10rem, 34dvh, 18rem)"/>
        </div>
      </SkeletonLoad>}
  </main>
}

function AccountCommunity(){
  const [posts,setPosts]=useState<AccountPost[]>()
  const [open,setOpen]=useState(false)
  const [busy,setBusy]=useState(false)
  const [refreshing,setRefreshing]=useState(false)
  const [error,setError]=useState('')
  const [reported,setReported]=useState<string[]>([])
  async function refresh(){
    setRefreshing(true)
    try {setPosts((await request<{items:AccountPost[]}>('posts')).items);setError('')}
    catch(issue){setError(issue instanceof Error?issue.message:'Não foi possível carregar as publicações.')}
    finally {setRefreshing(false)}
  }
  useEffect(()=>{if(open)refresh()},[open])
  async function publish(e:FormEvent<HTMLFormElement>){
    const form=e.currentTarget
    const body=String(dataOf(e).get('body')??'').trim()
    if(!body)return
    setBusy(true)
    try {await request('posts','POST',{body});form.reset();await refresh()}
    catch(issue){setError(issue instanceof Error?issue.message:'Não foi possível publicar.')}
    finally{setBusy(false)}
  }
  async function report(id:string){
    setBusy(true)
    try {await request(`posts/${id}/reports`,'POST',{reason_code:'other'});setReported(list=>[...list,id]);setError('')}
    catch(issue){setError(issue instanceof Error?issue.message:'Não foi possível denunciar.')}
    finally{setBusy(false)}
  }
  return <details className="panel roomy account-community" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>Comunidade das contas autenticadas</summary>
    {open&&<><form className="stack" onSubmit={publish}><label>Publicação visível na comunidade<textarea name="body" maxLength={600} required/></label><button className="button secondary" disabled={busy || refreshing}>Publicar</button></form>
    {error&&<p className="info danger" role="alert">{error}</p>}
    <button className="text-button" type="button" disabled={busy || refreshing} onClick={refresh}>Atualizar publicações</button>
    {(refreshing || (!posts && !error)) && !posts?.length && <SkeletonLoad label="Carregando publicações…"><SkeletonRows count={2}/></SkeletonLoad>}
    {!refreshing && posts?.length === 0 && <p className="muted">Nenhuma publicação na comunidade.</p>}
    {posts?.map(post=><article className="post-card" key={post.id}><small>{post.mine?'Sua publicação':shortDate(post.created_at)}</small><p>{post.body}</p>
        {!post.mine&&<button className="text-button" disabled={busy||reported.includes(post.id)} onClick={()=>report(post.id)}>{reported.includes(post.id)?'Denúncia registrada':'Denunciar para revisão'}</button>}</article>)}</>}
  </details>
}
