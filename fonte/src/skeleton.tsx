import type { ReactNode } from 'react'
import './skeleton.css'

export function Skeleton({width = '100%', height = 14, className = ''}: {
  width?: number | string
  height?: number | string
  className?: string
}) {
  return <span className={`skeleton-shape ${className}`} style={{inlineSize: width, blockSize: height}} aria-hidden="true"/>
}

export function SkeletonLoad({label, children, className = ''}: {label: string; children: ReactNode; className?: string}) {
  return <div className="skeleton-load" role="status">
    <span className="skeleton-label">{label}</span>
    <div className={className} aria-hidden="true">{children}</div>
  </div>
}

export function SkeletonHeading() {
  return <div className="skeleton-heading">
    <Skeleton width="clamp(8rem, 45%, 16rem)" height={28}/>
    <Skeleton width="min(18rem, 75%)"/>
  </div>
}

export function SkeletonRows({count = 3}: {count?: number}) {
  return <div className="skeleton-rows">
    {Array.from({length: count}, (_, index) => <div className="skeleton-row" key={index}>
      <Skeleton width={36} height={36}/>
      <div className="skeleton-lines"><Skeleton width={index % 2 ? '58%' : '74%'}/><Skeleton width="40%" height={10}/></div>
      <Skeleton width={40} height={14}/>
    </div>)}
  </div>
}
