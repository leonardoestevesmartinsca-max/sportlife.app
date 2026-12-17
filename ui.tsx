import { useId,useRef,useState,type FormEvent,type ReactNode } from 'react'
import { AlertCircle, Check, X } from 'lucide-react'
import { api, ApiError } from './client'
import { Skeleton, SkeletonLoad, SkeletonRows } from '../skeleton'
import { useSurfaceDialog } from '../mobile'

export type Field = {name:string;label:string;type?:'text'|'email'|'number'|'checkbox'|'datetime-local'|'select'|'textarea';value?:string|number|boolean|null;options?:[string,string][];required?:boolean;min?:number;max?:number}
type FormValue = string|number|boolean|string[]|null|undefined
export type Mutation = {title:string;impact:string;path:string;method?:'POST'|'PATCH';version?:number;fields?:Field[];fieldsToBody?:(data:FormData)=>Record<string,FormValue>}

export const shortDate=(value:unknown)=>value ? new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(String(value))) : '—'
export const ptNumber=(value:number)=>value.toLocaleString('pt-BR')
export const currency=(value:unknown)=>typeof value==='number' ? (value/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}) : 'A definir'
export const miniId=(value:unknown)=>String(value??'').slice(0,8)
export const errorMessage=(error:unknown)=>error instanceof Error?error.message:'Tente novamente em instantes.'

export function ErrorBox({error,retry}: {error:unknown;retry?:()=>void}) {
  return <div className="admin-error" role="alert"><AlertCircle size={18}/><div><strong>{errorMessage(error)}</strong>{error instanceof ApiError&&error.requestId&&<small>Referência {error.requestId}</small>}{retry&&<button className="admin-text" onClick={retry}>Tentar novamente</button>}</div></div>
}
export function Loading({label='Carregando dados…', overview=false}:{label?:string;overview?:boolean}) {
  return <SkeletonLoad label={label} className="admin-loading">
    {overview && <div className="admin-kpis">
      {[0,1,2,3].map(metric => <div className="admin-panel skeleton-lines" key={metric}><Skeleton width="70%"/><Skeleton width="46%" height={34}/><Skeleton width="58%" height={10}/></div>)}
    </div>}
    <SkeletonRows/>
  </SkeletonLoad>
}
export function Status({value}:{value:unknown}) {
  const codes:Record<string,[string,string]>={
    active:['Ativo','green'],suspended:['Suspenso','amber'],blocked:['Bloqueado','red'],published:['Publicado','green'],hidden:['Oculto','amber'],
    removed:['Removido','red'],denied:['Negado','red'],success:['Sucesso','green'],error:['Erro','red'],
    verified:['Verificada','green'],review:['Em revisão','amber'],manual:['Manual',''],
  }
  const [label,color]=codes[String(value)]??[String(value??'—'),'']
  return <span className={`admin-status ${color}`}><span aria-hidden="true"/>{label}</span>
}
export function Dialog({title,close,children}:{title:string;close:()=>void;children:ReactNode}) {
  const ref=useSurfaceDialog()
  const titleId=useId()
  return <dialog ref={ref} className="admin-dialog surface-dialog" aria-labelledby={titleId}
    onCancel={event=>{event.preventDefault();close()}} onClick={event=>{if(event.target===event.currentTarget)close()}}>
    <div className="dialog-inner"><header><h2 id={titleId}>{title}</h2><button className="admin-icon" type="button" aria-label="Fechar janela" onClick={close}><X size={19} aria-hidden="true"/></button></header>{children}</div>
  </dialog>
}

export function MutationForm({mutation,close,done}:{mutation:Mutation;close:()=>void;done:(response:unknown)=>void}){
  const [error,setError]=useState<unknown>()
  const [busy,setBusy]=useState(false)
  const [confirm,setConfirm]=useState(false)
  const pending=useRef<{body:object;idempotency:string}>()
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    setError(undefined)
    const form=new FormData(e.currentTarget)
    setBusy(true)
    try {
      if(confirm){
        await api('/auth/step-up',{method:'POST',body:{code:String(form.get('code'))}})
      } else {
        const body={...mutation.fieldsToBody?.(form),reason:String(form.get('reason'))}
        if(JSON.stringify(pending.current?.body)!==JSON.stringify(body)){
          pending.current={idempotency:crypto.randomUUID(),body}
        }
      }
      const result=await api(mutation.path,{method:mutation.method??'POST',version:mutation.version,...pending.current})
      done(result)
    } catch(issue) {
      if(issue instanceof ApiError&&issue.code==='STEP_UP_REQUIRED')setConfirm(true)
      else setError(issue)
    } finally {setBusy(false)}
  }
  return <Dialog title={confirm?'Confirmação de segurança':mutation.title} close={close}><p className="muted">{confirm?'Abra seu autenticador. Use um código diferente do utilizado no login ou na última confirmação.':mutation.impact}</p>
    <form className="admin-form" onSubmit={submit}>
      {confirm ? <label>Código MFA<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus/></label> : <>
        {mutation.fields?.map(f=><label className={f.type==='checkbox'?'admin-check':''} key={f.name}>{f.type==='checkbox'?<><input name={f.name} type="checkbox" defaultChecked={Boolean(f.value)}/>{f.label}</>:<>{f.label}
          {f.type==='select'?<select name={f.name} defaultValue={String(f.value??'')} required={f.required!==false}>{f.options?.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>:
          f.type==='textarea'?<textarea name={f.name} defaultValue={String(f.value??'')} maxLength={300} required={f.required!==false}/>:
          <input name={f.name} type={f.type??'text'} defaultValue={f.value===null||f.value===undefined?'':String(f.value)} min={f.min} max={f.max} required={f.required!==false} maxLength={200}/>}</>}</label>)}
        <label>Motivo da alteração<textarea name="reason" rows={3} minLength={8} maxLength={240} required placeholder="Por que esta alteração é necessária?"/></label>
      </>}
      {error!==undefined&&<ErrorBox error={error}/>}
      <div className="dialog-actions"><button type="button" className="admin-button" onClick={close}>Cancelar</button><button className="admin-button primary" disabled={busy}><Check size={17}/>{busy?'Confirmando…':'Confirmar'}</button></div>
    </form></Dialog>
}
