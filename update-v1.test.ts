import {describe,it,expect} from 'vitest'
import {measure} from '../src/domain.mjs'
import {leaders,rank,type Published} from '../src/rankings'
const fix=(m:number,t:number,segment=0,accuracy=3)=>({ts:t*1000,lat:0,lon:m/6371000*180/Math.PI,accuracy,active:t,segment,alt:null})
describe('SL-01',()=>{
  it.each([0,100])('mede 400 + 600 sem incluir %i m de pausa',gap=>{
    const route=Array.from({length:11},(_,i)=>fix(i*100+(i>4?gap:0),i*25+(i>4&&gap?15:0),i>4&&gap?1:0))
    if(gap)route.splice(5,0,fix(500,115,1))
    const result=measure('Corrida',route)
    expect(result.distance).toBeCloseTo(1000,5)
    expect(result.splits.map((p:{metres:number})=>p.metres)).toEqual([1000])
  })
  it('preserva frações de metro no total e na parcial',()=>{
    const result=measure('Corrida',[fix(0,0),fix(10.35,5)])
    expect(result.distance).toBeCloseTo(10.35,6)
    expect(result.splits[0].metres).toBeCloseTo(10.35,6)
  })
  it('não une falhas, duplicatas ou pontos fora de ordem',()=>{
    const result=measure('Corrida',[fix(0,0),fix(20,5),fix(20,5),fix(15,4),fix(22,6,0,99),fix(80,15),fix(100,20),fix(240,75)])
    expect(result.distance).toBeCloseTo(40)
    expect(result.sections).toHaveLength(3)
    expect(result.rejected).toBe(3)
  })
})
it('SL-08 ordena clubes e preserva posições em empate',()=>{
  const scores=[8,21,13].map((score,i)=>({name:String(i),score}))
  expect(rank(scores).map(r=>r.score)).toEqual([21,13,8])
  scores[0].score++
  expect(rank(scores).map(r=>r.score)).toEqual([21,13,9])
  expect(rank([])).toEqual([])
})
it('SL-09 filtra por clube, data e adesão, sem repetir atividade',()=>{
  const rows:Published[]=[]
  for(const athlete of ['Bia','Ana','Caio','Outro']){
    for(let i=0;i<(athlete==='Caio'?2:4);i++)rows.push({athlete,completed:Date.parse('2026-12-01T04:00Z'),workoutId:String(i),sport:'Yoga',seconds:60,distance:0,caption:'',trace:'',published:50})
  }
  rows.push(rows[0],{...rows[0],workoutId:'antigo',completed:Date.parse('2026-12-01T01:00Z')},{...rows[0],workoutId:'saiu',published:2})
  const board=leaders(rows,new Map([['Bia',3],['Ana',3],['Caio',3]]),'2026-12','America/Sao_Paulo',id=>id)
  expect(board.map(r=>[r.name,r.score,r.rank])).toEqual([['Ana',4,1],['Bia',4,1],['Caio',2,3]])
  expect(leaders(rows,new Map(),'2026-12','UTC',id=>id)).toEqual([])
})
