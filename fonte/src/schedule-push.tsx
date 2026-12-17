import { Bell, BellOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { scheduleRequest, ScheduleError, type ScheduleSnapshot } from './schedule-store'

const supportsPush = () => window.isSecureContext && 'Notification' in window &&
  'serviceWorker' in navigator && 'PushManager' in window

function browserKey(value: string): Uint8Array<ArrayBuffer> {
  const raw = atob(value.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(value.length/4)*4,'='))
  return Uint8Array.from(raw,char=>char.charCodeAt(0))
}

async function pushRegistration() {
  let timer: number | undefined
  try {
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<never>((_,reject)=>{
        timer=window.setTimeout(()=>reject(new Error('O app ainda está se preparando. Reabra o SportLife e tente novamente.')),8000)
      }),
    ])
  } finally {window.clearTimeout(timer)}
}

export function SchedulePush({push}: {push:ScheduleSnapshot['push']}) {
  const supported = supportsPush()
  const [active,setActive] = useState(false)
  const [busy,setBusy] = useState(false)
  const [message,setMessage] = useState('')
  const [error,setError] = useState('')
  const [permission,setPermission] = useState(() => supported ? Notification.permission : 'default')
  const {publicKey,available} = push

  useEffect(() => {
    if (!supported || !publicKey) return
    const controller = new AbortController()
    async function check() {
      setPermission(Notification.permission)
      try {
        const registration=await navigator.serviceWorker.getRegistration()
        const current=await registration?.pushManager.getSubscription()
        if (!current || Notification.permission!=='granted') {
          if (!controller.signal.aborted) setActive(false)
          return
        }
        const result=await scheduleRequest<{active:boolean}>('schedule/push/status','POST',{endpoint:current.endpoint},controller.signal)
        if (!controller.signal.aborted) setActive(result.active)
      } catch {
        if (!controller.signal.aborted) setActive(false)
      }
    }
    void check()
    window.addEventListener('focus',check)
    return () => {controller.abort();window.removeEventListener('focus',check)}
  },[supported,publicKey,available])

  async function toggle() {
    if (!supported || busy || (!active && (!publicKey || !available))) return
    setError('')
    setMessage('')
    setBusy(true)
    try {
      if (active) {
        const registration=await pushRegistration()
        const current=await registration.pushManager.getSubscription()
        if (current) {
          await scheduleRequest('schedule/push','DELETE',{endpoint:current.endpoint})
          await current.unsubscribe()
        }
        setActive(false)
        setMessage('Lembretes desativados neste dispositivo.')
        return
      }
      const accepted=await Notification.requestPermission()
      setPermission(accepted)
      if (accepted!=='granted') {
        setMessage('Ative as notificações nas configurações do navegador ou do dispositivo.')
        return
      }
      const registration=await pushRegistration()
      const applicationServerKey=browserKey(publicKey!)
      let current=await registration.pushManager.getSubscription()
      const savedKey=current?.options.applicationServerKey
      if (current && savedKey && new Uint8Array(savedKey).toString()!==applicationServerKey.toString()) {
        const replaced=await current.unsubscribe()
        if (!replaced) throw new Error('Não foi possível renovar os lembretes neste dispositivo.')
        current=null
      }
      const subscribe=()=>registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey})
      current??=await subscribe()
      function register(value: PushSubscription) {
        const {endpoint,keys}=value.toJSON()
        return scheduleRequest('schedule/push','POST',{endpoint,keys})
      }
      try {await register(current)}
      catch (issue) {
        if (!(issue instanceof ScheduleError) || issue.code!=='PUSH_DEVICE_CONFLICT') throw issue
        const released=await current.unsubscribe()
        if (!released) throw issue
        current=await subscribe()
        await register(current)
      }
      setActive(true)
      setMessage('Lembretes ativados neste dispositivo.')
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Não foi possível atualizar os lembretes.')
    } finally {setBusy(false)}
  }

  const detail = !publicKey ? 'O serviço de lembretes ainda não foi ativado.'
    : !supported ? 'No iPhone ou iPad, adicione o SportLife à Tela de Início e abra por lá. Use um navegador compatível nos outros dispositivos.'
    : permission==='denied' ? 'As notificações estão bloqueadas nas configurações do dispositivo.'
    : !available ? 'O servidor de lembretes está indisponível no momento.'
    : active ? 'Ativos neste dispositivo. Um aviso 1 hora antes e outro 30 minutos antes.'
    : 'Receba um aviso 1 hora antes e outro 30 minutos antes de cada sessão.'
  return <section className="panel agenda-push" aria-labelledby="agenda-push-title">
    <div className="caption-icon">
      <span className="icon-tile rose">{active ? <Bell size={18}/> : <BellOff size={18}/>}</span>
      <div><h2 id="agenda-push-title">Lembretes de treino</h2><p>{detail}</p></div>
    </div>
    {supported && publicKey && (active || available) && <button type="button" className="button secondary"
      disabled={busy || (!active && permission==='denied')} onClick={()=>void toggle()}>
      {busy ? 'Aguarde…' : active ? 'Desativar' : 'Ativar lembretes'}
    </button>}
    {message && <p className="agenda-feedback muted" role="status">{message}</p>}
    {error && <p className="agenda-feedback info danger" role="alert">{error}</p>}
  </section>
}
