import {useEffect,useRef,useState,type FormEvent} from 'react'
import {ArrowLeft,CalendarDays,MapPin,UsersRound} from 'lucide-react'
import {Link,useParams} from 'react-router-dom'
import {sports} from './domain.mjs'
import {compressedPhoto,photoAccept} from './image-upload'
import {shortDate,uid} from './model'
import {nearbyRaces,type Coordinates,type Race,type CommunityChallenge} from './race-model'
import {useSport} from './store'
import {dataOf,Heading,Modal,Select,SportIcon} from './ui'

function RacePhoto({race}:{race:Race}){
  const {community}=useSport()
  const ref=useRef<HTMLDivElement>(null)
  const [src,setSrc]=useState('')
  const [error,setError]=useState(false)
  useEffect(()=>{
    if(!community)return
    let active=true
    const load=()=>void community.racePhoto(race.id).then(image=>{
      if(!active)return
      if(image)setSrc(image);else setError(true)
    },()=>{if(active)setError(true)})
    if(!ref.current||typeof IntersectionObserver==='undefined'){load();return ()=>{active=false}}
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();load()}
    },{rootMargin:'160px'})
    observer.observe(ref.current)
    return ()=>{active=false;observer.disconnect()}
  },[community,race.id])
  return <div className="race-photo" ref={ref}>
    {src&&!error?<img src={src} alt={'Ponto turístico de '+race.city} decoding="async" onError={()=>setError(true)}/>:<span>{error?'Foto indisponível':'Carregando foto…'}</span>}
  </div>
}

function RaceSummary({race}:{race:Race}){
  return <><h3>{race.title}</h3><p><MapPin size={16}/> {race.city}</p>
    <div className="race-sports">{race.sports.map(s=><span key={s}><SportIcon sport={s} size={16}/>{s}</span>)}</div>
    <p><UsersRound size={17}/> {race.athletes} {race.athletes===1?'atleta informado':'atletas informados'}</p></>
}

export function RaceEvents(){
  const {community,today}=useSport()
  const [races,setRaces]=useState<Race[]>()
  const [position,setPosition]=useState<Coordinates>()
  const [locationStatus,setLocationStatus]=useState('')
  const [isLocating,setIsLocating]=useState(false)
  const [permitted,setPermitted]=useState(false)
  const [create,setCreate]=useState(false)
  const [error,setError]=useState(false)
  const [revision,setRevision]=useState(0)
  useEffect(()=>{
    if(!community){setRaces([]);return}
    let active=true
    setError(false)
    void community.upcomingRaces(today).then(rows=>{if(active)setRaces(rows)},()=>{if(active)setError(true)})
    return ()=>{active=false}
  },[community,today,revision])
  useEffect(()=>{
    if(!community)return
    let active=true
    void community.canPublishRace().then(value=>{if(active)setPermitted(value)},()=>{})
    return ()=>{active=false}
  },[community])
  function locate(){
    if(!navigator.geolocation){setLocationStatus('Localização indisponível neste navegador.');return}
    setIsLocating(true);setLocationStatus('')
    navigator.geolocation.getCurrentPosition(({coords})=>{
      setPosition({lat:coords.latitude,lon:coords.longitude});setIsLocating(false)
    },error=>{
      setIsLocating(false);setPosition(undefined)
      setLocationStatus(error.code===1?'Permita a localização no navegador para ver provas próximas.':'Não foi possível obter sua localização. Tente novamente.')
    },{timeout:12000,maximumAge:120000,enableHighAccuracy:false})
  }
  const close=position&&races?nearbyRaces(races,position):[]
  return <div className="race-directory stack">
    <section className="panel roomy stack">
      <div className="panel-heading"><h2>Próximas de você</h2><button className="button secondary" type="button" disabled={isLocating} onClick={locate}><MapPin size={17}/>{isLocating?'Localizando…':position?'Atualizar localização':'Usar minha localização'}</button></div>
      <small>Provas futuras a até 100 km em linha reta.</small>
      {locationStatus&&<p role="status">{locationStatus}</p>}
      {position&&races&&!close.length&&<p>Nenhuma prova disponível nesse raio.</p>}
      {close.length>0&&<div className="race-carousel" aria-label="Provas próximas">{close.map(({race,km})=><Link className="panel roomy race-near" key={race.id} to={'/events/'+race.id}>
        <small><CalendarDays size={15}/> {shortDate(race.day)} · {race.time}</small><strong>{race.title}</strong><span>{race.city} · {Math.round(km)} km</span>
      </Link>)}</div>}
    </section>
    <section className="stack">
      <div className="panel-heading"><h2>Provas e eventos</h2>{permitted&&<button className="button primary" onClick={()=>setCreate(true)}>Cadastrar prova</button>}</div>
      {error?<p role="alert">Não foi possível carregar as provas. <button className="text-button" onClick={()=>setRevision(n=>n+1)}>Tentar novamente</button></p>:!races?<p role="status">Carregando provas…</p>:!races.length?<p>Nenhuma prova publicada.</p>:races.map(race=><Link className="panel race-card" to={'/events/'+race.id} key={race.id}><RacePhoto race={race}/><div className="roomy stack compact"><RaceSummary race={race}/></div></Link>)}
    </section>
    {create&&<RaceForm close={()=>setCreate(false)} saved={()=>{setCreate(false);setRevision(n=>n+1)}}/>}
  </div>
}

function RaceForm({close,saved}:{close:()=>void;saved:()=>void}){
  const {community,today}=useSport()
  const pending=useRef(false)
  const [busy,setBusy]=useState(false),[error,setError]=useState('')
  async function submit(e:FormEvent<HTMLFormElement>){
    const f=dataOf(e)
    if(!community||pending.current)return
    const text=(name:string)=>String(f.get(name)||'').trim()
    const registrationUrl=text('url')
    const disciplines=f.getAll('sport').map(String)
    if(!disciplines.length){setError('Selecione pelo menos uma modalidade.');return}
    if(registrationUrl&&!/^https:\/\/[^\s]+$/i.test(registrationUrl)){setError('Informe um link HTTPS.');return}
    pending.current=true;setBusy(true);setError('')
    try{
      const image=await compressedPhoto(f.get('photo') as File)
      await community.createRace({id:uid(),title:text('title'),day:text('day'),time:text('time'),city:text('city'),
        venue:text('venue'),description:text('description'),sports:disciplines,lat:Number(f.get('lat')),lon:Number(f.get('lon')),
        athletes:Number(f.get('athletes')),photoCredit:text('credit'),registrationUrl},image)
      saved()
    }catch(e){setError(e instanceof Error&&'code' in e?'Não foi possível publicar. Confira a conexão e sua permissão.':e instanceof Error?e.message:'Não foi possível publicar.')}
    finally{pending.current=false;setBusy(false)}
  }
  return <Modal title="Cadastrar prova" close={()=>{if(!busy)close()}}><form className="stack" onSubmit={submit}>
    <label>Nome da prova<input name="title" required maxLength={100}/></label>
    <div className="form-grid"><label>Data<input name="day" type="date" min={today} required/></label><label>Horário local<input name="time" type="time" required/></label></div>
    <label>Cidade e estado<input name="city" required maxLength={100}/></label><label>Local da prova<input name="venue" required maxLength={140}/></label>
    <div className="form-grid"><label>Latitude do local<input name="lat" type="number" step="any" min="-90" max="90" required/></label><label>Longitude do local<input name="lon" type="number" step="any" min="-180" max="180" required/></label></div>
    <fieldset className="race-form-sports"><legend>Modalidades</legend>{sports.map(s=><label key={s}><input type="checkbox" name="sport" value={s}/> {s}</label>)}</fieldset>
    <label>Atletas já inscritos, conforme a organização<input name="athletes" type="number" min="0" max="1000000" step="1" defaultValue={0} required/></label>
    <label>Informações da prova<textarea name="description" maxLength={2000} required rows={4}/></label>
    <label>Foto autorizada de um ponto turístico da cidade<input name="photo" type="file" accept={photoAccept} required/></label>
    <label>Crédito da foto<input name="credit" maxLength={180} required/></label>
    <label>Link oficial de inscrição (opcional)<input type="url" name="url" maxLength={500} placeholder="https://"/></label>
    {error&&<p role="alert">{error}</p>}<button className="button primary" disabled={busy}>{busy?'Publicando…':'Publicar prova'}</button>
  </form></Modal>
}

export function RaceDetail(){
  const {eventId}=useParams()
  const {community}=useSport()
  const [state,setState]=useState<{id:string;race?:Race;error?:boolean}>()
  const [retry,setRetry]=useState(0)
  useEffect(()=>{
    let active=true
    if(community&&eventId)void community.race(eventId).then(r=>{if(active)setState({id:eventId,race:r})},()=>{if(active)setState({id:eventId,error:true})})
    return ()=>{active=false}
  },[community,eventId,retry])
  const current=state?.id===eventId?state:undefined
  const race=current?.race
  return <div className="race-directory stack"><Link className="text-button" to="/community?aba=Eventos"><ArrowLeft size={17}/>Voltar a eventos</Link>
    {!community?<p>Entre na conta para consultar a prova.</p>:!current?<p role="status">Carregando prova…</p>:current.error?<p role="alert">Não foi possível carregar. <button className="text-button" onClick={()=>{setState(undefined);setRetry(v=>v+1)}}>Tentar novamente</button></p>:!race?<p>Prova indisponível.</p>:<>
      <Heading title={race.title}/><div className="panel race-card"><RacePhoto race={race} key={race.id}/><div className="roomy stack"><small>Foto: {race.photoCredit}</small>
      <RaceSummary race={race}/><p><CalendarDays size={17}/> {shortDate(race.day)} · {race.time}</p>
      <div><strong>Local</strong><p>{race.venue}</p></div><div><strong>Sobre a prova</strong><p className="race-description">{race.description}</p></div>
      <button className="button primary" disabled>Inscrever-se</button><p className="muted">Inscrições pelo aplicativo ainda indisponíveis.</p></div></div>
    </>}
  </div>
}

export function CommunityChallenges(){
  const {community,today}=useSport()
  const [items,setItems]=useState<CommunityChallenge[]>()
  const [create,setCreate]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('')
  const [revision,setRevision]=useState(0)
  useEffect(()=>{
    if(!community)return
    let active=true
    void community.communityChallenges(today).then(rows=>{if(active)setItems(rows)},()=>{if(active)setError('Não foi possível carregar os desafios da comunidade.')})
    return ()=>{active=false}
  },[community,today,revision])
  async function submit(e:FormEvent<HTMLFormElement>){
    const f=dataOf(e)
    if(!community||busy)return
    const start=String(f.get('start')),end=String(f.get('end'))
    if(start>end){setError('A data final deve ser igual ou posterior ao início.');return}
    setBusy(true);setError('')
    try{
      await community.createCommunityChallenge({id:uid(),start,end,sport:String(f.get('sport')),title:String(f.get('title')).trim(),description:String(f.get('description')).trim(),target:Number(f.get('target'))})
      setCreate(false);setRevision(n=>n+1)
    }catch{setError('Não foi possível publicar o desafio. Tente novamente.')}
    finally{setBusy(false)}
  }
  return <section className="panel roomy stack"><div className="panel-heading"><h2>Desafios da comunidade</h2>{community&&<button className="button primary" onClick={()=>{setError('');setCreate(true)}}>Criar desafio</button>}</div>
    {error&&!create&&<p role="alert">{error} <button className="text-button" onClick={()=>{setError('');setRevision(n=>n+1)}}>Tentar novamente</button></p>}
    {!community?<p>Entre na conta para criar um desafio.</p>:!items&&!error?<p role="status">Carregando desafios…</p>:items?.length?items.map(c=><article className="line-row" key={c.id}><div><strong>{c.title}</strong><p>{c.description}</p><small>{c.sport} · {c.target} {c.target===1?'treino':'treinos'} · {shortDate(c.start)} a {shortDate(c.end)}</small></div></article>):!error&&<p>Nenhum desafio publicado.</p>}
    {create&&<Modal title="Criar desafio" close={()=>{if(!busy)setCreate(false)}}><form className="stack" onSubmit={submit}>
      <label>Nome<input name="title" required maxLength={100}/></label><label>Descrição<textarea name="description" required maxLength={600}/></label>
      <label>Modalidade<Select name="sport">{sports.map(s=><option key={s}>{s}</option>)}</Select></label>
      <label>Meta de treinos<input name="target" type="number" min="1" max="1000" step="1" required/></label>
      <div className="form-grid"><label>Início<input name="start" type="date" min={today} defaultValue={today} required/></label><label>Fim<input name="end" type="date" min={today} required/></label></div>
      {error&&<p role="alert">{error}</p>}<button className="button primary" disabled={busy}>{busy?'Publicando…':'Publicar desafio'}</button>
    </form></Modal>}
  </section>
}
