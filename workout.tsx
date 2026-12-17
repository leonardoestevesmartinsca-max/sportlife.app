import {readJournal,persistJournal,removeJournal} from './workout-journal'
import {Podium} from './podium'
import { PublishForm } from './sharing'
import {favorite} from './favorite-sport'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Activity, Clock3, Crosshair, Flag, MapPin, Pause, Play, RotateCcw, Route, Timer, Trash2, TrendingUp } from 'lucide-react'
import { Link, useNavigate, useParams, useLocation } from 'react-router-dom'
import { activeCalories, bestContinuous, isProfileWeight, measure, offsetDay, pace, routeCoordinates, sportEstimatesCalories, sports, sportSupportsGps, sportTracksDistance, validFix } from './domain.mjs'
import { formatClock, km, number, shortDate, shortTime, uid, workoutDay, type Point, type Sport, type Workout } from './model'
import { useSport } from './store'
import { dataOf, Empty, Heading, Modal, PillTabs, Select, SportIcon } from './ui'
import { WeeklyChart, WorkoutRows } from './dashboard'
import { accountRequest, type AccountProfile } from './account-client'
import { WorkoutMap } from './workout-map'

type Session = {
  id: string; sport: Sport; started: string; finishedAt?: string; elapsed: number; mode: 'gps' | 'manual'; interrupted?:boolean;
  status: 'recording' | 'paused' | 'review'; segment: number; points: Point[]; reviewTitle?: string; manualKm?: number;
}
const checkpointKey = 'sportlife-workout-checkpoint'
const accountCheckpointKey = (accountId: string) => `${checkpointKey}:${accountId}`
export function clearAccountWorkoutCheckpoint(accountId: string) {
  removeJournal(accountCheckpointKey(accountId))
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
    const cached = readJournal<Session>(key)
    return cached?.status === 'recording' ? {...cached, status: 'paused',interrupted:true} : cached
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
  const {state, message, saveWorkout, cloudUid} = useSport()
  const navigate = useNavigate()
  const accountId = account?.user_id
  const owner = accountId || cloudUid
  const recoveryKey = owner ? accountCheckpointKey(owner) : checkpointKey
  const [session, setSession] = useState(() => restore(recoveryKey))
  const [sport, setSport] = useState<Sport>(session?.sport ?? favorite(state.settings.favoriteSport) ?? 'Corrida')
  const portable = location.protocol === 'file:'
  const gpsSupported = !portable && window.isSecureContext && Boolean(navigator.geolocation)
  const [permission, setPermission] = useGpsPermission(gpsSupported)
  const [requesting, setRequesting] = useState(false)
  const [gpsStatus, setGpsStatus] = useState<'waiting' | 'ready' | 'weak' | 'unavailable' | 'blocked'>('waiting')
  const [elapsed, setElapsed] = useState(session?.elapsed ?? 0)
  const mounted = useRef(false)
  const submitting = useRef(false)
  const automatic = useRef(false)
  const [showRest, setShowRest] = useState(false)
  const [showExercise, setShowExercise] = useState(false)
  const [previewPosition, setPreviewPosition] = useState<GeolocationPosition>()
  const [previewError, setPreviewError] = useState('')
  const [locatingPreview, setLocatingPreview] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const runningSince = useRef<number>(0)
  const [recoveredKm]=useState(()=>Math.floor((measure(sport,session?.points??[]).distance+1e-7)/1000))
  const lastKm = useRef(recoveredKm)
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

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; requestToken.current = null; previewRequest.current = null }
  }, [])
  useEffect(() => { if (gpsScreen) gpsHeading.current?.focus() }, [gpsScreen])

  useEffect(()=>{
    if(!session||session.status==='review')return
    const path=location.href
    const guard=(event:PopStateEvent)=>{
      if(location.href===path)return
      if(!window.confirm('Sair da gravação? O treino ficará pausado para você retomar.')){
        event.stopImmediatePropagation()
        history.forward()
      }
    }
    window.addEventListener('popstate',guard,true)
    return ()=>window.removeEventListener('popstate',guard,true)
  },[session?.status])
  const checkpointElapsed = Math.floor(elapsed / 5) * 5
  useEffect(() => {
    if (!session) return
    const active = running ? Math.max(checkpointElapsed, session.elapsed, session.points.at(-1)?.active ?? 0) : session.elapsed
    function checkpoint(seconds:number){
      if(!session)return
      try { persistJournal(recoveryKey,{...session,elapsed:seconds}) }
      catch { message('Espaço local indisponível. Finalize e sincronize o treino antes de fechar o app.') }
    }
    checkpoint(active)
    function flush(){
      if(document.visibilityState==='hidden' && session && running){
        checkpoint(Math.max(active,session.elapsed+(performance.now()-runningSince.current)/1000))
      }
    }
    document.addEventListener('visibilitychange',flush)
    return ()=>document.removeEventListener('visibilitychange',flush)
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
    let lastReceived=Date.now()
    let interrupted = false
    let lastTimestamp = session.points.at(-1)?.ts ?? -Infinity
    let watchdog: number
    const interrupt = () => {
      interrupted = true
      setGpsStatus('unavailable')
    }
    function resetTimer() {
      window.clearTimeout(watchdog)
      watchdog = window.setTimeout(interrupt, 35000)
    }
    resetTimer()
    const subscribe = () => navigator.geolocation.watchPosition(position => {
      if (!watching) return
      setPermission('granted')
      const sample = toPoint(position, 0, session.elapsed + (performance.now() - runningSince.current) / 1000)
      if (!Number.isFinite(sample.ts) || sample.ts <= lastTimestamp) return
      lastTimestamp = sample.ts
      if (!validFix(sample)) {interrupted = true; setGpsStatus('weak'); return}
      lastReceived=Date.now()
      resetTimer()
      setGpsStatus('ready')
      const gap = interrupted
      interrupted = false
      setSession(value => {
        if (!value || value.status !== 'recording' || value.points.length >= 20000) return value
        const last = value.points.at(-1)
        if (last && sample.ts <= last.ts) return value
        const segment = value.segment + (last && (gap || sample.ts-last.ts > 35000) ? 1 : 0)
        return {...value, segment, points: [...value.points, {...sample,segment}]}
      })
    }, error => {
      if (!watching) return
      interrupted = true
      if (error.code === error.PERMISSION_DENIED) {
        setPermission('denied')
        setGpsStatus('blocked')
      } else setGpsStatus('unavailable')
    }, gpsOptions)
    let watch=subscribe()
    function onVisible(){
      if(document.visibilityState==='visible' && Date.now()-lastReceived>35000){
        interrupt()
        navigator.geolocation.clearWatch(watch)
        watch=subscribe()
        resetTimer()
      }
    }
    document.addEventListener('visibilitychange',onVisible)
    return () => { watching=false;document.removeEventListener('visibilitychange',onVisible);window.clearTimeout(watchdog);navigator.geolocation.clearWatch(watch) }
  }, [running, recordingMode, gpsSupported, setPermission])
  useEffect(() => {
    const split = Math.floor((calculated.distance + 1e-7) / 1000)
    if (!running || split <= lastKm.current) return
    lastKm.current = split
    if (state.settings.vibration) navigator.vibrate?.(220)
    if (state.settings.audio && 'speechSynthesis' in window) {
      const seconds = calculated.splits[split-1]?.seconds
      const pace = state.settings.announcePace && seconds>0
        ? `. Pace de ${Math.floor(seconds/60)} minutos e ${seconds%60} segundos por quilômetro` : ''
      try {
        const audio = new SpeechSynthesisUtterance(`${split} ${split===1?'quilômetro':'quilômetros'}${pace}`)
        audio.lang = 'pt-BR'
        if (window.speechSynthesis.pending) window.speechSynthesis.cancel()
        window.speechSynthesis.speak(audio)
      } catch { message('Voz indisponível neste aparelho.') }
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
    const point = position && toPoint(position, 0, 0)
    const first = point && Number.isFinite(point.ts) && validFix(point) ? point : null
    runningSince.current = performance.now()
    lastKm.current = 0
    setGpsStatus(first ? 'ready' : position ? 'weak' : 'waiting')
    setElapsed(0)
    automatic.current = false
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
        if (!session) start('manual')
      } else begin()
    }, gpsOptions)
  }
  function stop(status: 'paused' | 'review') {
    if (!session) return
    const active = running ? session.elapsed + (performance.now() - runningSince.current) / 1000 : session.elapsed
    setElapsed(active)
    const finishedAt = status === 'review' ? new Date().toISOString() : undefined
    setSession(value => value && {...value, status, elapsed: active, finishedAt})
  }
  function resume() {
    if (!session) return
    const paused = session
    function resumeSession(position?: GeolocationPosition) {
      const segment = paused.segment + 1
      const point = position && toPoint(position, segment, paused.elapsed)
      const fix = point && Number.isFinite(point.ts) && validFix(point) ? point : null
      const points = fix && paused.points.length < 20000 && fix.ts > (paused.points.at(-1)?.ts ?? 0) ? [...paused.points, fix] : paused.points
      setGpsStatus(fix ? 'ready' : 'waiting')
      runningSince.current = performance.now()
      setSession({...paused, status: 'recording', segment, points})
    }
    if (paused.mode === 'gps') withGps(resumeSession)
    else resumeSession()
  }
  function clear() {
    try { removeJournal(recoveryKey) } catch {}
    setSession(null)
    setSaveError('')
    lastKm.current = 0
  }
  async function save() {
    if (!session || submitting.current) return
    submitting.current = true
    const title = session.reviewTitle?.trim() || session.sport
    const value: Workout = {id: session.id, title, sport: session.sport, date: session.started, seconds: Math.round(session.elapsed),
      distance: metres, quality: session.mode === 'manual' || !calculated.distance ? 'manual' : calculated.suspicious ? 'review' : 'verified',
      points: session.points, ascent: calculated.ascent, splits: calculated.splits, savedAt: session.finishedAt ?? new Date().toISOString()}
    setSaving(true)
    setSaveError('')
    try {
      if (accountId) {
        const {id, title, sport, date, seconds, distance, points} = value
        await accountRequest('workouts', 'POST', {id, title, sport, date, seconds, distance: Math.round(distance), points, source: session.mode})
      } else await saveWorkout(value)
      if (!mounted.current) return
      clear()
      message('Treino salvo no seu histórico.')
      navigate(accountId ? `/account/workouts/${value.id}` : `/history/${value.id}`, {replace:true, state:{finished:true}})
    } catch (issue) {
      setSaveError('Salvamento pendente. Confira a conexão e o espaço no aparelho. Tente novamente sem iniciar outro treino.')
    } finally {
      submitting.current = false
      setSaving(false)
    }
  }
  useEffect(()=>{
    if (session?.status==='review' && !automatic.current) {
      automatic.current = true
      void save()
    }
  },[session?.status])
  const paceValue = pace(elapsed, metres)
  const averageSpeed = elapsed > 0 && metres > 0 ? number(metres / elapsed * 3.6, 1) : '—'
  const isManual = !gpsSupported || permission === 'denied' || !canRecordRoute
  const gpsMessage = session?.interrupted && session.status==='paused' ? 'Gravação interrompida. O trecho salvo foi recuperado. Toque em Retomar.' : session && session.points.length>=20000 ? 'Limite de pontos atingido. Finalize este treino para iniciar outro trecho.' : requesting ? 'Aguardando acesso à localização…'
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

    </>}}/>
    <footer className="gps-dock light-panel">
      <div className="gps-dock-inner">
        <dl className="gps-metrics" aria-label="Métricas do treino">
          <div><dt>Pace</dt><dd>{paceValue}</dd><dd className="gps-unit">min/km</dd></div>
          <div><dt>Distância</dt><dd>{km(metres)}</dd><dd className="gps-unit">km</dd></div>
          <div><dt>Tempo ativo</dt><dd>{formatClock(elapsed)}</dd></div>
          <div><dt>Calorias</dt><dd>{calories === null ? '—' : number(calories)}</dd><dd className="gps-unit">{!estimatesCalories ? 'Sem estimativa' : calories === null ? 'Sem peso' : 'kcal estimadas'}</dd></div>
        </dl>
        <div className="gps-actions" role="group" aria-label="Controles da atividade">{recordingActions}<button className="button secondary" onClick={()=>setShowRest(true)}>Descanso</button></div>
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
        <button className="recorder-back" type="button" onClick={()=>window.history.state?.idx>0?navigate(-1):navigate(accountId?'/account':'/')}>Voltar</button>
        <div className="gps-workout-title"><SportIcon sport={sport} size={20}/><h1 id="gps-setup-title">Gravar atividade<small>{sport}{isManual ? ' · Sem trajeto' : ''}</small></h1></div>
        {canRecordRoute && gpsSupported && permission !== 'denied' && !locatingPreview && (permission !== 'granted' || previewError) &&
          <button className="icon-button" type="button" aria-label="Centralizar na minha localização"
            onClick={locatePreview}><Crosshair size={20} aria-hidden="true"/></button>}
      </>,
    }}/>
    <footer className="gps-dock light-panel">
      <div className="gps-actions gps-setup-actions" role="group" aria-label="Preparação da atividade">
        <button type="button" className="button secondary" disabled={requesting} onClick={() => setShowExercise(true)}>Selecionar Exercício</button>
        <button type="button" className="button primary" disabled={requesting || (!isManual && locatingPreview && permission !== 'granted')} onClick={() => isManual ? start('manual') : withGps(position => start('gps', position))}>{requesting?'Localizando…':'Gravar atividade'}</button>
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
      {isManual && <p className="muted">{tracksDistance ? 'Sem GPS. Você pode informar a distância no histórico.' : 'Esta modalidade registra o tempo ativo.'}</p>}
      {!isManual && <div className="location-status" role="status"><Crosshair size={19}/><span>{gpsMessage ?? (permission === 'granted' ? 'Localização autorizada' : 'Autorize a localização para usar o GPS.')}</span></div>}
      {!isManual && <p className="muted gps-note">O mapa carrega imagens da região exibida. O percurso fica privado.</p>}
      {portable && <p className="muted gps-note">Para usar o GPS, abra ou instale o SportLife pelo navegador em HTTPS.</p>}
      {!isManual && <div className="stack compact">
      {estimatesCalories && (isProfileWeight(profileWeight)
        ? <p className="muted gps-note">A estimativa de calorias usa o peso do seu perfil.</p>
        : <p className="muted gps-note">Para estimar calorias, <Link className="text-button" to={accountId ? '/onboarding' : '/settings'}>informe seu peso no perfil</Link>.</p>)}
      <p className="muted">O GPS funciona sem internet. Ao bloquear a tela ou trocar de app, o sistema pode suspender a localização.</p></div>}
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
        {session.status === 'review' && <div className="stack compact">
          {saveError ? <><p className="info danger" role="alert">{saveError}</p>
          <button type="button" className="button primary" disabled={saving} onClick={()=>void save()}>Tentar salvar novamente</button></>
          : <p role="status">Salvamento pendente. Aguardando confirmação do histórico…</p>}
        </div>}
      </section>
      <section className="panel roomy"><div className="caption-icon"><span className="icon-tile violet"><Timer size={21}/></span><div><h2>Descanso</h2><p>Cronômetro independente</p></div></div>{restControls}</section>
    </div>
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
  const {state, change, message,community} = useSport()
  const navigate = useNavigate()
  const location=useLocation()
  const [targets,setTargets]=useState<string[]>([])
  const [syncIssue,setSyncIssue]=useState(false)
  useEffect(()=>id?community?.watchShares(id,setTargets,()=>setSyncIssue(true)):undefined,[id,community])
  const published=community?targets.length>0:state.posts.some(p=>p.mine && p.workoutId===id)
  const [ask,setAsk]=useState(!!location.state?.finished)
  async function retract(remove=false) {
    if(!id)return
    try {
      if(community)await community.withdraw(id)
      change(s=>({...s,workouts:remove?s.workouts.filter(x=>x.id!==id):s.workouts,posts:s.posts.filter(p=>p.workoutId!==id)}))
      message(remove?'Treino excluído.':'Publicação retirada.')
      if(remove)navigate('/history')
    }catch{message('Não foi possível confirmar a remoção. Tente novamente.')}
  }
  const [modal, setModal] = useState<'edit' | 'delete' | 'share' | null>(null)
  const workout = state.workouts.find(w => w.id === id)
  if (!workout) return <Empty icon={Activity} title="Atividade indisponível" action={<Link className="button secondary" to="/history">Voltar ao histórico</Link>}/>
  const w = workout
  const tracksDistance = sportTracksDistance(w.sport)
  return <><Heading title={w.title} subtitle={`${w.sport} · ${shortDate(w.date)} · ${w.quality === 'manual' ? 'Não verificado' : w.quality === 'review' ? 'Em revisão' : w.id.startsWith('demo-') ? 'Exemplo' : 'GPS verificado'}`} action={<Link className="button secondary" to="/history">Histórico</Link>}/>{import.meta.env.MODE==='github-pages'&&<Podium/>}
    <div className="detail-grid"><section className="panel roomy"><div className="panel-heading"><div className="caption-icon"><SportIcon sport={w.sport}/><h2>Resumo do treino</h2></div><span className="badge">{published?"Publicado":syncIssue?"Histórico":"Privado"}</span></div><div className="recording-metrics">{tracksDistance && <div><strong>{km(w.distance)} km</strong><span>Distância</span></div>}<div><strong>{formatClock(w.seconds)}</strong><span>Tempo ativo</span></div>{tracksDistance && <div><strong>{pace(w.seconds,w.distance)}</strong><span>Pace (min/km)</span></div>}</div>
    <SavedWorkoutMap sport={w.sport} points={w.points}/>
    {tracksDistance && <p className="muted">Ganho de elevação {w.ascent === null ? 'indisponível' : `${w.ascent} m`}</p>}
    {syncIssue&&<p role="status">Não foi possível consultar as publicações.</p>}
    {ask&&!published&&<p>Treino salvo no histórico. Deseja publicar?</p>}
    <div className="actions">
    <button className="button primary" onClick={()=>setModal('share')}>{published?'Compartilhar':'Publicar'}</button>
    {ask&&!published&&<button className="button secondary" onClick={()=>{setAsk(false);navigate(location.pathname,{replace:true});message('Treino mantido no histórico privado.')}}>Não publicar</button>}
    {published&&<button className="button secondary" onClick={()=>void retract()}>Retirar publicações</button>}
    <button className="button secondary" onClick={() => setModal('edit')}>Editar treino</button><button className="icon-button" title="Excluir treino" aria-label="Excluir treino" onClick={() => setModal('delete')}><Trash2 size={18}/></button></div></section>
    {tracksDistance && <section className="panel roomy"><h2>Parciais</h2>{w.splits.length ? <div className="stack compact">{w.splits.map((s,i) => <div className="line-row" key={i}><span>{i + 1} · {km(s.metres)} km</span><strong>{formatClock(s.seconds)}</strong></div>)}</div> : <p className="muted">Nenhuma parcial registrada.</p>}</section>}</div>
    {modal && <Modal title={modal === 'edit' ? 'Editar treino' : modal === 'delete' ? 'Excluir treino?' : 'Publicar na comunidade'} close={() => setModal(null)}>
      {modal === 'delete' ? <><p>O treino e as publicações vinculadas serão removidos.</p><div className="actions"><button className="button secondary" onClick={() => setModal(null)}>Cancelar</button><button className="button primary" onClick={()=>void retract(true)}>Excluir</button></div></> :
      modal === 'edit' ? <form className="stack" onSubmit={e=>{
        const data=dataOf(e)
        const title=String(data.get('title')).trim()
        const distance=data.has('km')?Number(data.get('km'))*1000:w.distance
        if(title&&Number.isFinite(distance)&&distance>=0&&distance<=1e6){
          change(s=>({...s,workouts:s.workouts.map(x=>x.id===w.id?{...x,title,distance}:x)}))
          setModal(null)
        }
      }}>
        <label>Título<input required name="title" maxLength={80} defaultValue={w.title}/></label>
        {tracksDistance&&w.quality==='manual'&&!w.points.length&&<label>Distância registrada (km)<input name="km" type="number" min="0" max="1000" step="0.001" inputMode="decimal" defaultValue={w.distance/1000}/></label>}
        <div className="actions"><button type="button" className="button secondary" onClick={() => setModal(null)}>Cancelar</button><button className="button primary">Salvar</button></div></form> :
      <PublishForm w={w} close={()=>{setModal(null);setAsk(false)}}/>}
    </Modal>}
  </>
}

export function RecordsPage() {
  const {state} = useSport()
  const distances = [1000, 5000, 10000, 21097.5, 42195]
  const candidates = state.workouts.filter(w => w.quality === 'verified' && w.sport === 'Corrida' && w.points.length).map(w => ({w, sections: measure(w.sport, w.points).sections}))
  return <><Heading title="Recordes pessoais" subtitle="Melhores marcas em trechos contínuos de corrida." action={<Link className="button secondary" to="/history">Histórico</Link>}/>{import.meta.env.MODE==='github-pages'&&<Podium/>}
    <div className="card-grid">{distances.map((distance, i) => {
      const best = candidates.map(({w, sections}) => ({w, time: bestContinuous(sections, distance)})).filter(r => r.time != null).sort((a,b) => a.time! - b.time!)[0]
      return <section className="panel roomy" key={distance}><span className="icon-tile amber"><Flag size={20}/></span><h2>{['1 km','5 km','10 km','Meia maratona','Maratona'][i]}</h2>{best ? <Link className="text-gradient record-value" to={`/history/${best.w.id}`}>{formatClock(best.time!)}</Link> : <p className="muted">Sem recorde registrado</p>}</section>
    })}<section className="panel roomy"><span className="icon-tile violet"><Clock3 size={20}/></span><h2>Maior duração</h2><p className="muted">{candidates.length ? shortTime(Math.max(...candidates.map(c => c.w.seconds))) : 'Sem recorde registrado'}</p></section><section className="panel roomy"><span className="icon-tile rose"><Route size={20}/></span><h2>Maior distância contínua</h2><p className="muted">{candidates.length ? km(Math.max(...candidates.flatMap(c => c.sections.map(section => section.at(-1)?.distance ?? 0)))) + ' km' : 'Sem recorde registrado'}</p></section></div>
  </>
}

export { RoutePlot }
