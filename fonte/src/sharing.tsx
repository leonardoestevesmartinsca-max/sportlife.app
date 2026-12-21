import {Comments} from './general-feed'
import type {CommentTarget,community as communityService} from './cloud-social'
import {WorkoutFeedMetrics} from './workout-feed-metrics'
import {useEffect, useState, type FormEvent} from 'react'
import {Link,useNavigate} from 'react-router-dom'
import {measure,routeCoordinates} from './domain.mjs'
import {shortDate,type Workout,type Club,type Sport} from './model'
import {useSport} from './store'
import {dataOf,Select,SportIcon} from './ui'
import {leaders,rank,type Published} from './rankings'

const noRows='Ainda não há dados para o ranking'
const problem='Não foi possível sincronizar. Confira a conexão e tente novamente.'
const alias=(id:string)=>'Atleta '+id.slice(0,6).toUpperCase()

export function useClubs(){
  const {state,community}=useSport()
  const [shared,update]=useState<Club[]>([])
  const [error,setError]=useState('')
  useEffect(()=>community?.watchClubs(rows=>{
    update(rows.map(row=>({...row,members:row.count-(row.joined?1:0)})))
    setError('')
  },()=>setError(problem)),[community])
  // Older clubs were stored in private documents. Never migrate their details publicly.
  return {clubs:[...shared,...state.clubs.filter(c=>!shared.some(row=>row.id===c.id))],error,shared}
}

function Board({rows,title,unit}:{rows:{id:string;rank:number;name:string;score:number}[];title:string;unit:string}){
  return <section className="panel roomy"><h2>{title}</h2>
    {rows.length?<table className="ranking"><thead><tr><th>Pos.</th><th>{unit==='Atletas'?'Clube':'Atleta'}</th><th>{unit}</th></tr></thead>
    <tbody>{rows.map(r=><tr key={r.id}><td>{r.rank}º</td><td>{unit==='Atletas'?<Link to={'/clubs/'+r.id}>{r.name}</Link>:<><span className="avatar" aria-hidden="true">{r.name.charAt(0)}</span> {r.name}</>}</td><td>{r.score}</td></tr>)}</tbody></table>
    :<p className="muted">{noRows}</p>}</section>
}

export function ClubsRanking({clubs}:{clubs:Club[]}){
  return <Board title="Ranking de clubes" unit="Atletas" rows={rank(clubs.map(c=>({id:c.id,name:c.name,score:c.members+(c.joined?1:0)})))}/>
}

export function JoinClub({club}:{club:Club}){
  const {community,message}=useSport()
  const [names,setNames]=useState<Record<string,string>>({})
  useEffect(()=>club.mine&&club.closed?community?.watchAuthors(rows=>setNames(Object.fromEntries(rows.map(a=>[a.id,a.name]))),()=>setNames({})):undefined,[community,club.mine,club.closed])
  const [busy,setBusy]=useState(false)
  const [requests,setRequests]=useState<string[]>([])
  const [error,setError]=useState('')
  useEffect(()=>club.mine&&club.closed?community?.watchRequests(club.id,setRequests,()=>setError(problem)):undefined,[community,club.id,club.closed,club.mine])
  async function handle(user?:string){
    if(!community||busy)return
    setBusy(true)
    setError('')
    try{
      if(!user && club.closed && !club.joined){
        await community.request(club.id)
        message('Solicitação enviada. Aguarde a aprovação.')
      }else await community.membership(club.id,!!user||!club.joined,user)
    }catch{setError(problem)}finally{setBusy(false)}
  }
  return <>{club.mine?<><span className="badge">Criador</span>
    {requests.map(user=><span key={user} className="actions"><button key={user} className="button secondary" disabled={busy} onClick={()=>handle(user)}>Aceitar {names[user]||'Atleta'}</button><button className="button secondary" disabled={busy} onClick={async()=>{setBusy(true);try{await community?.refuse(club.id,user)}catch{setError(problem)}finally{setBusy(false)}}}>Recusar {names[user]||'Atleta'}</button></span>)}</>
    :<button disabled={busy} className="button primary" onClick={()=>handle()}>{club.joined?'Sair do clube':club.closed?'Solicitar entrada':'Participar do clube'}</button>}

    {error&&<p role="alert">{error}</p>}</>
}

function ClubActivityComments({service,target}:{service:ReturnType<typeof communityService>,target:CommentTarget}){
  const [open,setOpen]=useState(false)
  const [count,setCount]=useState<number>()
  function refresh(){void service.commentCount(target).then(setCount).catch(()=>setCount(undefined))}
  useEffect(refresh,[service,target.id])
  return <><button type="button" className="text-button" onClick={()=>setOpen(true)}>
    {count===undefined?'Comentários':count===1?'1 comentário':count+' comentários'}
  </button>{open&&<Comments service={service} row={target} authors={[]} close={()=>setOpen(false)} refresh={refresh}/>}</>
}

export function SharedActivities({club='',mine=false,empty=false,rankingsOnly=false}:{club?:string;mine?:boolean;empty?:boolean;rankingsOnly?:boolean}){
  const {state,community,cloudUid,today}=useSport()
  const [members,setMembers]=useState(new Map<string,number>())
  const [posts,setPosts]=useState<Published[]>([])
  const [monthly,setMonthly]=useState<Published[]>([])
  const [loaded,setLoaded]=useState(false)
  const [error,setError]=useState('')
  const month=today.slice(0,7)
  const zone='America/Sao_Paulo'
  const [monthBR,setMonth]=useState(()=>new Intl.DateTimeFormat('sv-SE',{timeZone:zone}).format(new Date()).slice(0,7))
  useEffect(()=>{
    const check=()=>setMonth(new Intl.DateTimeFormat('sv-SE',{timeZone:zone}).format(new Date()).slice(0,7))
    const timer=window.setInterval(check,30000)
    return ()=>clearInterval(timer)
  },[])
  useEffect(()=>{
    setPosts([]);setMonthly([]);setMembers(new Map());setError('');setLoaded(false)
    if(!community)return
    const fail=()=>setError(problem)
    // The feed shows recent posts. The ranking needs the entire month, even beyond 50 posts.
    const off=community.watchFeed(club,rows=>{setPosts(rows);setLoaded(true)},fail)
    const stopMonthly=club?community.watchFeed(club,setMonthly,fail,Date.parse(monthBR+'-01T00:00:00-03:00')):undefined
    const stop=club?community.watchMembers(club,setMembers,fail):undefined
    return ()=>{off();stopMonthly?.();stop?.()}
  },[community,club,monthBR])
  const [names,setNames]=useState<Record<string,string>>({})
  useEffect(()=>community?.watchAuthors(rows=>setNames(Object.fromEntries(rows.map(a=>[a.id,a.name]))),()=>setNames({})),[community])
  const label=(uid:string)=>names[uid]?.trim()||(uid===cloudUid?state.settings.name:'Atleta')
  const rows=club?posts.filter(p=>members.has(p.athlete)&&p.published>=members.get(p.athlete)!):mine?posts.filter(p=>p.athlete===cloudUid):posts
  const local:Published[]=state.posts.flatMap(p=>{
    const w=p.mine&&p.club===club?state.workouts.find(x=>x.id===p.workoutId):undefined
    return w?[{athlete:'self',workoutId:w.id,sport:w.sport,completed:Date.parse(w.savedAt||w.date),published:Date.parse(p.date),distance:w.distance,seconds:w.seconds,trace:'',caption:p.text}]:[]
  })
  const board=community?leaders(monthly,members,monthBR,zone,alias).map(row=>({...row,name:label(row.id)})):leaders(local,new Map([['self',0]]),month,state.settings.zone,()=>state.settings.name)
  if(error)return <p role="alert">{error}</p>
  const period=new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date((community?monthBR:month)+'-01'))
  return <>
    {empty&&loaded&&!rows.length&&<p className="muted">Nenhum treino publicado recentemente.</p>}
    {club&&rankingsOnly&&<Board title={'Treinos concluídos · '+period+' (Brasília)'} rows={board} unit="Treinos"/>}
    {!rankingsOnly&&[...rows].sort((a,b)=>b.published-a.published).map(p=><article className="panel roomy stack compact" key={p.athlete+p.workoutId}>
      <div className="caption-icon"><SportIcon sport={p.sport as Sport}/><div><h3>{p.sport}</h3><p>{label(p.athlete)} · {shortDate(new Date(p.completed).toISOString())}</p></div></div>
      <WorkoutFeedMetrics workout={p} route={Boolean(p.trace)}/>
      {p.caption&&<p className="post-copy">{p.caption}</p>}
      {p.trace&&<svg role="img" aria-label="Traçado publicado" width="100%" viewBox="0 0 320 320"><path d={p.trace} fill="none" stroke="currentColor" strokeWidth="3"/></svg>}
      {community&&club&&<ClubActivityComments service={community} target={{source:'club',club,id:p.athlete+'_'+p.workoutId}}/>}
      {p.athlete===cloudUid&&<Link className="text-button" to={'/history/'+p.workoutId}>Ver no histórico</Link>}
    </article>)}
  </>
}

// Publish a simplified silhouette only when explicitly selected, never raw GPS samples.
function silhouette(w:Workout){
  const parts=routeCoordinates(measure(w.sport,w.points).sections)
  const pts=parts.flat()
  if(pts.length<2)return ''
  const x=pts.map(p=>p[1]),y=pts.map(p=>p[0])
  const left=Math.min(...x),top=Math.max(...y),cos=Math.cos(y[0]*Math.PI/180)
  const k=300/Math.max(1e-7,(Math.max(...x)-left)*cos,top-Math.min(...y))
  const step=Math.ceil(pts.length/900)
  return parts.filter(s=>s.length>1).map(s=>s.filter((_,i)=>i%step===0||i===s.length-1).map(([lat,lon],i)=>
    (i?'L':'M')+Math.round(10+k*(lon-left)*cos)+','+Math.round(10+k*(top-lat))).join('')).join('').slice(0,12000)
}

export function PublishForm({w,close}:{w:Workout;close:()=>void}){
  const {state,change,community,message}=useSport()
  const {clubs,shared,error}=useClubs()
  const [busy,setBusy]=useState(false)
  const [destination,setDestination]=useState('')
  const [issue,setIssue]=useState('')
  const navigate=useNavigate()
  async function submit(e:FormEvent<HTMLFormElement>){
    const values=dataOf(e)
    if(busy)return
    const club=destination
    if(club && values.get('club')!==club){setIssue('Escolha o destino novamente.');return}
    const text=String(values.get('text')).trim()
    const show=values.get('share')==='map' && w.points.length>1
    setBusy(true);setIssue('')
    try{
      if(community)await community.publish(w,club,text,show?silhouette(w):'')
      else change(s=>({...s,posts:[{id:'shared-'+w.id+'-'+club,author:state.settings.name,initials:'EU',date:new Date().toISOString(),text,likes:0,comments:[],mine:true,workoutId:w.id,club:club||undefined,share:show?'map':'numbers'},...s.posts.filter(p=>!(p.mine&&p.workoutId===w.id&&(p.club||'')===club))]}))
      message(community?(club?'Treino publicado no clube.':'Treino publicado no feed.'):'Publicado nesta demonstração.')
      navigate(club?'/clubs/'+club:'/community')
    }catch{setIssue('Não foi possível confirmar a publicação. O treino está salvo. Tente publicar novamente.');setBusy(false)}
  }
  return <form className="stack" onSubmit={submit}>
    <label>Onde publicar<Select name="club" value={destination} onChange={e=>setDestination(e.target.value)}><option value="">Comunidade</option>
      {(community?shared:clubs).filter(c=>c.joined||c.mine).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
    </Select></label>
    <p className="muted">{community?'Na Comunidade, a publicação segue a privacidade do seu perfil. Somente treinos enviados a um clube contam no ranking dele.':'A publicação fica nesta demonstração.'}</p>
    {error&&<p role="alert">Clubes indisponíveis. Confira sua conexão.</p>}
    <label>O que compartilhar<Select name="share"><option value="numbers">Só os números</option>{w.points.length>1&&<option value="map">Traçado e números</option>}</Select></label>
    <label>Legenda<textarea name="text" maxLength={600} placeholder="Conte como foi o treino"/></label>
    {issue&&<p role="alert">{issue}</p>}
    <div className="actions"><button type="button" className="button secondary" onClick={close}>Não publicar</button>
      <button className="button primary" disabled={busy}>{busy?'Publicando…':issue?'Tentar publicar de novo':'Publicar'}</button></div>
  </form>
}
