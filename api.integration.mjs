import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { Pool } from 'pg'
import { createApp } from '../backend/server.mjs'
import { seedAthlete } from './athlete-fixture.mjs'

const positive = process.env.SPORTLIFE_TEST_DATABASE_URL
test('PostgreSQL: contas isoladas, GPS, hidratação idempotente e consentimento', {skip: !positive}, async t => {
  process.env.COOKIE_SECURE = 'false'
  process.env.ALLOW_DEMO_HEALTH = 'true'
  const pool = new Pool({connectionString:positive})
  const server = createApp(pool).listen(0,'127.0.0.1')
  await once(server,'listening')
  const url = `http://127.0.0.1:${server.address().port}/api/`
  const emails = []
  t.after(async () => {
    await pool.query('DELETE FROM sportlife.accounts WHERE email=ANY($1::text[])',[emails])
    await new Promise(resolve=>server.close(resolve))
    await pool.end()
  })
  async function send(path, method = 'GET', cookie, body) {
    const response = await fetch(url+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{})},body:body===undefined?undefined:JSON.stringify(body)})
    return {status:response.status,result:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]}
  }
  async function enroll(weight) {
    const email=`sportlife-${randomUUID()}@example.com`
    emails.push(email)
    const password='SportLife-TEST-9876'
    await seedAthlete(pool,email,password)
    const {status,cookie}=await send('auth/login','POST',undefined,{email,password})
    assert.equal(status,200)
    assert.ok(cookie)
    const profile = {name:'Atleta Teste',zone:'America/Sao_Paulo',weight_kg:weight}
    assert.equal((await send('profile','PATCH',cookie,profile)).status,200)
    return cookie
  }
  assert.equal((await send('profile')).status,401)
  const a=await enroll(76.5)
  const b=await enroll()
  const profileA=(await send('profile','GET',a)).result
  const profileB=(await send('profile','GET',b)).result
  assert.notEqual(profileA.user_id,profileB.user_id)
  assert.equal(profileA.weight_kg,76.5)
  assert.equal(profileB.weight_kg,null)
  const profileUpdate={name:'Atleta Editado',zone:'America/Sao_Paulo'}
  assert.equal((await send('profile','PATCH',a,{...profileUpdate,weight_kg:0})).status,400)
  assert.equal((await send('profile','PATCH',a,profileUpdate)).status,200)
  assert.equal((await send('profile','GET',a)).result.weight_kg,76.5)
  assert.equal((await send('profile','PATCH',a,{...profileUpdate,weight_kg:null})).status,200)
  assert.equal((await send('profile','GET',a)).result.weight_kg,null)
  const {rows:[adminAccess]}=await pool.query("SELECT has_column_privilege('sportlife_admin_service','sportlife.profiles','weight_kg','SELECT') AS allowed")
  assert.equal(adminAccess.allowed,false)

  const started=Date.now()-180000
  const workout={id:randomUUID(),title:'Treino de integração',date:new Date(started).toISOString(),sport:'Corrida',source:'gps',seconds:120,distance:555555,
    points:[{ts:started,lat:0,lon:0,accuracy:5,alt:null,segment:0,active:0},{ts:started+10000,lat:0,lon:.0003,accuracy:5,alt:null,segment:0,active:10}]}
  const result=await send('workouts','POST',a,workout)
  assert.equal(result.status,201,JSON.stringify(result.result))
  assert.equal(result.result.distance,33)
  assert.equal((await send('workouts','POST',a,workout)).status,201)
  assert.equal((await send('workouts','POST',a,{...workout,title:'Outro'})).status,409)
  assert.equal((await send('workouts/'+workout.id,'GET',b)).status,404)
  assert.deepEqual((await send('workouts','GET',b)).result.items,[])
  const detail=await send('workouts/'+workout.id,'GET',a)
  assert.equal(detail.result.points.length,2)
  assert.equal(detail.result.points[0].ts,started)
  assert.equal(detail.result.points[1].lon,.0003)

  const longStart = Date.now() - 20000000
  const longWorkout = {
    ...workout, id:randomUUID(), date:new Date(longStart).toISOString(), seconds:20000,
    points:Array.from({length:20000}, (_, i)=>({
      ts:longStart+i*1000, lat:-23.55+Math.sin(i*.0001)*.01234567891, lon:-46.63+i*.00001456789,
      accuracy:5.123456789134563, alt:812.3456789123456, segment:0, active:i*.999987654321,
    })),
  }
  assert.ok(Buffer.byteLength(JSON.stringify(longWorkout)) > 3*1024**2)
  const longSaved = await send('workouts','POST',a,longWorkout)
  assert.equal(longSaved.status,201)
  assert.equal(longSaved.result.quality,'verified')
  const longDetail = await send('workouts/'+longWorkout.id,'GET',a)
  assert.equal(longDetail.result.points.length,20000)
  assert.equal((await send('workouts','POST',a,longWorkout)).status,201)

  const strength = {...workout,id:randomUUID(),sport:'Musculação',source:'manual',points:[]}
  const savedStrength = await send('workouts','POST',a,strength)
  assert.equal(savedStrength.status,201)
  assert.equal(savedStrength.result.distance,0)
  assert.equal(savedStrength.result.quality,'manual')
  assert.equal((await send('workouts?sport=Muscula%C3%A7%C3%A3o','GET',a)).result.items[0].id,strength.id)
  const hike = await send('workouts','POST',a,{...workout,id:randomUUID(),sport:'Trilha'})
  assert.equal(hike.status,201)
  assert.equal(hike.result.quality,'verified')
  assert.equal(hike.result.distance,33)


  const date='2026-11-24'
  const water={id:randomUUID(),ml:250,day:date}
  const water2={...water,id:randomUUID()}
  assert.equal((await send('wellness/water','POST',a,water)).status,201)
  assert.equal((await send('wellness/water','POST',a,water)).status,201)
  assert.equal((await send('wellness/water','POST',a,water2)).status,201)
  assert.equal((await send('wellness/water?day='+date,'GET',a)).result.items.reduce((n,v)=>n+v.ml,0),500)
  await send(`wellness/water/${water.id}/reverse`,'POST',b,{})
  assert.equal((await send('wellness/water?day='+date,'GET',a)).result.items.filter(w=>w.reversed_at).length,0)
  await send(`wellness/water/${water.id}/reverse`,'POST',a,{})
  await send(`wellness/water/${water.id}/reverse`,'POST',a,{})
  assert.equal((await send('wellness/water?day='+date,'GET',a)).result.items.filter(w=>w.reversed_at).length,1)

  const checkin={day:date,sleepStart:'2026-11-23T23:00:00-03:00',sleepEnd:'2026-11-24T07:00:00-03:00',mood:3,pain:0,region:null,side:null,persistent:false}
  assert.equal((await send('wellness/checkins','POST',a,checkin)).status,403)
  await send('consents','POST',a,{purpose:'health_terms',version:'dev-v1',action:'accepted'})
  assert.equal((await send('wellness/checkins','POST',a,checkin)).status,403)
  await send('consents','POST',a,{purpose:'health_processing',version:'dev-v1',action:'accepted'})
  assert.equal((await send('wellness/checkins','POST',a,checkin)).status,200)
  const record=(await send('wellness/checkins','GET',a)).result.items[0]
  assert.equal((Date.parse(record.sleep_end)-Date.parse(record.sleep_start))/3600000,8)
  assert.equal((await send('wellness/checkins','GET',b)).status,403)
  await send('consents','POST',a,{purpose:'health_processing',version:'dev-v1',action:'revoked'})
  assert.equal((await send('wellness/checkins','POST',a,checkin)).status,403)
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM sportlife.checkins WHERE user_id=$1',[profileA.user_id])).rows[0].n,0)
  const db=await pool.connect()
  try {
    await db.query('BEGIN')
    await db.query('SET LOCAL ROLE sportlife_data')
    await db.query("SELECT set_config('sportlife.user_id',$1,true)",[profileB.user_id])
    assert.equal((await db.query('SELECT * FROM sportlife.workouts WHERE id=$1',[workout.id])).rows.length,0)
    await assert.rejects(db.query('INSERT INTO sportlife.profile_birth_dates(user_id,birth_date) VALUES($1,$2)',[profileA.user_id,'1999-02-21']),{code:'42501'})
  } finally {await db.query('ROLLBACK');db.release()}
  assert.equal((await send('admin','GET',a)).status,403)
  assert.equal((await send('premium','GET',a)).status,403)
  assert.equal((await send('auth/logout','POST',a,{})).status,200)
  assert.equal((await send('profile','GET',a)).status,401)
})
