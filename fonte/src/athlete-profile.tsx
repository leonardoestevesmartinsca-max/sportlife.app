import {useEffect,useRef,useState,type FormEvent} from 'react'
import {ArrowLeft,Award,Camera,ChevronRight,Crown,LogOut,Pencil,Save,Settings,Trophy,X} from 'lucide-react'
import {Link,useNavigate,useParams} from 'react-router-dom'
import {medalsFor} from './athlete'
import {ProfileAvatar} from './profile-photo'
import {compressedPhoto,photoAccept} from './image-upload'
import {km,shortDate,type Workout} from './model'
import {pagesOpenTesting,usePremiumAccess} from './premium'
import {useClubs} from './sharing'
import {useSport} from './store'
import {dataOf,Empty,Modal,Select,SportIcon} from './ui'
import {UserRound} from 'lucide-react'

function ageOn(birth:string,today:string){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(birth)||birth>today)return undefined
  return Number(today.slice(0,4))-Number(birth.slice(0,4))-Number(today.slice(5)<birth.slice(5))
}
const duration=(s:number)=>Math.floor(s/60)+'m '+String(Math.floor(s%60)).padStart(2,'0')+'s'
const completed=(w:Workout)=>w.savedAt||w.date

function OtherProfile({id}:{id:string}){
  const {community,state,change}=useSport()
  const {shared}=useClubs()
  const navigate=useNavigate()
  const [profile,setProfile]=useState<{name:string;private:boolean;photo?:string;age?:number;club?:string}|null>()
  const [relation,setRelation]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  useEffect(()=>{
    if(!community)return
    let active=true
    setProfile(undefined)
    const refresh=()=>void community.readProfile(id).then(value=>{if(active)setProfile(value||null)},()=>{if(active)setProfile(null)})
    refresh()
    const stop=community.watchFollow(id,value=>{setRelation(value);refresh()},()=>setRelation(''))
    return ()=>{active=false;stop()}
  },[community,id])
  const demo=community?undefined:state.posts.find(p=>p.author===id&&!p.mine&&!state.blocked.includes(id))
  const name=profile?.name||demo?.author
  const club=shared.find(c=>c.id===profile?.club&&!c.closed)
  const current=community?relation:state.following.includes(id)?'accepted':'none'
  async function follow(){
    if(busy||!current)return
    setBusy(true);setError('')
    try{
      if(community){
        if(current==='none')await community.follow(id,profile?.private===false)
        else await community.unfollow(id)
      }else change(s=>({...s,following:current==='accepted'?s.following.filter(n=>n!==id):[...s.following,id]}))
    }catch{setError('Erro ao atualizar seguidor.')}
    finally{setBusy(false)}
  }
  return <div className="athlete-profile stack">
    <button className="icon-button" aria-label="Voltar" onClick={()=>window.history.state?.idx>0?navigate(-1):navigate('/community')}><ArrowLeft size={20}/></button>
    {community&&profile===undefined?<p role="status">Carregando perfil...</p>:!name?<Empty icon={UserRound} title="Perfil não encontrado."/>:
      <section className="panel roomy stack peer-profile">
        <span className="avatar large" aria-hidden="true">{profile?.photo?<img className="profile-avatar-image" src={profile.photo} alt=""/>:name.charAt(0).toUpperCase()}</span>
        <h1>{name}</h1>{profile?.age&&<p>{profile.age} anos</p>}
        {club&&<Link className="text-button" to={'/clubs/'+club.id}>{club.name}</Link>}
        <button className={'button '+(current==='none'?'primary':'secondary')} aria-pressed={current==='accepted'} disabled={busy||!current} onClick={()=>void follow()}>{current==='accepted'?'Seguindo':current==='pending'?'Solicitado':profile?.private?'Solicitar seguir':'Seguir'}</button>
        {error&&<p role="alert">{error}</p>}
      </section>}
  </div>
}

function OwnProfile(){
  const {state,community,cloudUid,accountEmail,signOut,confirmChange,message,today}=useSport()
  const navigate=useNavigate()
  const {shared}=useClubs()
  const settings=state.settings
  const premium=usePremiumAccess()==='premium'
  const [birth,setBirth]=useState('')
  const [birthDraft,setBirthDraft]=useState<string>()
  const [bio,setBio]=useState<string>()
  const [board,setBoard]=useState(false)
  const [sharing,setSharing]=useState(false)
  const [selectedVisibility,setSelectedVisibility]=useState<{photo:boolean;age:boolean;club:string}>()
  const [reload,setReload]=useState(0)
  const [working,setWorking]=useState(false)
  const [error,setError]=useState('')
  const [counts,setCounts]=useState<{followers:number;following:number;partial:boolean}>()
  const [city,setCity]=useState('')
  const input=useRef<HTMLInputElement>(null)
  const swipe=useRef<number>()
  const pull=useRef<number>()
  useEffect(()=>{
    let active=true
    if(community){
      void community.birthday().then(d=>{if(active)setBirth(d||'')},()=>{})
      void community.profileCounts().then(value=>{if(active)setCounts(value)},()=>{})
    }
    return ()=>{active=false}
  },[community,reload])
  useEffect(()=>{
    const {cityId,uf}=settings.region||{}
    if(!cityId||!uf){setCity('');return}
    let active=true
    void fetch(new URL('municipios.json',document.baseURI)).then(r=>r.json()).then((rows:Record<string,[string,string]>)=>{if(active)setCity(rows[cityId]?.[0]||'')}).catch(()=>{})
    return ()=>{active=false}
  },[settings.region?.cityId,settings.region?.uf])
  const age=ageOn(birth,today)
  const groups=medalsFor(state.workouts)
  const achieved=groups.flatMap(g=>g.levels.filter(n=>n<=g.value).map(n=>({key:g.group+n,label:g.group.split(' · ')[0]+' · '+n+' '+g.unit})))
  const total=groups.reduce((sum,g)=>sum+g.levels.length,0)
  const totals=new Map<Workout['sport'],{meters:number;count:number;seconds:number}>()
  for(const w of state.workouts){
    const row=totals.get(w.sport)||{meters:0,count:0,seconds:0}
    totals.set(w.sport,{meters:row.meters+w.distance,count:row.count+1,seconds:row.seconds+w.seconds})
  }
  async function save(task:()=>Promise<unknown>,success:string){
    if(working)return
    setWorking(true);setError('')
    try{await task();if(success)message(success)}
    catch{setError('Algo deu errado ao salvar. Confira a conexão e tente novamente.')}
    finally{setWorking(false)}
  }
  function saveBio(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    const value=(bio||'').trim()
    void save(async()=>{await confirmChange(s=>({...s,settings:{...s.settings,bio:value}}));setBio(undefined)},'Bio atualizada')
  }
  return <div className="athlete-profile stack" onTouchStart={e=>{pull.current=window.scrollY<2?e.touches[0].clientY:undefined}} onTouchEnd={e=>{if(pull.current!==undefined&&e.changedTouches[0].clientY-pull.current>100)setReload(n=>n+1);pull.current=undefined}}>
    <header className="athlete-profile-heading">
      <div className="athlete-cover">{settings.cover&&<img src={settings.cover} alt=""/>}
        <input ref={input} type="file" accept={photoAccept} hidden onChange={e=>{
          const file=e.currentTarget.files?.[0];e.currentTarget.value=''
          if(file)void save(async()=>{const cover=await compressedPhoto(file);await confirmChange(s=>({...s,settings:{...s.settings,cover}}))},'Capa atualizada')
        }}/>
        <button type="button" className="icon-button" aria-label="Alterar capa" disabled={working} onClick={()=>input.current?.click()}><Camera size={20}/></button>
      </div>
      <div className="athlete-profile-intro">
        <div className="panel-heading"><ProfileAvatar initials={settings.name.charAt(0).toUpperCase()} large/><button className="button secondary" onClick={()=>{setError('');setBirthDraft(birth)}}><Pencil size={16}/>Editar</button></div>
        <h1><span className="sr-only">Meu perfil · </span>{settings.name}</h1>
        <p className="muted">{[city,accountEmail].filter(Boolean).join(' · ')}</p>
        <p className="badge">{pagesOpenTesting?'Acesso de teste':premium?'Premium':settings.private?'Perfil privado':'Perfil público'}</p>
      </div>
    </header>
    <section className="panel roomy stack">
      <h2>Biografia</h2>
      {bio===undefined?<><p className="athlete-bio">{settings.bio}</p><button className="text-button" onClick={()=>setBio(settings.bio||'')}>{settings.bio?'Editar biografia':'+ Adicionar biografia'}</button></>:<form className="stack" onSubmit={saveBio}>
        <label>Biografia<textarea rows={3} value={bio} maxLength={200} onChange={e=>setBio(e.target.value)}/></label>
        <div className="panel-heading"><small>{bio.length}/200</small><div className="actions"><button className="icon-button" type="button" disabled={working} aria-label="Cancelar edição da biografia" onClick={()=>setBio(undefined)}><X size={18}/></button><button className="button primary" disabled={working}><Save size={16}/>Salvar</button></div></div>
      </form>}
    </section>
    <div className="athlete-numbers">{[['Treinos',state.workouts.length],['Seguidores',counts?.followers??'—'],['Seguindo',counts?(counts.partial?'≥':'')+counts.following:community?'—':state.following.length]].map(([title,value])=><div className="panel" key={title}><strong>{value}</strong><small>{title}</small></div>)}</div>
    <section className="panel roomy stack"><h2>Dados físicos</h2><div className="athlete-numbers">{[['Peso (kg)',settings.profileWeightKg??'—'],['Altura (m)',settings.height_cm?(settings.height_cm/100).toLocaleString('pt-BR',{minimumFractionDigits:2}):'—'],['Idade',age??'—']].map(([title,value])=><div key={title}><strong>{value}</strong><small>{title}</small></div>)}</div><small>Data de nascimento: {birth?birth.split('-').reverse().join('/'):'—'} · visível só para você</small></section>
    <button className="panel roomy athlete-medal-summary" onClick={()=>setBoard(true)}><span><Trophy size={20}/> <strong>Medalhas · {achieved.length}/{total}</strong><small>Ver todas <ChevronRight size={14}/></small></span>
      {achieved.length?<span className="athlete-earned">{achieved.slice(0,5).map(m=><span key={m.key}><Award size={20}/>{m.label}</span>)}</span>:<span>Nenhuma medalha ainda. Treine para conquistar a primeira!</span>}
    </button>
    {totals.size>0&&<section className="panel roomy stack"><h2>Km por modalidade</h2>{[...totals].sort((a,b)=>b[1].meters-a[1].meters).map(([sport,t])=><div className="line-row" key={sport}><span><SportIcon sport={sport}/>{sport}</span><span><strong>{km(t.meters)} km</strong><small>{t.count} {t.count===1?'treino':'treinos'} · {Math.floor(t.seconds/60)} min</small></span></div>)}</section>}
    <section className="panel roomy stack"><h2>Atividades recentes</h2>{state.workouts.length?[...state.workouts].sort((a,b)=>completed(b).localeCompare(completed(a))).slice(0,5).map(w=><div className="line-row" key={w.id}><span><SportIcon sport={w.sport}/><span>{w.sport}<small>{shortDate(w.date)}</small></span></span><span><strong>{km(w.distance)} km</strong><small>{duration(w.seconds)}</small></span></div>):<p className="muted">Nenhuma atividade registrada.</p>}</section>
    <section className="panel roomy stack athlete-plan"><h2><Crown size={21}/> {pagesOpenTesting?'Recursos Premium em teste':'SportLife Premium'}</h2><p>{pagesOpenTesting?'Planos de treino, alimentação e histórico completo estão liberados durante os testes.':'Planos de treino, alimentação e histórico completo.'}</p><Link className="button primary" to="/subscription">Ver planos</Link></section>
    {community&&<button className="button secondary" onClick={()=>{
      setError('');setSelectedVisibility(undefined);setSharing(true)
      if(cloudUid)void community.readProfile(cloudUid).then(p=>setSelectedVisibility({photo:!!p?.photo,age:p?.age!==undefined&&p.age!==null,club:p?.club||''}),()=>setSelectedVisibility({photo:false,age:false,club:''}))
    }}>Visibilidade do perfil</button>}
    <Link className="button secondary" to="/settings"><Settings size={18}/>Configurações</Link>
    {signOut&&<button className="button secondary athlete-exit" disabled={working} onClick={()=>void save(async()=>{await signOut();navigate('/',{replace:true})},'')}><LogOut size={18}/>Sair da conta</button>}
    {error&&<p role="alert">{error}</p>}
    {birthDraft!==undefined&&<Modal title="Data de nascimento" close={()=>{if(!working)setBirthDraft(undefined)}}><form className="stack" onSubmit={e=>{
      e.preventDefault()
      const value=birthDraft
      if(ageOn(value,today)===undefined)return
      void save(async()=>{if(community)await community.setBirthday(value);setBirth(value);setBirthDraft(undefined)},'Data de nascimento atualizada.')
    }}><label>Data de nascimento<input type="date" max={today} required value={birthDraft} onChange={e=>setBirthDraft(e.target.value)}/></label><button className="button primary" disabled={working}>Salvar</button>{error&&<p role="alert">{error}</p>}</form></Modal>}
    {board&&<Modal title={'Quadro de Medalhas · '+achieved.length+'/'+total} close={()=>setBoard(false)} className="athlete-medal-sheet"><div className="stack" onTouchStart={e=>{swipe.current=e.currentTarget.closest('.modal-inner')?.scrollTop===0?e.touches[0].clientY:undefined}} onTouchEnd={e=>{if(swipe.current!==undefined&&e.changedTouches[0].clientY-swipe.current>95)setBoard(false);swipe.current=undefined}}>
      {groups.map(g=><section key={g.group}><h3>{g.group} · {g.levels.filter(n=>n<=g.value).length}/{g.levels.length}</h3><div className="athlete-medal-grid">{g.levels.map(n=><span key={n} className={n<=g.value?'earned':''} title={g.group+': '+n+' '+g.unit}><Award size={20}/>{n}</span>)}</div></section>)}
    </div></Modal>}
    {sharing&&community&&<Modal title="Visibilidade do perfil" close={()=>{if(!working)setSharing(false)}}>{selectedVisibility?<form className="stack" onSubmit={e=>{
      const f=dataOf(e)
      void save(async()=>{await community.publishProfileCard(f.has('photo')?settings.photo||'':'',f.has('age')?age??null:null,String(f.get('club')||''));setSharing(false)},'Visibilidade atualizada.')
    }}><p>Escolha o que pode aparecer para atletas autorizados. O nome continua no perfil.</p>
      <label><input type="checkbox" name="photo" defaultChecked={selectedVisibility.photo} disabled={!settings.photo}/> Mostrar foto de perfil</label>
      <label><input type="checkbox" name="age" defaultChecked={selectedVisibility.age} disabled={age===undefined||age<18||age>125}/> Mostrar somente a idade</label>
      <label>Clube <Select name="club" defaultValue={selectedVisibility.club}><option value="">Não mostrar</option>{shared.filter(c=>!c.closed&&(c.mine||c.joined)).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</Select></label>
      <button className="button primary" disabled={working}>Salvar visibilidade</button>{error&&<p role="alert">{error}</p>}
    </form>:<p role="status">Carregando perfil...</p>}</Modal>}
  </div>
}

export function ProfilePage(){
  const {name}=useParams()
  const {cloudUid}=useSport()
  return name&&name!==cloudUid?<OtherProfile key={name} id={name}/>:<OwnProfile/>
}
