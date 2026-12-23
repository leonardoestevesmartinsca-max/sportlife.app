import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import {useSport} from './store'
import type {Club} from './model'
import {feedCollections,type FeedEntry} from './cloud-social'

const fold=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase()
export function Explore({clubs}:{clubs:Club[]}){
  const {community}=useSport()
  const [input,change]=useState(''),[term,search]=useState(''),[tab,select]=useState('Clubes'),[size,limit]=useState(15)
  const [authors,setAuthors]=useState<{id:string,name:string,private?:boolean}[]>([])
  const [posts,setPosts]=useState<Record<string,FeedEntry[]>>({})
  const [error,fail]=useState(false)
  useEffect(()=>{const t=setTimeout(()=>{search(fold(input.trim()));limit(15)},250);return ()=>clearTimeout(t)},[input])
  useEffect(()=>{
    if(!community||tab==='Clubes')return
    let active=true
    void community.feedAuthors([],50).then(rows=>{if(active)setAuthors(rows)},()=>{if(active)fail(true)})
    return ()=>{active=false}
  },[community,tab])
  useEffect(()=>{
    setPosts({});if(!community||tab!=='Publicações')return
    let active=true
    const publicAuthors=authors.filter(a=>a.private===false).slice(0,10)
    const query=publicAuthors.flatMap(a=>feedCollections.map(async source=>{
      try{return [a.id+'/'+source,(await community.feedPage(source,a.id)).rows] as const}
      catch{return [a.id+'/'+source,[]] as const}
    }))
    void Promise.all(query).then(results=>{if(active)setPosts(Object.fromEntries(results))})
    return ()=>{active=false}
  },[community,authors,tab])
  const rows=tab==='Clubes'?clubs.map(c=>({key:c.id,name:c.name,sub:[c.city,c.sport].filter(Boolean).join(' · '),url:'/clubs/'+c.id})):
    tab==='Atletas'?authors.filter(a=>a.private===false).map(a=>({key:a.id,name:a.name,sub:'Atleta',url:'/community?athlete='+encodeURIComponent(a.id)})):
    Object.values(posts).flat().sort((a,b)=>b.time-a.time).map(p=>({key:p.source+'/'+p.id,name:p.text||p.activity?.sport||'Foto',sub:'Publicação',url:'/community?post='+encodeURIComponent(p.source+'/'+p.id)}))
  const matches=rows.filter(r=>fold(r.name+' '+r.sub).includes(term))
  return <section className="stack"><label>Pesquisar no Explorar<input type="search" value={input} onChange={e=>change(e.target.value)} placeholder="Esporte, nome ou assunto"/></label><div className="community-tabs">{['Clubes','Atletas','Publicações'].map(t=><button aria-pressed={t===tab} key={t} onClick={()=>{select(t);limit(15)}}>{t}</button>)}</div>{error&&<p role="alert">Não foi possível consultar os atletas.</p>}{tab==='Atletas'&&<small>Busca em uma seleção de até 50 perfis.</small>}{tab==='Publicações'&&<small>Publicações recentes de uma seleção de perfis públicos.</small>}{!matches.length&&<p>Nenhum resultado disponível.</p>}{matches.slice(0,size).map(r=><Link key={r.key} className="panel roomy" to={r.url}><strong>{r.name}</strong><small> · {r.sub}</small></Link>)}{matches.length>size&&<button onClick={()=>limit(v=>v+15)}>Ver mais</button>}</section>
}
