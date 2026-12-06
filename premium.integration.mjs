import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { test } from 'node:test'
import { Pool } from 'pg'
import { createApp } from '../backend/server.mjs'
import { localDay, offsetDay } from '../src/domain.mjs'
import { healthConsentVersion } from '../src/wellness.mjs'
import { seedAthlete } from './athlete-fixture.mjs'

const database=process.env.SPORTLIFE_TEST_DATABASE_URL

test('Premium aplica a oferta, distingue titular e assinante e mantém os recursos gratuitos',{skip:!database},async t=>{
  process.env.ALLOW_DEMO_HEALTH='true'
  const pool=new Pool({connectionString:database})
  const password='SportLife-Premium-Conta-Sintetica'
  const emails=Array.from({length:3},()=>randomUUID()+'@example.invalid')
  const ids=[]
  const staff=randomUUID()
  let server
  t.after(async()=>{
    if(server) await new Promise(resolve=>server.close(resolve))
    await pool.query('DELETE FROM sportlife_admin.grants WHERE granted_by=$1',[staff])
    await pool.query('DELETE FROM sportlife_admin.principals WHERE id=$1',[staff])
    await pool.query('DELETE FROM sportlife.accounts WHERE id=ANY($1::uuid[])',[ids])
    await pool.end()
  })

  for(const email of emails) ids.push(await seedAthlete(pool,email,password))
  const [ownerId,subscriberId]=ids
  const {rows:[offer]}=await pool.query("SELECT amount_cents,promo_cents,interval_months,entitlements FROM sportlife_admin.plans WHERE key='premium'")
  assert.deepEqual(offer,{amount_cents:1990,promo_cents:490,interval_months:1,entitlements:['premium_access']})
  await pool.query("INSERT INTO sportlife_admin.principals(id,role,totp_secret,active) VALUES($1,'admin','test-fixture',false)",[staff])
  await pool.query(`INSERT INTO sportlife_admin.grants(user_id,entitlement,granted_by,expires_at)
    VALUES($1,'premium_access',$2,now()+interval '5 minutes')`,[subscriberId,staff])

  server=createApp(pool,{ownerAthleteId:ownerId,log:()=>{}}).listen(0,'127.0.0.1')
  await once(server,'listening')
  const base='http://127.0.0.1:'+server.address().port
  async function call(path,cookie,body){
    const response=await fetch(base+'/api/'+path,{method:body?'POST':'GET',headers:{
      ...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json',Origin:base}:{}),
    },body:body?JSON.stringify(body):undefined})
    return {status:response.status,data:await response.json(),cache:response.headers.get('cache-control'),
      cookie:response.headers.get('set-cookie')?.split(';')[0]}
  }
  const tokens=[]
  for(const email of emails){
    const login=await call('auth/login',undefined,{email,password})
    assert.equal(login.status,200)
    tokens.push(login.cookie)
  }
  const [owner, subscriber, free]=tokens
  assert.equal((await call('premium/access')).status,401)
  for(const token of [owner,subscriber]){
    const state=await call('premium/access',token)
    assert.equal(state.data.premium,true)
    assert.equal(state.cache,'no-store')
    assert.ok((await call('premium/training',token)).data.plans.length>0)
    assert.ok((await call('premium/nutrition',token)).data.recipes.length>0)
  }
  assert.equal((await call('premium/access',free)).data.premium,false)
  assert.equal((await call('premium/training',free)).data.code,'PREMIUM_REQUIRED')
  assert.equal((await call('premium/nutrition',free)).status,403)
  const day=localDay()
  const tomorrow=offsetDay(day,1)
  assert.equal((await call('schedule/items',free,{items:[
    {id:'free-plan',title:'Treino em sequência',sport:'Corrida',day:tomorrow,time:'09:00',minutes:25,planId:'plan1'},
  ]})).status,403)
  assert.equal((await call('schedule/items',free,{items:[
    {id:'free-manual',title:'Corrida na agenda',sport:'Corrida',day:tomorrow,time:'09:00',minutes:25},
  ]})).status,201)
  assert.equal((await call('wellness/water',free,{id:randomUUID(),day,ml:250})).status,201)
  assert.equal((await call('workouts',free)).status,200)
  assert.equal((await call('posts',free)).status,200)
  assert.equal((await call('wellness/overview?month='+day.slice(0,7),free)).status,403)
  const basic=await call('wellness/overview',free)
  assert.equal(basic.status,200)
  assert.equal(basic.data.premium,false)
  assert.equal(basic.data.water[0].ml,250)
  assert.equal((await call('wellness/export',free)).status,200)
  assert.equal((await call('wellness/overview?month='+day.slice(0,7),owner)).status,200)
  assert.equal((await call('consents',subscriber,{purpose:'health_processing',action:'accepted',version:healthConsentVersion})).status,200)
  const previousDay=offsetDay(day,-1)
  await pool.query(`INSERT INTO sportlife.checkins(user_id,local_date,health_details)
    VALUES($1,$2,$3)`,[subscriberId,previousDay,{mood:{rating:4,tags:[]}}])
  const history=await call('wellness/overview?month='+previousDay.slice(0,7),subscriber)
  assert.equal(history.data.records[0].day,previousDay)

  await pool.query(`UPDATE sportlife_admin.grants SET starts_at=now()-interval '2 hours',
    expires_at=now()-interval '1 hour' WHERE user_id=$1 AND granted_by=$2`,[subscriberId,staff])
  assert.equal((await call('premium/access',subscriber)).data.premium,false)
  assert.equal((await call('premium/training',subscriber)).status,403)
  assert.equal((await call('wellness/overview?month='+previousDay.slice(0,7),subscriber)).status,403)
  assert.deepEqual((await call('wellness/overview',subscriber)).data.records,[])
  assert.equal((await call('wellness/export',subscriber)).data.records[0].day,previousDay)
  assert.equal((await call('premium/access',owner)).data.premium,true)
})
