import {LockKeyhole,Globe} from 'lucide-react'
import {useEffect,useState} from 'react'
import type {Club} from './model'
import {useSport} from './store'
import {photoAccept} from './image-upload'
import {dataOf,Select} from './ui'

export function ClubCover({club}:{club:Club}){
  const {community}=useSport()
  const [cover,setCover]=useState('')
  useEffect(()=>community?.watchCover(club.id,setCover),[community,club.id])
  const url=cover||club.image
  return url?<img src={url} alt="Capa do clube"/>:null
}

export function ClubSettings({club,close,remote}:{club:Club,close:()=>void,remote:boolean}){
  const {community:cloudCommunity,cloudUid,message,confirmChange}=useSport()
  const community=remote?cloudCommunity:undefined
  const [closed,setClosed]=useState(!!club.closed)
  const [members,setMembers]=useState<{id:string,admin:boolean}[]>([])
  const [names,setNames]=useState<Record<string,string>>({})
  const [target,setTarget]=useState('')
  const [confirmName,setConfirmName]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [file,setFile]=useState<File|null>()
  const [preview,setPreview]=useState('')
  const [crop,setCrop]=useState(50)
  useEffect(()=>{
    if(!community)return
    const fail=()=>setError('Não foi possível carregar os membros.')
    const a=community.watchRoster(club.id,setMembers,fail)
    const b=community.watchAuthors(rows=>setNames(Object.fromEntries(rows.map(r=>[r.id,r.name]))),fail)
    return ()=>{a();b()}
  },[club.id,community])
  useEffect(()=>{if(!file){setPreview('');return}const url=URL.createObjectURL(file);setPreview(url);return ()=>URL.revokeObjectURL(url)},[file])
  async function act(fn:()=>Promise<void>){
    if(busy)return
    setBusy(true);setError('')
    try{await fn();message('Alteração salva.');close()}catch{setError('Não foi possível salvar. Confira a conexão, as permissões e a imagem selecionada.')}finally{setBusy(false)}
  }
  return <div className="stack"><form className="stack" onSubmit={e=>{
    const f=dataOf(e)
    void act(async()=>{
      let banner:Uint8Array|null|undefined=file===null?null:undefined
      if(file){
        const img=await createImageBitmap(file)
        try{
          if(img.width*img.height>40000000)throw Error()
          const w=Math.min(img.width,img.height*3),h=w/3
          const canvas=document.createElement('canvas');canvas.width=Math.min(1200,w);canvas.height=Math.max(1,Math.round(canvas.width/3))
          canvas.getContext('2d')!.drawImage(img,(img.width-w)*crop/100,(img.height-h)*crop/100,w,h,0,0,canvas.width,canvas.height)
          const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/webp',.75))
          if(!blob||blob.type!=='image/webp'||blob.size>256000)throw Error()
          banner=new Uint8Array(await blob.arrayBuffer())
        }finally{img.close()}
      }
      const name=String(f.get('name')).trim(),description=String(f.get('description')).trim()
      if(!name||!description)throw Error()
      if(community)await community.configureClub(club.id,name,description,closed,banner)
      else await confirmChange(s=>({...s,clubs:s.clubs.map(c=>c.id===club.id?{...c,name,description,closed}:c)}))
    })
  }}><label>Nome<input name="name" required maxLength={70} defaultValue={club.name}/></label><label>Descrição<textarea name="description" required maxLength={280} defaultValue={club.description}/></label>
  <fieldset className="club-privacy"><legend>Visibilidade</legend>
    <div>{[false,true].map(isPrivate=><button type="button" key={String(isPrivate)} aria-pressed={closed===isPrivate} onClick={()=>setClosed(isPrivate)}>{isPrivate?<LockKeyhole size={17}/>:<Globe size={17}/>}<span>{isPrivate?'Privado':'Público'}</span></button>)}</div>
    <small>{closed?'Novos membros precisam de aprovação.':'Atletas podem entrar sem solicitação.'}</small></fieldset>
  {community&&<><label>Enviar imagem<input type="file" accept={photoAccept} onChange={e=>{const f=e.target.files?.[0];if(!f)return;if(!photoAccept.split(',').includes(f.type)||f.size>8000000){setError('Escolha JPG, PNG ou WebP de até 8 MB.');return}setError('');setFile(f)}}/></label>
  {preview&&<><img alt="Prévia do recorte" src={preview} style={{width:'100%',aspectRatio:'3/1',objectFit:'cover',objectPosition:crop+'% '+crop+'%'}}/><label>Posição do recorte<input type="range" value={crop} onChange={e=>setCrop(Number(e.target.value))}/></label></>}
  <button type="button" className="text-button" onClick={()=>setFile(null)}>Remover capa</button></>}<button disabled={busy} className="button primary">Salvar alterações</button></form>
  {community&&<details><summary>Transferir propriedade</summary><Select aria-label="Novo proprietário" value={target} onChange={e=>setTarget(e.target.value)}><option value="">Escolher membro</option>{members.filter(m=>m.id!==cloudUid).map(m=><option key={m.id} value={m.id}>{names[m.id]||'Atleta'}</option>)}</Select><button disabled={!target||busy} onClick={()=>{if(window.confirm('Transferir a propriedade para '+(names[target]||'Atleta')+'?'))void act(()=>community.transferClub(club.id,target))}}>Transferir</button></details>}
  <section className="club-delete stack compact"><h3>Excluir clube</h3><p>O clube sai da lista e fica indisponível para seus membros.</p><label>Digite o nome do clube<input value={confirmName} onChange={e=>setConfirmName(e.target.value)}/></label><button disabled={busy||confirmName!==club.name} onClick={()=>void act(()=>community?community.retireClub(club.id):confirmChange(s=>({...s,clubs:s.clubs.filter(c=>c.id!==club.id)})))}>Excluir clube</button></section>{error&&<p role="alert">{error}</p>}</div>
}
