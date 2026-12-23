import {Explore} from './explore'
import {ClubSettings,ClubCover} from './club-settings'
import {ClubEvents,ClubMembers} from './club-events-panel'
import {WorkoutFeedMetrics} from './workout-feed-metrics'
import {GeneralFeed} from './general-feed'
import {NotificationsPage} from './athlete'
import {Bell,Settings} from 'lucide-react'
import {ClubsRanking,JoinClub,SharedActivities,useClubs} from './sharing'
import { compressedPhoto, photoAccept } from './image-upload'
import { useEffect,useRef,useState, type FormEvent } from 'react'
import { CalendarDays, Flag, Heart, ImagePlus, LockKeyhole, MapPin, MessageCircle, Plus, Search, Shield, Trash2, Trophy, UsersRound } from 'lucide-react'
import { Link, useNavigate, useParams,useSearchParams } from 'react-router-dom'
import { sports } from './domain.mjs'
import { km, shortDate, uid, workoutDay, type Club, type ClubEvent, type Post, type Sport } from './model'
import { useSport } from './store'
import { dataOf, Empty, Heading, Modal, PillTabs, SaveButton, Select, SportIcon } from './ui'
import { RoutePlot } from './workout'

function PostCard({post}: {post: Post}) {
  const {state, change, confirmChange, message} = useSport()
  const [show, setShow] = useState(false)
  const [menu, setMenu] = useState(false)
  const [report, setReport] = useState(false)
  const [edit, setEdit] = useState('')
  const [sending,setSending]=useState(false)
  const [commentError,setCommentError]=useState('')
  const pendingComment=useRef(false)
  const w = post.workoutId ? state.workouts.find(w => w.id === post.workoutId) : undefined
  const name = post.mine ? state.settings.name : post.author
  const authorLink = post.mine ? '/profile' : `/profile/${encodeURIComponent(post.author)}`
  function update(fn: (old: Post) => Post) {
    change(s => ({...s, posts: s.posts.map(p => p.id === post.id ? fn(p) : p)}))
  }
  async function comment(e: FormEvent<HTMLFormElement>) {
    const form=e.currentTarget
    const text=String(dataOf(e).get('text')||'').trim()
    if(!text||pendingComment.current)return
    const id=uid()
    pendingComment.current=true
    setSending(true)
    setCommentError('')
    try{
      await confirmChange(s=>({...s,posts:s.posts.map(p=>p.id!==post.id?p:{
        ...p,comments:edit?p.comments.map(c=>c.id===edit?{...c,text}:c):[...p.comments,{id,text,author:s.settings.name,mine:true}]
      })}))
      form.reset()
      setEdit('')
    }catch{setCommentError('Não foi possível salvar o comentário. Tente novamente.')}
    finally{pendingComment.current=false;setSending(false)}
  }
  return <article className="panel post-card">
    <div className="panel-heading"><div className="caption-icon"><Link to={authorLink} className={`avatar ${post.color ?? ''}`} aria-label={`Perfil de ${name}`}>{post.initials}</Link><div><Link to={authorLink} className="post-author">{name}</Link><p>{shortDate(post.date)}{post.mine && state.settings.private ? ' · Perfil privado' : ''}</p></div></div><div className="post-tools"><SaveButton item={{type:'Post',id:post.id}}/><button type="button" className="icon-button more-button" aria-label="Opções da publicação" aria-expanded={menu} onClick={() => setMenu(!menu)}>···</button></div></div>
    {menu && <div className="post-menu actions">{post.mine ? <button className="button secondary" onClick={() => {change(s => ({...s, posts: s.posts.filter(p => p.id !== post.id)})); message('Publicação excluída.')}}><Trash2 size={17}/>Excluir publicação</button> : <><button className="button secondary" onClick={() => setReport(true)}><Flag size={16}/>Denunciar</button><button className="button secondary" onClick={() => {change(s => ({...s, blocked: [...s.blocked, post.author], following: s.following.filter(n => n !== post.author)})); message('Atleta bloqueado nesta conta.')}}>Bloquear atleta</button></>}</div>}
    {post.text && <p className="post-copy">{post.text}</p>}
    {w && <div className="shared-workout"><SportIcon sport={w.sport}/><strong>{w.sport}</strong><WorkoutFeedMetrics workout={w} route={post.share==='map'&&w.points.length>1}/></div>}
    {w && post.share === 'map' && w.points.length > 1 && <RoutePlot points={w.points}/>}
    {post.image && <img loading="lazy" decoding="async" className="post-image" src={post.image} alt="Foto da publicação"/>}
    <div className="post-interactions"><button className={'text-button' + (post.liked ? ' liked' : '')} aria-label={post.liked ? 'Descurtir' : 'Curtir'} aria-pressed={Boolean(post.liked)} onClick={() => update(p => ({...p, liked: !p.liked, likes: p.likes + (p.liked ? -1 : 1)}))}><Heart size={18} fill={post.liked ? 'currentColor' : 'none'}/>{post.likes}</button><button className="text-button" aria-expanded={show} onClick={() => setShow(!show)}><MessageCircle size={18}/>{post.comments.length} {post.comments.length === 1 ? 'comentário' : 'comentários'}</button></div>
    {show && <div className="comments">{post.comments.map(c => <div className="comment" key={c.id}><div><strong>{c.author}</strong><p>{c.text}</p></div>{c.mine && <div className="actions"><button className="text-button" onClick={() => setEdit(c.id)}>Editar</button><button className="icon-button" aria-label="Excluir comentário" title="Excluir comentário" onClick={() => update(p => ({...p,comments:p.comments.filter(i => i.id !== c.id)}))}><Trash2 size={15}/></button></div>}</div>)}
      {commentError&&<p role="alert">{commentError}</p>}<form key={edit} className="inline-form" onSubmit={comment}><label>{edit ? 'Edite seu comentário' : 'Seu comentário'}<input name="text" readOnly={sending} required maxLength={350} defaultValue={post.comments.find(c => c.id === edit)?.text}/></label><button className="button secondary" disabled={sending}>{sending?'Salvando…':edit?'Salvar':'Enviar'}</button>{edit && <button type="button" className="text-button" onClick={() => setEdit('')}>Cancelar</button>}</form>
    </div>}
    {report && <Modal title="Denunciar publicação" close={() => setReport(false)}><form className="stack" onSubmit={e => {const reason = String(dataOf(e).get('reason')); const id = uid(); change(s => ({...s, reports: [...s.reports, {id, target: post.id, reason}]})); setReport(false); message('Denúncia salva nesta conta.')}}><label>Motivo<Select name="reason"><option>Conteúdo impróprio</option><option>Assédio</option><option>Spam</option><option>Outro</option></Select></label><div className="actions"><button className="button secondary" type="button" onClick={() => setReport(false)}>Cancelar</button><button className="button primary">Registrar denúncia</button></div></form></Modal>}
  </article>
}

function Composer({club, close, inline=false}: {club?: string; inline?:boolean; close: () => void}) {
  const {state, change, message, community} = useSport()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [valid,setValid]=useState(false)
  const [preview,setPreview]=useState('')
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview)},[preview])
  const submitting=useRef(false)
  const operation=useRef(uid())
  async function submit(e: FormEvent<HTMLFormElement>) {
    const values = dataOf(e)
    if(submitting.current)return
    const text = String(values.get('text')).trim()
    const file = values.get('image') as File
    if (!text && !file.size) {setError('Escreva uma mensagem ou selecione uma foto.'); return}
    if(community&&!navigator.onLine){setError('Sem conexão. Reconecte e tente novamente.');return}
    submitting.current=true
    try {
      setBusy(true)
      const image = file.size ? await compressedPhoto(file) : undefined
      const newPost: Post = {id: operation.current, author: state.settings.name, initials: state.settings.name.split(/\s+/).slice(0,2).map(s => s[0]).join('').toUpperCase(), text, image, likes: 0, comments: [], mine: true, date: new Date().toISOString(), club}
      if(community && !club)await community.post({...newPost,publicMessage:true}); else change(s => ({...s, posts: [newPost, ...s.posts]}))
      message(community?'Publicação salva na sua conta.':'Publicação salva neste dispositivo.')
      close()
    } catch (issue) {setError(issue instanceof Error ? issue.message : 'Não foi possível processar a imagem.')}
    finally {submitting.current=false;setBusy(false)}
  }
  const content=<>{community&&<p>{club?'Esta publicação ficará na sua conta.':state.settings.private?'Somente seguidores aprovados poderão ver.':'Esta publicação aparecerá no feed geral.'} Para compartilhar um treino, abra o <Link to="/history">histórico</Link> e escolha Publicar.</p>}<form className="stack" onChange={e=>{const values=new FormData(e.currentTarget);setValid(Boolean(String(values.get("text")||"").trim()||(values.get("image") as File)?.size))}} onSubmit={submit}><label>Mensagem<textarea name="text" rows={4} maxLength={500} placeholder={club?"Compartilhe algo com o clube…":"O que está treinando hoje?"}/></label><label><span><ImagePlus size={16}/> Foto (opcional)</span><input type="file" name="image" accept={photoAccept} onChange={e=>{const image=e.target.files?.[0];setPreview(image&&photoAccept.split(',').includes(image.type)?URL.createObjectURL(image):'')}}/></label>{preview&&<img className="composer-preview" alt="Prévia da foto da publicação" src={preview}/>}<small>Publique fotos que você tem autorização para compartilhar.</small>{error && <p className="info danger" role="alert">{error}</p>}<div className="actions">{!inline&&<button className="button secondary" type="button" onClick={close}>Cancelar</button>}<button className="button primary" disabled={busy||!valid}>{busy ? 'Processando…' : 'Publicar'}</button></div></form></>
  return inline?content:<Modal title="Nova publicação" close={()=>{if(!submitting.current)close()}}>{content}</Modal>
}

export function CommunityPage() {
  const {state,community,cloudUid}=useSport()
  const [params,setParams]=useSearchParams()
  const tabs=['Feed','Meu perfil','Explorar','Desafios','Eventos','Alertas']
  const requested=params.get('aba')||'Feed'
  const tab=tabs.includes(requested)?requested:'Feed'
  const [eventClub,setEventClub]=useState('')
  const [draft,setDraft]=useState(0)
  const [compose,setCompose]=useState(false)
  const {clubs}=useClubs()
  const unread=state.notices.filter(n=>!n.read).length
  const posts=state.posts.filter(p=>!p.club&&(!community||!p.publicMessage)&&!state.blocked.includes(p.author)&&(tab!=='Meu perfil'||p.mine))
  const choose=(name:string)=>setParams(name==='Feed'?{}:{aba:name})
  return <><Heading title="Comunidade" action={<button className="button secondary" aria-label={unread+' alertas não lidos'} onClick={()=>choose('Alertas')}><Bell size={19}/>{unread}</button>}/>
  <nav className="community-tabs" aria-label="Seções da Comunidade">{tabs.map(t=><button key={t} aria-pressed={t===tab} onClick={()=>choose(t)}>{t}</button>)}</nav>
  {(tab==='Feed'||tab==='Meu perfil')&&<div className="community-timeline stack">{tab==='Feed'&&!params.has('post')&&<section className="community-composer panel"><button type="button" onClick={()=>setCompose(true)}><span className="avatar" aria-hidden="true">{state.settings.name.trim().charAt(0)}</span><span>Compartilhe seu progresso</span><Plus size={20} aria-hidden="true"/></button></section>}
    {community?<GeneralFeed revision={draft} key={(cloudUid||'')+tab} mine={tab==='Meu perfil'} localPosts={posts} renderLocalPost={post=><PostCard post={post}/>}/>:posts.length?posts.map(p=><PostCard key={p.id} post={p}/>):<p>Nenhuma publicação.</p>}</div>}
  {tab==='Explorar'&&<Explore clubs={clubs}/>}
  {tab==='Desafios'&&<ChallengesPage/>}
  {tab==='Eventos'&&<div className="stack">{community?<><label>Agenda<Select value={eventClub} onChange={e=>setEventClub(e.target.value)}><option value="">Eventos gerais</option>{clubs.filter(c=>c.mine||c.joined).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</Select></label><ClubEvents key={eventClub} id={eventClub}/></>:state.events.map(e=><p key={e.id}>{e.title} · {shortDate(e.day)}</p>)}</div>}
  {tab==='Alertas'&&<NotificationsPage/>}{compose&&<Composer close={()=>{setCompose(false);setDraft(v=>v+1)}}/>}</>
}

function memberCount(total:number) {
  return total === 1 ? '1 membro' : total + ' membros'
}

export function ClubsPage() {
  const {change, message,community} = useSport()
  const {clubs,error,shared}=useClubs()
  const [busy,setBusy]=useState(false)
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState('Descobrir')
  const [create, setCreate] = useState(false)
  const [cities,setCities]=useState<Record<string,[string,string]>>({})
  const [uf,setUf]=useState('')
  const [cityError,setCityError]=useState(false)
  useEffect(()=>{
    if(!create)return
    let current=true
    setCityError(false)
    fetch(new URL('municipios.json',document.baseURI)).then(r=>{if(!r.ok)throw Error();return r.json()}).then(d=>{if(current)setCities(d)}).catch(()=>{if(current)setCityError(true)})
    return ()=>{current=false}
  },[create])
  const normalized = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  const search = normalized(query)
  const results = clubs.filter(c => (tab === 'Descobrir' || c.joined || c.mine) && normalized(`${c.name} ${c.sport} ${c.city}`).includes(search))
  async function submit(e: FormEvent<HTMLFormElement>) {
    const values = dataOf(e)
    const name = String(values.get('name')).trim()
    if (!name) return
    const cityId=String(values.get('city'))
    if(!cities[cityId] || cities[cityId][1]!==uf)return
    const file=values.get('banner') as File
    let image:string|undefined
    if(file?.size)try{image=await compressedPhoto(file);if(image.length>250000)throw Error('Escolha uma imagem menor.')}catch(e){message(e instanceof Error?e.message:'Foto inválida');return}
    const newClub: Club = {id: uid(), name, sport: String(values.get('sport')) as Sport, city:cities[cityId][0]+' / '+uf,cityId,uf,image, description: String(values.get('description')).trim(), closed: values.get('privacy') === 'Fechado', mine: true, joined: true, members: 0}
    if(community){
      if(busy)return
      setBusy(true)
      try{await community.create(newClub)}
      catch{message('Não foi possível criar o clube. Confira a conexão.');return}
      finally{setBusy(false)}
    }else change(s => ({...s, clubs: [...s.clubs, newClub]}))
    setCreate(false)
    message(community?'Clube criado.':'Clube criado nesta conta.')
    navigate(`/clubs/${newClub.id}`)
  }
  return <><Heading title="Clubes" subtitle="Busque grupos por nome, modalidade ou cidade." action={<button className="button primary" onClick={() => setCreate(true)}><Plus size={18}/>Criar clube</button>}/><div className="filter-row"><PillTabs items={['Descobrir','Meus clubes']} value={tab} set={setTab} label="Filtro de clubes"/><label className="search-field"><Search size={17}/><input type="search" aria-label="Buscar clubes" value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar clubes"/></label></div>
    {error && <p role="alert">{error}</p>}
    <ClubsRanking clubs={community?shared:clubs}/>
    {!results.length ? <Empty icon={UsersRound} title="Nenhum clube encontrado"/> : <div className="card-grid">{results.map(club => <article className="panel club-card" key={club.id}>{club.image ? <img loading="lazy" decoding="async" src={club.image} alt="Atividade de corrida ao ar livre"/> : <div className={`club-banner ${club.sport === 'Ciclismo' ? 'violet' : 'blue'}`}><SportIcon sport={club.sport} size={38}/></div>}<div className="roomy"><div className="panel-heading"><span className="badge">{club.sport}</span><SaveButton item={{type:'Clube',id:club.id}}/></div><h2><Link className="club-card-link" to={`/clubs/${club.id}`}>{club.name}</Link></h2><p className="muted">{club.city || 'Local a combinar'}</p><p>{club.description}</p><div className="line-row"><span><UsersRound size={16}/> {memberCount(club.members + (club.joined ? 1 : 0))}</span><span>{club.closed ? 'Fechado' : 'Público'}</span></div></div></article>)}</div>}
    {create && <Modal title="Criar clube" close={() => setCreate(false)}><form className="stack" onSubmit={submit}><label>Nome<input name="name" maxLength={70} required/></label><div className="form-grid"><label>Modalidade<Select name="sport"><option>Todos os esportes</option>{sports.map(s => <option key={s}>{s}</option>)}</Select></label><label>Visibilidade<Select name="privacy"><option>Público</option><option>Fechado</option></Select></label></div><div className="form-grid"><label>Estado<Select required value={uf} onChange={e=>setUf(e.target.value)}><option value="">Escolher UF</option>{[...new Set(Object.values(cities).map(c=>c[1]))].sort().map(s=><option key={s}>{s}</option>)}</Select></label><label>Município<Select key={uf} required name="city" defaultValue=""><option value="">Escolher cidade</option>{Object.entries(cities).filter(([,c])=>c[1]===uf).sort((a,b)=>a[1][0].localeCompare(b[1][0],'pt-BR')).map(([id,c])=><option key={id} value={id}>{c[0]}</option>)}</Select></label></div>{cityError&&<p role="alert">Lista de municípios indisponível. Reabra o formulário.</p>}<label>Foto de capa<input name="banner" type="file" accept={photoAccept}/></label><label>Descrição<textarea name="description" maxLength={280} required/></label><div className="actions"><button className="button secondary" type="button" onClick={() => setCreate(false)}>Cancelar</button><button disabled={busy} className="button primary">Criar clube</button></div></form></Modal>}
  </>
}

export function ClubDetail() {
  const {id} = useParams()
  const {state, today, change, message,community} = useSport()
  const [tab,setTab]=useState('Visão')
  const [config,setConfig]=useState('')
  const [draftVersion,setDraftVersion]=useState(0)
  const [eventModal, setEventModal] = useState(false)
  const {clubs,shared,error}=useClubs()
  const remote=shared.some(c=>c.id===id)
  const club = clubs.find(c => c.id === id)
  if(error && !club)return <p role="alert">{error}</p>
  if (!club) return <Empty icon={Shield} title="Clube indisponível" action={<Link className="button secondary" to="/clubs">Voltar aos clubes</Link>}/>
  const member = Boolean(club.joined || club.mine)
  const posts = state.posts.filter(post => post.club === club.id && !state.blocked.includes(post.author))
  const events = state.events.filter(e => e.club === club.id).sort((a,b) => (a.day+a.time).localeCompare(b.day+b.time))
  async function createEvent(e: FormEvent<HTMLFormElement>) {
    const f = dataOf(e)
    if (!club?.mine) return
    const event: ClubEvent = {id: uid(), club: club.id, title: String(f.get('title')).trim(), day: String(f.get('day')), time: String(f.get('time')), place: String(f.get('place')).trim()}
    if (!event.title || !event.place) return
    if(remote&&community){try{await community.createEvent(event)}catch{message("Não foi possível salvar o evento.");return}}
    else change(s => ({...s, events: [...s.events,event]}))
    setEventModal(false)
    message('Evento criado.')
  }
  return <><div className="club-profile stack"><Link className="text-button" to="/clubs">← Clubes</Link>
    <header className="club-identity"><div className="club-cover">{remote?<ClubCover club={club}/>:club.image&&<img alt="" src={club.image}/>}</div>
    <div className="club-title"><span className="club-monogram" aria-hidden="true">{club.name.trim().slice(0,1).toUpperCase()}</span><div><h1>{club.name}</h1><small>{club.closed?'Privado':'Público'} · {club.sport}</small><p>{club.city}</p></div></div>
    <div className="actions"><button className="button secondary" onClick={async()=>{try{if(navigator.share)await navigator.share({title:club.name,url:location.href});else{await navigator.clipboard.writeText(location.href);message('Link copiado.')}}catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))message('Compartilhe o endereço desta página.')}}}>Compartilhar</button><SaveButton item={{type:'Clube',id:club.id}}/>{remote&&club.mine&&<button className="button secondary" onClick={()=>setConfig(club.id)}><Settings size={16}/>Gerenciar</button>}</div></header>
    <nav className="club-sections" aria-label="Seções do clube">{[['Visão','Feed','Galeria'],['Desafios','Eventos','Classificação','Membros']].map(group=><div key={group[0]}>{group.map(name=><button key={name} aria-pressed={tab===name} onClick={()=>setTab(name)}>{name}</button>)}</div>)}</nav>{remote&&club.mine&&config===club.id&&<Modal title="Configurações do clube" close={()=>setConfig('')}><ClubSettings club={club} close={()=>setConfig('')}/></Modal>}{(tab==='Visão'||!member)&&<section className="panel roomy"><h2>Sobre o clube</h2><p>{club.description}</p><div className="actions"><span className="badge">{club.closed ? 'Fechado' : 'Público'}</span><span className="badge">{memberCount(club.members + (member ? 1 : 0))}</span>{remote?<JoinClub club={club}/>:club.mine ? <span className="badge rose">Criador</span> : !club.closed || member ? <button className="button primary" onClick={() => change(s => ({...s, clubs: s.clubs.map(c => c.id === id ? {...c, joined: !member} : c), events: member ? s.events.map(e => e.club === id ? {...e,rsvp:undefined} : e) : s.events}))}>{member ? 'Sair do clube' : 'Participar do clube'}</button> : <span className="info"><LockKeyhole size={16}/> Entrada por convite</span>}</div></section>}
    {member&&tab==='Membros'&&remote&&<ClubMembers key={club.id} id={club.id} owner={Boolean(club.mine)}/>}
    {member && tab==='Eventos' && remote && <ClubEvents key={club.id} id={club.id}/>}
    
    {member && tab==='Feed' && <section className="panel roomy"><Composer key={club.id+':'+draftVersion} inline club={club.id} close={()=>setDraftVersion(v=>v+1)}/></section>}
    {member&&tab==='Feed'&&<section className="stack">{posts.length ? posts.map(post => <PostCard post={post} key={post.id}/>) : <Link className="text-button" to="/history">Publicar treino do histórico</Link>}</section>}
    {member&&(tab==='Feed'||tab==='Classificação')&&<SharedActivities club={club.id} empty={tab==='Feed'} rankingsOnly={tab==='Classificação'}/>}
    {member&&tab==='Galeria'&&<section className="panel roomy"><h2>Galeria</h2>{posts.some(p=>p.image)?<div className="club-gallery">{posts.filter(p=>p.image).map(p=><img key={p.id} alt={p.text||'Foto do clube'} src={p.image}/>)}</div>:<p>Nenhuma foto disponível.</p>}</section>}
    {member&&tab==='Desafios'&&<section className="panel roomy"><h2>Desafios</h2><p>Os desafios disponíveis são da comunidade SportLife.</p><Link className="text-button" to="/challenges">Ver desafios da comunidade</Link></section>}
    {member&&!remote&&tab==='Membros'&&<section className="panel roomy"><h2>Membros</h2><p>{memberCount(club.members+1)}</p></section>}
    {member&&tab==='Eventos'&&<section className="panel roomy"><div className="panel-heading"><div className="caption-icon"><span className="icon-tile violet"><CalendarDays size={20}/></span><h2>{remote?"Eventos salvos nesta conta":"Eventos"}</h2></div>{club.mine && <button className="button secondary" onClick={() => setEventModal(true)}><Plus size={17}/>Novo</button>}</div>{!member ? <p className="muted">Eventos disponíveis para membros.</p> : !events.length ? <p className="muted">Nenhum evento agendado.</p> : events.map(event => <div className="event-row" key={event.id}><strong>{event.title}</strong><p>{shortDate(event.day)} · {event.time}</p><p><MapPin size={15}/>{event.place}</p><Select aria-label={`Confirmação para ${event.title}`} value={event.rsvp ?? ''} onChange={e => {const rsvp = e.target.value as ClubEvent['rsvp']; change(s => ({...s, events: s.events.map(x => x.id === event.id ? {...x,rsvp} : x)})); message('Confirmação registrada.')}}><option value="" disabled>Confirmar presença</option><option>Vou</option><option>Talvez</option><option>Não vou</option></Select></div>)}</section>}</div>

    {eventModal && <Modal title="Criar evento" close={() => setEventModal(false)}><form className="stack" onSubmit={createEvent}><label>Título<input name="title" required maxLength={75}/></label><div className="form-grid"><label>Dia<input type="date" name="day" required min={today}/></label><label>Horário<input type="time" name="time" required/></label></div><label>Local<input name="place" required maxLength={100}/></label><div className="actions"><button className="button secondary" type="button" onClick={() => setEventModal(false)}>Cancelar</button><button className="button primary">Criar evento</button></div></form></Modal>}
  </>
}

export function ChallengesPage() {
  const {state, change, today} = useSport()
  const start = today.slice(0,7) + '-01'
  const month = new Intl.DateTimeFormat('pt-BR', {month:'long', timeZone:'UTC'}).format(new Date(today + 'T12:00:00Z'))
  const eligible = state.workouts.filter(w => w.sport === 'Corrida' && w.quality === 'verified' && workoutDay(w.date,state.settings.zone) >= start && workoutDay(w.date,state.settings.zone) <= today)
  const distance = eligible.reduce((n,w) => n+w.distance,0)
  return <><Heading title="Desafios globais" subtitle="Progresso no desafio do mês"/><section className="panel roomy challenge-card"><span className="icon-tile amber"><Trophy size={23}/></span><h2>Desafio de corrida de {month}</h2><p className="muted">Demonstração · 30 km de corrida no mês</p><p>Só entram na meta as corridas verificadas.</p>{state.joinedChallenge && <><div className="line-row"><strong>{km(distance, 1)} / 30 km</strong><span>{eligible.length} {eligible.length === 1 ? 'corrida verificada' : 'corridas verificadas'}</span></div><div className="progress" role="progressbar" aria-label="Progresso do desafio" aria-valuenow={Math.round(Math.min(100,distance/300))}><span style={{width:`${Math.min(100,distance/300)}%`}}/></div></>}<button className={`button ${state.joinedChallenge ? 'secondary' : 'primary'}`} onClick={() => change(s => ({...s, joinedChallenge: !s.joinedChallenge}))}>{state.joinedChallenge ? 'Sair do desafio' : 'Participar do desafio'}</button></section></>
}
