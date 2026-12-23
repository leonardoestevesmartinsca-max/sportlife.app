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
type Stream={author:Author;source:Row['source'];rows:Row[];after?:Awaited<ReturnType<Service['feedPage']>>['after'];done:boolean}
const compare=(a:Row,b:Row)=>b.time-a.time|| (a.id<b.id?1:a.id>b.id?-1:a.source.localeCompare(b.source))
async function loadFeedPage(service:Service,previous:Stream[]){
  const streams=previous.map(s=>({...s,rows:[...s.rows]}))
  const result:{row:Row;author:Author}[]=[]
  while(result.length<pageSize){
    await Promise.all(streams.filter(s=>!s.done&&!s.rows.length).map(async s=>{
      try{Object.assign(s,await service.feedPage(s.source,s.author.id,s.after))}
      catch(e){if(e instanceof Error&&'code' in e&&e.code==='permission-denied')s.done=true;else throw e}
    }))
    const next=streams.filter(s=>s.rows.length).sort((a,b)=>compare(a.rows[0],b.rows[0]))[0]
    if(!next)break
    result.push({row:next.rows.shift()!,author:next.author})
  }
  return {streams,result}
}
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

function Publication({row,author,authors,follow,service,remove,block}:{row:Row,author:Author,authors:Author[],follow:React.ReactNode,service:Service,remove?:()=>void,block?:()=>void}){
  const card=useRef<HTMLElement>(null)
  const [visible,setVisible]=useState(false)
  const [confirmed,setConfirmed]=useState<Row>()
  const [checked,setChecked]=useState(false)
  const [expanded,setExpanded]=useState(false)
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
    if(!card.current||typeof IntersectionObserver==='undefined'){setVisible(true);return}
    const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting),{rootMargin:'100px'})
    observer.observe(card.current)
    return ()=>observer.disconnect()
  },[])
  useEffect(()=>{
    if(!visible)return
    let active=true
    const stop=service.watchLinked(row.source,row.id,value=>{setConfirmed(value);setChecked(true)})
    if(liked===undefined)void service.liked(row).then(value=>{if(active)setLiked(value)},()=>{if(active)setLiked(undefined)})
    return ()=>{active=false;stop()}
  },[row.id,row.source,visible,service])
  row=confirmed||row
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
  return <article ref={card} className="feed-publication">{checked&&!confirmed?<p>Publicação indisponível.</p>:<>
    <div className="feed-author">
      <span className="avatar" aria-hidden="true">{initials}</span>
      <div className="feed-author-name"><Link to={"/community?athlete="+encodeURIComponent(author.id)}><strong>{author.name}</strong></Link><small>{publishedAgo(row.time)}{author.private&&<><LockKeyhole size={13} aria-hidden="true"/> Conta privada</>}{!author.private&&" · Público"}</small></div>
      {follow}
      <details className="feed-menu"><summary aria-label="Opções da publicação"><MoreHorizontal/></summary><div><button onClick={()=>void share()}>Compartilhar</button>{remove&&!row.activity&&<button onClick={()=>setEdit(row.text)}>Editar texto</button>}{remove&&<button onClick={remove}>Excluir</button>}{block&&<button onClick={block}>Bloquear atleta</button>}</div></details>
    </div>
    {row.text&&<p className="feed-text">{pieces(!expanded&&row.text.length>240?row.text.slice(0,240)+"…":row.text).map((part,i)=>part.startsWith("#")?<Link key={i} to={"/community?tag="+encodeURIComponent(part)}>{part}</Link>:/^https?:\/\//i.test(part)?<a key={i} href={part} target="_blank" rel="noopener noreferrer">{part}</a>:part)}{row.text.length>240&&<button className="text-button" onClick={()=>setExpanded(!expanded)}>{expanded?"Ver menos":"Ver mais"}</button>}{row.edited&&<small> · editado</small>}</p>}
    {row.activity&&<div className="shared-workout"><Activity aria-hidden="true"/><span>
      <strong>{row.activity.sport}</strong>
    </span><WorkoutFeedMetrics workout={row.activity} route={Boolean(row.activity.trace)}/>{row.activity.trace&&<svg viewBox="0 0 320 320" width="88" height="88" role="img" aria-label="Traçado do treino"><path d={row.activity.trace} stroke="currentColor" strokeWidth="5" fill="none"/></svg>}</div>}
    {row.image&&<button className="feed-photo" onClick={()=>setPhoto(true)} aria-label="Ver foto da publicação"><img alt="Foto da publicação" loading="lazy" decoding="async" src={row.image}/></button>}
    <div className="feed-actions">
      <button className="text-button" aria-label={liked?'Remover curtida':'Curtir'} aria-pressed={Boolean(liked)} disabled={busy||liked===undefined} onClick={()=>void toggle()}><Heart size={20} fill={liked?'currentColor':'none'} aria-hidden="true"/> {counts?counts.likes+' curtidas':liked?'Curtido':'Curtir'}</button>
      <button className="text-button" aria-label={'Abrir comentários'+(counts?', '+counts.comments:'')} onClick={()=>{setShow(true);void refresh()}}><MessageCircle size={20} aria-hidden="true"/> {counts?counts.comments+' comentários':'Comentar'}</button>
      <button className="icon-button feed-share" aria-label="Compartilhar publicação" onClick={()=>void share()}><Share2 size={19}/></button>
      <SaveButton item={{type:'Post',id:row.source+'/'+row.id}}/>
    </div>
    {error&&<p role="alert">{error} <button className="text-button" onClick={()=>{setError('');void refresh()}}>Atualizar totais</button></p>}
    {show&&<Comments service={service} row={row} authors={authors} close={()=>setShow(false)} refresh={()=>void refresh()}/>}
    {edit!==undefined&&<Modal title="Editar texto" close={()=>setEdit(undefined)}><form className="stack" onSubmit={async e=>{e.preventDefault();setBusy(true);try{await service.editMessage(row.id,edit.trim());setEdit(undefined)}catch{setError('Não foi possível salvar a edição.')}finally{setBusy(false)}}}><label>Texto<textarea maxLength={500} value={edit} onChange={e=>setEdit(e.target.value)}/></label><button className="button primary" disabled={busy||(!edit.trim()&&!row.image)}>Salvar</button></form></Modal>}
    {photo&&<Modal title="Foto da publicação" close={()=>setPhoto(false)}><img className="feed-full-photo" alt="Foto da publicação" src={row.image}/></Modal>}
  </>}</article>
}

export function GeneralFeed({revision=0,mine=false,localPosts,renderLocalPost}:{revision?:number,mine?:boolean,localPosts:Post[],renderLocalPost:(post:Post)=>ReactNode}){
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
  const [blocked,setBlocked]=useState<string[]>([])
  const [authors,setAuthors]=useState<Author[]>()
  const [relations,setRelations]=useState<Record<string,string>>({})
  const [followers,setFollowers]=useState<{id:string,accepted:boolean}[]>([])
  const [busy,setBusy]=useState<Record<string,boolean>>({})
  const [error,setError]=useState('')
  const [retry,setRetry]=useState(0)
  const [streams,setStreams]=useState<Stream[]>([])
  const [entries,setEntries]=useState<{row:Row;author:Author}[]>([])
  const [loading,setLoading]=useState(true)
  const [offline,setOffline]=useState(!navigator.onLine)
  const mutex=useRef(false)
  const generation=useRef(0)
  const athlete=params.get('athlete')
  const tag=params.get('tag')?.toLocaleLowerCase()
  useEffect(()=>{
    const update=()=>setOffline(!navigator.onLine)
    window.addEventListener('online',update);window.addEventListener('offline',update)
    return ()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update)}
  },[])
  useEffect(()=>{
    if(!service||!uid)return
    let active=true
    setAuthors(undefined)
    service.feedAuthors([uid,athlete||'',linked?.athlete||'']).then(rows=>{if(active)setAuthors(rows)},()=>{if(active){setAuthors([]);setLoading(false);setError('Não foi possível carregar os perfis.')}})
    const stop=service.watchFollowers(setFollowers,()=>{})
    return ()=>{active=false;stop()}
  },[service,uid,athlete,linked?.athlete,retry])
  useEffect(()=>{
    if(!service||!authors)return
    setRelations({})
    const stops=authors.filter(a=>a.id!==uid).map(a=>service.watchFollow(a.id,value=>setRelations(old=>old[a.id]===value?old:{...old,[a.id]:value}),()=>setRelations(old=>({...old,[a.id]:'none'}))))
    return ()=>stops.forEach(stop=>stop())
  },[authors,service,uid])
  const allowed=(authors||[]).filter(a=>!blocked.includes(a.id)).filter(a=>(!athlete||a.id===athlete)&&(!mine||a.id===uid)&&(a.id===uid||!a.private||relations[a.id]==='accepted'))
  const scope=allowed.map(a=>a.id).join(',')
  async function fetchPage(initial:Stream[],first:boolean,version:number){
    if(!service)return
    mutex.current=true;setLoading(true)
    try{
      const page=await loadFeedPage(service,initial)
      if(generation.current!==version)return
      setStreams(page.streams)
      setEntries(old=>first?page.result:[...old,...page.result])
    }catch{if(generation.current===version)setError('Não foi possível consultar as publicações. Confira a conexão e os índices do Firestore.')}
    finally{if(generation.current===version){mutex.current=false;setLoading(false)}}
  }
  useEffect(()=>{
    const version=++generation.current
    mutex.current=false;setEntries([]);setStreams([])
    if(!authors||selectedPost){setLoading(!authors);return}
    setError('')
    void fetchPage(allowed.flatMap(author=>feedCollections.map(source=>({author,source,rows:[],done:false}))),true,version)
    return ()=>{generation.current++}
  },[service,authors,scope,retry,revision,selectedPost,mine,athlete])
  const remote=entries.filter(({author})=>allowed.some(a=>a.id===author.id)).map(content=>({key:content.row.source+'/'+content.row.id,time:content.row.time,content}))
  const activities=new Set(remote.flatMap(({content})=>content.author.id===uid&&content.row.activity?[content.row.activity.workoutId]:[]))
  const local=localPosts.filter(post=>!athlete&&(!post.workoutId||!activities.has(post.workoutId))).map(post=>({key:'local/'+post.id,time:Date.parse(post.date)||0,content:{post}}))
  const rows=[...remote,...local].filter(({content})=>!tag||pieces(('post' in content?content.post.text:content.row.text)||'').some(p=>p.toLocaleLowerCase()===tag)).sort((a,b)=>b.time-a.time||b.key.localeCompare(a.key))
  const more=streams.some(s=>!s.done||s.rows.length)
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
  function block(author:Author){
    if(author.id===uid||!window.confirm('Bloquear '+author.name+'?'))return
    void act('block/'+author.id,async()=>{
      await service!.block(author.id)
      setBlocked(old=>[...old,author.id])
    })
  }
  function ownAction(row:Row,author:Author){
    if(author.id!==uid)return undefined
    return ()=>{
      if(window.confirm('Excluir esta publicação?'))void act(row.source+'/'+row.id,async()=>{
        if(row.activity)await service!.withdraw(row.activity.workoutId,'')
        else{
          await service!.deleteMessage(row.id)
          change(s=>({...s,posts:s.posts.filter(post=>uid+'_'+post.id!==row.id)}))
        }
        setEntries(old=>old.filter(item=>item.row.id!==row.id||item.row.source!==row.source))
      })
    }
  }
  if(selectedPost){
    const author=authors?.find(a=>a.id===linked?.athlete)
    return <section className="feed-stream stack"><Link to="/community">Voltar ao feed</Link>
      {linked&&author&&!blocked.includes(author.id)&&selectedPost===linked.source+'/'+linked.id?<Publication row={linked} author={author} authors={authors||[]} follow={follow(author)} service={service} remove={ownAction(linked,author)} block={author.id===uid?undefined:()=>block(author)}/>:<p role="status">Publicação indisponível ou carregando.</p>}
    </section>
  }
  return <section className="feed-stream stack">
    <h2>{mine?'Minhas publicações':'Feed geral'}</h2>
    {offline&&<p role="status">Sem conexão. Reconecte para atualizar o Feed.</p>}
    {!mine&&!athlete&&!tag&&<p className="feed-scope">Publicações recentes de uma seleção de atletas. Encontre outros perfis em <Link to="/community?aba=Explorar">Explorar</Link>.</p>}
    {athlete&&<p>{authors?.find(a=>a.id===athlete)?.name||'Atleta'} · <Link to="/community">Voltar ao feed</Link></p>}
    {tag&&<p>Filtro: {tag} · <Link to="/community">Limpar filtro</Link></p>}
    {error&&<p role="alert">{error} <button className="text-button" onClick={()=>{setError('');setRetry(n=>n+1)}}>Tentar novamente</button></p>}
    {!rows.length&&loading&&!error&&<div className="feed-placeholder" role="status" aria-label="Carregando publicações"/>}
    {!rows.length&&!loading&&<p>Nenhuma publicação disponível. <button className="text-button" onClick={()=>setRetry(n=>n+1)}>Atualizar</button></p>}
    {rows.map(({key,content})=>{
      if('post' in content)return <div key={key}>{renderLocalPost(content.post)}</div>
      const {row,author}=content
      return <Publication key={key} row={row} author={author} authors={authors||[]} follow={follow(author)} service={service} remove={ownAction(row,author)} block={author.id===uid?undefined:()=>block(author)}/>
    })}
    {more&&<div><button className="button secondary" disabled={loading} onClick={()=>{if(!mutex.current)void fetchPage(streams,false,generation.current)}}>{loading?'Carregando…':'Carregar mais'}</button></div>}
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
