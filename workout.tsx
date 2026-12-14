import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Activity, ArrowLeft, CircleCheck, Clock3, Crosshair, Flag, MapPin, Pause, Play, RotateCcw, Route, Timer, Trash2, TrendingUp } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { activeCalories, bestContinuous, isProfileWeight, measure, offsetDay, pace, routeCoordinates, sportEstimatesCalories, sports, sportSupportsGps, sportTracksDistance } from './domain.mjs'
import { formatClock, km, number, shortDate, shortTime, uid, workoutDay, type Point, type Sport, type Workout } from './model'
import { useSport } from './store'
import { dataOf, Empty, Heading, Modal, PillTabs, Select, SportIcon } from './ui'
import { WeeklyChart, WorkoutRows } from './dashboard'
import { accountRequest, type AccountProfile } from './account-client'
import { WorkoutMap } from './workout-map'

type Session = {
  id: string; sport: Sport; started: string; elapsed: number; mode: 'gps' | 'manual';
  status: 'recording' | 'paused' | 'review'; segment: number; points: Point[]; reviewTitle?: string; manualKm?: number;
}
const checkpointKey = 'sportlife-workout-checkpoint'
const accountCheckpointKey = (accountId: string) => `${checkpointKey}:${accountId}`
export function clearAccountWorkoutCheckpoint(accountId: string) {
  localStorage.removeItem(accountCheckpointKey(accountId))
}
const gpsOptions = {enableHighAccuracy: true, timeout: 12000, maximumAge: 0}
const gpsBlocked = 'Localização bloqueada. Libere o acesso nas configurações do navegador ou do aparelho.'

function toPoint(position: GeolocationPosition, segment: number, active: number): Point {
  const {latitude, longitude, accuracy, altitude} = position.coords
  return {ts: Math.round(position.timestamp), lat: latitude, lon: longitude, accuracy, alt: altitude, segment, active}
}

function useGpsPermission(gpsSupported: boolean) {
  const [permission, setPermission] = useState<PermissionState | 'unknown'>('unknown')
  useEffect(() => {
    if (!gpsSupported || !navigator.permissions) return
    let active = true
    let status: PermissionStatus | undefined
    const sync = () => { if (status) setPermission(status.state) }
    navigator.permissions.query({name: 'geolocation'}).then(result => {
      if (!active) return
      status = result
      sync()
      status.addEventListener('change', sync)
      window.addEventListener('focus', sync)
      document.addEventListener('visibilitychange', sync)
    }).catch(() => {})
    return () => {
      active = false
      status?.removeEventListener('change', sync)
      window.removeEventListener('focus', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [gpsSupported])
  return [permission, setPermission] as const
}

function restore(key: string): Session | null {
  try {
    const cached = JSON.parse(localStorage.getItem(key) || 'null') as Session | null
    return cached?.status === 'recording' ? {...cached, status: 'paused'} : cached
  } catch { return null }
}

export function SavedWorkoutMap({sport, points}: {sport: Sport; points: Point[]}) {
  const sections = useMemo(() => routeCoordinates(measure(sport, points).sections), [points, sport])
  return sections.length ? <WorkoutMap sections={sections}/> : null
}

function RoutePlot({points}: {points: Point[]}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const surface = canvas.current
    const ctx = surface?.getContext('2d')
    if (!surface || !ctx || !points.length) return
    const width = surface.width
    const height = surface.height
    ctx.clearRect(0, 0, width, height)
    const group = points.filter(p => p.accuracy <= 40)
    if (group.length < 2) return
    const bounds = group.reduce((acc, p) => ({
      west: Math.min(acc.west, p.lon), east: Math.max(acc.east, p.lon), south: Math.min(acc.south, p.lat), north: Math.max(acc.north, p.lat),
    }), {west: Infinity, east: -Infinity, south: Infinity, north: -Infinity})
    const cos = Math.cos(group[0].lat * Math.PI / 180)
    const scale = Math.min((width - 58) / Math.max(.0001, (bounds.east - bounds.west) * cos), (height - 58) / Math.max(.0001, bounds.north - bounds.south))
    const x = (p: Point) => width / 2 + (p.lon - (bounds.west + bounds.east) / 2) * cos * scale
    const y = (p: Point) => height / 2 - (p.lat - (bounds.south + bounds.north) / 2) * scale
    const palette = getComputedStyle(surface)
    const normalPaceColor = `hsl(${palette.getPropertyValue('--primary')})`
    const fastPaceColor = `hsl(${palette.getPropertyValue('--secondary')})`
    ctx.lineWidth = 5
    ctx.lineCap = 'round'
    for (let i = 1; i < group.length; i++) {
      const previous = group[i - 1]
      const current = group[i]
      if (previous.segment !== current.segment || current.ts - previous.ts > 35000 || current.ts <= previous.ts) continue
      const step = measure('Ciclismo', [{...previous, active: 0}, {...current, active: 1}])
      if (step.suspicious) continue
      ctx.strokeStyle = (step.lastSpeed ?? 0) >= 13 ? fastPaceColor : normalPaceColor
      ctx.beginPath()
      ctx.moveTo(x(previous), y(previous))
      ctx.lineTo(x(current), y(current))
      ctx.stroke()
    }
  }, [points])
  return <canvas className="route-plot" width={960} height={350} ref={canvas} aria-label="Desenho do trajeto capturado, sem mapa base"/>
}

function useRestTimer() {
  const [remaining, setRemaining] = useState(60)
  const [until, setUntil] = useState(0)
  const [ended, setEnded] = useState(false)
  useEffect(() => {
    if (!until) return
    function tick() {
      const next = Math.max(0, Math.ceil((until - Date.now()) / 1000))
      setRemaining(next)
      if (!next) { setUntil(0); setEnded(true) }
    }
    const interval = window.setInterval(tick, 250)
    return () => window.clearInterval(interval)
  }, [until])
  return {
    remaining, running: Boolean(until), ended,
    toggle: () => { setEnded(false); if (until) setUntil(0); else if (remaining) setUntil(Date.now() + remaining * 1000) },
    reset: () => { setUntil(0); setRemaining(60); setEnded(false) },
  }
}

export function WorkoutPage({account}: {account?: Pick<AccountProfile, 'user_id' | 'weight_kg'>}) {
  const {state, change, message, saveWorkout, cloudUid} = useSport()
  const navigate = useNavigate()
  const accountId = account?.user_id
  const owner = accountId || cloudUid
  const recoveryKey = owner ? accountCheckpointKey(owner) : checkpointKey
  const [session, setSession] = useState(() => restore(recoveryKey))
  const [sport, setSport] = useState<Sport>(session?.sport ?? 'Corrida')
  const portable = location.protocol === 'file:'
  const gpsSupported = !portable && window.isSecureContext && Boolean(navigator.geolocation)
  const [mode, setMode] = useState<'GPS' | 'Sem trajeto'>(portable ? 'Sem trajeto' : 'GPS')
  const [permission, setPermission] = useGpsPermission(gpsSupported)
  const [requesting, setRequesting] = useState(false)
  const [gpsStatus, setGpsStatus] = useState<'waiting' | 'ready' | 'weak' | 'unavailable' | 'blocked'>('waiting')
  const [elapsed, setElapsed] = useState(session?.elapsed ?? 0)
  const [discard, setDiscard] = useState(false)
  const [showRest, setShowRest] = useState(false)
  const [showExercise, setShowExercise] = useState(false)
  const [previewPosition, setPreviewPosition] = useState<GeolocationPosition>()
  const [previewError, setPreviewError] = useState('')
  const [locatingPreview, setLocatingPreview] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const runningSince = useRef<number>(0)
  const lastKm = useRef(0)
  const requestToken = useRef<symbol | null>(null)
  const previewRequest = useRef<symbol | null>(null)
  const gpsHeading = useRef<HTMLHeadingElement>(null)
  const rest = useRestTimer()
  const running = session?.status === 'recording'
  const recordingMode = session?.mode
  const gpsScreen = recordingMode === 'gps' && session?.status !== 'review'
  const activeSport = session?.sport ?? sport
  const canRecordRoute = sportSupportsGps(sport)
  const tracksDistance = sportTracksDistance(activeSport)
  const estimatesCalories = sportEstimatesCalories(activeSport)
  const preparing = !session
  const locatePreview = useCallback(() => {
    if (previewRequest.current) return
    const request = Symbol()
    previewRequest.current = request
    setPreviewError('')
    setLocatingPreview(true)
    function finish() {
      if (previewRequest.current !== request) return false
      previewRequest.current = null
      setLocatingPreview(false)
      return true
    }
    navigator.geolocation.getCurrentPosition(position => {
      if (!finish()) return
      setPermission('granted')
      setPreviewPosition(position)
    }, error => {
      if (!finish()) return
      if (error.code === error.PERMISSION_DENIED) setPermission('denied')
      setPreviewError(error.code === error.PERMISSION_DENIED ? gpsBlocked : 'Não foi possível localizar você.')
    }, gpsOptions)
  }, [setPermission])
  useEffect(() => {
    if (permission === 'denied') setPreviewPosition(undefined)
    if (preparing && gpsSupported && canRecordRoute && permission === 'granted' && !previewPosition && !previewError) locatePreview()
  }, [preparing, gpsSupported, canRecordRoute, permission, previewPosition, previewError, locatePreview])
  const previewRoute = useMemo<[number, number][][]>(() => previewPosition
    ? [[[previewPosition.coords.latitude, previewPosition.coords.longitude]]]
    : [], [previewPosition])

  const calculated = useMemo(() => measure(session?.sport ?? sport, session?.points ?? []), [session?.sport, session?.points, sport])
  const route = useMemo(() => routeCoordinates(calculated.sections), [calculated])
  const profileWeight = account ? account.weight_kg : state.settings.profileWeightKg
  const calories = useMemo(() => estimatesCalories && isProfileWeight(profileWeight)
    ? activeCalories(activeSport, calculated.sections, profileWeight)
    : null, [calculated, activeSport, estimatesCalories, profileWeight])
  const metres = recordingMode === 'manual' ? (tracksDistance ? Math.round((session?.manualKm ?? 0) * 1000) : 0) : calculated.distance

  useEffect(() => () => { requestToken.current = null; previewRequest.current = null }, [])
  useEffect(() => { if (gpsScreen) gpsHeading.current?.focus() }, [gpsScreen])

  const checkpointElapsed = Math.floor(elapsed / 5) * 5
  useEffect(() => {
    if (!session) return
    const active = running ? Math.max(checkpointElapsed, session.elapsed, session.points.at(-1)?.active ?? 0) : session.elapsed
    try { localStorage.setItem(recoveryKey, JSON.stringify({...session, elapsed: active})) }
    catch { message('Não foi possível salvar o ponto de recuperação neste dispositivo.') }
  }, [session, checkpointElapsed, recoveryKey, running, message])
  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => setElapsed(session.elapsed + (performance.now() - runningSince.current) / 1000), 250)
    const onLeave = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', onLeave)
    return () => { window.clearInterval(timer); window.removeEventListener('beforeunload', onLeave) }
  }, [running, session?.elapsed])
  useEffect(() => {
    if (!running || recordingMode !== 'gps' || !gpsSupported) return
    let watching = true
    const watch = navigator.geolocation.watchPosition(position => {
      if (!watching) return
      setPermission('granted')
      if (position.coords.accuracy > 40) { setGpsStatus('weak'); return }
      setGpsStatus('ready')
      setSession(value => {
        if (!value || value.status !== 'recording') return value
        if (value.points.length >= 20000) return value
        const point = toPoint(position, value.segment, value.elapsed + (performance.now() - runningSince.current) / 1000)
        if (point.ts <= (value.points.at(-1)?.ts ?? 0)) return value
        return {...value, points: [...value.points, point]}
      })
    }, error => {
      if (!watching) return
      if (error.code === error.PERMISSION_DENIED) {
        setPermission('denied')
        setGpsStatus('blocked')
      } else setGpsStatus('unavailable')
    }, gpsOptions)
    return () => { watching = false; navigator.geolocation.clearWatch(watch) }
  }, [running, recordingMode, gpsSupported, setPermission])
  useEffect(() => {
    const split = Math.floor(calculated.distance / 1000)
    if (split <= lastKm.current) return
    lastKm.current = split
    if (state.settings.vibration) navigator.vibrate?.(220)
    if (state.settings.audio && 'speechSynthesis' in window) {
      const audio = new SpeechSynthesisUtterance(`${split} quilômetros`)
      audio.lang = 'pt-BR'
      window.speechSynthesis.speak(audio)
    }
  }, [calculated.distance, state.settings.audio, state.settings.vibration])
  useEffect(() => {
    if (!rest.ended) return
    if (state.settings.vibration) navigator.vibrate?.(250)
    if (state.settings.audio && 'speechSynthesis' in window) {
      const audio = new SpeechSynthesisUtterance('Fim do descanso')
      audio.lang = 'pt-BR'
      window.speechSynthesis.speak(audio)
    }
  }, [rest.ended, state.settings.audio, state.settings.vibration])

  function start(selected: 'gps' | 'manual', position?: GeolocationPosition) {
    const first = position && position.coords.accuracy <= 40 ? toPoint(position, 0, 0) : null
    runningSince.current = performance.now()
    lastKm.current = 0
    setGpsStatus(first ? 'ready' : position ? 'weak' : 'waiting')
    setElapsed(0)
    setSession({id: uid(), sport, started: new Date().toISOString(), elapsed: 0, mode: selected, status: 'recording', segment: 0,
      points: first ? [first] : []})
  }
  function withGps(begin: (position?: GeolocationPosition) => void) {
    if (!gpsSupported || requestToken.current) return
    if (permission === 'granted') { begin(); return }
    const request = Symbol()
    requestToken.current = request
    setRequesting(true)
    function handleResult() {
      if (requestToken.current !== request) return false
      requestToken.current = null
      setRequesting(false)
      return true
    }
    navigator.geolocation.getCurrentPosition(position => {
      if (!handleResult()) return
      setPermission('granted')
      begin(position)
    }, error => {
      if (!handleResult()) return
      if (error.code === error.PERMISSION_DENIED) {
        setPermission('denied')
        setGpsStatus('blocked')
      } else begin()
    }, gpsOptions)
  }
  function stop(status: 'paused' | 'review') {
    if (!session) return
    const active = running ? session.elapsed + (performance.now() - runningSince.current) / 1000 : session.elapsed
    setElapsed(active)
    setSession({...session, status, elapsed: active})
  }
  function resume() {
    if (!session) return
    const paused = session
    function resumeSession(position?: GeolocationPosition) {
      const segment = paused.segment + 1
      const fix = position && position.coords.accuracy <= 40 ? toPoint(position, segment, paused.elapsed) : null
      const points = fix && paused.points.length < 20000 && fix.ts > (paused.points.at(-1)?.ts ?? 0) ? [...paused.points, fix] : paused.points
      setGpsStatus(fix ? 'ready' : 'waiting')
      runningSince.current = performance.now()
      setSession({...paused, status: 'recording', segment, points})
    }
    if (paused.mode === 'gps') withGps(resumeSession)
    else resumeSession()
  }
  function clear() {
    try { localStorage.removeItem(recoveryKey) } catch {}
    setSession(null)
    setSaveError('')
    setDiscard(false)
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    const data = dataOf(e)
    if (!session || saving) return
    const title = String(data.get('title')).trim()
    if (!title) return
    const value: Workout = {id: session.id, title, sport: session.sport, date: session.started, seconds: Math.round(session.elapsed),
      distance: metres, quality: session.mode === 'manual' || !calculated.distance ? 'manual' : calculated.suspicious ? 'review' : 'verified',
      points: session.points, ascent: calculated.ascent, splits: calculated.splits, savedAt: new Date().toISOString()}
    setSaving(true)
    setSaveError('')
    try {
      if (accountId) {
        const {id, title, sport, date, seconds, distance, points} = value
        await accountRequest('workouts', 'POST', {id, title, sport, date, seconds, distance, points, source: session.mode})
      } else saveWorkout(value)
      clear()
      message('Treino salvo no seu histórico.')
      navigate(accountId ? `/account/workouts/${value.id}` : `/history/${value.id}`)
    } catch (issue) {
      setSaveError(accountId && issue instanceof Error ? issue.message : 'O armazenamento do navegador está indisponível. Libere espaço e tente salvar novamente.')
    } finally {
      setSaving(false)
    }
  }
  const paceValue = pace(elapsed, metres)
  const averageSpeed = elapsed > 0 && metres > 0 ? number(metres / elapsed * 3.6, 1) : '—'
  const isManual = !gpsSupported || mode === 'Sem trajeto' || !canRecordRoute
  const gpsMessage = requesting ? 'Aguardando acesso à localização…'
    : permission === 'denied' || gpsStatus === 'blocked' ? gpsBlocked
    : !gpsSupported ? 'Localização indisponível neste navegador.'
    : gpsStatus === 'weak' ? 'Sinal fraco. Aguardando uma posição mais precisa.'
    : gpsStatus === 'unavailable' ? 'GPS indisponível. Confira a localização do aparelho.'
    : running && gpsStatus !== 'ready' ? 'Aguardando posição do GPS…'
    : gpsScreen && !route.length ? 'Nenhum ponto de GPS registrado.' : undefined
  const restControls = <><div className="rest-clock">{formatClock(rest.remaining).slice(3)}</div>
    <div className="actions"><button className="button secondary" disabled={!rest.remaining} onClick={rest.toggle}>{rest.running ? 'Pausar' : 'Iniciar descanso'}</button><button className="icon-button" onClick={rest.reset} aria-label="Reiniciar descanso" title="Reiniciar descanso"><RotateCcw size={18}/></button></div>
    {rest.ended && <p role="status">Descanso concluído.</p>}</>
  const recordingActions = <>
    {running ? <button className="button primary" onClick={() => stop('paused')}><Pause size={19}/>Pausar</button>
      : <button className="button primary" disabled={requesting || (recordingMode === 'gps' && !gpsSupported)} onClick={resume}><Play size={19}/>Retomar</button>}
    <button className="button secondary" disabled={requesting} onClick={() => stop('review')}><Flag size={18}/>Finalizar</button>
  </>

  if (gpsScreen && session) return <section className="gps-workout" aria-labelledby="gps-workout-title">
    <WorkoutMap sections={route} live={{status: gpsMessage, header: <>
      <div className="gps-workout-title">
        <SportIcon sport={session.sport} size={20}/>
        <h1 id="gps-workout-title" ref={gpsHeading} tabIndex={-1}>{session.sport}
          <small role="status" className={running ? 'is-recording' : undefined}>{running ? 'Gravando' : 'Pausado'}</small>
        </h1>
      </div>
      <button className="icon-button gps-rest-button" onClick={() => setShowRest(true)} aria-label="Cronômetro de descanso" title="Descanso"><Timer size={20}/></button>
    </>}}/>
    <footer className="gps-dock light-panel">
      <div className="gps-dock-inner">
        <dl className="gps-metrics" aria-label="Métricas do treino">
          <div><dt>Pace</dt><dd>{paceValue}</dd><dd className="gps-unit">min/km</dd></div>
          <div><dt>Distância</dt><dd>{km(metres)}</dd><dd className="gps-unit">km</dd></div>
          <div><dt>Tempo ativo</dt><dd>{formatClock(elapsed)}</dd></div>
          <div><dt>Calorias</dt><dd>{calories === null ? '—' : number(calories)}</dd><dd className="gps-unit">{!estimatesCalories ? 'Sem estimativa' : calories === null ? 'Sem peso' : 'kcal estimadas'}</dd></div>
        </dl>
        <div className="gps-actions" role="group" aria-label="Controles da atividade">{recordingActions}</div>
      </div>
    </footer>
    {showRest && <Modal title="Descanso" close={() => setShowRest(false)}>{restControls}<button className="button secondary" onClick={() => setShowRest(false)}>Voltar ao mapa</button></Modal>}
  </section>

  if (!session) return <section className="gps-workout gps-setup" aria-labelledby="gps-setup-title">
    <WorkoutMap sections={canRecordRoute && permission === 'granted' ? previewRoute : []} live={{
      status: !canRecordRoute ? 'Esta modalidade é registrada sem GPS.'
        : !gpsSupported ? 'Localização indisponível neste navegador.'
        : permission === 'denied' ? gpsBlocked
        : locatingPreview ? 'Buscando sua localização…'
        : previewError || (permission !== 'granted' ? 'Use o botão de localização para centralizar o mapa.' : undefined),
      header: <>
        <Link className="icon-button" to={accountId ? '/account' : '/'} aria-label="Voltar"><ArrowLeft size={20}/></Link>
        <div className="gps-workout-title"><h1 id="gps-setup-title">Gravar atividade<small>{sport}{isManual ? ' · Sem trajeto' : ''}</small></h1></div>
        {canRecordRoute && gpsSupported && permission !== 'denied' && !locatingPreview && (permission !== 'granted' || previewError) &&
          <button className="icon-button" type="button" aria-label="Centralizar na minha localização"
            onClick={locatePreview}><Crosshair size={20} aria-hidden="true"/></button>}
      </>,
    }}/>
    <footer className="gps-dock light-panel">
      <div className="gps-actions gps-setup-actions" role="group" aria-label="Preparação da atividade">
        <button type="button" className="button secondary" disabled={requesting} onClick={() => setShowExercise(true)}>Selecionar Exercício</button>
        <button type="button" className="button primary" disabled={requesting || (!isManual && (permission === 'denied' || (locatingPreview && permission !== 'granted')))} onClick={() => isManual ? start('manual') : withGps(position => start('gps', position))}>Começar a gravar</button>
      </div>
    </footer>
    {showExercise && <Modal title="Selecionar Exercício" close={() => setShowExercise(false)}>
      <div className="stack compact">
      {([['Com opção de GPS',true],['Sem GPS',false]] as const).map(([label,withGps]) => <section key={label} className="sport-group">
        <h3>{label}</h3>
        <div className="sport-grid" role="group" aria-label={label}>
          {sports.filter(item => sportSupportsGps(item) === withGps).map(item => <button type="button" key={item}
            className={'sport-choice'+(item === sport ? ' selected' : '')} aria-pressed={item === sport}
            disabled={requesting} onClick={() => setSport(item)}><SportIcon sport={item}/><strong>{item}</strong></button>)}
        </div>
      </section>)}
      <h2>Como registrar</h2>
      {!gpsSupported || !canRecordRoute ? <p className="muted">{tracksDistance ? 'Registre o tempo e informe a distância ao terminar.' : 'Esta modalidade registra o tempo ativo.'}</p>
        : <fieldset className="workout-mode" disabled={requesting}><PillTabs label="Modo de gravação" items={['GPS', 'Sem trajeto'] as const} value={mode} set={setMode}/></fieldset>}
      {!isManual && <div className="location-status" role="status"><Crosshair size={19}/><span>{gpsMessage ?? (permission === 'granted' ? 'Localização autorizada' : 'Autorize a localização para usar o GPS.')}</span></div>}
      {!isManual && <p className="muted gps-note">O mapa carrega imagens da região exibida. O percurso fica privado.</p>}
      {portable && <p className="muted gps-note">Para usar o GPS, abra ou instale o SportLife pelo navegador em HTTPS.</p>}
      {!isManual && <div className="stack compact"><div className="caption-icon"><span className="icon-tile rose"><Activity size={20}/></span><div><h2>Preferências de treino</h2><p>Avisos a cada quilômetro</p></div></div>
      <div className="stack compact">{(['audio','vibration'] as const).map(key => <label className="check-line" key={key}><input type="checkbox" checked={state.settings[key]} onChange={e => change(s => ({...s, settings: {...s.settings, [key]: e.target.checked}}))}/>{key === 'audio' ? 'Áudio' : 'Vibração'}</label>)}</div>
      {estimatesCalories && (isProfileWeight(profileWeight)
        ? <p className="muted gps-note">A estimativa de calorias usa o peso do seu perfil.</p>
        : <p className="muted gps-note">Para estimar calorias, <Link className="text-button" to={accountId ? '/onboarding' : '/settings'}>informe seu peso no perfil</Link>.</p>)}
      <p className="muted">Durante a gravação com GPS, mantenha esta aba aberta e a tela ativa.</p></div>}
        <button type="button" className="button primary" onClick={() => setShowExercise(false)}>Confirmar</button>
      </div>
    </Modal>}
  </section>

  return <>
    <Heading title="Gravar atividade" subtitle={`${session.sport} · ${session.mode === 'gps' ? 'GPS' : 'Registro sem trajeto'}`}/>
    <div className="detail-grid">
      <section className="panel roomy recording">
        <div className="panel-heading"><span className={`badge ${running ? 'rose pulse-glow' : ''}`}>{running ? 'Gravando' : session.status === 'paused' ? 'Pausado' : 'Revisão'}</span><SportIcon sport={session.sport}/></div>
        <div className="recording-time">
          <p className="recording-label">Tempo ativo</p>
          <p className="recording-clock">{formatClock(elapsed)}</p>
        </div>
        {tracksDistance && <dl className="live-metrics">
          <div><dt>Distância</dt><dd>{km(metres)} <span>km</span></dd></div>
          <div><dt>Pace</dt><dd>{paceValue}{paceValue !== '—' && <span>min/km</span>}</dd></div>
          <div className="live-speed"><dt>Velocidade média</dt><dd>{averageSpeed}{averageSpeed !== '—' && <span>km/h</span>}</dd></div>
        </dl>}
        {session.status !== 'review' && <div className="actions centered recording-controls" role="group" aria-label="Controles da atividade">{recordingActions}</div>}
        {session.mode === 'gps' && (route.length
          ? <WorkoutMap sections={route}/>
          : <div className="route-box"><div className="route-empty" role="status"><MapPin size={24}/><span>Nenhum ponto de GPS registrado.</span></div></div>)}
        {session.status === 'review' && <form className="stack compact" onSubmit={save}>
          <label>Nome do treino<input name="title" value={session.reviewTitle ?? session.sport} disabled={saving} onChange={e => setSession({...session, reviewTitle:e.target.value})} maxLength={80} required/></label>
          {session.mode === 'manual' && tracksDistance && <label>Distância registrada (km)<input type="number" inputMode="decimal" min={0} max={1000} step=".01" value={session.manualKm ?? ''} disabled={saving} onChange={e => setSession({...session, manualKm:e.target.value ? Number(e.target.value) : undefined})}/></label>}
          <p className="muted">{accountId ? 'O treino fica no histórico privado da sua conta.' : 'O treino é salvo neste navegador. Você pode compartilhar depois pelo histórico.'}</p>
          {saveError && <p className="info danger" role="alert">{saveError}</p>}
          <div className="actions"><button className="button primary" disabled={saving}><CircleCheck size={17}/>{saving ? 'Salvando…' : 'Salvar treino'}</button><button type="button" className="button secondary" disabled={saving} onClick={() => setDiscard(true)}>Descartar</button></div>
        </form>}
      </section>
      <section className="panel roomy"><div className="caption-icon"><span className="icon-tile violet"><Timer size={21}/></span><div><h2>Descanso</h2><p>Cronômetro independente</p></div></div>{restControls}</section>
    </div>
    {discard && <Modal title="Descartar este treino?" close={() => setDiscard(false)}><p>Os dados desta atividade serão removidos.</p><div className="actions"><button className="button secondary" onClick={() => setDiscard(false)}>Voltar</button><button className="button primary" onClick={clear}>Descartar</button></div></Modal>}
  </>
}

export function HistoryPage() {
  const {state, today} = useSport()
  const [sport, setSport] = useState('Todas')
  const [period, setPeriod] = useState('Semana')
  const [page, setPage] = useState(1)
  const span = ({Dia: 1, Semana: 7, Mês: 30, Ano: 365})[period] ?? 7
  const startDay = offsetDay(today, 1 - span)
  const zone = state.settings.zone
  const rows = state.workouts.filter(workout => {
    if (sport !== 'Todas' && workout.sport !== sport) return false
    const date = workoutDay(workout.date, zone)
    return date >= startDay && date <= today
  })
  return <><Heading title="Histórico" subtitle="Treinos e distâncias por período" action={<Link className="button secondary" to="/records"><TrendingUp size={17}/>Recordes pessoais</Link>}/>
    <div className="filter-row"><PillTabs items={['Dia', 'Semana', 'Mês', 'Ano']} value={period} set={p => {setPeriod(p); setPage(1)}} label="Período"/><Select aria-label="Modalidade" value={sport} onChange={e => {setSport(e.target.value); setPage(1)}}><option>Todas</option>{sports.map(s => <option key={s}>{s}</option>)}</Select></div>
    <div className="detail-grid history-grid"><section className="panel roomy"><div className="panel-heading"><div><h2>Atividades</h2><p>{rows.length} {rows.length === 1 ? 'registro' : 'registros'}</p></div><strong>{km(rows.reduce((n, v) => n + v.distance, 0))} km</strong></div><WorkoutRows rows={rows.slice(0, page * 10)}/>{rows.length > page * 10 && <button className="button secondary" onClick={() => setPage(p => p + 1)}>Ver mais atividades</button>}</section>
    <section className="panel roomy">{span <= 7 ? <><h2>Distância por dia</h2><WeeklyChart zone={zone} end={today} length={span} rows={rows}/></> : <><h2>Distância no período</h2><p className="muted">Agrupada por {span === 30 ? 'semana' : 'mês'}.</p><div className="stack compact">{Object.entries(rows.reduce<Record<string, number>>((values, w) => {
      const date = workoutDay(w.date, zone)
      const bucket = span === 30 ? offsetDay(date, -(new Date(date + 'T12:00:00Z').getUTCDay() + 6) % 7) : date.slice(0, 7) + '-01'
      values[bucket] = (values[bucket] ?? 0) + w.distance
      return values
    }, {})).map(([date, d]) => <div className="line-row" key={date}><span>{shortDate(date)}</span><strong>{km(d)} km</strong></div>)}</div></>}</section></div>
  </>
}

export function WorkoutDetail() {
  const {id} = useParams()
  const {state, change, message} = useSport()
  const navigate = useNavigate()
  const [modal, setModal] = useState<'edit' | 'delete' | 'share' | null>(null)
  const workout = state.workouts.find(w => w.id === id)
  if (!workout) return <Empty icon={Activity} title="Atividade indisponível" action={<Link className="button secondary" to="/history">Voltar ao histórico</Link>}/>
  const w = workout
  const tracksDistance = sportTracksDistance(w.sport)
  return <><Heading title={w.title} subtitle={`${w.sport} · ${shortDate(w.date)} · ${w.quality === 'manual' ? 'Não verificado' : w.quality === 'review' ? 'Em revisão' : w.id.startsWith('demo-') ? 'Exemplo' : 'GPS verificado'}`} action={<Link className="button secondary" to="/history">Histórico</Link>}/>
    <div className="detail-grid"><section className="panel roomy"><div className="panel-heading"><div className="caption-icon"><SportIcon sport={w.sport}/><h2>Resumo do treino</h2></div><span className="badge">Privado</span></div><div className="recording-metrics">{tracksDistance && <div><strong>{km(w.distance)} km</strong><span>Distância</span></div>}<div><strong>{formatClock(w.seconds)}</strong><span>Tempo ativo</span></div>{tracksDistance && <div><strong>{pace(w.seconds,w.distance)}</strong><span>Pace (min/km)</span></div>}</div>
    <SavedWorkoutMap sport={w.sport} points={w.points}/>
    {tracksDistance && <p className="muted">Ganho de elevação {w.ascent === null ? 'indisponível' : `${w.ascent} m`}</p>}
    <div className="actions"><button className="button primary" onClick={() => setModal('share')}>Compartilhar</button><button className="button secondary" onClick={() => setModal('edit')}>Editar título</button><button className="icon-button" title="Excluir treino" aria-label="Excluir treino" onClick={() => setModal('delete')}><Trash2 size={18}/></button></div></section>
    {tracksDistance && <section className="panel roomy"><h2>Parciais</h2>{w.splits.length ? <div className="stack compact">{w.splits.map((s,i) => <div className="line-row" key={i}><span>{i + 1} · {km(s.metres)} km</span><strong>{formatClock(s.seconds)}</strong></div>)}</div> : <p className="muted">Nenhuma parcial registrada.</p>}</section>}</div>
    {modal && <Modal title={modal === 'edit' ? 'Editar treino' : modal === 'delete' ? 'Excluir treino?' : 'Publicar na comunidade'} close={() => setModal(null)}>
      {modal === 'delete' ? <><p>O treino e as publicações vinculadas serão removidos.</p><div className="actions"><button className="button secondary" onClick={() => setModal(null)}>Cancelar</button><button className="button primary" onClick={() => {change(s => ({...s, workouts: s.workouts.filter(x => x.id !== w.id), posts: s.posts.filter(p => p.workoutId !== w.id)})); message('Treino excluído.'); navigate('/history')}}>Excluir</button></div></> :
      modal === 'edit' ? <form className="stack" onSubmit={e => {const title = String(dataOf(e).get('title')).trim(); if (title) {change(s => ({...s, workouts: s.workouts.map(x => x.id === w.id ? {...x, title} : x)})); setModal(null)}}}><label>Título<input required name="title" maxLength={80} defaultValue={w.title}/></label><div className="actions"><button type="button" className="button secondary" onClick={() => setModal(null)}>Cancelar</button><button className="button primary">Salvar</button></div></form> :
      <form className="stack" onSubmit={e => {const values = dataOf(e); const id = uid(); const share = values.get('share') === 'map' && w.points.length > 1 ? 'map' : 'numbers'; change(s => ({...s, posts: [{id, author: state.settings.name, initials: 'EU', date: new Date().toISOString(), text: String(values.get('text')).trim(), likes: 0, comments: [], mine: true, workoutId: w.id, share}, ...s.posts]})); navigate('/community'); message('Atividade publicada neste dispositivo.')}}>
        <label>O que compartilhar<Select name="share"><option value="numbers">Só os números</option>{w.points.length > 1 && <option value="map">Mapa + números</option>}</Select></label><label>Legenda<textarea name="text" maxLength={600} placeholder="Conte como foi o treino"/></label><div className="actions"><button type="button" className="button secondary" onClick={() => setModal(null)}>Cancelar</button><button className="button primary">Publicar</button></div>
      </form>}
    </Modal>}
  </>
}

export function RecordsPage() {
  const {state} = useSport()
  const distances = [1000, 5000, 10000, 21097.5, 42195]
  const candidates = state.workouts.filter(w => w.quality === 'verified' && w.sport === 'Corrida' && w.points.length).map(w => ({w, sections: measure(w.sport, w.points).sections}))
  return <><Heading title="Recordes pessoais" subtitle="Melhores marcas em trechos contínuos de corrida." action={<Link className="button secondary" to="/history">Histórico</Link>}/>
    <div className="card-grid">{distances.map((distance, i) => {
      const best = candidates.map(({w, sections}) => ({w, time: bestContinuous(sections, distance)})).filter(r => r.time != null).sort((a,b) => a.time! - b.time!)[0]
      return <section className="panel roomy" key={distance}><span className="icon-tile amber"><Flag size={20}/></span><h2>{['1 km','5 km','10 km','Meia maratona','Maratona'][i]}</h2>{best ? <Link className="text-gradient record-value" to={`/history/${best.w.id}`}>{formatClock(best.time!)}</Link> : <p className="muted">Sem recorde registrado</p>}</section>
    })}<section className="panel roomy"><span className="icon-tile violet"><Clock3 size={20}/></span><h2>Maior duração</h2><p className="muted">{candidates.length ? shortTime(Math.max(...candidates.map(c => c.w.seconds))) : 'Sem recorde registrado'}</p></section><section className="panel roomy"><span className="icon-tile rose"><Route size={20}/></span><h2>Maior distância contínua</h2><p className="muted">{candidates.length ? km(Math.max(...candidates.flatMap(c => c.sections.map(section => section.at(-1)?.distance ?? 0)))) + ' km' : 'Sem recorde registrado'}</p></section></div>
  </>
}

export { RoutePlot }
