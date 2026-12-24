import {existsSync,statSync} from 'node:fs'
import {expect,it} from 'vitest'
import {foods,recipes} from '../backend/premium-catalog.mjs'

it('preserva oito IDs e entrega 30 receitas novas, com instruções, ingredientes e fotos próprias',()=>{
  const ids=new Set(recipes.map(r=>r.id))
  expect(ids.size).toBe(38)
  expect(new Set(recipes.map(r=>r.title)).size).toBe(38)
  expect(new Set(recipes.map(r=>r.image)).size).toBe(38)
  for(let i=1;i<=8;i++)expect(ids.has('r'+i)).toBe(true)
  expect(recipes.filter(r=>r.category==='Sucos')).toHaveLength(10)
  expect(recipes.filter(r=>r.category==='Vitaminas')).toHaveLength(10)
  for(const r of recipes){
    expect(r.category).not.toBe('Emagrecimento')
    expect(r.portions).toBeGreaterThan(0)
    expect(r.duration).toMatch(/^[1-9]\d* min$/)
    expect(r.items.length).toBeGreaterThan(1)
    expect(r.steps.length).toBeGreaterThan(1)
    for(const [id,grams] of r.items){
      expect(foods).toHaveProperty(id)
      expect(grams).toBeGreaterThan(0)
    }
    for(const image of [r.image,r.thumbnail]){
      expect(existsSync('public/'+image),image).toBe(true)
      expect(statSync('public/'+image).size).toBeLessThan(200000)
    }
  }
})
