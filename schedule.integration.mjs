import assert from 'node:assert/strict'
import { createECDH, randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { test } from 'node:test'
import { Pool } from 'pg'
import webPush from 'web-push'
import { createApp } from '../backend/server.mjs'
import { makeWebPushSender, pushCredentials, runPushCycle } from '../backend/push-worker.mjs'
import { seedAthlete } from './athlete-fixture.mjs'

const database = process.env.SPORTLIFE_TEST_DATABASE_URL
const minute = 60000
const zone = 'America/Sao_Paulo'
const password = 'sportlife-schedule-synthetic-passphrase'
const dateTime = new Intl.DateTimeFormat('en-CA',{
  timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23',
})
function sessionAt(id, tomorrow) {
  const fields=Object.fromEntries(dateTime.formatToParts(tomorrow).map(part=>[part.type,part.value]))
  return {id,title:'Corrida de teste',sport:'Corrida',day:fields.year+'-'+fields.month+'-'+fields.day,
    time:fields.hour+':'+fields.minute,minutes:35}
}
function fixtureSubscription() {
  const client=createECDH('prime256v1')
  client.generateKeys()
  return {endpoint:'https://fcm.googleapis.com/fcm/send/'+randomUUID(),keys:{
    p256dh:client.getPublicKey('base64url'),auth:randomBytes(16).toString('base64url'),
  }}
}

test('Web Push cria um POST cifrado com VAPID e destino de navegador',async () => {
  const vapid=webPush.generateVAPIDKeys()
  const headers=[]
  const send=makeWebPushSender(pushCredentials({
    PUSH_VAPID_PUBLIC_KEY:vapid.publicKey,PUSH_VAPID_PRIVATE_KEY:vapid.privateKey,
    PUSH_VAPID_SUBJECT:'mailto:schedule@example.invalid',
  }),async (destination,options)=>{
    assert.equal(destination,device.endpoint)
    assert.equal(options.method,'POST')
    assert.equal(options.redirect,'error')
    assert.ok(Buffer.isBuffer(options.body))
    assert.equal(options.body.includes('Corrida de teste'),false)
    headers.push(options.headers)
    return new Response(null,{status:201})
  })
  const device=fixtureSubscription()
  const data={endpoint:device.endpoint,p256dh:device.keys.p256dh,auth:device.keys.auth,ttl:50,topic:'agenda-fixture',
    payload:{title:'Corrida de teste'}}
  assert.equal((await send(data)).status,201)
  assert.match(headers[0].Authorization,/^vapid t=/i)
  assert.equal(headers[0]['Content-Encoding'],'aes128gcm')
  assert.equal(headers[0].Topic,'agenda-fixture')
  assert.equal((await send({...data,endpoint:'https://example.invalid/push'})).status,400)
  assert.equal(headers.length,1)
})

test('agenda privada persiste sessões e programa somente os disparos devidos',{skip:!database},async t=>{
  const pool=new Pool({connectionString:database})
  const emails=['agenda-a-','agenda-b-'].map(prefix=>prefix+randomUUID()+'@example.invalid')
  const vapid=webPush.generateVAPIDKeys()
  const server=createApp(pool,{pushKey:vapid.publicKey,log:()=>{}}).listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(async ()=>{
    await new Promise(done=>server.close(done))
    await pool.query('DELETE FROM sportlife.accounts WHERE email=ANY($1::text[])',[emails])
    await pool.query('DELETE FROM sportlife.push_worker_health WHERE vapid_public_key=$1',[vapid.publicKey])
    await pool.end()
  })
  const origin='http://127.0.0.1:'+server.address().port
  async function request(path,method='GET',cookie,body){
    const response=await fetch(origin+'/api/'+path,{method,headers:{
      ...(cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{'Content-Type':'application/json',Origin:origin}),
    },body:body===undefined?undefined:JSON.stringify(body)})
    return {status:response.status,cookie:response.headers.get('set-cookie')?.split(';')[0],data:await response.json()}
  }
  const [a,b]=await Promise.all(emails.map(email=>seedAthlete(pool,email,password)))
  const login = email=>request('auth/login','POST',undefined,{email,password})
  const tokenA=(await login(emails[0])).cookie
  const tokenB=(await login(emails[1])).cookie
  const sendLog=[]
  const send=async value=>{sendLog.push(value);return {status:201}}
  const run = time=>runPushCycle(pool,{publicKey:vapid.publicKey,send,clock:()=>time ?? new Date()})
  const device=fixtureSubscription()
  const subscribe = (cookie=tokenA)=>request('schedule/push','POST',cookie,device)
  const create = (...items)=>request('schedule/items','POST',tokenA,{items})
  const patch = (item,partial,cookie=tokenA)=>request('schedule/items/'+item.id,'PATCH',cookie,partial)
  const drop = item=>request('schedule/items/'+item.id,'DELETE',tokenA)

  assert.equal((await request('schedule')).status,401)
  assert.equal((await request('schedule','GET',tokenA)).data.push.available,false)
  assert.equal((await subscribe()).status,503)
  await run()
  assert.equal((await request('schedule','GET',tokenA)).data.push.available,true)
  assert.equal((await subscribe()).status,200)
  assert.equal((await subscribe()).status,200)
  assert.equal((await subscribe(tokenB)).status,409)

  const future=new Date(Math.floor((Date.now()+3*86400000)/minute)*minute)
  const session={...sessionAt(randomUUID(),future),title:'Yoga de teste',sport:'Yoga'}
  assert.equal((await create({...session,day:'2027-02-30'})).status,400)
  const first=await create(session)
  assert.equal(first.status,201,JSON.stringify(first.data))
  assert.equal(first.data.items[0].timezone,zone)
  assert.equal(first.data.items[0].time,session.time)
  assert.equal((await create(session)).data.items.length,0)
  assert.equal((await request('schedule','GET',tokenB)).data.items.length,0)
  assert.equal((await patch(session,{time:'14:30'},tokenB)).status,404)
  const {rows:[stored]}=await pool.query('SELECT starts_at FROM sportlife.schedule_entries WHERE user_id=$1 AND id=$2',[a,session.id])
  assert.equal(stored.starts_at.getTime(),future.getTime())

  const during = minutes=>new Date(future.getTime()-minutes*minute)
  assert.equal((await run(new Date(during(60).getTime()-1000))).sent,0)
  await Promise.all([run(during(60)),run(during(60))])
  assert.deepEqual(sendLog.map(item=>item.payload.lead),[60])
  assert.equal(sendLog[0].payload.time,session.time)
  assert.equal(sendLog[0].payload.title,session.title)
  assert.equal(sendLog[0].payload.sport,'Yoga')
  assert.equal(sendLog[0].payload.id,session.id)
  await run(during(60))
  assert.equal(sendLog.length,1)

  const moved=new Date(future.getTime()+86400000+25*minute)
  const edited=sessionAt(session.id,moved)
  assert.equal((await patch(session,{day:edited.day,time:edited.time})).status,200)
  await run(during(30))
  assert.equal(sendLog.length,1)
  await run(new Date(moved.getTime()-60*minute))
  await run(new Date(moved.getTime()-30*minute))
  assert.deepEqual(sendLog.map(item=>item.payload.lead),[60,60,30])
  assert.equal(new Set(sendLog.map(item=>item.topic)).size,3)
  assert.equal(sendLog[2].payload.day,edited.day)

  const soon=new Date(Math.floor((Date.now()+45*minute)/minute)*minute)
  const shortNotice=sessionAt(randomUUID(),soon)
  assert.equal((await create(shortNotice)).status,201)
  await run(new Date(soon.getTime()-60*minute))
  await run(new Date(soon.getTime()-30*minute))
  assert.deepEqual(sendLog.filter(item=>item.payload.id===shortNotice.id).map(item=>item.payload.lead),[30])

  const canceled=sessionAt(randomUUID(),new Date(future.getTime()+3*86400000))
  assert.equal((await create(canceled)).status,201)
  assert.equal((await drop(canceled)).status,200)
  await run(new Date(future.getTime()+3*86400000-60*minute))
  assert.equal(sendLog.some(item=>item.payload.id===canceled.id),false)

  const doneDate=new Date(future.getTime()+4*86400000)
  const done=sessionAt(randomUUID(),doneDate)
  await create(done)
  assert.equal((await patch(done,{done:true})).status,200)
  await run(new Date(doneDate.getTime()-60*minute))
  assert.equal(sendLog.some(item=>item.payload.id===done.id),false)
  assert.ok((await request('schedule','GET',tokenA)).data.items.some(item=>item.id===done.id && item.done))

  const expiredReminder=new Date(future.getTime()+5*86400000)
  const expired=sessionAt(randomUUID(),expiredReminder)
  await create(expired)
  const {rows:[original]}=await pool.query(`SELECT hash,expires_at FROM sportlife.sessions
    JOIN sportlife.push_subscriptions ON session_hash=hash WHERE sportlife.sessions.user_id=$1`,[a])
  await pool.query("UPDATE sportlife.sessions SET expires_at=now()-interval '1 minute' WHERE hash=$1",[original.hash])
  await run(new Date(expiredReminder.getTime()-60*minute))
  assert.equal(sendLog.some(item=>item.payload.id===expired.id),false)
  await pool.query('UPDATE sportlife.sessions SET expires_at=$2 WHERE hash=$1',[original.hash,original.expires_at])
  assert.equal((await request('auth/logout','POST',tokenA,{})).status,200)
  assert.equal((await pool.query('SELECT 1 FROM sportlife.push_subscriptions WHERE user_id=ANY($1::uuid[])',[[a,b]])).rowCount,0)
})
