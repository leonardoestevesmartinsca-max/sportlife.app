import { useEffect, useMemo, useRef, useState } from 'react'
import { Crosshair, Layers, MapPin } from 'lucide-react'
import { LngLatBounds, Map as MapLibreMap, NavigationControl, setWorkerUrl, type FilterSpecification, type GeoJSONSource, type RasterSourceSpecification, type StyleSpecification } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import type { FeatureCollection, LineString, Point } from 'geojson'
import 'maplibre-gl/dist/maplibre-gl.css'
import './skeleton.css'
import mapboxLogo from './assets/mapbox-logo.svg?inline'
import { TrackPreview, type MapProps } from './map-preview'

setWorkerUrl(workerUrl)

type Coordinates = MapProps['sections']
type Track = FeatureCollection<LineString | Point>
type AerialSource = 'mapbox' | 'sentinel'
type Basemap = AerialSource | 'streets'
type RasterMap = {raster: RasterSourceSpecification; zoom: number; limit: number}

const sentinelTiles = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'
const streetTiles = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'

function rasterMap(url: string, initial: number, maxzoom: number, tileSize = 256): RasterMap {
  // A 256 px tile needs one more source zoom level than a 512 px tile.
  const offset = tileSize === 256 ? 1 : 0
  return {raster: {type: 'raster', tiles: [url], tileSize, maxzoom}, zoom: initial - offset, limit: maxzoom - offset}
}

const basemaps = {
  sentinel: rasterMap(sentinelTiles, 14, 14),
  streets: rasterMap(streetTiles, 17, 19),
}

function mapboxBasemap(token: string, highDensity: boolean): RasterMap | undefined {
  if (!/^pk\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) return
  // Satellite v9 supports the Static Tiles API on demo accounts.
  const scale = highDensity ? '@2x' : ''
  const tiles = `https://api.mapbox.com/styles/v1/mapbox/satellite-v9/tiles/512/{z}/{x}/{y}${scale}.webp?access_token=${encodeURIComponent(token)}`
  return rasterMap(tiles, 16, 18, 512)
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
  const [showAerial, setShowAerial] = useState(true)
  const [failedAerial, setFailedAerial] = useState<AerialSource[]>([])
  const [tileStatus, setTileStatus] = useState<'loading' | 'visible' | 'unavailable'>('loading')
  const [rendererFailed, setRendererFailed] = useState(false)
  const data = useMemo(() => trackGeoJson(sections), [sections])
  const latestData = useRef(data)
  const latest = sections.at(-1)?.at(-1)
  const hasPosition = Boolean(latest)
  const liveTracking = Boolean(live)
  const mapboxToken = import.meta.env.VITE_MAPBOX_PUBLIC_TOKEN?.trim() ?? ''
  const mapbox = useMemo(() => location.protocol === 'file:' ? undefined
    : mapboxBasemap(mapboxToken, window.devicePixelRatio > 1), [mapboxToken])
  const aerial = mapbox && !failedAerial.includes('mapbox') ? 'mapbox'
    : !failedAerial.includes('sentinel') ? 'sentinel' : undefined
  const basemap: Basemap = showAerial && aerial ? aerial : 'streets'
  const fellBack = showAerial && basemap !== (mapbox ? 'mapbox' : 'sentinel')
  const basemapConfig = basemap === 'mapbox' ? mapbox! : basemaps[basemap]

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
          url, referrerPolicy: url.startsWith('https://tiles.maps.eox.at/')
            ? 'no-referrer' : 'strict-origin-when-cross-origin',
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
    const fallBack = () => {
      if (basemap === 'streets') return
      setFailedAerial(sources => sources.includes(basemap) ? sources : [...sources, basemap])
    }
    const idle = view.on('idle', () => {
      if (loaded || !view.getSource('basemap') || !view.isSourceLoaded('basemap')) return
      setTileStatus('unavailable')
      fallBack()
    })
    const syncTrack = view.on('style.load', () => view.getSource<GeoJSONSource>('track')?.setData(latestData.current))
    const errors = view.on('error', event => {
      if (basemap === 'streets' || !('sourceId' in event) || event.sourceId !== 'basemap') return
      const status = 'status' in event.error ? event.error.status : undefined
      if (status === 401 || status === 403 || status === 429) fallBack()
    })
    const oldZoom = view.getZoom()
    const oldLimit = view.getMaxZoom()
    view.setMaxZoom(basemapConfig.limit)
    if (lastPosition.current && liveTracking && oldZoom === oldLimit && oldZoom < basemapConfig.zoom) {
      view.jumpTo({zoom: basemapConfig.zoom})
    }
    view.setStyle(mapStyle(basemapConfig.raster, latestData.current), {diff: false})
    return () => {
      sourceData.unsubscribe()
      idle.unsubscribe()
      syncTrack.unsubscribe()
      errors.unsubscribe()
    }
  }, [basemap, basemapConfig, liveTracking, hasPosition, rendererFailed])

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

  function toggleMap() {
    if (basemap === 'streets') {
      setFailedAerial([])
      setShowAerial(true)
    } else setShowAerial(false)
  }

  const isAerial = basemap !== 'streets'
  const loadingTiles = hasPosition && !rendererFailed && tileStatus === 'loading'
  const mapStatus = hasPosition && (rendererFailed ? 'O mapa interativo está indisponível. O trajeto continua visível.'
    : tileStatus === 'loading' ? 'Carregando mapa…'
    : tileStatus === 'unavailable' ? 'O mapa está indisponível. O trajeto continua visível.'
    : fellBack ? basemap === 'sentinel' ? 'Mapbox indisponível. Exibindo imagens Sentinel-2.'
      : 'Imagem indisponível. Exibindo o mapa de ruas.' : undefined)
  const status = live?.status || mapStatus
  return <section className={`satellite-map${live ? ' satellite-map-live' : ''}`} aria-label="Trajeto do treino">
    <div className="satellite-heading">
      {live?.header ?? <h3>Trajeto salvo</h3>}
      {live && <button type="button" className="icon-button" onClick={recenter} disabled={!hasPosition || rendererFailed} aria-label="Centralizar na posição e acompanhar" title="Centralizar no GPS"><Crosshair size={20}/></button>}
      {hasPosition && !rendererFailed && <button type="button" className="button secondary satellite-toggle" onClick={toggleMap}><Layers size={16} aria-hidden="true"/>{isAerial ? 'Ver ruas' : 'Ver satélite'}</button>}
    </div>
    {rendererFailed ? <div className="satellite-surface" key="preview"><TrackPreview sections={sections}/></div>
      : <div className={`satellite-surface${loadingTiles ? ' skeleton-map' : ''}`} key="map" ref={surface} role="group"
        aria-busy={loadingTiles || undefined} aria-label={isAerial ? 'Mapa de satélite do trajeto' : 'Mapa de ruas do trajeto'}/>}
    {status && <p className="satellite-status" role="status">{live && <MapPin size={15} aria-hidden="true"/>}{status}</p>}
    {hasPosition && !rendererFailed && <p className="satellite-credit"><MapCredit basemap={basemap}/></p>}
  </section>
}

function MapCredit({basemap}: {basemap: Basemap}) {
  if (basemap === 'mapbox') {
    return <span className="mapbox-credit">
      <a href="https://www.mapbox.com/" target="_blank" rel="noreferrer"><img src={mapboxLogo} width={88} height={23} alt="Mapbox"/></a>
      <a href="https://www.mapbox.com/about/maps/" target="_blank" rel="noreferrer">© Mapbox</a>
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
      <a href="https://apps.mapbox.com/feedback/" target="_blank" rel="noreferrer">Melhorar este mapa</a>
    </span>
  }
  if (basemap === 'streets') {
    return <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
  }
  return <><a href="https://cloudless.eox.at/" target="_blank" rel="noreferrer">EOxCloudless by EOX IT Services GmbH</a> (Contains modified Copernicus Sentinel data 2016 &amp; 2017)</>
}
