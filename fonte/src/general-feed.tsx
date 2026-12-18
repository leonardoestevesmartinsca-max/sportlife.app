import {useEffect,useRef,useState,type FormEvent} from 'react'
import {Heart,LockKeyhole,MessageCircle} from 'lucide-react'
import {useSport} from './store'
import {Modal} from './ui'
import type {community} from './cloud-social'

type Service=ReturnType<typeof community>
type Row={id:string,text:string,image:string,time:number}
type Author={id:string,name:string,private?:boolean}
const pageSize=12
const relativeTime=new Intl.RelativeTimeFormat('pt-BR',{numeric:'auto'})

function publishedAgo(time:number){
  const minutes=Math.max(0,Math.floor((Date.now()-time)/60000))
  if(!minutes)return 'Agora'
  if(minutes<60)return relativeTime.format(-minutes,'minute')
  if(minutes<1440)return relativeTime.format(-Math.floor(minutes/60),'hour')
  return relativeTime.format(-Math.floor(minutes/1440),'day')
}

function Comments({service,id,authors,close,refresh}:{service:Service,id:string,authors:Author[],close:()=>void,refresh:()=>void}){
  const [page,setPage]=useState<Awaited<ReturnType<Service['comments']>>>()
  const [draft,setDraft]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const locked=useRef(false)
  async function load(more=false){
    const result=await service.comments(id,more?page?.next:undefined)
    setPage(more?{...result,rows:[...(page?.rows||[]),...result.rows]}:result)
  }
  async function run(action:()=>Promise<void>,failure:string){
    if(locked.current)return
    locked.current=true
    setBusy(true)
    setError('')
    try{await action()}catch{setError(failure)}
    finally{locked.current=false;setBusy(false)}
  }
  useEffect(()=>{void run(()=>load(),'Não foi possível carregar os comentários.')},[id,service])
  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const text=draft.trim()
    if(!text)return
    void run(async()=>{
      await service.comment(id,text)
      setDraft('')
      refresh()
      try{await load()}catch{setError('Comentário enviado. Atualize a lista para vê-lo.')}
    },'Não foi possível enviar. Tentar novamente.')
  }
  return <Modal title="Comentários" close={close} className="feed-comments">
    <div className="stack">
      {!page&&!error&&<p role="status">Carregando comentários…</p>}
      {page?.rows.length===0&&<p>Nenhum comentário.</p>}
      {page?.rows.map(row=><div className="feed-comment" key={row.id}><strong>{authors.find(a=>a.id===row.author)?.name||'Atleta'}</strong><p>{row.text}</p></div>)}
      {page?.next&&<button className="button secondary" disabled={busy} onClick={()=>void run(()=>load(true),'Não foi possível carregar mais comentários.')}>Carregar mais comentários</button>}
      {error&&<div role="alert">{error} <button className="text-button" disabled={busy} onClick={()=>void run(()=>load(),'Não foi possível carregar os comentários.')}>Atualizar lista</button></div>}
      <form className="stack" onSubmit={submit}>
        <label>Escreva um comentário<textarea rows={2} maxLength={350} value={draft} disabled={busy} onChange={e=>setDraft(e.target.value)}/></label>
        <button className="button primary" disabled={busy||!draft.trim()}>Enviar</button>
      </form>
    </div>
  </Modal>
}

function Publication({row,author,authors,follow,service,remove}:{row:Row,author:Author,authors:Author[],follow:React.ReactNode,service:Service,remove?:()=>void}){
  const [liked,setLiked]=useState<boolean>()
  const [counts,setCounts]=useState<{likes:number,comments:number}>()
  const [show,setShow]=useState(false)
  const [photo,setPhoto]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const pending=useRef(false)
  async function refresh(){
    try{setCounts(await service.interactionCounts(row.id))}
    catch{setError('Não foi possível atualizar os totais.')}
  }
  useEffect(()=>{
    void refresh()
    return service.watchLiked(row.id,setLiked,()=>setError('Curtidas indisponíveis.'))
  },[row.id,service])
  async function toggle(){
    if(pending.current||liked===undefined)return
    pending.current=true
    setBusy(true)
    setError('')
    try{
      await service.like(row.id,!liked)
      setLiked(!liked)
      await refresh()
    }catch{setError('Não foi possível salvar a curtida. Tente novamente.')}
    finally{pending.current=false;setBusy(false)}
  }
  const initials=author.name.trim().split(/\s+/).slice(0,2).map(word=>word[0]).join('')
  return <article className="feed-publication">
    <div className="feed-author">
      <span className="avatar" aria-hidden="true">{initials}</span>
      <div className="feed-author-name"><strong>{author.name}</strong><small>{publishedAgo(row.time)}{author.private&&<><LockKeyhole size={13} aria-hidden="true"/> Conta privada</>}</small></div>
      {follow}
      {remove&&<button className="text-button" onClick={remove}>Excluir</button>}
    </div>
    {row.text&&<p className="feed-text">{row.text}</p>}
    {row.image&&<button className="feed-photo" onClick={()=>setPhoto(true)} aria-label="Ver foto da publicação"><img alt="Foto da publicação" loading="lazy" src={row.image}/></button>}
    <div className="feed-actions">
      <button className="text-button" aria-label={liked?'Remover curtida':'Curtir'} aria-pressed={Boolean(liked)} disabled={busy||liked===undefined} onClick={()=>void toggle()}><Heart size={20} fill={liked?'currentColor':'none'} aria-hidden="true"/> {counts?.likes??'…'} curtidas</button>
      <button className="text-button" aria-label={'Abrir comentários'+(counts?', '+counts.comments:'')} onClick={()=>setShow(true)}><MessageCircle size={20} aria-hidden="true"/> {counts?.comments??'…'} comentários</button>
    </div>
    {error&&<p role="alert">{error} <button className="text-button" onClick={()=>{setError('');void refresh()}}>Atualizar totais</button></p>}
    {show&&<Comments service={service} id={row.id} authors={authors} close={()=>setShow(false)} refresh={()=>void refresh()}/>}
    {photo&&<Modal title="Foto da publicação" close={()=>setPhoto(false)}><img className="feed-full-photo" alt="Foto da publicação" src={row.image}/></Modal>}
  </article>
}

export function GeneralFeed(){
  const {community:service,cloudUid:uid,message,change}=useSport()
  const [authors,setAuthors]=useState<Author[]>()
  const [relations,setRelations]=useState<Record<string,string>>({})
  const [groups,setGroups]=useState<Record<string,Row[]>>({})
  const [followers,setFollowers]=useState<{id:string,accepted:boolean}[]>([])
  const [busy,setBusy]=useState<Record<string,boolean>>({})
  const [error,setError]=useState('')
  const [retry,setRetry]=useState(0)
  const [size,setSize]=useState(pageSize)
  const end=useRef<HTMLDivElement>(null)

  useEffect(()=>{
    if(!service)return
    const fail=()=>setError('Não foi possível carregar todos os dados do feed.')
    const a=service.watchAuthors(setAuthors,fail)
    const b=service.watchFollowers(setFollowers,fail)
    return ()=>{a();b()}
  },[service,retry])
  useEffect(()=>{
    if(!service||!authors)return
    const stops=authors.filter(a=>a.id!==uid).map(a=>service.watchFollow(a.id,value=>setRelations(old=>old[a.id]===value?old:{...old,[a.id]:value}),()=>{}))
    return ()=>stops.forEach(stop=>stop())
  },[authors,service,uid,retry])
  useEffect(()=>{
    if(!service||!authors)return
    const allowed=authors.filter(a=>a.id===uid||!a.private||relations[a.id]==='accepted')
    setGroups(old=>Object.fromEntries(allowed.filter(a=>old[a.id]).map(a=>[a.id,old[a.id]])))
    const stops=allowed.map(a=>{
      const put=(rows:Row[])=>setGroups(old=>({...old,[a.id]:rows}))
      return service.watchMessages(a.id,size,put,issue=>{put([]);if(issue.code!=='permission-denied')setError('Não foi possível consultar as publicações agora.')})
    })
    return ()=>stops.forEach(stop=>stop())
  },[authors,service,relations,uid,size,retry])
  const visible=authors?.filter(a=>a.id===uid||!a.private||relations[a.id]==='accepted')||[]
  const rows=visible.flatMap(a=>(groups[a.id]||[]).map(row=>({row,author:a}))).sort((a,b)=>b.row.time-a.row.time||b.row.id.localeCompare(a.row.id))
  const loading=!authors||visible.some(a=>!(a.id in groups))
  const more=rows.length>size||visible.some(a=>groups[a.id]?.length===size)
  useEffect(()=>{
    if(!end.current||loading||!more||typeof IntersectionObserver==='undefined')return
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();setSize(n=>n+pageSize)}
    },{rootMargin:'100px'})
    observer.observe(end.current)
    return ()=>observer.disconnect()
  },[loading,more,size])
  if(!service||!uid)return null

  async function act(key:string,action:()=>Promise<unknown>){
    if(busy[key])return
    setBusy(old=>({...old,[key]:true}))
    try{await action()}catch{message('Não foi possível salvar. Tente novamente.')}
    finally{setBusy(old=>({...old,[key]:false}))}
  }
  function follow(author:Author){
    if(author.id===uid)return null
    const relation=relations[author.id]
    const label=relation==='accepted'?'Seguindo':relation==='pending'?'Solicitado':author.private!==false?'Solicitar':'Seguir'
    return <button className={relation==='none'?'button primary':'button secondary'} disabled={!relation||busy[author.id]} aria-label={label+' · '+author.name} onClick={()=>{
      if(relation==='none')void act(author.id,()=>service!.follow(author.id,author.private===false))
      else if(window.confirm(relation==='accepted'?'Deixar de seguir este atleta?':'Cancelar solicitação?'))void act(author.id,()=>service!.unfollow(author.id))
    }}>{label}</button>
  }
  return <section className="feed-stream stack">
    <h2>Feed geral</h2>
    {error&&<p role="alert">{error} <button className="text-button" onClick={()=>{setError('');setRetry(n=>n+1)}}>Tentar novamente</button></p>}
    {!rows.length&&loading&&!error&&<div className="feed-placeholder" role="status" aria-label="Carregando publicações"/>}
    {!rows.length&&!loading&&<p>Nenhuma publicação disponível. <button className="text-button" onClick={()=>setRetry(n=>n+1)}>Atualizar</button></p>}
    {rows.slice(0,size).map(({row,author})=><Publication key={row.id} row={row} author={author} authors={authors||[]} follow={follow(author)} service={service} remove={author.id===uid?()=>{
      if(window.confirm('Excluir esta publicação?'))void act(row.id,async()=>{
        await service.deleteMessage(row.id)
        change(s=>({...s,posts:s.posts.filter(post=>uid+'_'+post.id!==row.id)}))
      })
    }:undefined}/>)}
    {more&&<div ref={end}><button className="button secondary" disabled={loading} onClick={()=>setSize(n=>n+pageSize)}>{loading?'Carregando…':'Carregar mais'}</button></div>}
    <details><summary>Atletas e seguidores</summary>
      {authors?.filter(a=>a.id!==uid).map(a=><div key={a.id} className="feed-person"><span>{a.name}{a.private&&' · Conta privada'}</span>{follow(a)}</div>)}
      {followers.map(f=><div key={f.id} className="feed-person"><span>{authors?.find(a=>a.id===f.id)?.name||'Atleta'}</span>
        {!f.accepted&&<button className="button secondary" disabled={busy[f.id]} onClick={()=>void act(f.id,()=>service.approve(f.id))}>Aceitar</button>}
        <button className="button secondary" disabled={busy[f.id]} onClick={()=>void act(f.id,()=>service.unfollow(uid,f.id))}>{f.accepted?'Remover seguidor':'Recusar'}</button>
      </div>)}
    </details>
  </section>
}
