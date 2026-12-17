import { Link } from 'react-router-dom'
import signature from './assets/brand-horizontal.svg?inline'

export function BrandMark({compact = false}: {compact?: boolean}) {
  return <span className={compact ? 'brand-mark brand-mark-compact' : 'brand-mark'} aria-hidden="true">
    <img src={signature} alt="" width={144} height={28}/>
  </span>
}

export function Brand({compact = false}: {compact?: boolean}) {
  return <Link className="brand" to="/" aria-label="SportLife, início"><BrandMark compact={compact}/></Link>
}
