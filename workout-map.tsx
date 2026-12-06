import { Component, lazy, Suspense, type ReactNode } from 'react'
import { TrackPreview, type MapProps } from './map-preview'

const SatelliteMap = lazy(() => import('./satellite-map').then(module => ({default:module.SatelliteMap})))

function MapPlaceholder({sections, live, loading}:MapProps & {loading:boolean}) {
  return <section className={`satellite-map${live ? ' satellite-map-live' : ''}`} aria-label="Trajeto do treino">
    <div className="satellite-heading">{live?.header ?? <h3>Trajeto salvo</h3>}</div>
    <div className={`satellite-surface${loading ? ' skeleton-map' : ''}`} aria-busy={loading || undefined}>
      <TrackPreview sections={sections}/>
    </div>
    <p className="satellite-status" role="status">{live?.status || (loading ? 'Carregando mapa…' : 'Mapa interativo indisponível. O trajeto continua visível.')}</p>
  </section>
}

class MapBoundary extends Component<{map:MapProps;children:ReactNode}, {failed:boolean}> {
  state = {failed:false}
  static getDerivedStateFromError() {return {failed:true}}
  render() {
    return this.state.failed ? <MapPlaceholder {...this.props.map} loading={false}/> : this.props.children
  }
}

export function WorkoutMap(props:MapProps) {
  return <MapBoundary map={props}>
    <Suspense fallback={<MapPlaceholder {...props} loading/>}><SatelliteMap {...props}/></Suspense>
  </MapBoundary>
}
