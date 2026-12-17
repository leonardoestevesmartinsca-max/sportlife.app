import {useEffect,useState} from 'react'
import {Link,useParams} from 'react-router-dom'
import {readSocial} from './pages-service'
import {useSport} from './store'
import {formatClock,km,shortDate} from './model'
type Athlete={id:string;name:string}
type Item={id:string;author:Athlete;text:string;image:string;sport?:string;date:string;seconds:number;distance:number;trace?:string}
type Page={rows:Item[];next:{t:string;key:string}|null}
function ProfileLink({a}:{a:Athlete}){return <Link to={'/athletes/'+a.id}>{a.name}</Link>}
export function AthletePage(){
  const {id}=useParams()
  const {community,message}=useSport()
  const [person,set]=useState<Athlete>(),[error,fail]=useState('')
  useEffect(()=>{const c=new AbortController();set(undefined);fail('')
    readSocial<Athlete>('athletes/'+id,c.signal).then(set).catch(e=>{if(!c.signal.aborted)fail(e.message)});return ()=>c.abort()},[id])
  return <section className="panel roomy"><h1>{person?.name||'Perfil do atleta'}</h1>{person?<><p>Identificador público · {person.id}</p><button className="button secondary" onClick={async()=>{try{await community?.block(person.id);set(undefined);fail('Atleta bloqueado.')}catch{message('Não foi possível bloquear.')}}}>Bloquear atleta</button></>:<p role="status">{error||'Carregando…'}</p>}</section>
}
export function AthleteSearch(){
  const [q,set]=useState(''),[rows,results]=useState<Athlete[]>([]),[status,notice]=useState('')
  useEffect(()=>{results([]);if(q.trim().length<2){notice('');return}notice('Buscando…');const c=new AbortController()
    const timer=setTimeout(()=>readSocial<Athlete[]>('athletes?q='+encodeURIComponent(q),c.signal).then(data=>{results(data);notice(data.length?'':'Nenhum atleta encontrado.')}).catch(e=>{if(!c.signal.aborted)notice(e.message)}),400)
    return ()=>{clearTimeout(timer);c.abort()}},[q])
  return <section className="panel roomy stack"><label>Pesquisar atleta<input type="search" placeholder="Nome ou identificador" value={q} onChange={e=>set(e.target.value)}/></label>{status&&<p role="status">{status}</p>}{rows.map(a=><ProfileLink key={a.id} a={a}/>)}</section>
}
export function PublicFeed({mine=false}:{mine?:boolean}){
  const {cloudUid,state}=useSport()
  const [rows,set]=useState<Item[]>([]),[cursor,after]=useState<Page['next']>(null),[error,fail]=useState(''),[busy,wait]=useState(false)
  async function load(more=false){
    wait(true);fail('')
    try{const query=more&&cursor?'?'+new URLSearchParams(cursor):''
      const page=await readSocial<Page>('feed'+query)
      set(old=>[...new Map([...(more?old:[]),...page.rows].map(x=>[x.id,x])).values()]);after(page.next)
    }catch(e){fail(e instanceof Error?e.message:'Falha ao carregar.')}finally{wait(false)}
  }
  useEffect(()=>{void load()},[])
  return <section className="stack"><button disabled={busy} className="button secondary" onClick={()=>load()}>Atualizar feed</button>{error&&<p role="alert">{error}</p>}{rows.filter(x=>(!mine||x.author.id===cloudUid)&&!state.posts.some(p=>p.publicMessage&&x.id===cloudUid+'_'+p.id)).map(p=><article className="panel roomy stack" key={p.id}><ProfileLink a={p.author}/><small>{shortDate(p.date)}</small>{p.sport&&<strong>{p.sport} · {formatClock(p.seconds)} · {km(p.distance)} km</strong>}{p.text&&<p>{p.text}</p>}{p.image&&<img src={p.image} alt="Foto da atividade" style={{maxWidth:'100%'}}/>}{p.trace&&<svg viewBox="0 0 320 320" aria-label="Traçado publicado"><path d={p.trace} fill="none" stroke="currentColor"/></svg>}</article>)}{!busy&&!error&&!rows.length&&<p>Nenhuma publicação disponível.</p>}{cursor&&<button className="button secondary" disabled={busy} onClick={()=>load(true)}>Ver mais</button>}</section>
}
