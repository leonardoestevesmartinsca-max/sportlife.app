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

export function ClubSettings({club,close}:{club:Club,close:()=>void}){
  const {community,cloudUid,message}=useSport()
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
  if(!community)return null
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
      await community.configureClub(club.id,String(f.get('name')).trim(),String(f.get('description')).trim(),f.has('closed'),banner)
    })
  }}><label>Nome<input name="name" required maxLength={70} defaultValue={club.name}/></label><label>Descrição<textarea name="description" required maxLength={280} defaultValue={club.description}/></label>
  <label><input name="closed" type="checkbox" defaultChecked={club.closed}/> Clube privado</label>
  <label>Enviar imagem<input type="file" accept={photoAccept} onChange={e=>{const f=e.target.files?.[0];if(!f)return;if(!photoAccept.split(',').includes(f.type)||f.size>8000000){setError('Escolha JPG, PNG ou WebP de até 8 MB.');return}setError('');setFile(f)}}/></label>
  {preview&&<><img alt="Prévia do recorte" src={preview} style={{width:'100%',aspectRatio:'3/1',objectFit:'cover',objectPosition:crop+'% '+crop+'%'}}/><label>Posição do recorte<input type="range" value={crop} onChange={e=>setCrop(Number(e.target.value))}/></label></>}
  <button type="button" className="text-button" onClick={()=>setFile(null)}>Remover capa</button><button disabled={busy} className="button primary">Salvar alterações</button></form>
  <details><summary>Transferir propriedade</summary><Select aria-label="Novo proprietário" value={target} onChange={e=>setTarget(e.target.value)}><option value="">Escolher membro</option>{members.filter(m=>m.id!==cloudUid).map(m=><option key={m.id} value={m.id}>{names[m.id]||'Atleta'}</option>)}</Select><button disabled={!target||busy} onClick={()=>{if(window.confirm('Transferir a propriedade para '+(names[target]||'Atleta')+'?'))void act(()=>community.transferClub(club.id,target))}}>Transferir</button></details>
  <details><summary>Excluir clube</summary><p>O clube será desativado para todos. Membros, eventos e classificação ficarão indisponíveis. A limpeza definitiva exige uma operação administrativa.</p><label>Digite o nome do clube<input value={confirmName} onChange={e=>setConfirmName(e.target.value)}/></label><button disabled={busy||confirmName!==club.name} onClick={()=>void act(()=>community.retireClub(club.id))}>Confirmar exclusão</button></details>{error&&<p role="alert">{error}</p>}</div>
}
