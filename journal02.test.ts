// @vitest-environment happy-dom
import {it,expect} from 'vitest'
import {persistJournal,readJournal,removeJournal} from '../src/workout-journal'
import {weeklyCount} from '../src/domain.mjs'
it('recupera lotes offline na ordem original e separa as contas',()=>{
 const points=Array.from({length:135},(_,i)=>({ts:i,lat:0,lon:0,accuracy:1,segment:0,active:i,alt:null}))
 persistJournal('user-A',{id:'one',points:points.slice(0,64)})
 persistJournal('user-A',{id:'one',points})
 persistJournal('user-A',{id:'one',points})
 expect(readJournal('user-A')?.points).toEqual(points)
 expect(readJournal('user-B')).toBeNull()
 removeJournal('user-A')
 expect(localStorage.getItem('user-A/one/0')).toBeNull()
})
it('conta sessões únicas desde segunda no fuso do atleta',()=>{
 const dates=['2026-12-14T01:00:00Z','2026-12-14T05:00:00Z','2026-12-14T05:00:00Z']
 expect(weeklyCount(dates.map((date,i)=>({date,id:i===0?'domingo':'segunda'})),'America/Sao_Paulo','2026-12-14')).toBe(1)
})
it('retoma o último lote confirmado quando acaba o espaço antes da confirmação',()=>{
 const key='partial', points=Array.from({length:65},(_,ts)=>({ts,accuracy:2,lat:0,lon:0,alt:null,active:ts,segment:0}))
 persistJournal(key,{id:'sess',points:points.slice(0,63)})
 // The previous manifest still points to 63 samples when the second chunk fails.
 localStorage.setItem(key+'/sess/0',JSON.stringify(points.slice(0,64)))
 expect(readJournal(key)?.points).toHaveLength(63)
 persistJournal(key,{id:'sess',points})
 expect(readJournal(key)?.points).toEqual(points)
 removeJournal(key)
})
