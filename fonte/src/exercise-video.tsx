import {useEffect,useState} from 'react'
import {exerciseClips,type AvatarVariant} from './exercise-library'
import {useSport} from './store'
import {Select} from './ui'

export function ExerciseVideo({exerciseId,title}:{exerciseId:string;title:string}){
  const {state,confirmChange}=useSport()
  const {sex,exerciseAvatar}=state.settings
  const avatar=exerciseAvatar??(sex==='feminino'?'feminine':sex==='masculino'?'masculine':'neutral')
  const choices=exerciseClips[exerciseId]
  const path=choices?.[avatar]||choices?.feminine||choices?.neutral
  const [failed,setFailed]=useState(false)
  const [reduced,setReduced]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [error,setError]=useState('')
  useEffect(()=>{
    const media=window.matchMedia('(prefers-reduced-motion: reduce)')
    const update=()=>setReduced(media.matches)
    media.addEventListener('change',update)
    return ()=>media.removeEventListener('change',update)
  },[])
  useEffect(()=>setFailed(false),[path])
  return <div className="stack compact">
    {choices&&Object.keys(choices).length>1&&<label>Avatar demonstrador<Select value={avatar} onChange={e=>{
      const exerciseAvatar=e.target.value as AvatarVariant
      setError('')
      void confirmChange(s=>({...s,settings:{...s.settings,exerciseAvatar}})).catch(()=>setError('Não foi possível salvar o avatar.'))
    }}><option value="neutral">Neutro</option><option value="masculine">Masculino</option><option value="feminine">Feminino</option></Select></label>}
    {error&&<p role="alert">{error}</p>}
    {path&&!failed?<video className="exercise-demo" key={path+reduced} aria-label={'Demonstração de '+title} src={new URL(path,document.baseURI).href} controls muted loop playsInline autoPlay={!reduced} preload="metadata" onError={()=>setFailed(true)}/>:<small role="status">A demonstração em vídeo ainda não está disponível. Consulte as instruções do exercício.</small>}
  </div>
}
