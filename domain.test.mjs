import { describe, expect, it } from 'vitest'
import { activeCalories, bestContinuous, distanceBetween, localDay, measure, offsetDay, pace, routeCoordinates, streakFor, totalNutrients, yearsOld } from '../src/domain.mjs'

const point = (seconds, lon, segment = 0, accuracy = 4) => ({lat:0,lon,ts:seconds*1000,active:seconds,alt:null,accuracy,segment})

describe('motor esportivo', () => {
  it('calcula ritmo e representa distância zero', () => {
    expect(pace(1500, 5000)).toBe('5:00')
    expect(5000 / 1500 * 3.6).toBe(12)
    expect(pace(90, 0)).toBe('—')
    expect(distanceBetween(point(0,0),point(1,.01))).toBeCloseTo(1111.95)
  })
  it('rejeita saltos e não liga pausas ou perdas de sinal', () => {
    const result = measure('Corrida', [
      point(0,0),point(10,.0004),point(20,.005,1),point(30,.0054,1),
      point(100,.0058,1),point(110,.0062,1),point(111,.04,1),point(120,.041,1,60),
    ])
    expect(result.distance).toBeCloseTo(133.434, 2)
    expect(result.suspicious).toBe(1)
    expect(result.rejected).toBe(2)
    expect(result.sections).toHaveLength(3)
    expect(routeCoordinates(result.sections)).toEqual([
      [[0, 0], [0, .0004]], [[0, .005], [0, .0054]], [[0, .0058], [0, .0062]],
    ])
  })
  it('mantém o trajeto no mesmo lado do mapa ao cruzar o antimeridiano', () => {
    const {sections} = measure('Corrida', [point(0, 179.9998), point(10, -179.9998)])
    expect(routeCoordinates(sections)).toEqual([[[0, 179.9998], [0, 180.0002]]])
  })
  it('estima calorias ativas pelo peso, sem somar pausas, lacunas ou tempo parado', () => {
    const sections = [
      [{distance:0,time:0},{distance:150,time:60},{distance:150,time:90}],
      [{distance:0,time:300},{distance:150,time:360}],
      [{distance:0,time:500}],
    ]
    expect(activeCalories('Corrida', sections, 70)).toBe(18)
    expect(activeCalories('Corrida', sections, 140)).toBe(37)
    expect(activeCalories('Caminhada', [], 70)).toBe(0)
  })
  it('interpola recordes somente dentro de seções contínuas', () => {
    const a=[{distance:0,time:0},{distance:700,time:210},{distance:1400,time:420}]
    const b=[{distance:0,time:430},{distance:900,time:520}]
    expect(bestContinuous([a,b],1000)).toBe(300)
    expect(bestContinuous([a,b],2000)).toBeNull()
  })
  it('conta dias no fuso, incluindo sessões manuais sem duplicar dias', () => {
    const examples=[
      {date:'2026-11-25T00:10:00Z',quality:'verified'}, {date:'2026-11-24T23:40:00Z',quality:'verified'},
      {date:'2026-11-23T23:00:00Z',quality:'verified'}, {date:'2026-11-22T12:00:00Z',quality:'manual'},
    ]
    expect(streakFor(examples,'America/Sao_Paulo','2026-11-24')).toBe(3)
  })
})
describe('calendário e nutrição', () => {
  it('respeita o dia local e anos completos', () => {
    expect(localDay('2026-11-24T01:00:00Z','America/Sao_Paulo')).toBe('2026-11-23')
    expect(offsetDay('2026-12-31',1)).toBe('2027-01-01')
    expect(yearsOld('2000-11-24','2026-11-23')).toBe(25)
    expect(yearsOld('2000-11-24','2026-11-24')).toBe(26)
  })
  it('escala nutrientes por peso e preserva dados ausentes', () => {
    expect(totalNutrients([{grams:150,food:{kcal:100,protein:20,carbs:0,fat:null}}]))
      .toEqual({kcal:150,protein:30,carbs:0,fat:null})
  })
})
