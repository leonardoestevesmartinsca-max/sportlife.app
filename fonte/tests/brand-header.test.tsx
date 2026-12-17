// @vitest-environment happy-dom
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { BrandMark } from '../src/brand'
import horizontal from '../src/assets/brand-horizontal.svg?inline'

it('usa a assinatura horizontal também no cabeçalho móvel compacto', ()=>{
  const host=document.createElement('div')
  host.innerHTML=renderToStaticMarkup(<BrandMark compact/>)
  const mark=host.querySelector('.brand-mark-compact')
  expect(mark?.querySelector('img')?.getAttribute('src')).toBe(horizontal)
  expect(host.querySelector('source')).toBeNull()
})
