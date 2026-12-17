import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Pool } from 'pg'
import { createApp } from '../backend/server.mjs'
import { localDay } from '../src/domain.mjs'
import { healthConsentVersion } from '../src/wellness.mjs'
import { seedAthlete } from './athlete-fixture.mjs'

const url=process.env.SPORTLIFE_TEST_DATABASE_URL
test('Saúde autenticada: consentimento, gravação por seção, isolamento e exclusão', {skip:!url}, async t=>{
  process.env.COOKIE_SECURE='false'
  process.env.ALLOW_DEMO_HEALTH='true'
  const pool=new Pool({connectionString:url})
  const server=createApp(pool).listen(0,'127.0.0.1')
  await once(server,'listening')
  const base=`http://127.0.0.1:${server.address().port}/api/`
  const emails=[]
  t.after(async()=>{
    await pool.query('DELETE FROM sportlife.accounts WHERE email=ANY($1::text[])',[emails])
    await new Promise(resolve=>server.close(resolve))
    await pool.end()
  })
  async function call(path,method='GET',cookie,body){
    const response=await fetch(base+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{})},
      body:body===undefined?undefined:JSON.stringify(body)})
    return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0],cache:response.headers.get('cache-control')}
  }
  async function create(){
    const email=`health-${randomUUID()}@example.com`
    emails.push(email)
    const password='SportLifeHealthSynthetic-2026'
    await seedAthlete(pool,email,password)
    const {status,cookie}=await call('auth/login','POST',undefined,{email,password})
    assert.equal(status,200)
    return cookie
  }
  const a=await create(),b=await create()
  const today=localDay(new Date(),'America/Sao_Paulo')
  const change=`wellness/records/${today}`
  const consent=(action,version=healthConsentVersion)=>call('consents','POST',a,{purpose:'health_processing',action,version})
  const sleep={bed:'23:00',wake:'07:00',rested:4,tags:['Dormi tarde']}
  const pain={intensity:0,region:null,side:null,flags:['exertion'],note:'Dado sintético de teste'}
  assert.equal((await call(change,'PATCH',a,{sleep})).status,403)
  await consent('accepted','dev-v1')
  assert.equal((await call(change,'PATCH',a,{sleep})).status,403)
  assert.equal((await consent('accepted')).status,200)
  assert.equal((await call(change,'PATCH',a,{sleep})).status,200)
  assert.equal((await call(change,'PATCH',a,{mood:{rating:1,tags:['Estresse']}})).status,200)
  assert.equal((await call(change,'PATCH',a,{pain})).status,200)
  assert.equal((await call(change,'PATCH',a,{pain:{...pain,intensity:4}})).status,400)
  assert.equal((await call('wellness/preferences','PATCH',a,{sleepGoal:450,waterGoal:1600,bodyModel:'feminino'})).status,200)
  assert.equal((await call('wellness/water','POST',a,{day:today,id:randomUUID(),ml:250})).status,201)
  assert.equal((await call(`wellness/overview?month=${today.slice(0,7)}`,'GET',a)).status,403)
  const view=await call('wellness/overview','GET',a)
  assert.equal(view.status,200,JSON.stringify(view.data))
  assert.equal(view.cache,'no-store')
  assert.equal(view.data.records[0].sleep.minutes,480)
  assert.equal(view.data.records[0].mood.rating,1)
  assert.deepEqual(view.data.records[0].pain.flags,['exertion'])
  assert.deepEqual(view.data.prefs,{sleepGoal:450,waterGoal:1600,bodyModel:'feminino'})
  assert.deepEqual(view.data.water,[{day:today,ml:250}])
  assert.deepEqual((await call('wellness/overview','GET',b)).data.records,[])
  assert.deepEqual((await call('wellness/export','GET',b)).data.records,[])
  assert.equal((await call('wellness/records','DELETE',b)).status,200)
  assert.equal((await call('wellness/export','GET',a)).data.records.length,1)
  assert.equal((await call('wellness/records','DELETE',a)).status,200)
  assert.equal((await call('wellness/export','GET',a)).data.records.length,0)
  await call(change,'PATCH',a,{sleep,pain})
  assert.equal((await consent('revoked')).status,200)
  assert.equal((await call(change,'PATCH',a,{sleep})).status,403)
  assert.equal((await call('wellness/export','GET',a)).data.records.length,0)
  const final=await call('wellness/overview','GET',a)
  assert.equal(final.data.consent.granted,false)
  assert.deepEqual(final.data.water,[{day:today,ml:250}])
})
