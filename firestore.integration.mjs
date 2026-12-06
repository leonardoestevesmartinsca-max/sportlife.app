import test from 'node:test'
import assert from 'node:assert/strict'
import { createECDH, randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { TOTP } from 'otpauth'
import { Documents, openFirestore } from '../backend/firestore/documents.mjs'
import { runFirestoreMaintenance } from '../backend/firestore/maintenance.mjs'
import { bootstrapAdmin, transaction } from '../backend/db.mjs'
import { createApp } from '../backend/server.mjs'
import { createAdminApp } from '../backend/admin/server.mjs'
import { issueStaffInvite } from '../backend/admin/staff.mjs'
import { runPushCycle } from '../backend/push-worker.mjs'
import { localDay } from '../src/domain.mjs'

const emulator=process.env.FIRESTORE_EMULATOR_HOST
if (!/^(127\.0\.0\.1|localhost):\d+$/.test(emulator??'')) {
  throw new Error('Inicie o emulador local e defina FIRESTORE_EMULATOR_HOST antes dos testes de integração.')
}
process.env.COOKIE_SECURE='false'
process.env.ALLOW_DEMO_HEALTH='true'
const origin='http://localhost:8788'
const staffOrigin='http://localhost:8789'
const password='Amostra sintética de senha'
const profile={name:'Atleta virtual',sex:'prefiro_nao_informar',height_cm:170,weight_kg:70,discovery_source:'site',zone:'America/Sao_Paulo'}
const database=openFirestore('demo-sportlife')
const key=randomBytes(32)
const inbox=[]
const fixtureEmail=()=>randomUUID()+'@example.invalid'
const otpAt=(seed,clock)=>new TOTP({secret:seed,period:30,digits:6,algorithm:'SHA1'}).generate({timestamp:clock})

function endpoint(t,app,baseOrigin,staff=false) {
  const server=app.listen(0,'127.0.0.1')
  t.after(()=>new Promise(resolve=>server.close(resolve)))
  return async (path,{method='GET',data,headers={},status=200}={})=>{
    if (!server.address()) await once(server,'listening')
    const response=await fetch('http://127.0.0.1:'+server.address().port+path,{
      method,redirect:'manual',headers:{Origin:baseOrigin,...(staff?{'X-SportLife-Admin':'1'}:{}),
        ...(data?{'Content-Type':'application/json'}:{}),...headers},body:data?JSON.stringify(data):undefined,
    })
    const text=await response.text()
    assert.equal(response.status,status,`${method} ${path} · ${text}`)
    const cookies=response.headers.getSetCookie().map(value=>value.split(';')[0])
    return {body:response.headers.get('content-type')?.includes('application/json')&&text?JSON.parse(text):null,
      cookie:cookies[0],cookies,location:response.headers.get('location')}
  }
}
async function mailFor(email,kind) {
  for(let n=0;n<30;n++){
    const message=inbox.find(row=>row.to===email&&row.kind===kind)
    if(message)return message
    await delay(25)
  }
  assert.fail('Mensagem de teste indisponível')
}
const mailer=async message=>{inbox.push(message)}
const tokenOf=url=>new URLSearchParams(new URL(url).hash.slice(1)).get('token')
async function createAthlete(api,email=fixtureEmail()) {
  await api('/api/auth/register',{method:'POST',data:{email,password,...profile},status:202})
  const token=tokenOf((await mailFor(email,'verify')).url)
  await api('/api/auth/verify-email',{method:'POST',data:{token,password}})
  const login=await api('/api/auth/login',{method:'POST',data:{email,password}})
  return {email,cookie:login.cookie,headers:{Cookie:login.cookie}}
}
function splitTime(date,zone) {
  const parts=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',
    minute:'2-digit',hourCycle:'h23'}).format(date)
  const [day,time]=parts.split(' ')
  return {day,time}
}

test('Firestore persiste as rotas de atleta, protege saúde e isola dados por conta',async t=>{
  const api=endpoint(t,createApp(database,{authOrigin:origin,authMailer:mailer}),origin)
  await api('/api/health')
  const owner=await createAthlete(api)
  const stranger=await createAthlete(api)
  const h=owner.headers
  const {body:account}=await api('/api/profile',{headers:h})
  assert.equal(account.display_name,profile.name)
  assert.equal(account.weight_kg,70)

  const id=randomUUID(), date=new Date(Date.now()-1800000)
  const points=Array.from({length:1201},(_,n)=>({
    ts:+date+n*1000,lat:-23.5+n*.000025,lon:-46.5,accuracy:5,alt:null,segment:0,active:n,
  }))
  const workout={id,title:'Treino de teste',sport:'Corrida',date:date.toISOString(),seconds:1200,distance:1000,source:'gps',points}
  await api('/api/workouts',{method:'POST',headers:h,data:workout,status:201})
  await api('/api/workouts',{method:'POST',headers:h,data:workout,status:201})
  await api('/api/workouts',{method:'POST',headers:h,data:{...workout,title:'Outro'},status:409})
  const replay=endpoint(t,createApp(database,{authOrigin:origin}),origin)
  const {body:saved}=await replay('/api/workouts/'+id,{headers:h})
  assert.equal(saved.id,id)
  assert.deepEqual(saved.points,points)
  const {body:ownWorkouts}=await replay('/api/workouts?sport=Corrida',{headers:h})
  assert.deepEqual(ownWorkouts.items.map(row=>row.id),[id])
  const {body:createdPost}=await api('/api/posts',{method:'POST',headers:h,data:{body:'Publicação sintética'},status:201})
  const feed=await api('/api/posts',{headers:stranger.headers})
  assert.equal(feed.body.items.find(row=>row.id===createdPost.id).mine,false)
  await api('/api/workouts/'+id,{headers:stranger.headers,status:404})
  assert.deepEqual((await api('/api/workouts',{headers:stranger.headers})).body.items,[])

  const scheduled=splitTime(new Date(Date.now()+7200000),profile.zone)
  const session={id:'teste-agenda',title:'Agenda de teste',sport:'Corrida',minutes:30,workoutId:id,...scheduled}
  await api('/api/schedule/items',{method:'POST',headers:h,data:{items:[session]},status:201})
  await api('/api/schedule/items/teste-agenda',{method:'PATCH',headers:h,data:{done:true}})
  assert.equal((await replay('/api/schedule',{headers:h})).body.items[0].done,true)
  await api('/api/schedule/items/teste-agenda',{method:'DELETE',headers:stranger.headers,status:404})

  const day=localDay(new Date(),profile.zone), waterId=randomUUID()
  await api('/api/wellness/water',{method:'POST',headers:h,data:{id:waterId,ml:250,day},status:201})
  assert.equal((await api('/api/wellness/water',{headers:h})).body.items[0].ml,250)
  await api('/api/wellness/water/'+waterId+'/reverse',{method:'POST',headers:h,data:{}})
  assert.ok((await api('/api/wellness/water',{headers:h})).body.items[0].reversed_at)

  await api('/api/wellness/records/'+day,{method:'PATCH',headers:h,data:{mood:{rating:4,tags:[]}},status:403})
  await api('/api/consents',{method:'POST',headers:h,data:{purpose:'health_processing',version:'health-v2',action:'accepted'}})
  await api('/api/wellness/records/'+day,{method:'PATCH',headers:h,data:{mood:{rating:4,tags:[]}}})
  assert.equal((await api('/api/wellness/overview',{headers:h})).body.records[0].mood.rating,4)
  await api('/api/wellness/overview?month='+day.slice(0,7),{headers:h,status:403})
  await api('/api/consents',{method:'POST',headers:h,data:{purpose:'health_processing',version:'health-v2',action:'revoked'}})
  assert.deepEqual((await api('/api/wellness/export',{headers:h})).body.records,[])
  await database.runTransaction(async tx=>{
    const docs=new Documents(database,tx)
    for(let n=0;n<101;n++){
      const recordId='checkin-homologacao-'+n
      docs.set('checkins',recordId,{id:recordId,user_id:account.user_id,generation:0,local_date:'2020-01-01'})
    }
    docs.flush()
  })
  await api('/api/consents',{method:'POST',headers:h,data:{purpose:'health_processing',version:'health-v2',action:'accepted'}})
  await api('/api/wellness/records/'+day,{method:'PATCH',headers:h,data:{mood:{rating:5,tags:[]}}})
  await runFirestoreMaintenance(database)
  await runFirestoreMaintenance(database)
  const retained=await database.collection('sportlife_checkins').where('user_id','==',account.user_id).get()
  assert.equal(retained.size,1)
  assert.equal(retained.docs[0].get('health_details').mood.rating,5)

  await api('/api/workouts/'+id,{method:'DELETE',headers:h})
  assert.equal((await api('/api/schedule',{headers:h})).body.items[0].workoutId,null)
  await api('/api/workouts/'+id,{headers:h,status:404})

  await api('/api/auth/reset',{method:'POST',data:{email:owner.email},status:202})
  const token=tokenOf((await mailFor(owner.email,'password')).url)
  const nextPassword='Nova senha sintética de teste'
  await api('/api/auth/reset/confirm',{method:'POST',data:{token,password:nextPassword}})
  await api('/api/profile',{headers:h,status:401})
  const newLogin=await api('/api/auth/login',{method:'POST',data:{email:owner.email,password:nextPassword}})
  const fresh={Cookie:newLogin.cookie}
  await api('/api/auth/account-deletion',{method:'POST',data:{},headers:fresh,status:202})
  const code=(await mailFor(owner.email,'deletion')).code
  await api('/api/auth/account-deletion/confirm',{method:'POST',data:{code},headers:fresh})
  await api('/api/profile',{headers:fresh,status:401})
  for(let batch=0;batch<18;batch++) await runFirestoreMaintenance(database)
  for (const collection of ['checkins','schedule_entries','water_logs','consent_events','account_purge_jobs']) {
    const records=await database.collection('sportlife_'+collection).where('user_id','==',account.user_id).get()
    assert.equal(records.size,0,collection)
  }
})

test('o painel mantém MFA e privilégios, e o Firestore conserva a idempotência dos benefícios',async t=>{
  await bootstrapAdmin(database)
  const api=endpoint(t,createApp(database,{authOrigin:origin,authMailer:mailer}),origin)
  const athlete=await createAthlete(api)
  const {body:person}=await api('/api/profile',{headers:athlete.headers})
  let clock=Date.now()
  const admin=endpoint(t,createAdminApp(database,{key,origin:staffOrigin,secure:false,clock:()=>clock}),staffOrigin,true)
  const invite=await transaction(database,'admin',db=>issueStaffInvite(db,{email:fixtureEmail(),name:'Equipe de teste',role:'super_admin'}))
  const {body:activation}=await admin('/admin/v1/auth/activate',{method:'POST',data:{invitation:invite.token,password}})
  const credentials=await admin('/admin/v1/auth/activate/verify',{
    method:'POST',data:{enrollment:activation.enrollment,code:otpAt(activation.seed,clock)},
  })
  const headers={Authorization:'Bearer '+credentials.body.access_token}
  assert.equal((await admin('/admin/v1/me',{headers})).body.role,'super_admin')
  const grant={entitlement:'premium_access',expires_at:new Date(Date.now()+3600000).toISOString(),reason:'Acesso criado por teste de integração'}
  const url='/admin/v1/users/'+person.user_id+'/benefits'
  await admin(url,{method:'POST',headers,data:grant,status:403})
  clock+=30000
  await admin('/admin/v1/auth/step-up',{method:'POST',headers,data:{code:otpAt(activation.seed,clock)}})
  const idempotency={...headers,'Idempotency-Key':randomUUID()}
  const first=await admin(url,{method:'POST',headers:idempotency,data:grant})
  const second=await admin(url,{method:'POST',headers:idempotency,data:grant})
  assert.equal(first.body.id,second.body.id)
  assert.equal((await api('/api/premium/access',{headers:athlete.headers})).body.premium,true)
  const summary=await admin('/admin/v1/dashboard',{headers})
  assert.ok(summary.body.accounts.total>=1)
  assert.ok((await admin('/admin/v1/users?limit=1',{headers})).body.data.length)
  assert.ok((await admin('/admin/v1/audit?result=success',{headers})).body.data.length)
  await admin('/admin/v1/users/'+person.user_id+'/block',{
    method:'POST',headers:{...headers,'Idempotency-Key':randomUUID(),'If-Match':'"1"'},data:{reason:'Bloqueio de conta sintética no emulador'},
  })
  await api('/api/profile',{headers:athlete.headers,status:401})
})

test('lembretes Web Push usam a agenda do Firestore e uma reserva por envio',async t=>{
  const curve=createECDH('prime256v1')
  curve.generateKeys()
  const publicKey=curve.getPublicKey('base64url','uncompressed')
  const clientCurve=createECDH('prime256v1')
  clientCurve.generateKeys()
  const deviceKey=clientCurve.getPublicKey('base64url','uncompressed')
  const api=endpoint(t,createApp(database,{authOrigin:origin,authMailer:mailer,pushKey:publicKey}),origin)
  const user=await createAthlete(api)
  let sent=0
  const send=async()=>{sent++;return {status:201}}
  await runPushCycle(database,{publicKey,send})
  await api('/api/schedule/push',{method:'POST',headers:user.headers,data:{
    endpoint:'https://fcm.googleapis.com/fcm/send/'+randomUUID(),
    keys:{p256dh:deviceKey,auth:randomBytes(16).toString('base64url')},
  }})
  const starts=new Date(Math.floor((Date.now()+7200000)/60000)*60000)
  const date=splitTime(starts,profile.zone)
  await api('/api/schedule/items',{method:'POST',headers:user.headers,status:201,data:{items:[
    {id:'lembrete-teste',title:'Lembrete de teste',sport:'Corrida',minutes:30,...date},
  ]}})
  const clock=()=>new Date(+starts-3600000+1000)
  const first=await runPushCycle(database,{publicKey,send,clock})
  const second=await runPushCycle(database,{publicKey,send,clock})
  assert.equal(first.sent,1)
  assert.equal(second.sent,0)
  assert.equal(sent,1)
})

test('login Google usa um estado de uso único e exige concluir o perfil',async t=>{
  const email=fixtureEmail()
  let pending
  const google={
    authorizationUrl(fields) {
      pending=fields
      return 'https://oauth.example.invalid/?state='+fields.state
    },
    async identity({code,verifier,nonce}) {
      assert.equal(code,'resposta-sintetica-do-provedor')
      assert.ok(verifier)
      assert.equal(nonce,pending.nonce)
      return {subject:randomUUID(),email,name:'Cadastro Google de teste'}
    },
  }
  const api=endpoint(t,createApp(database,{authOrigin:origin,googleAuth:google}),origin)
  const opening=await api('/api/auth/google',{status:303})
  const state=new URL(opening.location).searchParams.get('state')
  const callback='/api/auth/google/callback?'+new URLSearchParams({state,code:'resposta-sintetica-do-provedor'})
  const completed=await api(callback,{headers:{Cookie:opening.cookie},status:303})
  assert.equal(completed.location,'/onboarding')
  const session=completed.cookies.find(cookie=>cookie.startsWith('sportlife_session='))
  assert.ok(session)
  const headers={Cookie:session}
  await api('/api/schedule',{headers,status:403})
  await api('/api/profile',{method:'PATCH',headers,data:profile})
  assert.equal((await api('/api/profile',{headers})).body.onboarded,true)
  await api('/api/schedule',{headers})
  const replayed=await api(callback,{headers:{Cookie:opening.cookie},status:303})
  assert.equal(replayed.location,'/login?google=error')
})

test('as regras do Firestore mantêm as coleções do servidor privadas',async()=>{
  const path='http://'+emulator+'/v1/projects/demo-sportlife/databases/(default)/documents/sportlife_accounts'
  const response=await fetch(path)
  assert.equal(response.status,403)
  assert.equal((await response.json()).error.status,'PERMISSION_DENIED')
})

test.after(()=>database.terminate())
