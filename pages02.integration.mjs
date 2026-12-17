import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {Firestore,FieldValue,Timestamp} from '@google-cloud/firestore'
import {initializeApp} from '@firebase/app'
import {getAuth,connectAuthEmulator,createUserWithEmailAndPassword,signInWithEmailAndPassword} from '@firebase/auth'
import {getFirestore,connectFirestoreEmulator,doc,getDocFromServer,setDoc,updateDoc,deleteDoc,terminate} from '@firebase/firestore'
import {pagesApi} from '../backend/pages-api.mjs'
import {community} from '../src/cloud-social.ts'
const projectId='demo-sportlife'
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:18414')
const authOrigin='http://127.0.0.1:19099'
const admin=new Firestore({projectId})
async function athlete(name){
  const key=randomUUID(),email=key+'@example.test',password=randomUUID()
  const app=initializeApp({projectId,apiKey:'fake',appId:'fake'},key)
  const auth=getAuth(app);connectAuthEmulator(auth,authOrigin,{disableWarnings:true})
  const {user}=await createUserWithEmailAndPassword(auth,email,password)
  const patch=await fetch(authOrigin+'/identitytoolkit.googleapis.com/v1/projects/'+projectId+'/accounts:update',{method:'POST',headers:{authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({localId:user.uid,emailVerified:true})})
  assert.equal(patch.status,200)
  await signInWithEmailAndPassword(auth,email,password)
  const db=getFirestore(app);connectFirestoreEmulator(db,'127.0.0.1',18414)
  const id=user.uid,ref=doc(db,'sportlife_directory',id)
  await setDoc(ref,{name,private:false,blockedNames:[],terms:[name.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()],country:'BR',uf:'SP',cityId:'3550308'})
  return {id,db,api:community(db,id),token:await auth.currentUser.getIdToken(true),ref,name}
}
test('duas contas verificadas, privacidade, busca, clubes, catálogo e pódios',async t=>{
 const a=await athlete('Ágata'),b=await athlete('Bento'),c=await athlete('Cris')
 const server=pagesApi({db:admin,origin:'http://localhost',verify:async token=>{
   const r=await fetch(authOrigin+'/identitytoolkit.googleapis.com/v1/accounts:lookup?key=fake',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token})})
   if(!r.ok)throw Error()
   const {users:[u]}=await r.json();return {sub:u.localId,email_verified:u.emailVerified}
 }}).listen(0,'127.0.0.1')
 await new Promise(r=>server.once('listening',r))
 t.after(async()=>{server.closeAllConnections();server.close();for(const u of [a,b,c])await terminate(u.db);await admin.terminate()})
 const req=(u,path,body)=>fetch('http://127.0.0.1:'+server.address().port+'/'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+u.token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined})
 const id=randomUUID(),message={id,text:'Mensagem de teste',mine:true}
 await a.api.post(message)
 const visible=async()=> (await (await req(b,'feed')).json()).rows.some(p=>p.id===a.id+'_'+id)
 assert(await visible())
 assert((await (await req(b,'athletes?q=agata')).json()).some(p=>p.id===a.id))
 await updateDoc(a.ref,{private:true});assert.equal(await visible(),false)
 await updateDoc(a.ref,{private:false});await a.api.block(b.id);assert.equal(await visible(),false)
 assert.equal((await req(b,'athletes/'+a.id)).status,404)
 await assert.rejects(getDocFromServer(doc(b.db,'sportlife_messages',a.id+'_'+id)),{code:'permission-denied'})
 await deleteDoc(doc(a.db,'sportlife_directory',a.id,'blocks',b.id))
 const club=randomUUID(),path='clubs/'+club
 const params={id:club,name:'Clube de teste',cityId:'3550308',uf:'SP',city:'São Paulo / SP',sport:'Todos os esportes',description:'Teste',closed:true}
 await assert.rejects(a.api.create({...params,cityId:'0000000'}),{code:'permission-denied'})
 await a.api.create(params);await b.api.request(club)
 assert.equal((await req(b,path)).status,403)
 assert.equal((await req(a,path,{action:'approve',target:b.id})).status,204)
 assert.equal((await req(b,path,{action:'promote',target:b.id})).status,403)
 assert.equal((await req(a,path,{action:'promote',target:b.id})).status,204)
 assert.equal((await req(b,path,{action:'demote',target:a.id})).status,403)
 const event=randomUUID()
 assert.equal((await req(b,path,{action:'event',target:event,title:'Encontro',place:'Parque',day:'2027-01-20',time:'09:00'})).status,204)
 assert.equal((await req(a,path,{action:'rsvp',target:event,answer:'Vou'})).status,204)
 assert.equal((await (await req(a,path)).json()).events[0].answer,'Vou')
 assert.equal((await req(a,path,{action:'demote',target:b.id})).status,204)
 await c.api.request(club);assert.equal((await req(a,path,{action:'refuse',target:c.id})).status,204)
 assert((await admin.collection('sportlife_clubs').doc(club).collection('audit').get()).size>=6)
 const catalog=doc(b.db,'sportlife_catalog','nutrition')
 await assert.rejects(getDocFromServer(catalog),{code:'permission-denied'})
 const grant=admin.doc('sportlife_entitlements/'+b.id)
 await grant.set({active:true,expiresAt:Timestamp.fromMillis(Date.now()+60000)})
 assert(JSON.parse((await getDocFromServer(catalog)).get('content')).recipes.length>=8)
 await grant.update({expiresAt:Timestamp.fromMillis(Date.now()-1000)})
 await assert.rejects(getDocFromServer(catalog),{code:'permission-denied'})
 const w={id:randomUUID(),date:new Date().toISOString(),savedAt:new Date().toISOString(),sport:'Corrida',seconds:20,distance:55555,points:Array.from({length:102},(_,i)=>({ts:Date.now()-2000000+i*14000,lat:0,lon:i*50/6371000*180/Math.PI,accuracy:2,segment:0}))}
 const privateWorkout=doc(a.db,'sportlife_private_v1',a.id,'entries','workouts_'+w.id+'_00000')
 await setDoc(privateWorkout,{content:JSON.stringify(w)})
 await a.api.publish(w,'','','')
 for(const scope of ['personal','world','country','state','city']){
   const response=await req(scope==='personal'?a:b,'podium?scope='+scope+'&metres=5000')
   assert.equal(response.status,200);const {rows}=await response.json();assert(rows.some(r=>r.id===w.id&&r.seconds===1400))
 }
 await a.api.withdraw(w.id)
 assert(!(await (await req(b,'podium?scope=world&metres=5000')).json()).rows.some(r=>r.id===w.id))
})
