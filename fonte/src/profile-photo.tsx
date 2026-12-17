import {useCloudProfile} from './store'
import { Camera } from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore, type ChangeEvent } from 'react'
import { compressedPhoto, photoAccept } from './image-upload'

const photoKey = 'sportlife-profile-photo'
const photoChanged = 'sportlife-profile-photo-changed'
const isPhoto = (value: string) => value.length <= 262144 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value)

function readPhoto() {
  try {
    const value = localStorage.getItem(photoKey)
    return value && isPhoto(value) ? value : null
  } catch { return null }
}

function subscribe(listener: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === photoKey || event.key === null) listener()
  }
  window.addEventListener(photoChanged,listener)
  window.addEventListener('storage',onStorage)
  return () => {
    window.removeEventListener(photoChanged,listener)
    window.removeEventListener('storage',onStorage)
  }
}

function savePhoto(value: string) {
  if (!isPhoto(value)) throw new Error('A foto não pôde ser preparada. Tente outra imagem.')
  try { localStorage.setItem(photoKey,value) }
  catch { throw new Error('O navegador não conseguiu salvar a foto. Confira o espaço disponível.') }
  window.dispatchEvent(new Event(photoChanged))
}

export function clearProfilePhoto() {
  localStorage.removeItem(photoKey)
  window.dispatchEvent(new Event(photoChanged))
}

export function ProfileAvatar({initials, large=false}: {initials:string;large?:boolean}) {
  const local = useSyncExternalStore(subscribe,readPhoto)
  const account = useCloudProfile()
  const photo = account ? account.state.settings.photo : local
  return <span className={large ? 'avatar large' : 'avatar'} aria-hidden="true">
    {photo ? <img className="profile-avatar-image" src={photo} alt=""/> : initials}
  </span>
}

export function ProfilePhotoEditor() {
  const local = useSyncExternalStore(subscribe,readPhoto)
  const account = useCloudProfile()
  const photo = account ? account.state.settings.photo : local
  const input = useRef<HTMLInputElement>(null)
  const request = useRef<AbortController>()
  const [busy,setBusy] = useState(false)
  const [message,setMessage] = useState('')
  const [error,setError] = useState('')

  useEffect(() => () => request.current?.abort(),[])

  async function selectPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file || request.current) return
    const controller = new AbortController()
    request.current = controller
    setError('')
    setMessage('')
    setBusy(true)
    try {
      const value = await compressedPhoto(file,'profile')
      if (!controller.signal.aborted) {
        if (account) account.change(current=>({...current,settings:{...current.settings,photo:value}}))
        else savePhoto(value)
        setMessage(account?'Foto de perfil atualizada.':'Foto de perfil salva neste navegador.')
      }
    } catch (issue) {
      if (!controller.signal.aborted) {
        setError(issue instanceof Error && issue.name !== 'InvalidStateError' ? issue.message : 'Não foi possível abrir a imagem. Tente outra foto.')
      }
    } finally {
      request.current = undefined
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  return <div className="stack compact profile-photo-editor">
    <input ref={input} type="file" accept={photoAccept} onChange={selectPhoto} hidden/>
    <button className="button secondary" type="button" disabled={busy} onClick={()=>input.current?.click()}>
      <Camera size={17} aria-hidden="true"/>{busy ? 'Salvando foto…' : photo ? 'Trocar foto' : 'Adicionar foto'}
    </button>
    {message && <p className="muted" role="status">{message}</p>}
    {error && <p className="info danger" role="alert">{error}</p>}
  </div>
}
