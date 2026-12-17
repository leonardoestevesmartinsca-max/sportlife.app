import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {initializeApp} from '@firebase/app'
import {getFirestore,connectFirestoreEmulator,doc,getDoc,setDoc,collection,getDocs,updateDoc,terminate,query,limit} from '@firebase/firestore'
import {community} from '../src/cloud-social.ts'

const host=process.env.FIRESTORE_EMULATOR_HOST
assert.match(host||'',/^127\.0\.0\.1:\d+$/)
const athlete=(verified=true)=>{
  const uid=randomUUID()
  const db=getFirestore(initializeApp({projectId:'demo-sportlife'},uid))
  connectFirestoreEmulator(db,'127.0.0.1',Number(host.split(':')[1]),{mockUserToken:{sub:uid,email_verified:verified}})
  return {db,uid,api:community(db,uid)}
}
test('SL-03/04/08/09 • isolamento, ingresso, contadores atômicos e publicação única',async t=>{
  const a=athlete(),b=athlete(),c=athlete(),u=athlete(false)
  t.after(()=>Promise.all([a,b,c,u].map(v=>terminate(v.db))))
  const id=randomUUID()
  const base='sportlife_clubs/'+id
  const club={id,name:'Treino de teste',sport:'Yoga',city:'São Paulo / SP',cityId:'3550308',uf:'SP',description:'Amostra',closed:true}
  await a.api.create(club)
  const total=async()=> (await getDoc(doc(a.db,base))).get('count')
  assert.equal(await total(),1)
  await assert.rejects(getDoc(doc(u.db,base)),{code:'permission-denied'})
  await assert.rejects(b.api.membership(id,true),{code:'permission-denied'})
  await b.api.request(id)
  assert.equal(await total(),1)
  await assert.rejects(a.api.membership(id,true,b.uid),{code:'permission-denied'})
  const {Firestore,FieldValue}=await import('@google-cloud/firestore')
  const admin=new Firestore({projectId:'demo-sportlife'})
  const batch=admin.batch();batch.create(admin.doc(base+'/members/'+b.uid),{since:FieldValue.serverTimestamp()});batch.delete(admin.doc(base+'/requests/'+b.uid));batch.update(admin.doc(base),{count:FieldValue.increment(1),lastMember:b.uid});await batch.commit();await admin.terminate()
  await b.api.membership(id,true)
  assert.equal(await total(),2)
  await assert.rejects(updateDoc(doc(a.db,base),{count:3}),{code:'permission-denied'})
  const w={id:randomUUID(),sport:'Yoga',seconds:60,date:new Date().toISOString(),distance:0}
  const path='sportlife_private_v1/'+b.uid+'/entries/workouts_'+w.id+'_00000'
  await setDoc(doc(b.db,path),{content:JSON.stringify(w)})
  await assert.rejects(getDoc(doc(a.db,path)),{code:'permission-denied'})
  const activities=()=>getDocs(collection(a.db,base+'/activities'))
  assert.equal((await activities()).size,0)
  Object.defineProperty(navigator,'onLine',{value:false,configurable:true})
  try {
    await assert.rejects(b.api.publish(w,id,'',''),/offline/)
  } finally {delete navigator.onLine}
  assert.equal((await getDoc(doc(b.db,path))).exists(),true)
  assert.equal((await activities()).size,0)
  await b.api.publish(w,id,'','')
  await b.api.publish(w,id,'','')
  assert.equal((await activities()).size,1)
  await assert.rejects(getDocs(query(collection(c.db,'sportlife_feed'),limit(50))),{code:'permission-denied'})
  await assert.rejects(getDocs(collection(c.db,base+'/activities')),{code:'permission-denied'})
  await b.api.membership(id,false)
  assert.equal(await total(),1)
  await assert.rejects(getDocs(collection(b.db,base+'/activities')),{code:'permission-denied'})
  await b.api.withdraw(w.id)
  assert.equal((await activities()).size,0)
  await b.api.publish(w,'','','')
  await b.api.publish(w,'','','')
  const post=doc(c.db,'sportlife_feed/'+b.uid+'_'+w.id)
  await assert.rejects(getDoc(post),{code:'permission-denied'})
  await assert.rejects(updateDoc(post,{seconds:120}),{code:'permission-denied'})
  await b.api.withdraw(w.id)
  await assert.rejects(getDoc(post),{code:'permission-denied'})
  assert.equal((await getDoc(doc(b.db,path))).exists(),true)
  const open=randomUUID()
  await a.api.create({...club,id:open,closed:false})
  await Promise.all([b.api.membership(open,true),c.api.membership(open,true)])
  assert.equal((await getDoc(doc(a.db,'sportlife_clubs',open))).get('count'),3)
})
