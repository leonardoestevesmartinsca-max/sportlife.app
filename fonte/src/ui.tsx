import { useId, type FormEvent, type ReactNode } from 'react'
import { Bookmark, ChevronDown, X, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Saved } from './model'
import { useSport } from './store'
import { profileWeightLimits } from './domain.mjs'
import { useSurfaceDialog } from './mobile'

export { SportIcon } from './sport-icons'

export function Heading({title, subtitle, action}: {title: string; subtitle?: string; action?: ReactNode}) {
  return <div className="page-heading"><div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{action && <div className="page-heading-action">{action}</div>}</div>
}

export function Empty({icon: Icon, title, detail, action}: {icon: LucideIcon; title: string; detail?: string; action?: ReactNode}) {
  return <div className="empty"><span className="icon-tile rose"><Icon size={24}/></span><h3>{title}</h3>{detail && <p>{detail}</p>}{action}</div>
}

export function Select({children, ...props}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <span className="select-wrap"><select {...props}>{children}</select><ChevronDown size={15} aria-hidden="true"/></span>
}

export function ProfileWeightField({weightKg}: {weightKg: number | null}) {
  const noteId = useId()
  return <label>Peso (kg) <input name="weight_kg" type="number" step="any" inputMode="decimal" min={profileWeightLimits.min} max={profileWeightLimits.max} defaultValue={weightKg ?? ''} aria-describedby={noteId}/>
    <small id={noteId} className="muted">Opcional e privado. Usado para estimar calorias dos treinos.</small>
  </label>
}

export function Modal({title, close, children, className = ""}: {title: string; close: () => void; children: ReactNode; className?: string}) {
  const dialog = useSurfaceDialog()
  const titleId = useId()
  return <dialog ref={dialog} className={"modal surface-dialog " + className} aria-labelledby={titleId}
    onCancel={event => {event.preventDefault(); close()}} onClick={event => {if (event.target === event.currentTarget) close()}}>
    <div className="modal-inner">
      <header className="modal-heading"><h2 id={titleId}>{title}</h2><button className="icon-button" type="button" aria-label="Fechar janela" onClick={close}><X size={19} aria-hidden="true"/></button></header>
      {children}
    </div>
  </dialog>
}

export function SaveButton({item}: {item: Saved}) {
  const {state, toggleSaved} = useSport()
  const active = state.saved.some(saved => saved.id === item.id && saved.type === item.type)
  return <button className={'icon-button' + (active ? ' is-selected' : '')} type="button" aria-label="Salvar item" aria-pressed={active} title={active ? 'Remover dos salvos' : 'Salvar item'} onClick={() => toggleSaved(item)}><Bookmark size={18} fill={active ? 'currentColor' : 'none'} aria-hidden="true"/></button>
}

export function PillTabs<T extends string>({items, value, set, label, className = 'pills'}: {
  items: readonly T[]; value: T; set: (value: T) => void; label: string; className?: string
}) {
  return <div className={className} aria-label={label} role="group">
    {items.map(item => {
      const active = item === value
      return <button key={item} className={active ? 'active' : ''} type="button" aria-pressed={active} onClick={() => set(item)}>{item}</button>
    })}
  </div>
}

export function LinkButton({to, children}: {to: string; children: ReactNode}) {
  return <Link className="text-button" to={to}>{children}</Link>
}

export function dataOf(e: FormEvent<HTMLFormElement>) {
  e.preventDefault()
  return new FormData(e.currentTarget)
}
