import {useEffect,useState,type FormEvent} from 'react'
import {Link} from 'react-router-dom'
import {readSocial} from './pages-service'
import {dataOf,Select} from './ui'
type EventRow={id:string;title:string;day:string;time:string;place:string;answer?:string}
type Info={role:string;members:{id:string;name:string;role:string}[];requests:string[];events:EventRow[]}
export function GeneralEvents(){
  const [rows,set]=useState<EventRow[]>(),[error,fail]=useState('')
  useEffect(()=>{const c=new AbortController();readSocial<EventRow[]>('events',c.signal).then(set).catch(e=>{if(!c.signal.aborted)fail(e.message)});return ()=>c.abort()},[])
  return <section className="panel roomy"><h1>Eventos gerais</h1>{error||(!rows?'Carregando…':!rows.length?'Nenhum evento geral agendado.':rows.map((e,i)=><p key={i}>{e.title} · {e.day} · {e.time} · {e.place}</p>))}</section>
}
export function ClubManage({id}:{id:string}){
  const [tab,select]=useState('Eventos'),[q,search]=useState(''),[info,set]=useState<Info>(),[error,fail]=useState(''),[step,reload]=useState(0),[busy,wait]=useState(false)
  useEffect(()=>{const c=new AbortController();fail('');readSocial<Info>('clubs/'+id,c.signal).then(set).catch(e=>{if(!c.signal.aborted){set(undefined);fail(e.message)}});return ()=>c.abort()},[id,step])
  async function send(action:string,target:string,extra={}){
    wait(true);fail('')
    try{await readSocial('clubs/'+id,undefined,{action,target,...extra});reload(n=>n+1)}catch(e){fail(e instanceof Error?e.message:'Falha ao salvar.')}finally{wait(false)}
  }
  const fold=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
  async function event(e:FormEvent<HTMLFormElement>){const fields=dataOf(e);await send('event',crypto.randomUUID(),Object.fromEntries(fields));}
  const manager=info&&info.role!=='member'
  return <section className="panel roomy stack"><div className="actions">{['Membros','Eventos'].map(t=><button key={t} className="button secondary" aria-pressed={tab===t} onClick={()=>select(t)}>{t}</button>)}<Link to="/events">Eventos gerais</Link></div>
    {error&&<p role="alert">{error}</p>}{!info&&!error&&<p>Carregando…</p>}{info&&<>{manager&&info.requests.map(who=><div className="actions" key={who}>Solicitação de {who.slice(0,6)}<button disabled={busy} onClick={()=>send('approve',who)}>Aprovar</button><button disabled={busy} onClick={()=>send('refuse',who)}>Recusar</button></div>)}
    {tab==='Membros'?<><label>Buscar membro<input value={q} onChange={e=>search(e.target.value)}/></label>{info.members.filter(m=>fold(m.name).includes(fold(q))).map(m=><div className="line-row" key={m.id}><span>{m.name} · {{owner:'Proprietário',admin:'Administrador',member:'Membro'}[m.role]}</span>{manager&&m.role!=='owner'&&<button disabled={busy} onClick={()=>send(m.role==='admin'?'demote':'promote',m.id)}>{m.role==='admin'?'Rebaixar':'Promover'}</button>}</div>)}</>:<>
    {!info.events.length&&<p>Nenhum evento do clube agendado.</p>}{info.events.map(e=><div key={e.id}><strong>{e.title}</strong><p>{e.day} · {e.time} · {e.place}</p><Select disabled={busy} aria-label={'Presença em '+e.title} value={e.answer||''} onChange={v=>send('rsvp',e.id,{answer:v.target.value})}><option value="">Confirmar presença</option>{['Vou','Talvez','Não vou'].map(a=><option key={a}>{a}</option>)}</Select></div>)}
    {manager&&<form className="stack" onSubmit={event}><h3>Novo evento</h3>{[['title','Título','text'],['day','Data','date'],['time','Horário','time'],['place','Local','text']].map(([key,label,type])=><label key={key}>{label}<input name={key} type={type} required maxLength={key==='title'?75:100}/></label>)}<button disabled={busy} className="button primary">Criar evento</button></form>}</>}</>}</section>
}
