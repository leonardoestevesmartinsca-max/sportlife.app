import assert from 'node:assert/strict'
import {initializeApp} from '@firebase/app'
import {connectFirestoreEmulator,getFirestore,doc,setDoc,updateDoc,collection,query,where,getDocsFromServer,serverTimestamp,terminate} from '@firebase/firestore'
function client(id){const db=getFirestore(initializeApp({projectId:'demo-feed'},id));connectFirestoreEmulator(db,'127.0.0.1',18662,{mockUserToken:{sub:id,email_verified:true}});return db}
const owner=client('owner'),viewer=client('viewer'),other=client('other')
const http='http://127.0.0.1:18662/v1/projects/demo-feed/databases/(default)/documents/'
async function seed(path,fields){const r=await fetch(http+path,{method:'PATCH',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({fields})});assert.ok(r.ok)}
const read=db=>getDocsFromServer(query(collection(db,'sportlife_messages'),where('athlete','==','owner')))
try{
 await seed('sportlife_directory/owner',{private:{booleanValue:false}})
 await setDoc(doc(owner,'sportlife_messages/owner_post'),{athlete:'owner',caption:'Teste',image:'',published:serverTimestamp()})
 assert.equal((await read(viewer)).size,1)
 await seed('sportlife_directory/owner',{private:{booleanValue:true}})
 await assert.rejects(read(viewer),{code:'permission-denied'})
 const path='feedAuthors/owner/followers/viewer'
 await setDoc(doc(viewer,path),{accepted:false})
 await assert.rejects(updateDoc(doc(viewer,path),{accepted:true}),{code:'permission-denied'})
 await updateDoc(doc(owner,path),{accepted:true})
 assert.equal((await read(viewer)).size,1)
 await assert.rejects(read(other),{code:'permission-denied'})
 await seed('sportlife_clubs/club',{owner:{stringValue:'owner'},description:{stringValue:'Antes'},closed:{booleanValue:false},lastMember:{stringValue:'owner'},count:{integerValue:'1'}})
 await updateDoc(doc(owner,'sportlife_clubs/club'),{description:'Depois'})
 await assert.rejects(updateDoc(doc(viewer,'sportlife_clubs/club'),{closed:true}),{code:'permission-denied'})
 console.log('OK feed público, privado, aprovação, isolamento e proprietário do clube')
}finally{await Promise.all([owner,viewer,other].map(terminate))}
