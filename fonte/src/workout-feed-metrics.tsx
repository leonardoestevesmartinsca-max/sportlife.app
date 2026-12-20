import {pace,sportTracksDistance} from './domain.mjs'
import {formatClock,km} from './model'

export function WorkoutFeedMetrics({workout,route}:{workout:{sport:string,distance:number,seconds:number},route:boolean}) {
  const showDistance=route||sportTracksDistance(workout.sport)
  return <span className="workout-feed-metrics">
    <span><small>Distância</small><strong>{showDistance&&workout.distance>0?km(workout.distance)+' km':'—'}</strong></span>
    <span><small>Pace médio</small><strong>{showDistance&&workout.distance>0&&workout.seconds>0?pace(workout.seconds,workout.distance)+' min/km':'—'}</strong></span>
    <span><small>Tempo total</small><strong>{workout.seconds>0?formatClock(workout.seconds):'—'}</strong></span>
  </span>
}
