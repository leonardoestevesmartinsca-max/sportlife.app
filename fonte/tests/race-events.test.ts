import {expect,it} from 'vitest'
import {nearbyRaces,type Race} from '../src/race-model'
it('limita o carrossel a 100 km em linha reta e prioriza a data',()=>{
  const race:Race={id:'home',title:'Prova',day:'2027-01-02',time:'07:00',city:'Cidade',venue:'Parque',description:'Largada',sports:['Corrida'],lat:0,lon:0,athletes:0,photoCredit:'Autor',registrationUrl:''}
  const result=nearbyRaces([race,{...race,id:'inside',lat:.89,day:'2027-01-01'},{...race,id:'outside',lat:.91}],{lat:0,lon:0})
  expect(result.map(row=>row.race.id)).toEqual(['inside','home'])
})
