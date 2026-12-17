import type { ReactNode } from 'react'
import type { routeCoordinates } from './domain.mjs'

export type MapProps = {
  sections: ReturnType<typeof routeCoordinates>
  live?: {header: ReactNode; status?: string}
}

export function TrackPreview({sections}: {sections: MapProps['sections']}) {
  const points = sections.flat()
  const bounds = points.reduce(({west, east, south, north}, [lat, lng]) => ({
    west: Math.min(west, lng), east: Math.max(east, lng), south: Math.min(south, lat), north: Math.max(north, lat),
  }), {west: Infinity, east: -Infinity, south: Infinity, north: -Infinity})
  const end = points.at(-1)
  if (!end) return null
  const midLat = (bounds.north + bounds.south) / 2
  const midLng = (bounds.west + bounds.east) / 2
  const cosine = Math.cos(midLat * Math.PI / 180)
  const spread = Math.max((bounds.east - bounds.west) * cosine, bounds.north - bounds.south, 0.000001)
  const project = ([lat, lng]: [number, number]) => [180 + 300 * (lng - midLng) * cosine / spread, 180 - 300 * (lat - midLat) / spread]
  const [x, y] = project(end)
  return <svg className="satellite-track-preview" viewBox="0 0 360 360" role="img" aria-label="Trajeto capturado pelo GPS">
    {sections.map((section, index) => <polyline key={index} fill="none" stroke="hsl(var(--primary))" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" points={section.map(point => project(point).join(',')).join(' ')}/>)}
    <circle cx={x} cy={y} r="6" fill="hsl(var(--primary))" stroke="hsl(var(--white))" strokeWidth="2"/>
  </svg>
}

