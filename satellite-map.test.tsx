// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import type { GeoJSONSourceSpecification, MapOptions, RasterSourceSpecification, StyleSpecification } from 'maplibre-gl'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

type MapEvent = {sourceId?: string; tile?: {state: string}}
type Listener = (event: MapEvent) => void
type Sections = [number, number][][]

class MapMock {
  options: MapOptions
  style?: StyleSpecification
  zoom = 0
  limit = 22
  track = {setData: vi.fn()}
  listeners = new Map<string, Set<Listener>>()
  touchZoomRotate = {disableRotation: vi.fn()}
  fitBounds = vi.fn()
  remove = vi.fn()
  resize = vi.fn()
  addControl = vi.fn()

  constructor(options: MapOptions) {
    if (mocks.noWebGL) throw new Error('WebGL unavailable')
    this.options = options
    mocks.views.push(this)
  }

  getSource(source: string) {
    if (!this.style?.sources[source]) return undefined
    return source === 'track' ? this.track : this.style.sources[source]
  }

  on(event: string, listener: Listener) {
    const subscribers = this.listeners.get(event) ?? new Set()
    subscribers.add(listener)
    this.listeners.set(event, subscribers)
    return {unsubscribe: () => subscribers.delete(listener)}
  }

  emit(event: string, payload: MapEvent = {}) {
    for (const listener of this.listeners.get(event) ?? []) listener(payload)
  }

  isSourceLoaded() {return true}
  getZoom() {return this.zoom}
  getMaxZoom() {return this.limit}
  setMaxZoom(value: number) {this.limit = value; this.zoom = Math.min(this.zoom, value)}
  setStyle(style: StyleSpecification) {this.style = style; this.emit('style.load')}
  jumpTo = vi.fn(({zoom}: {zoom?: number}) => {if (zoom !== undefined) this.zoom = zoom})
}

const mocks = vi.hoisted(() => ({views: [] as MapMock[], noWebGL: false}))
vi.mock('maplibre-gl', async importOriginal => {
  const module = await importOriginal<typeof import('maplibre-gl')>()
  return {...module, Map: MapMock}
})
const {SatelliteMap} = await import('../src/satellite-map')

let container: HTMLDivElement
let root: Root
const saoPaulo: [number, number] = [-23.5859, -46.6576]
const recife: [number, number] = [-8.0476, -34.8770]

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubEnv('VITE_MAPBOX_PUBLIC_TOKEN', '')
  mocks.views.length = 0
  mocks.noWebGL = false
  container = document.body.appendChild(document.createElement('div'))
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

function renderMap(sections: Sections, live = true) {
  act(() => root.render(<SatelliteMap sections={sections} live={live ? {header: <h1>Corrida</h1>} : undefined}/>))
}

function map() {return mocks.views[0]}
function raster() {return map().style!.sources.basemap as RasterSourceSpecification}
function tileTemplate() {return raster().tiles![0]}
function switchLayer() {
  act(() => container.querySelector<HTMLButtonElement>('.satellite-toggle')!.click())
}

it('espera a localização e usa o Sentinel-2 em São Paulo', () => {
  renderMap([])
  expect(mocks.views).toHaveLength(0)
  renderMap([[saoPaulo]])
  expect(container.querySelector('.satellite-surface')?.getAttribute('aria-busy')).toBe('true')
  expect(container.querySelector('.satellite-surface.skeleton-map')).not.toBeNull()
  expect(tileTemplate()).toContain('s2cloudless_3857')
  expect(container.textContent).toContain('EOxCloudless')
  act(() => map().emit('sourcedata', {sourceId: 'basemap', tile: {state: 'loaded'}}))
  expect(container.querySelector('.satellite-surface')?.hasAttribute('aria-busy')).toBe(false)
  expect(container.querySelector('.satellite-surface.skeleton-map')).toBeNull()
  switchLayer()
  expect(container.querySelector('.satellite-surface.skeleton-map')).not.toBeNull()
  expect(tileTemplate()).toBe('https://tile.openstreetmap.org/{z}/{x}/{y}.png')
  switchLayer()
  expect(tileTemplate()).toContain('s2cloudless_3857')
  expect(mocks.views).toHaveLength(1)
})

it('mantém a imagem no zoom nativo', () => {
  renderMap([[recife]])
  expect(tileTemplate()).toContain('tiles.maps.eox.at')
  expect(raster().maxzoom).toBe(14)
  expect(map().getZoom()).toBe(13)
  expect(map().getMaxZoom()).toBe(13)
  switchLayer()
  expect(map().getZoom()).toBe(16)
})

it.each([
  ['Norte', -3.1190, -60.0217],
  ['Nordeste', ...recife],
  ['Centro-Oeste', -15.7942, -47.8822],
  ['Sudeste', ...saoPaulo],
  ['Sul', -30.0346, -51.2177],
] as const)('usa a fonte de satélite original na região %s', (_region, lat, lon) => {
  renderMap([[[lat, lon]]])
  expect(tileTemplate()).toBe('https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg')
  expect(raster()).toMatchObject({tileSize: 256, maxzoom: 14})
  expect(map().jumpTo).toHaveBeenCalledWith({center: [lon, lat], zoom: 13})
  expect(container.textContent).toContain('EOxCloudless')
})

it('atualiza o traçado em coordenadas GeoJSON, acompanha o GPS e permite recentralizar', () => {
  const start: [number, number] = [-8.058, -34.877]
  renderMap([[start]])
  renderMap([[start, recife]])
  expect(map().track.setData).toHaveBeenLastCalledWith(expect.objectContaining({
    features: expect.arrayContaining([expect.objectContaining({
      geometry: {type: 'LineString', coordinates: [[-34.877, -8.058], [-34.877, -8.0476]]},
    })]),
  }))
  expect(map().jumpTo).toHaveBeenLastCalledWith({center: [-34.877, -8.0476]})
  act(() => map().emit('dragstart'))
  const next: [number, number] = [-8.037, -34.867]
  renderMap([[start, recife], [next]])
  expect(map().jumpTo).not.toHaveBeenLastCalledWith({center: [-34.867, -8.037]})
  act(() => container.querySelector<HTMLButtonElement>('.satellite-heading .icon-button')!.click())
  expect(map().jumpTo).toHaveBeenLastCalledWith({center: [-34.867, -8.037]})
})

it('enquadra o percurso salvo e separa os trechos desconectados', () => {
  const segments: Sections = [[[0, 0], [0, 1]], [[1, 3], [2, 4]]]
  renderMap(segments, false)
  expect(map().fitBounds).toHaveBeenCalledWith(expect.anything(), {padding: 26, maxZoom: 13, animate: false})
  const source = map().style!.sources.track as GeoJSONSourceSpecification
  expect(source.data).toMatchObject({features: [
    {geometry: {type: 'LineString', coordinates: [[0, 0], [1, 0]]}},
    {geometry: {type: 'LineString', coordinates: [[3, 1], [4, 2]]}},
    {properties: {marker: 'start'}}, {properties: {marker: 'end'}},
  ]})
})

it('mostra ruas se o Sentinel-2 falhar e mantém o traçado ao tentar novamente', () => {
  renderMap([[recife]])
  const before = map().style!.sources.track
  act(() => map().emit('idle'))
  expect(tileTemplate()).toContain('tile.openstreetmap.org')
  expect(map().style!.sources.track).toEqual(before)
  act(() => map().emit('sourcedata', {sourceId: 'basemap', tile: {state: 'loaded'}}))
  expect(container.textContent).toContain('Imagem indisponível. Exibindo o mapa de ruas.')
  switchLayer()
  expect(tileTemplate()).toContain('tiles.maps.eox.at')
  expect(map().style!.sources.track).toEqual(before)
  expect(mocks.views).toHaveLength(1)
})

it('mantém o traçado acessível quando não há WebGL', () => {
  mocks.noWebGL = true
  renderMap([[recife, [-8.042, -34.874]]])
  expect(container.querySelector('svg[aria-label="Trajeto capturado pelo GPS"] polyline')).not.toBeNull()
  expect(container.textContent).toContain('O trajeto continua visível')
  expect(container.querySelector('.satellite-toggle')).toBeNull()
})
