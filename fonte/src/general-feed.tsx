import {useEffect,useRef,useState,type ReactNode,type FormEvent} from 'react'
import {Activity,Share2,MoreHorizontal,Heart,LockKeyhole,MessageCircle} from 'lucide-react'
import {useSport} from './store'
import {type Post} from './model'
import {WorkoutFeedMetrics} from './workout-feed-metrics'
import {useSearchParams,Link} from 'react-router-dom'
import {SaveButton,Modal} from './ui'
import {feedCollections,type community,type FeedEntry,type CommentTarget} from './cloud-social'

type Service=ReturnType<typeof community>
type Row=FeedEntry
type Author={id:string,name:string,private?:boolean}
const pageSize=12
const relativeTime=new Intl.RelativeTimeFormat('pt-BR',{numeric:'auto'})

function pieces(text:string){
  return text.split(/(https?:\/\/[^\s]+|(?<![\p{L}\p{N}_])#[\p{L}\p{M}\p{N}_]+)/giu)
}

function publishedAgo(time:number){
  const minutes=Math.max(0,Math.floor((Date.now()-time)/60000))
  if(!minutes)return 'Agora'
  if(minutes<60)return relativeTime.format(-minutes,'minute')
  if(minutes<1440)return relativeTime.format(-Math.floor(minutes/60),'hour')
  return relativeTime.format(-Math.floor(minutes/1440),'day')
}

export function Comments({service,row,authors,close,refresh}:{service:Service,row:CommentTarget,authors:Author[],close:()=>void,refresh:()=>void}){
  const {cloudUid}=useSport()
  const [page,setPage]=useState<Awaited<ReturnType<Service['comments']>>>()
  const [draft,setDraft]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const locked=useRef(false)
  const attempt=useRef<{text:string,id:ReturnType<typeof crypto.randomUUID>}|undefined>(undefined)
  async function load(more=false){
    const result=await service.comments(row,more?page?.next:undefined)
    setPage(more?{...result,rows:[...(page?.rows||[]),...result.rows]}:result)
  }
  async function run(action:()=>Promise<void>,failure:string){
    if(locked.current)return
    locked.current=true
    setBusy(true)
    setError('')
    try{await action()}catch(issue){
      setError(issue instanceof Error && 'code' in issue && issue.code==='permission-denied'
        ? 'O Firestore recusou o acesso. Confira as permissões desta publicação e tente novamente.'
        : failure)
    }
    finally{locked.current=false;setBusy(false)}
  }
  useEffect(()=>{void run(()=>load(),'Não foi possível carregar os comentários.')},[row.id,row.source,service])
  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const text=draft.trim()
    if(!text)return
    void run(async()=>{
      if(attempt.current?.text!==text)attempt.current={id:crypto.randomUUID(),text}
      const saved=await service.comment(row,text,attempt.current.id)
      attempt.current=undefined
      setPage(current=>({rows:[saved,...(current?.rows.filter(item=>item.id!==saved.id)||[])],next:current?.next}))
      setDraft('')
      refresh()
    },'Não foi possível enviar. Tentar novamente.')
  }
  return <Modal title="Comentários" close={close} className="feed-comments">
    <div className="stack">
      {!page&&!error&&<p role="status">Carregando comentários…</p>}
      {page?.rows.length===0&&<p>Nenhum comentário.</p>}
      {page?.rows.map(row=><div className="feed-comment" key={row.id}><strong>{row.author===cloudUid?'Você':authors.find(a=>a.id===row.author)?.name||'Atleta'}</strong> <time dateTime={new Date(row.time).toISOString()}>{row.time?publishedAgo(row.time):'Data indisponível'}</time><p>{row.text}</p></div>)}
      {page?.next&&<button className="button secondary" disabled={busy} onClick={()=>void run(()=>load(true),'Não foi possível carregar mais comentários.')}>Carregar mais comentários</button>}
      {error&&<div role="alert">{error} <button className="text-button" disabled={busy} onClick={()=>void run(()=>load(),'Não foi possível carregar os comentários.')}>Atualizar lista</button></div>}
      <form className="stack" onSubmit={submit}>
        <label>Escreva um comentário<textarea rows={2} maxLength={350} value={draft} disabled={busy} onChange={e=>setDraft(e.target.value)}/></label>
        <button className="button primary" disabled={busy||!draft.trim()}>{busy&&draft.trim()?'Aguarde…':'Enviar'}</button>
      </form>
    </div>
  </Modal>
}

function Publication({row,author,authors,follow,service,remove}:{row:Row,author:Author,authors:Author[],follow:React.ReactNode,service:Service,remove?:()=>void}){
  const [liked,setLiked]=useState<boolean>()
  const [counts,setCounts]=useState<{likes:number,comments:number}>()
  const [show,setShow]=useState(false)
  const [photo,setPhoto]=useState(false)
  const [edit,setEdit]=useState<string>()
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const pending=useRef(false)
  const link=new URL(location.href)
  link.hash='/community?post='+encodeURIComponent(row.source+'/'+row.id)
  async function share(){
    try{
      if(navigator.share)await navigator.share({url:link.href})
      else {await navigator.clipboard.writeText(link.href);setError('Link copiado.')}
    }catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))setError('Não foi possível compartilhar.')}
  }
  async function refresh(){
    try{setCounts(await service.interactionCounts(row))}
    catch{setError('Não foi possível atualizar os totais.')}
  }
  useEffect(()=>{
    void refresh()
    return service.watchLiked(row,setLiked,()=>setError('Curtidas indisponíveis.'))
  },[row.id,row.source,service])
  async function toggle(){
    if(pending.current||liked===undefined)return
    pending.current=true
    setBusy(true)
    setError('')
    try{
      await service.like(row,!liked)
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
      <details className="feed-menu"><summary aria-label="Opções da publicação"><MoreHorizontal/></summary><div><button onClick={()=>void share()}>Compartilhar</button>{remove&&!row.activity&&<button onClick={()=>setEdit(row.text)}>Editar texto</button>}{remove&&<button onClick={remove}>Excluir</button>}</div></details>
    </div>
    {row.text&&<p className="feed-text">{pieces(row.text).map((part,i)=>part.startsWith("#")?<Link key={i} to={"/community?tag="+encodeURIComponent(part)}>{part}</Link>:part)}{row.edited&&<small> · editado</small>}</p>}
    {row.activity&&<div className="shared-workout"><Activity aria-hidden="true"/><span>
      <strong>{row.activity.sport}</strong>
    </span><WorkoutFeedMetrics workout={row.activity} route={Boolean(row.activity.trace)}/>{row.activity.trace&&<svg viewBox="0 0 320 320" width="88" height="88" role="img" aria-label="Traçado do treino"><path d={row.activity.trace} stroke="currentColor" strokeWidth="5" fill="none"/></svg>}</div>}
    {row.image&&<button className="feed-photo" onClick={()=>setPhoto(true)} aria-label="Ver foto da publicação"><img alt="Foto da publicação" loading="lazy" src={row.image}/></button>}
    <div className="feed-actions">
      <button className="text-button" aria-label={liked?'Remover curtida':'Curtir'} aria-pressed={Boolean(liked)} disabled={busy||liked===undefined} onClick={()=>void toggle()}><Heart size={20} fill={liked?'currentColor':'none'} aria-hidden="true"/> {counts?.likes??'…'} curtidas</button>
      <button className="text-button" aria-label={'Abrir comentários'+(counts?', '+counts.comments:'')} onClick={()=>setShow(true)}><MessageCircle size={20} aria-hidden="true"/> {counts?.comments??'…'} comentários</button>
      <button className="icon-button feed-share" aria-label="Compartilhar publicação" onClick={()=>void share()}><Share2 size={19}/></button>
      <SaveButton item={{type:'Post',id:row.source+'/'+row.id}}/>
    </div>
    {error&&<p role="alert">{error} <button className="text-button" onClick={()=>{setError('');void refresh()}}>Atualizar totais</button></p>}
    {show&&<Comments service={service} row={row} authors={authors} close={()=>setShow(false)} refresh={()=>void refresh()}/>}
    {edit!==undefined&&<Modal title="Editar texto" close={()=>setEdit(undefined)}><form className="stack" onSubmit={async e=>{e.preventDefault();setBusy(true);try{await service.editMessage(row.id,edit.trim());setEdit(undefined)}catch{setError('Não foi possível salvar a edição.')}finally{setBusy(false)}}}><label>Texto<textarea maxLength={500} value={edit} onChange={e=>setEdit(e.target.value)}/></label><button className="button primary" disabled={busy||(!edit.trim()&&!row.image)}>Salvar</button></form></Modal>}
    {photo&&<Modal title="Foto da publicação" close={()=>setPhoto(false)}><img className="feed-full-photo" alt="Foto da publicação" src={row.image}/></Modal>}
  </article>
}

export function GeneralFeed({mine=false,localPosts,renderLocalPost}:{mine?:boolean,localPosts:Post[],renderLocalPost:(post:Post)=>ReactNode}){
  const {community:service,cloudUid:uid,message,change}=useSport()
  const [search,setSearch]=useState('')
  const normalize=(value:string)=>value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()
  const [selected,setSelected]=useState<Author>()
  const [params]=useSearchParams()
  const selectedPost=params.get('post')||''
  const [linked,setLinked]=useState<(Row&{athlete:string})>()
  useEffect(()=>{
    setLinked(undefined)
    const [source,id,...extra]=selectedPost.split('/')
    if(!service||!id||extra.length||!feedCollections.includes(source as Row['source']))return
    return service.watchLinked(source as Row['source'],id,setLinked)
  },[service,selectedPost])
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
    const allowed=authors.filter(a=>a.id===uid||(!mine&&(!a.private||relations[a.id]==='accepted')))
    const stops=allowed.flatMap(author=>feedCollections.map(source=>{
      const key=source+'/'+author.id
      const put=(rows:Row[])=>setGroups(old=>({...old,[key]:rows}))
      return service.watchMessages(source,author.id,size,put,issue=>{
        put([])
        if(issue.code!=='permission-denied')setError('Não foi possível consultar as publicações agora.')
      })
    }))
    return ()=>stops.forEach(stop=>stop())
  },[authors,service,relations,uid,size,retry,mine])
  const visible=authors?.filter(a=>a.id===uid||(!mine&&(!a.private||relations[a.id]==='accepted')))||[]
  const keys=visible.flatMap(author=>feedCollections.map(source=>source+'/'+author.id))
  const remote=visible.flatMap(author=>feedCollections.flatMap(source=>(groups[source+'/'+author.id]||[]).map(row=>({
    key:source+'/'+row.id,time:row.time,content:{row,author}
  }))))
  const activities=new Set(remote.flatMap(({content})=>content.author.id===uid&&content.row.activity?[content.row.activity.workoutId]:[]))
  const local=localPosts.filter(post=>!post.workoutId||!activities.has(post.workoutId)).map(post=>({
    key:'local/'+post.id,time:Date.parse(post.date)||0,content:{post}
  }))
  const athlete=params.get('athlete')
  const tag=params.get('tag')?.toLocaleLowerCase()
  const rows=[...remote,...local].filter(({content})=>!athlete||('author' in content&&content.author.id===athlete)).filter(({content})=>!tag||pieces(('post' in content?content.post.text:content.row.text)||'').some(p=>p.toLocaleLowerCase()===tag)).sort((a,b)=>b.time-a.time||b.key.localeCompare(a.key))
  const loading=!authors||keys.some(key=>!(key in groups))
  const more=rows.length>size||keys.some(key=>groups[key]?.length===size)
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
  if(selectedPost){
    const author=authors?.find(a=>a.id===linked?.athlete)
    return <section className="feed-stream stack"><Link to="/community">Voltar ao feed</Link>
      {linked&&author&&selectedPost===linked.source+'/'+linked.id?<Publication row={linked} author={author} authors={authors||[]} follow={follow(author)} service={service}/>:<p role="status">Publicação indisponível ou carregando.</p>}
    </section>
  }
  return <section className="feed-stream stack">
    <h2>{mine?'Minhas publicações':'Feed geral'}</h2>
    {athlete&&<p>{authors?.find(a=>a.id===athlete)?.name||'Atleta'} · <Link to="/community">Voltar ao feed</Link></p>}
    {tag&&<p>Filtro: {tag} · <Link to="/community">Limpar filtro</Link></p>}
    {error&&<p role="alert">{error} <button className="text-button" onClick={()=>{setError('');setRetry(n=>n+1)}}>Tentar novamente</button></p>}
    {!rows.length&&loading&&!error&&<div className="feed-placeholder" role="status" aria-label="Carregando publicações"/>}
    {!rows.length&&!loading&&<p>Nenhuma publicação disponível. <button className="text-button" onClick={()=>setRetry(n=>n+1)}>Atualizar</button></p>}
    {rows.slice(0,size).map(({key,content})=>{
      if('post' in content)return <div key={key}>{renderLocalPost(content.post)}</div>
      const {row,author}=content
      return <Publication key={key} row={row} author={author} authors={authors||[]} follow={follow(author)} service={service} remove={author.id===uid?()=>{
        if(window.confirm('Excluir esta publicação?'))void act(key,async()=>{
          if(row.activity)await service.withdraw(row.activity.workoutId,'')
          else {
            await service.deleteMessage(row.id)
            change(s=>({...s,posts:s.posts.filter(post=>uid+'_'+post.id!==row.id)}))
          }
        })
      }:undefined}/>
    })}
    {more&&<div ref={end}><button className="button secondary" disabled={loading} onClick={()=>setSize(n=>n+pageSize)}>{loading?'Carregando…':'Carregar mais'}</button></div>}
    <details><summary>Atletas e seguidores</summary><label>Pesquisar atleta<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Nome ou identificador"/></label>
      {search&&!authors?.some(a=>a.id!==uid&&normalize(a.name+' '+a.id).includes(normalize(search)))&&<p>Nenhum atleta encontrado.</p>}
      {authors?.filter(a=>a.id!==uid&&normalize(a.name+' '+a.id).includes(normalize(search))).slice(0,50).map(a=><div key={a.id} className="feed-person"><button className="text-button" onClick={()=>setSelected(a)}>{a.name}</button><span>{a.private&&' · Conta privada'}</span>{follow(a)}</div>)}
      {followers.map(f=><div key={f.id} className="feed-person"><span>{authors?.find(a=>a.id===f.id)?.name||'Atleta'}</span>
        {!f.accepted&&<button className="button secondary" disabled={busy[f.id]} onClick={()=>void act(f.id,()=>service.approve(f.id))}>Aceitar</button>}
        <button className="button secondary" disabled={busy[f.id]} onClick={()=>void act(f.id,()=>service.unfollow(uid,f.id))}>{f.accepted?'Remover seguidor':'Recusar'}</button>
      </div>)}
    </details>
    {selected&&<Modal title={selected.name} close={()=>setSelected(undefined)}><p>{selected.private?'Perfil privado':'Perfil público'}</p><p>Identificador: {selected.id}</p>{follow(selected)}</Modal>}
  </section>
}
