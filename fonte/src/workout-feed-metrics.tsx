import {pace,sportTracksDistance} from './domain.mjs'
import {formatClock,km} from './model'

export function WorkoutFeedMetrics({workout,route}:{workout:{sport:string,distance:number,seconds:number},route:boolean}) {
  const showDistance=route||sportTracksDistance(workout.sport)
  return <span className="workout-feed-metrics">
    {showDistance&&<span><small>Distância</small><strong>{km(workout.distance)} km</strong></span>}
    {route&&<span><small>Pace médio</small><strong>{workout.distance>0&&workout.seconds>0?pace(workout.seconds,workout.distance)+' min/km':'—'}</strong></span>}
    <span><small>Tempo total</small><strong>{formatClock(workout.seconds)}</strong></span>
  </span>
}
