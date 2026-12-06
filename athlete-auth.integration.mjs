import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { test } from 'node:test'
import { Pool } from 'pg'
import { createApp } from '../backend/server.mjs'
import { seedAthlete } from './athlete-fixture.mjs'
import { digestToken } from '../backend/identity.mjs'

const connectionString = process.env.SPORTLIFE_TEST_DATABASE_URL
const authOrigin = 'https://sportlife.example.invalid'

test('Exclusão da conta exige código vigente da sessão e remove apenas os dados associados', {skip:!connectionString}, async t => {
  const pool = new Pool({connectionString})
  const mailbox = []
  const events = []
  const app = createApp(pool,{authOrigin,authMailer:async mail=>{mailbox.push(mail)},log:event=>events.push(event)})
  const server = app.listen(0,'127.0.0.1')
  await once(server,'listening')
  const base = 'http://127.0.0.1:'+server.address().port+'/api/'
  const email = randomUUID()+'@example.invalid'
  const otherEmail = randomUUID()+'@example.invalid'
  const password = 'frase-sintetica-para-excluir-conta'
  const [user, other] = await Promise.all([seedAthlete(pool,email,password),seedAthlete(pool,otherEmail,password)])
  const users = [user,other]
  t.after(async () => {
    await new Promise(resolve=>server.close(resolve))
    await pool.query(`DELETE FROM sportlife.community_reports WHERE reporter_id=ANY($1::uuid[])
      OR post_id IN (SELECT id FROM sportlife.community_posts WHERE author_id=ANY($1::uuid[]))`,[users])
    await pool.query('DELETE FROM sportlife.community_posts WHERE author_id=ANY($1::uuid[])',[users])
    await pool.query('DELETE FROM sportlife.accounts WHERE id=ANY($1::uuid[])',[users])
    await pool.end()
  })
  async function send(path,{cookie,body}={}) {
    const response = await fetch(base+path,{
      method:body===undefined?'GET':'POST',
      headers:{...(cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{'Content-Type':'application/json',Origin:authOrigin})},
      body:body===undefined?undefined:JSON.stringify(body),
    })
    return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie'),
      cache:response.headers.get('cache-control')}
  }
  async function signIn(address) {
    const result = await send('auth/login',{body:{email:address,password}})
    assert.equal(result.status,200)
    return result.cookie.split(';')[0]
  }
  async function lastCode(count) {
    for (let attempt=0;attempt<30 && mailbox.length<count;attempt++) {
      await new Promise(resolve=>setTimeout(resolve,10))
    }
    assert.equal(mailbox.length,count)
    assert.equal(mailbox.at(-1).kind,'deletion')
    assert.equal(mailbox.at(-1).to,email)
    assert.equal(mailbox.at(-1).url,undefined)
    return mailbox.at(-1).code
  }

  const endpoint = 'auth/account-deletion'
  const confirm = (cookie,code) => send(endpoint+'/confirm',{cookie,body:{code}})
  assert.equal((await send(endpoint,{body:{}})).status,401)
  const cookie = await signIn(email)
  const otherSession = await signIn(email)
  const otherCookie = await signIn(otherEmail)
  assert.deepEqual((await send(endpoint,{cookie})).data,{available:true})
  const water = {id:randomUUID(),ml:250,day:'2026-11-28'}
  assert.equal((await send('wellness/water',{cookie,body:water})).status,201)
  const workoutId = randomUUID()
  const workoutStart = Date.now()-600000
  const workout = {id:workoutId,sport:'Corrida',title:'Trajeto sintético',date:new Date(workoutStart).toISOString(),
    seconds:180,distance:0,source:'gps',points:[
      {ts:workoutStart,lat:0,lon:0,accuracy:5,alt:null,segment:0,active:0},
      {ts:workoutStart+10000,lat:0,lon:.0001,accuracy:5,alt:null,segment:0,active:10},
    ]}
  assert.equal((await send('workouts',{cookie,body:workout})).status,201)
  const sessionId = randomUUID()
  assert.equal((await send('schedule/items',{cookie,body:{items:[
    {id:sessionId,title:'Sessão sintética',sport:'Corrida',day:'2026-12-01',time:'09:00',minutes:10,done:true,workoutId},
  ]}})).status,201)
  const auditId = randomUUID()
  await pool.query(`INSERT INTO sportlife_admin.audit(id,action,resource_id,result,request_id)
    VALUES($1,'athlete.fixture',$2,'success',$3)`,[auditId,user,randomUUID()])
  const posts = []
  for (const session of [cookie,otherCookie]) {
    const post = await send('posts',{cookie:session,body:{body:'Publicação sintética'}})
    assert.equal(post.status,201)
    posts.push(post.data.id)
  }
  assert.equal((await send('posts/'+posts[0]+'/reports',{cookie:otherCookie,body:{reason_code:'other'}})).status,201)
  assert.equal((await send('posts/'+posts[1]+'/reports',{cookie,body:{reason_code:'other'}})).status,201)

  const requested = await send(endpoint,{cookie,body:{}})
  assert.equal(requested.status,202)
  assert.equal(requested.cache,'no-store')
  assert.deepEqual(requested.data,{ok:true})
  const expired = await lastCode(1)
  const {rows:[stored]} = await pool.query('SELECT proof_hash FROM sportlife.account_deletion_requests WHERE user_id=$1',[user])
  assert.equal(stored.proof_hash,digestToken(expired))
  await pool.query("UPDATE sportlife.account_deletion_requests SET expires_at=now()-interval '1 minute' WHERE user_id=$1",[user])
  assert.equal((await confirm(cookie,expired)).status,400)
  assert.equal((await send(endpoint,{cookie,body:{}})).status,202)
  const code = await lastCode(2)
  assert.equal((await confirm(otherCookie,code)).status,400)
  assert.equal((await confirm(otherSession,code)).status,400)
  assert.equal((await confirm(cookie,expired)).status,400)
  const deleted = await confirm(cookie,code)
  assert.equal(deleted.status,200)
  assert.deepEqual(deleted.data,{user_id:user})
  assert.equal((await send('profile',{cookie})).status,401)
  assert.equal((await send('profile',{cookie:otherSession})).status,401)
  assert.equal((await send('profile',{cookie:otherCookie})).status,200)
  assert.equal((await confirm(cookie,code)).status,400)
  const {rows:[remaining]} = await pool.query(`SELECT
    (SELECT count(*)::int FROM sportlife.accounts WHERE id=ANY($1::uuid[])) AS accounts,
    (SELECT count(*)::int FROM sportlife.community_posts WHERE id=ANY($2::uuid[])) AS posts,
    (SELECT count(*)::int FROM sportlife.community_reports WHERE post_id=ANY($2::uuid[]) OR reporter_id=$3) AS reports,
    (SELECT count(*)::int FROM sportlife.water_logs WHERE id=$4) AS water,
    (SELECT count(*)::int FROM sportlife.account_deletion_requests WHERE user_id=$3) AS requests,
    (SELECT count(*)::int FROM sportlife.workouts WHERE id=$5) AS workouts,
    (SELECT count(*)::int FROM sportlife.workout_points WHERE workout_id=$5) AS points,
    (SELECT count(*)::int FROM sportlife.schedule_entries WHERE user_id=$3 AND id=$6) AS schedule,
    (SELECT count(*)::int FROM sportlife_admin.audit WHERE id=$7) AS audit`,
  [users,posts,user,water.id,workoutId,sessionId,auditId])
  assert.deepEqual(remaining,{accounts:1,posts:1,reports:0,water:0,requests:0,workouts:0,points:0,schedule:0,audit:1})
  const log = JSON.stringify(events)
  assert.match(log,/account_deleted/)
  for (const secret of [email,cookie,expired,code,stored.proof_hash]) assert.ok(!log.includes(secret))
  for (const role of ['sportlife_data','sportlife_admin_service']) {
    const {rows:[access]} = await pool.query(`SELECT has_function_privilege($1,'sportlife.confirm_account_deletion(text,text)','EXECUTE') AS allowed`,[role])
    assert.equal(access.allowed,false)
  }
})

test('Cadastro verificado, perfil privado e troca de senha com revogação de sessões', {skip:!connectionString}, async t => {
  const pool = new Pool({connectionString})
  const email = randomUUID()+'@example.invalid'
  const mailbox = []
  const events = []
  const app = createApp(pool,{authOrigin,authMailer:async message=>{mailbox.push(message)},log:event=>events.push(event)})
  const server = app.listen(0,'127.0.0.1')
  await once(server,'listening')
  const base = 'http://127.0.0.1:'+server.address().port
  t.after(async () => {
    await new Promise(resolve=>server.close(resolve))
    await pool.query('DELETE FROM sportlife.accounts WHERE email=$1',[email])
    await pool.query('DELETE FROM sportlife.pending_registrations WHERE email=$1',[email])
    await pool.end()
  })

  async function call(path, {body, cookie, origin=authOrigin}={}) {
    const response = await fetch(base+'/api/'+path,{
      method:body===undefined?'GET':'POST',
      headers:{...(body===undefined?{}:{'Content-Type':'application/json',Origin:origin}),...(cookie?{Cookie:cookie}:{})},
      body:body===undefined?undefined:JSON.stringify(body),
    })
    return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')}
  }
  const password = 'cadastro-sintetico-frase-01'
  const nextPassword = 'senha-sintetica-alterada-02'
  const profile = {name:'Atleta Sintética',sex:'prefiro_nao_informar',height_cm:172,weight_kg:72.5,discovery_source:'outro',discovery_other:'Indicação de colega'}
  const registration = {email,password,...profile}
  const login = candidate=>call('auth/login',{body:{email,password:candidate}})
  async function readLink(path, kind) {
    for (let attempt=0;attempt<20 && mailbox.at(-1)?.kind!==kind;attempt++) {
      await new Promise(resolve=>setTimeout(resolve,10))
    }
    const message = mailbox.at(-1)
    assert.equal(message.kind,kind)
    assert.equal(message.to,email)
    const address = new URL(message.url)
    assert.equal(address.origin,authOrigin)
    assert.equal(address.pathname,path)
    assert.equal(address.search,'')
    const token = new URLSearchParams(address.hash.slice(1)).get('token')
    assert.match(token,/^[\w-]{43}$/)
    return token
  }
  assert.equal((await call('auth/register',{body:{...registration,discovery_other:''}})).status,400)
  const staged = await call('auth/register',{body:registration})
  assert.equal(staged.status,202)
  assert.equal(staged.cookie,null)
  assert.equal((await login(password)).status,401)
  const verification = await readLink('/verify-email','verify')
  const verify = candidate=>call('auth/verify-email',{body:{token:verification,password:candidate}})
  assert.ok((await verify(nextPassword)).status>=400)
  assert.ok((await verify(password)).status<300)
  assert.ok((await verify(password)).status>=400)
  const signedIn = await login(password)
  assert.equal(signedIn.status,200)
  assert.match(signedIn.cookie,/HttpOnly; Secure; SameSite=Strict/i)
  const cookie = signedIn.cookie.split(';')[0]
  const stored = await call('profile',{cookie})
  assert.equal(stored.status,200)
  assert.equal(stored.data.onboarded,true)
  assert.equal(stored.data.display_name,profile.name)
  for (const key of ['sex','height_cm','weight_kg','discovery_source','discovery_other']) assert.equal(stored.data[key],profile[key])
  const {rows:[privileges]} = await pool.query(`SELECT
    has_column_privilege('sportlife_admin_service','sportlife.profiles','sex','SELECT') AS admin_sex,
    has_column_privilege('sportlife_admin_service','sportlife.profiles','height_cm','SELECT') AS admin_height,
    has_column_privilege('sportlife_admin_service','sportlife.profiles','discovery_other','SELECT') AS admin_origin,
    has_table_privilege('sportlife_data','sportlife.pending_registrations','SELECT') AS athlete_pending`)
  assert.deepEqual(privileges,{admin_sex:false,admin_height:false,admin_origin:false,athlete_pending:false})
  assert.equal((await call('auth/password-change',{body:{},cookie,origin:'https://other.example.invalid'})).status,403)
  assert.equal((await call('auth/password-change',{body:{},cookie})).status,202)
  const resetToken = await readLink('/reset-password','password')
  const reset = body=>call('auth/reset/confirm',{body})
  assert.ok((await reset({token:resetToken,password:nextPassword})).status<300)
  assert.ok((await reset({token:resetToken,password})).status>=400)
  assert.equal((await call('profile',{cookie})).status,401)
  assert.equal((await login(password)).status,401)
  assert.equal((await login(nextPassword)).status,200)
  const dispatch = await call('auth/reset',{body:{email}})
  const unknown = await call('auth/reset',{body:{email:randomUUID()+'@example.invalid'}})
  assert.equal(dispatch.status,202)
  assert.deepEqual(dispatch.data,unknown.data)
  const logs = JSON.stringify(events)
  for (const secret of [email,password,nextPassword,verification,resetToken,cookie]) assert.ok(!logs.includes(secret))
})

test('Google usa transação de login do navegador, conclui perfil e preserva contas existentes', {skip:!connectionString}, async t => {
  const pool = new Pool({connectionString})
  const email = randomUUID()+'@gmail.com'
  const existingEmail = randomUUID()+'@gmail.com'
  await seedAthlete(pool,existingEmail,'senha-sintetica-existente')
  const transactions = []
  const googleAuth = {
    authorizationUrl(input) {
      transactions.push(input)
      return 'https://accounts.google.com/o/oauth2/v2/auth?state='+input.state
    },
    async identity({code,verifier,nonce}) {
      assert.match(verifier,/^[\w-]{43}$/)
      assert.equal(nonce,transactions.at(-1).nonce)
      return code==='collision'
        ? {subject:'existing-'+existingEmail,email:existingEmail,name:'Conta existente'}
        : {subject:'google-'+email,email,name:'Perfil do Google'}
    },
  }
  const server = createApp(pool,{authOrigin,googleAuth,log:()=>{}}).listen(0,'127.0.0.1')
  await once(server,'listening')
  const base = 'http://127.0.0.1:'+server.address().port+'/api/'
  t.after(async () => {
    await new Promise(resolve=>server.close(resolve))
    await pool.query('DELETE FROM sportlife.accounts WHERE email=ANY($1::text[])',[[email,existingEmail]])
    await pool.end()
  })
  async function begin() {
    const start = await fetch(base+'auth/google',{redirect:'manual'})
    assert.equal(start.status,303)
    assert.match(start.headers.get('set-cookie'),/HttpOnly; Secure; SameSite=Lax/i)
    const state = new URL(start.headers.get('location')).searchParams.get('state')
    const callback = base+'auth/google/callback?state='+state
    return {callback,cookie:start.headers.get('set-cookie').split(';')[0]}
  }
  const {callback,cookie} = await begin()
  const missingCookie = await fetch(callback+'&code=example',{redirect:'manual'})
  assert.equal(missingCookie.headers.get('location'),'/login?google=error')
  const confirmed = await fetch(callback+'&code=example',{redirect:'manual',headers:{Cookie:cookie}})
  assert.equal(confirmed.headers.get('location'),'/onboarding')
  const sessionCookie = confirmed.headers.getSetCookie().find(value=>value.startsWith('sportlife_session=')).split(';')[0]
  const profile = await fetch(base+'profile',{headers:{Cookie:sessionCookie}}).then(response=>response.json())
  assert.equal(profile.display_name,'Perfil do Google')
  assert.equal(profile.password_login,false)
  assert.equal(profile.onboarded,false)
  assert.equal((await fetch(base+'workouts',{headers:{Cookie:sessionCookie}})).status,403)
  const body = {name:'Atleta do Google',zone:'America/Sao_Paulo',sex:'feminino',height_cm:164,weight_kg:61,discovery_source:'influenciador'}
  const patch = input=>fetch(base+'profile',{method:'PATCH',headers:{Cookie:sessionCookie,'Content-Type':'application/json'},body:JSON.stringify(input)})
  assert.ok((await patch({name:body.name,zone:body.zone})).status>=400)
  assert.equal((await patch(body)).status,200)
  assert.equal((await fetch(base+'workouts',{headers:{Cookie:sessionCookie}})).status,200)
  const repeated = await fetch(callback+'&code=example',{redirect:'manual',headers:{Cookie:cookie}})
  assert.equal(repeated.headers.get('location'),'/login?google=error')
  const next = await begin()
  const collision = await fetch(next.callback+'&code=collision',{redirect:'manual',headers:{Cookie:next.cookie}})
  assert.equal(collision.headers.get('location'),'/login?google=account')
  assert.ok(!collision.headers.getSetCookie().some(value=>value.startsWith('sportlife_session=')))
  const lookup = await pool.query('SELECT google_subject FROM sportlife.accounts WHERE email=$1',[existingEmail])
  assert.equal(lookup.rows[0].google_subject,null)
  const returning = await begin()
  const returned = await fetch(returning.callback+'&code=example',{redirect:'manual',headers:{Cookie:returning.cookie}})
  assert.equal(returned.headers.get('location'),'/account')
})
