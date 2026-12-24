import {existsSync,statSync} from 'node:fs'
import {expect,it} from 'vitest'
import {foods,recipes} from '../backend/premium-catalog.mjs'

it('preserva oito IDs e entrega 42 receitas novas, com instruções, ingredientes e fotos próprias',()=>{
  const ids=new Set(recipes.map(r=>r.id))
  expect(ids.size).toBe(50)
  expect(new Set(recipes.map(r=>r.title)).size).toBe(50)
  expect(new Set(recipes.map(r=>r.image)).size).toBe(50)
  for(let i=1;i<=8;i++)expect(ids.has('r'+i)).toBe(true)
  expect(recipes.filter(r=>r.category==='Sucos')).toHaveLength(12)
  expect(recipes.filter(r=>r.category==='Vitaminas')).toHaveLength(12)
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
