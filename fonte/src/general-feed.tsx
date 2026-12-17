import {useEffect,useState} from 'react'
import {useSport} from './store'
type Row={id:string,text:string,image:string,time:number}
type Author={id:string,name:string}
export function GeneralFeed(){
 const {community:c,cloudUid:uid,message}=useSport()
 const [authors,setAuthors]=useState<Author[]>([]),[relations,rel]=useState<Record<string,string>>({}),[groups,group]=useState<Record<string,Row[]>>({}),[followers,setFollowers]=useState<{id:string,accepted:boolean}[]>([])
 const [error,setError]=useState('')
 useEffect(()=>{if(!c)return;const fail=()=>setError('Não foi possível carregar o feed.');const a=c.watchAuthors(setAuthors,fail),b=c.watchFollowers(setFollowers,fail);return ()=>{a();b()}},[c])
 useEffect(()=>{if(!c)return;const stops=authors.filter(a=>a.id!==uid).map(a=>c.watchFollow(a.id,v=>rel(old=>({...old,[a.id]:v})),()=>{}));return ()=>stops.forEach(stop=>stop())},[authors,c,uid])
 useEffect(()=>{if(!c)return;group({});const stops=authors.map(a=>{const put=(v:Row[])=>group(old=>({...old,[a.id]:v}));return c.watchMessages(a.id,put,()=>put([]))});return ()=>stops.forEach(stop=>stop())},[authors,c,relations])
 if(!c||!uid)return null
 const act=(p:Promise<unknown>)=>void p.catch(()=>message('Não foi possível salvar a alteração.'))
 const rows=authors.flatMap(a=>(groups[a.id]||[]).map(r=>({...r,name:a.name}))).sort((a,b)=>b.time-a.time)
 return <section className="stack"><h2>Feed geral</h2>{error&&<p role="alert">{error}</p>}{!rows.length&&<p>Nenhuma publicação disponível.</p>}{rows.map(r=><article className="panel roomy" key={r.id}><strong>{r.name}</strong><p>{r.text}</p>{r.image&&<img className="post-image" alt="Foto da publicação" src={r.image}/>}</article>)}<details><summary>Atletas e seguidores</summary>{authors.filter(a=>a.id!==uid).map(a=><p key={a.id}>{a.name} <button className="button secondary" disabled={!relations[a.id]} onClick={()=>act(relations[a.id]==='none'?c.follow(a.id):c.unfollow(a.id))}>{relations[a.id]==='accepted'?'Deixar de seguir':relations[a.id]==='pending'?'Cancelar pedido':'Solicitar seguir'}</button></p>)}{followers.map(f=><p key={f.id}>{authors.find(a=>a.id===f.id)?.name||f.id} {!f.accepted&&<button onClick={()=>act(c.approve(f.id))}>Aceitar</button>} <button onClick={()=>act(c.unfollow(uid,f.id))}>{f.accepted?'Remover seguidor':'Recusar'}</button></p>)}</details></section>
}
