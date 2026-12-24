import {distanceBetween} from './domain.mjs'
export type Coordinates={lat:number;lon:number}
export type Race=Coordinates & {id:string;title:string;day:string;time:string;city:string;venue:string;description:string;sports:string[];athletes:number;photoCredit:string;registrationUrl:string}
export type CommunityChallenge={id:string;title:string;description:string;sport:string;start:string;end:string;target:number}
export function nearbyRaces(races:Race[],position:Coordinates){
  return races.map(race=>({race,km:distanceBetween(position,race)/1000}))
    .filter(row=>row.km<=100).sort((a,b)=>a.race.day.localeCompare(b.race.day)||a.race.time.localeCompare(b.race.time)||a.km-b.km)
}
