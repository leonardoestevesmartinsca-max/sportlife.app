import { execFile } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Pool } from 'pg'
import { TOTP } from 'otpauth'
import { createApp } from '../backend/server.mjs'
import { createAdminApp } from '../backend/admin/server.mjs'
import { adminTx, encryptSeed, newSeed } from '../backend/admin/security.mjs'
import { passwordDigest } from '../backend/identity.mjs'
import { staffGateway } from '../backend/admin/staff.mjs'
import { athleteCsp, cspMeta } from '../backend/http-security.mjs'
import { seedAthlete } from './athlete-fixture.mjs'

const url=process.env.SPORTLIFE_TEST_DATABASE_URL
test('Admin + App no PostgreSQL: MFA, RBAC, sessão, auditoria e efeitos reais', {skip:!url}, async t=>{
  process.env.COOKIE_SECURE='false'
  const pool=new Pool({connectionString:url})
  const key=randomBytes(32)
  const gatewayToken=randomBytes(32).toString('base64url')
  const embeddedPanel={appOrigin:'https://app.sportlife.example',adminOrigin:'https://admin.sportlife.example'}
  const fixture=await mkdtemp(join(tmpdir(),'sportlife-embed-test-'))
  t.after(async()=>{await rm(fixture,{recursive:true,force:true})})
  await Promise.all([
    writeFile(join(fixture,'index.html'),`<html><head>${cspMeta(athleteCsp)}</head><body>App de teste</body></html>`),
    writeFile(join(fixture,'admin.html'),'<html><body>Admin de teste</body></html>'),
  ])
  let timestamp=Date.now()
  const app=createApp(pool,{embeddedPanel,staticPath:fixture}).listen(0,'127.0.0.1')
  const admin=createAdminApp(pool,{
    key,secure:false,clock:()=>timestamp,gateway:staffGateway(gatewayToken),embeddedPanel,staticRoot:fixture,
  }).listen(0,'127.0.0.1')
  await Promise.all([once(app,'listening'),once(admin,'listening')])
  const origin=`http://127.0.0.1:${admin.address().port}`
  const appOrigin=`http://127.0.0.1:${app.address().port}`
  const ids=[]
  const invitedEmails=[]
  const planKey='qa_'+randomUUID().replaceAll('-','')
  t.after(async()=>{
    await pool.query("UPDATE sportlife_admin.flags SET enabled=true,rollout=100,version=1 WHERE key='manual_workout'")
    await pool.query('DELETE FROM sportlife_admin.grants WHERE user_id=ANY($1)',[ids])
    await pool.query('DELETE FROM sportlife_admin.plans WHERE key=$1',[planKey])
    await pool.query('DELETE FROM sportlife_admin.invites WHERE user_id=ANY($1) OR author_id=ANY($1) OR staff_email=ANY($2)',[ids,invitedEmails])
    await pool.query('DELETE FROM sportlife_admin.idempotency WHERE actor_id=ANY($1)',[ids])
    await pool.query('DELETE FROM sportlife_admin.challenges WHERE principal_id=ANY($1)',[ids])
    await pool.query('DELETE FROM sportlife_admin.sessions WHERE principal_id=ANY($1)',[ids])
    await pool.query('DELETE FROM sportlife_admin.principals WHERE id=ANY($1)',[ids])
    await pool.query('DELETE FROM sportlife.community_reports WHERE reporter_id=ANY($1)',[ids])
    await pool.query('DELETE FROM sportlife.community_posts WHERE author_id=ANY($1)',[ids])
    await pool.query('DELETE FROM sportlife.accounts WHERE id=ANY($1)',[ids])
    await Promise.all([new Promise(r=>app.close(r)),new Promise(r=>admin.close(r))])
    await pool.end()
  })

  async function request(base,path,{method='GET',body,token,cookie,version,requestKey,throughGateway=true}={}){
    const headers={Origin:base,'X-SportLife-Admin':'1',
      ...(base===origin&&throughGateway?{'X-SportLife-Gateway':gatewayToken}:{}),
      ...(body!==undefined?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{}),
      ...(cookie?{Cookie:cookie}:{}),...(version?{'If-Match':String(version)}:{}),...(requestKey?{'Idempotency-Key':requestKey}:{})}
    const response=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)})
    return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]}
  }
  const call=(path,options)=>request(origin,'/admin/v1'+path,options)
  const appCall=(path,options)=>request(appOrigin,'/api'+path,options)
  const password='SportLifeAdminSynthetic-2026'
  const staffSecret='StaffAccountSynthetic-2026'
  const linkAthlete = (staff, athleteId, extra=[]) => promisify(execFile)(process.execPath,[
    'backend/admin/link-athlete.mjs','--staff-email',staff,'--athlete-id',athleteId,...extra,
  ],{env:{...process.env,ADMIN_DATABASE_URL:url,NODE_ENV:'development',ADMIN_ENVIRONMENT:'desenvolvimento'}})
  async function enroll(role){
    const email=`synthetic-${randomUUID()}@example.com`
    await seedAthlete(pool,email,password)
    const result=await appCall('/auth/login',{method:'POST',body:{email,password}})
    assert.equal(result.status,200)
    const profile=await appCall('/profile',{cookie:result.cookie})
    const id=profile.data.user_id
    assert.ok(id)
    ids.push(id)
    const seed=newSeed()
    if(!role) return {id,email,cookie:result.cookie}
    const {rows:[staff]}=await pool.query(`INSERT INTO sportlife_admin.principals(staff_email,display_name,password_digest,role,totp_secret)
      VALUES($1,'Operador de teste',$2,$3,$4) RETURNING id`,[email,await passwordDigest(staffSecret),role,encryptSeed(seed,key)])
    ids.push(staff.id)
    return {id:staff.id,athleteId:id,email,cookie:result.cookie,code:()=>new TOTP({secret:seed}).generate({timestamp})}
  }
  async function login(person){
    const hello=await call('/auth/login',{method:'POST',body:{email:person.email,password:staffSecret}})
    assert.equal(hello.status,200,JSON.stringify(hello.data))
    assert.equal((await call('/dashboard',{token:hello.data.challenge})).status,401)
    const result=await call('/auth/mfa/verify',{method:'POST',body:{challenge:hello.data.challenge,code:person.code()}})
    assert.equal(result.status,200,JSON.stringify(result.data))
    return {token:result.data.access_token,cookie:result.cookie}
  }

  const operator=await enroll('super_admin')
  const analyst=await enroll('analyst')
  const member=await enroll()
  const reporter=await enroll()
  assert.equal((await fetch(origin+'/')).status,403)
  assert.equal((await fetch(origin+'/embedded')).status,403)
  const gatewayHeaders={'X-SportLife-Gateway':gatewayToken}
  const adminRoot=await fetch(origin+'/',{headers:gatewayHeaders})
  assert.equal(adminRoot.headers.get('x-frame-options'),'DENY')
  const framed=await fetch(origin+'/embedded',{headers:gatewayHeaders})
  assert.equal(framed.status,200)
  assert.equal(framed.headers.get('x-frame-options'),null)
  assert.equal(framed.headers.get('content-security-policy').split('; ').find(rule=>rule.startsWith('frame-ancestors ')),
    'frame-ancestors '+embeddedPanel.appOrigin)
  assert.equal(framed.headers.get('cache-control'),'no-store')
  assert.equal((await appCall('/staff-panel/view')).status,401)
  assert.equal((await appCall('/staff-panel/view',{cookie:operator.cookie})).status,404)
  await linkAthlete(operator.email,operator.athleteId)
  assert.equal((await appCall('/configuration',{cookie:operator.cookie})).data.staff_panel,true)
  assert.equal((await appCall('/configuration',{cookie:member.cookie})).data.staff_panel,undefined)
  assert.equal((await appCall('/staff-panel/view',{cookie:member.cookie})).status,404)
  assert.equal((await appCall('/staff-panel',{cookie:member.cookie})).status,404)
  assert.deepEqual((await appCall('/staff-panel',{cookie:operator.cookie})).data,{origin:embeddedPanel.adminOrigin})
  const view=await fetch(appOrigin+'/api/staff-panel/view',{headers:{Cookie:operator.cookie}})
  assert.equal(view.status,200)
  assert.match(view.headers.get('content-security-policy'),/; frame-src https:\/\/admin\.sportlife\.example$/)
  assert.match(await view.text(),/; frame-src https:\/\/admin\.sportlife\.example" \/>/)
  assert.equal(view.headers.get('cache-control'),'no-store')
  assert.ok(!(await fetch(appOrigin+'/')).headers.get('content-security-policy').includes('frame-src'))
  assert.equal((await call('/me',{cookie:operator.cookie})).status,401)
  assert.equal((await appCall('/admin',{cookie:operator.cookie})).status,403)
  await linkAthlete(operator.email,operator.athleteId,['--revoke'])
  assert.equal((await appCall('/staff-panel/view',{cookie:operator.cookie})).status,404)
  assert.equal((await call('/me',{throughGateway:false})).data.error.code,'PRIVATE_GATEWAY_REQUIRED')
  assert.equal((await call('/auth/login',{method:'POST',body:{email:operator.email,password}})).status,401)
  assert.equal((await appCall('/auth/login',{method:'POST',body:{email:operator.email,password}})).status,200)
  const session=await login(operator)
  const analytical=await login(analyst)
  assert.equal((await call('/users',{cookie:member.cookie})).status,401)
  assert.equal((await call('/me',{token:session.token,throughGateway:false})).status,403)
  assert.equal((await call('/users',{token:analytical.token})).status,403)
  assert.equal((await call('/dashboard',{token:analytical.token})).status,200)
  const users=await call('/users?limit=2',{token:session.token})
  assert.equal(users.status,200,JSON.stringify(users.data))
  assert.equal(users.data.data.length,2)
  assert.ok(users.data.next_cursor)
  assert.ok(users.data.data.every(person=>person.email.includes('•••')))
  assert.equal((await call('/unlisted',{token:session.token})).status,404)

  const suspend={method:'POST',token:session.token,version:1,requestKey:randomUUID(),body:{
    reason:'Suspensão sintética para verificar integração.',suspended_until:new Date(Date.now()+3600000).toISOString(),
  }}
  const suspended=await call(`/users/${member.id}/suspend`,suspend)
  assert.equal(suspended.status,200,JSON.stringify(suspended.data))
  const repeated=await call(`/users/${member.id}/suspend`,suspend)
  assert.equal(repeated.data.audit_id,suspended.data.audit_id)
  assert.equal((await appCall('/profile',{cookie:member.cookie})).status,401)
  assert.equal((await appCall('/auth/login',{method:'POST',body:{email:member.email,password}})).status,403)
  const reactivate={method:'POST',token:session.token,requestKey:randomUUID(),version:2,body:{reason:'Restaurar conta sintética após revisão.'}}
  const withoutStepUp=await call(`/users/${member.id}/reactivate`,reactivate)
  assert.equal(withoutStepUp.data.error.code,'STEP_UP_REQUIRED')
  timestamp+=30_000
  const step=await call('/auth/step-up',{method:'POST',token:session.token,body:{code:operator.code()}})
  assert.equal(step.status,200,JSON.stringify(step.data))
  assert.equal((await call(`/users/${member.id}/reactivate`,reactivate)).status,200)
  const renewed=await appCall('/auth/login',{method:'POST',body:{email:member.email,password}})
  assert.equal(renewed.status,200)

  const flag={method:'PATCH',token:session.token,requestKey:randomUUID(),version:1,body:{
    description:'Controle de gravação manual de teste.',enabled:false,rollout:0,reason:'Verificar integração do estado de disponibilidade.',
  }}
  const flagResult=await call('/flags/manual_workout',flag)
  assert.equal(flagResult.status,200,JSON.stringify(flagResult.data))
  assert.equal((await appCall('/configuration',{cookie:renewed.cookie})).data.flags.manual_workout,false)
  const manual=await appCall('/workouts',{method:'POST',cookie:renewed.cookie,body:{
    id:randomUUID(),title:'Treino manual',sport:'Corrida',date:new Date().toISOString(),seconds:120,distance:100,source:'manual',points:[],
  }})
  assert.equal(manual.status,403)
  assert.equal((await call('/flags/manual_workout',{...flag,requestKey:randomUUID()})).status,409)

  const plan=await call('/plans',{method:'POST',token:session.token,requestKey:randomUUID(),body:{
    key:planKey,name:'Plano sintético',amount_cents:2300,promo_cents:null,interval_months:1,entitlements:['advanced_history'],
    reason:'Verificar cadastro comercial sem cobrança.',
  }})
  assert.equal(plan.status,200,JSON.stringify(plan.data))
  const courtesy=await call(`/users/${member.id}/benefits`,{method:'POST',token:session.token,requestKey:randomUUID(),body:{
    entitlement:'advanced_history',expires_at:new Date(Date.now()+3600000).toISOString(),reason:'Cortesia sintética e temporária para teste.',
  }})
  assert.equal(courtesy.status,200,JSON.stringify(courtesy.data))
  assert.ok((await appCall('/configuration',{cookie:renewed.cookie})).data.entitlements.includes('advanced_history'))

  const post=await appCall('/posts',{method:'POST',cookie:renewed.cookie,body:{body:'Publicação para teste de moderação.'}})
  assert.equal(post.status,201,JSON.stringify(post.data))
  assert.equal((await appCall(`/posts/${post.data.id}/reports`,{method:'POST',cookie:reporter.cookie,body:{reason_code:'spam'}})).status,201)
  const moderation=await call('/moderation',{token:session.token})
  assert.equal(moderation.status,200,JSON.stringify(moderation.data))
  assert.ok(moderation.data.data.some(row=>row.id===post.data.id))
  assert.equal((await call(`/moderation/${post.data.id}/decision`,{method:'POST',token:session.token,version:1,requestKey:randomUUID(),body:{decision:'hide',reason:'Ocultar publicação sintética para teste.'}})).status,200)
  assert.ok(!(await appCall('/posts',{cookie:reporter.cookie})).data.items.some(row=>row.id===post.data.id))

  const candidateEmail='staff-'+randomUUID()+'@example.invalid'
  invitedEmails.push(candidateEmail)
  const invitation=await call('/admins/invite',{method:'POST',token:session.token,body:{email:candidateEmail,name:'Suporte sintético',role:'support',reason:'Cadastrar suporte para validação sintética.'}})
  assert.equal(invitation.status,200,JSON.stringify(invitation.data))
  const activate={invitation:invitation.data.invitation,password:staffSecret}
  const activation=await call('/auth/activate',{method:'POST',body:activate})
  assert.equal(activation.status,200,JSON.stringify(activation.data))
  assert.equal((await call('/auth/activate',{method:'POST',body:activate})).status,401)
  const enrollment={enrollment:activation.data.enrollment,code:new TOTP({secret:activation.data.seed}).generate({timestamp})}
  const accepted=await call('/auth/activate/verify',{method:'POST',body:enrollment})
  assert.equal(accepted.status,200,JSON.stringify(accepted.data))
  const candidate=(await call('/me',{token:accepted.data.access_token})).data
  ids.push(candidate.id)
  assert.equal(candidate.role,'support')
  assert.equal(candidate.name,'Suporte sintético')
  assert.equal((await appCall('/auth/login',{method:'POST',body:{email:candidateEmail,password:staffSecret}})).status,401)
  assert.equal((await call('/auth/activate/verify',{method:'POST',body:enrollment})).status,401)
  await linkAthlete(candidateEmail,reporter.id)
  assert.equal((await appCall('/staff-panel',{cookie:reporter.cookie})).status,200)
  const disabled=await call(`/admins/${candidate.id}`,{method:'PATCH',token:session.token,version:1,requestKey:randomUUID(),body:{role:'support',active:false,reason:'Encerrar o acesso do perfil de teste.'}})
  assert.equal(disabled.status,200)
  assert.equal((await appCall('/staff-panel',{cookie:reporter.cookie})).status,404)
  assert.equal((await call('/me',{token:accepted.data.access_token})).status,401)
  assert.equal((await call('/auth/refresh',{method:'POST',cookie:accepted.cookie,body:{}})).status,401)

  const refreshed=await call('/auth/refresh',{method:'POST',cookie:session.cookie,body:{}})
  assert.equal(refreshed.status,200,JSON.stringify(refreshed.data))
  assert.equal((await call('/me',{token:session.token})).status,401)
  assert.equal((await call('/me',{token:refreshed.data.access_token})).status,200)
  assert.equal((await call('/audit?result=denied',{token:refreshed.data.access_token})).data.data.some(row=>row.action==='users:account:read'),true)
  await assert.rejects(adminTx(pool,db=>db.query('UPDATE sportlife_admin.audit SET reason=NULL')), {code:'42501'})
  await assert.rejects(adminTx(pool,db=>db.query('SELECT * FROM sportlife.checkins')), {code:'42501'})
  await assert.rejects(adminTx(pool,db=>db.query('SELECT password_digest FROM sportlife.accounts')), {code:'42501'})
})
