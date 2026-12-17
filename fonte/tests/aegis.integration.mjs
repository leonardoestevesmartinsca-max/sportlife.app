import { randomUUID, scryptSync } from 'node:crypto'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Pool } from 'pg'
import { assertServiceRole } from '../backend/db.mjs'
import { createApp } from '../backend/server.mjs'
import { seedAthlete } from './athlete-fixture.mjs'

const connectionString = process.env.SPORTLIFE_TEST_DATABASE_URL

test('Aegis: políticas web, migração de senha, limitação e revogação por titular', {skip:!connectionString}, async t=>{
  const owner = new Pool({connectionString})
  const events = []
  const server = createApp(owner,{log:event=>events.push(event)}).listen(0,'127.0.0.1')
  const records = []
  t.after(async ()=>{
    await new Promise(resolve=>server.close(resolve))
    await owner.query('DELETE FROM sportlife.accounts WHERE email=ANY($1::text[])',[records])
    await owner.end()
  })
  await once(server,'listening')
  const origin = 'http://127.0.0.1:'+server.address().port
  async function call(path,{method='GET',cookie,body,headers={}}={}) {
    const response=await fetch(origin+'/api/'+path,{method,headers:{
      ...(cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{'Content-Type':'application/json'}),...headers,
    },body:body===undefined?undefined:JSON.stringify(body)})
    return {status:response.status,headers:response.headers,cookie:response.headers.get('set-cookie')?.split(';')[0],data:await response.json()}
  }
  const password='aegis-synthetic-password'
  const email=()=>{const value=randomUUID()+'@example.invalid';records.push(value);return value}
  const legacyEmail=email()
  const alternateEmail=email()

  const health = await call('health')
  assert.match(health.headers.get('content-security-policy'),/frame-ancestors 'none'/)
  assert.match(health.headers.get('permissions-policy'),/geolocation=\(self\)/)
  assert.equal(health.headers.get('cache-control'),'no-store')
  const blocked = await call('auth/login',{method:'POST',headers:{Origin:'https://unrelated.example.invalid'},body:{email:legacyEmail,password}})
  assert.equal(blocked.status,403)
  const bodyLimit = await call('auth/login',{method:'POST',body:{email:legacyEmail,password:'a'.repeat(17600)}})
  assert.equal(bodyLimit.status,413)

  const salt='01'.repeat(16)
  const legacy=salt+':'+scryptSync(password,salt,64).toString('hex')
  const {rows:[seed]}=await owner.query('INSERT INTO sportlife.accounts(email,password_digest) VALUES($1,$2) RETURNING id',[legacyEmail,legacy])
  await owner.query("INSERT INTO sportlife.profiles(user_id,display_name) VALUES($1,'Atleta sintético')",[seed.id])
  const originalToken='a'.repeat(43)
  const {digestToken}=await import('../backend/identity.mjs')
  await owner.query("INSERT INTO sportlife.sessions(hash,user_id,expires_at,created_at) VALUES($1,$2,now()+interval '1 day',NULL)",[digestToken(originalToken),seed.id])
  const a=await call('auth/login',{method:'POST',body:{email:legacyEmail,password}})
  assert.equal(a.status,200)
  assert.match(a.headers.get('set-cookie'),/HttpOnly; Secure; SameSite=Strict/i)
  assert.match((await owner.query('SELECT password_digest FROM sportlife.accounts WHERE id=$1',[seed.id])).rows[0].password_digest,/^scrypt-v2:/)
  await seedAthlete(owner,alternateEmail,password)
  const b=await call('auth/login',{method:'POST',body:{email:alternateEmail,password}})
  assert.equal(b.status,200)
  const aRows=(await call('sessions',{cookie:a.cookie})).data.items
  const bRows=(await call('sessions',{cookie:b.cookie})).data.items
  assert.equal(aRows.length,2)
  assert.equal(aRows[0].current,true)
  assert.equal(aRows[1].created_at,null)
  assert.deepEqual(Object.keys(aRows[0]).sort(),['created_at','current','expires_at','id'])
  assert.equal((await call('sessions/'+bRows[0].id,{method:'DELETE',cookie:a.cookie})).status,404)
  assert.equal((await call('sessions/'+aRows[1].id,{method:'DELETE',cookie:a.cookie,headers:{Origin:origin}})).status,200)
  assert.equal((await call('profile',{cookie:'sportlife_session='+originalToken})).status,401)
  assert.equal((await call('profile',{cookie:b.cookie})).status,200)

  const missingEmail=email()
  for(let i=0;i<13;i++){
    const denial=await call('auth/login',{method:'POST',body:{email:missingEmail,password}})
    assert.equal(denial.status,i===12?429:401)
  }
  const serialized=JSON.stringify(events)
  assert.match(serialized,/session_revoked/)
  assert.match(serialized,/rate_limit/)
  assert.ok(!serialized.includes(legacyEmail) && !serialized.includes(password) && !serialized.includes(originalToken))
})

test('Aegis: identidades de runtime separadas e privilégios SQL efetivos', {skip:!connectionString}, async t=>{
  const owner = new Pool({connectionString})
  const client = await owner.connect()
  t.after(async()=>{client.release();await owner.end()})
  await assert.rejects(assertServiceRole(owner,'sportlife_athlete_runtime',['sportlife_auth_service','sportlife_data']),/privilégio mínimo/)
  await client.query('SET SESSION AUTHORIZATION sportlife_athlete_runtime')
  await assertServiceRole(client,'sportlife_athlete_runtime',['sportlife_auth_service','sportlife_data'])
  await assert.rejects(client.query('SELECT 1 FROM sportlife.accounts LIMIT 1'),{code:'42501'})
  await assert.rejects(client.query('SET ROLE sportlife_admin_service'),{code:'42501'})
  await client.query('SET ROLE sportlife_auth_service')
  await assert.rejects(client.query('SELECT 1 FROM sportlife.checkins LIMIT 1'),{code:'42501'})
  await client.query('RESET SESSION AUTHORIZATION')
  await client.query('SET SESSION AUTHORIZATION sportlife_admin_runtime')
  await assertServiceRole(client,'sportlife_admin_runtime',['sportlife_admin_service'])
  await client.query('SET ROLE sportlife_admin_service')
  await assert.rejects(client.query('SELECT 1 FROM sportlife.workout_points LIMIT 1'),{code:'42501'})
  await assert.rejects(client.query('SELECT weight_kg FROM sportlife.profiles LIMIT 1'),{code:'42501'})
  await assert.rejects(client.query('DELETE FROM sportlife_admin.audit WHERE false'),{code:'42501'})
  await client.query('RESET SESSION AUTHORIZATION')
})
