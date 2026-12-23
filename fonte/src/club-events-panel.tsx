import {Link} from 'react-router-dom'
import {useEffect,useState} from 'react'
import type {ClubEvent} from './model'
import {useSport} from './store'
import {Select} from './ui'

function EventAnswer({event}:{event:ClubEvent}){
  const {community,message}=useSport()
  const [answer,setAnswer]=useState<ClubEvent['rsvp']>()
  useEffect(()=>community?.watchAnswer(event.club,event.id,setAnswer,()=>message('Falha ao carregar confirmação.')),[community,event.club,event.id])
  return <Select aria-label={'Presença em '+event.title} value={answer||''} onChange={e=>void community?.answer(event.club,event.id,e.target.value).catch(()=>message('Não foi possível confirmar presença.'))}><option value="" disabled>Confirmar presença</option>{['Vou','Talvez','Não vou'].map(a=><option key={a}>{a}</option>)}</Select>
}
export function ClubEvents({id}:{id:string}){
  const {community}=useSport()
  const [general,setGeneral]=useState(!id)
  const [events,setEvents]=useState<ClubEvent[]>()
  const [error,setError]=useState(false)
  useEffect(()=>{setEvents(undefined);setError(false);return community?.watchEvents(general?'':id,setEvents,()=>setError(true))},[community,id,general])
  return <section className="panel roomy stack"><h2>Eventos</h2>{id&&<div className="actions">{['Do clube','Gerais'].map((name,i)=><button key={name} className="button secondary" aria-pressed={general===Boolean(i)} onClick={()=>setGeneral(Boolean(i))}>{name}</button>)}</div>}
    {error?<p role="alert">Não foi possível carregar os eventos.</p>:!events?<p>Carregando…</p>:!events.length?<p>Nenhum evento agendado.</p>:events.map(e=><div key={e.id}><strong>{e.title}</strong><p>{e.day.split('-').reverse().join('/')} · {e.time} · {e.place}</p>{!general&&<EventAnswer event={e}/>}</div>)}</section>
}

export function ClubMembers({id,owner}:{id:string,owner:boolean}){
  const {community,cloudUid,message}=useSport()
  const [members,setMembers]=useState<{id:string,admin:boolean}[]>([])
  const [names,setNames]=useState<Record<string,string>>({})
  const [query,setQuery]=useState('')
  const [requests,setRequests]=useState<string[]>([])
  const [error,setError]=useState(false)
  const admin=members.some(m=>m.id===cloudUid&&m.admin)
  useEffect(()=>{
    if(!community)return
    const fail=()=>setError(true)
    const stop=community.watchRoster(id,setMembers,fail)
    const authors=community.watchAuthors(rows=>setNames(Object.fromEntries(rows.map(r=>[r.id,r.name]))),fail)
    return ()=>{stop();authors()}
  },[id,community])
  useEffect(()=>admin&&!owner?community?.watchRequests(id,setRequests,()=>setError(true)):undefined,[admin,owner,id,community])
  const name=(uid:string)=>names[uid]?.trim()||'Atleta'
  const act=(promise:Promise<unknown>|undefined)=>void promise?.catch(()=>message('Não foi possível salvar. Tente novamente.'))
  return <details className="panel roomy"><summary>Membros</summary><label>Pesquisar membro<input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
    {error&&<p role="alert">Não foi possível carregar os membros.</p>}
    {members.filter(m=>name(m.id).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).map(m=><div className="actions" key={m.id}><span className="avatar" aria-hidden="true">{name(m.id).charAt(0)}</span><Link to={"/profile/"+encodeURIComponent(m.id)}><strong>{name(m.id)}</strong></Link>{m.admin&&<small>Administrador</small>}{owner&&m.id!==cloudUid&&<button className="button secondary" onClick={()=>act(community?.setClubAdmin(id,m.id,!m.admin))}>{m.admin?'Remover função de administrador':'Tornar administrador'}</button>}</div>)}
    {admin&&!owner&&requests.map(user=><div className="actions" key={user}>{name(user)}<button onClick={()=>act(community?.membership(id,true,user))}>Aceitar</button><button onClick={()=>act(community?.refuse(id,user))}>Recusar</button></div>)}
  </details>
}
