import { useEffect, useMemo, useRef, useState } from 'react'
import { Crosshair, MapPin } from 'lucide-react'
import { LngLatBounds, Map as MapLibreMap, NavigationControl, setWorkerUrl, type FilterSpecification, type GeoJSONSource, type RasterSourceSpecification, type StyleSpecification } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import type { FeatureCollection, LineString, Point } from 'geojson'
import 'maplibre-gl/dist/maplibre-gl.css'
import './skeleton.css'
import { TrackPreview, type MapProps } from './map-preview'

setWorkerUrl(workerUrl)

type Coordinates = MapProps['sections']
type Track = FeatureCollection<LineString | Point>
// MapLibre uses 512px zoom levels. Standard OSM tiles are 256px.
const basemapConfig = {
  raster: {type:'raster', tiles:['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize:256, maxzoom:19} as RasterSourceSpecification,
  zoom:16, limit:18,
}

const toLngLat = ([lat, lng]: [number, number]): [number, number] => [lng, lat]

function trackGeoJson(sections: Coordinates): Track {
  const features: Track['features'] = []
  for (const section of sections) {
    if (section.length > 1) features.push({type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: section.map(toLngLat)}})
  }
  const start = sections[0]?.[0]
  const end = sections.at(-1)?.at(-1)
  if (end) {
    if (start && (start[0] !== end[0] || start[1] !== end[1])) {
      features.push({type: 'Feature', properties: {marker: 'start'}, geometry: {type: 'Point', coordinates: toLngLat(start)}})
    }
    features.push({type: 'Feature', properties: {marker: 'end'}, geometry: {type: 'Point', coordinates: toLngLat(end)}})
  }
  return {type: 'FeatureCollection', features}
}

function mapStyle(raster: RasterSourceSpecification, data: Track): StyleSpecification {
  const lineFilter: FilterSpecification = ['==', ['geometry-type'], 'LineString']
  return {
    version: 8,
    sources: {basemap: raster, track: {type: 'geojson', data}},
    layers: [
      {id: 'imagery', type: 'raster', source: 'basemap', paint: {'raster-fade-duration': 0}},
      {id: 'track-outline', type: 'line', source: 'track', filter: lineFilter, layout: {'line-cap': 'round', 'line-join': 'round'},
        paint: {'line-color': '#0A0A0A', 'line-width': 8, 'line-opacity': 0.95}},
      {id: 'track-line', type: 'line', source: 'track', filter: lineFilter, layout: {'line-cap': 'round', 'line-join': 'round'},
        paint: {'line-color': '#C6F432', 'line-width': 4}},
      {id: 'track-pins', type: 'circle', source: 'track', filter: ['==', ['geometry-type'], 'Point'], paint: {
        'circle-color': ['match', ['get', 'marker'], 'start', '#FFFFFF', '#C6F432'],
        'circle-radius': ['match', ['get', 'marker'], 'start', 5, 8],
        'circle-stroke-color': '#0A0A0A', 'circle-stroke-width': 2,
      }},
    ],
  }
}

export function SatelliteMap({sections, live}: MapProps) {
  const surface = useRef<HTMLDivElement>(null)
  const map = useRef<MapLibreMap | null>(null)
  const lastPosition = useRef<[number, number] | null>(null)
  const following = useRef(Boolean(live))
  const [tileStatus, setTileStatus] = useState<'loading' | 'visible' | 'unavailable'>('loading')
  const [rendererFailed, setRendererFailed] = useState(false)
  const data = useMemo(() => trackGeoJson(sections), [sections])
  const latestData = useRef(data)
  const latest = sections.at(-1)?.at(-1)
  const hasPosition = Boolean(latest)
  const liveTracking = Boolean(live)
  useEffect(() => {
    latestData.current = data
    map.current?.getSource<GeoJSONSource>('track')?.setData(data)
  }, [data])

  useEffect(() => {
    if (!hasPosition || rendererFailed || !surface.current) return
    let view: MapLibreMap
    try {
      view = new MapLibreMap({
        container: surface.current, attributionControl: false,
        scrollZoom: false, dragRotate: false, pitchWithRotate: false, maxPitch: 0,
        locale: {'NavigationControl.ZoomIn': 'Aproximar mapa', 'NavigationControl.ZoomOut': 'Afastar mapa'},
        transformRequest: (url) => ({
          url, referrerPolicy: 'strict-origin-when-cross-origin',
        }),
      })
    } catch {
      setRendererFailed(true)
      return
    }
    map.current = view
    view.touchZoomRotate.disableRotation()
    view.addControl(new NavigationControl({showCompass: false}), 'bottom-right')
    view.on('dragstart', () => { following.current = false })
    view.on('webglcontextlost', () => setRendererFailed(true))
    const resize = new ResizeObserver(() => view.resize())
    resize.observe(surface.current)
    return () => {
      resize.disconnect()
      view.remove()
      map.current = null
      lastPosition.current = null
    }
  }, [hasPosition, rendererFailed])

  useEffect(() => {
    const view = map.current
    if (!view || rendererFailed) return
    setTileStatus('loading')
    let loaded = false
    const sourceData = view.on('sourcedata', event => {
      if (event.sourceId !== 'basemap' || !event.tile || event.tile.state !== 'loaded') return
      loaded = true
      setTileStatus('visible')
    })
    const idle = view.on('idle', () => {
      if (!loaded && view.getSource('basemap') && view.isSourceLoaded('basemap')) setTileStatus('unavailable')
    })
    const timeout = setTimeout(() => {if (!loaded) setTileStatus('unavailable')}, 12000)
    const syncTrack = view.on('style.load', () => view.getSource<GeoJSONSource>('track')?.setData(latestData.current))
    const errors = view.on('error', event => {
      if ('sourceId' in event && event.sourceId === 'basemap') setTileStatus('unavailable')
    })
    view.setMaxZoom(basemapConfig.limit)
    view.setStyle(mapStyle(basemapConfig.raster, latestData.current), {diff: false})
    return () => {
      sourceData.unsubscribe()
      idle.unsubscribe()
      syncTrack.unsubscribe()
      clearTimeout(timeout)
      errors.unsubscribe()
    }
  }, [hasPosition, rendererFailed])

  useEffect(() => {
    const view = map.current
    if (!view || !latest) return
    const position = toLngLat(latest)
    const previous = lastPosition.current
    if (!previous) {
      const bounds = new LngLatBounds()
      for (const section of sections) for (const point of section) bounds.extend(toLngLat(point))
      if (liveTracking || (bounds.getSouth() === bounds.getNorth() && bounds.getWest() === bounds.getEast())) view.jumpTo({center: position, zoom: basemapConfig.zoom})
      else view.fitBounds(bounds, {padding: 26, maxZoom: basemapConfig.zoom, animate: false})
    } else if (liveTracking && following.current && (position[0] !== previous[0] || position[1] !== previous[1])) {
      view.jumpTo({center: position})
    }
    lastPosition.current = position
  }, [latest, sections, basemapConfig.zoom, liveTracking])

  function recenter() {
    if (latest) map.current?.jumpTo({center: toLngLat(latest)})
    following.current = true
  }

  const loadingTiles = hasPosition && !rendererFailed && tileStatus === 'loading'
  const mapStatus = hasPosition && (rendererFailed ? 'O mapa interativo está indisponível. O trajeto continua visível.'
    : tileStatus === 'loading' ? 'Carregando mapa…'
    : tileStatus === 'unavailable' ? 'O mapa está indisponível. O trajeto continua visível.'
    : undefined)
  const status = live?.status || mapStatus
  return <section className={`satellite-map${live ? ' satellite-map-live' : ''}`} aria-label="Trajeto do treino">
    <div className="satellite-heading">
      {live?.header ?? <h3>Trajeto salvo</h3>}
      {live && <button type="button" className="icon-button" onClick={recenter} disabled={!hasPosition || rendererFailed} aria-label="Centralizar na posição e acompanhar" title="Centralizar no GPS"><Crosshair size={20}/></button>}
    </div>
    {rendererFailed ? <div className="satellite-surface" key="preview"><TrackPreview sections={sections}/></div>
      : <div className={`satellite-surface${loadingTiles ? ' skeleton-map' : ''}`} key="map" ref={surface} role="group"
        aria-busy={loadingTiles || undefined} aria-label="Mapa de ruas do trajeto"/>}
    {status && <p className="satellite-status" role="status">{live && <MapPin size={15} aria-hidden="true"/>}{status}</p>}
    {hasPosition && !rendererFailed && <p className="satellite-credit"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></p>}
  </section>
}

