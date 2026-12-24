import {community} from '../src/cloud-social.ts'
import assert from 'node:assert/strict'
import {initializeApp} from '@firebase/app'
import {connectFirestoreEmulator,getFirestore,doc,setDoc,updateDoc,collection,query,where,getDocsFromServer,getDocFromServer,getCountFromServer,deleteDoc,serverTimestamp,terminate} from '@firebase/firestore'
function client(id){const db=getFirestore(initializeApp({projectId:'demo-feed'},id));connectFirestoreEmulator(db,'127.0.0.1',18662,{mockUserToken:{sub:id,email_verified:true}});return db}
const owner=client('owner'),viewer=client('viewer'),other=client('other')
const http='http://127.0.0.1:18662/v1/projects/demo-feed/databases/(default)/documents/'
async function seed(path,fields){const r=await fetch(http+path,{method:'PATCH',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({fields})});assert.ok(r.ok)}
const read=db=>getDocsFromServer(query(collection(db,'sportlife_messages'),where('athlete','==','owner')))
try{
 await seed('sportlife_directory/owner',{private:{booleanValue:false}})
 await setDoc(doc(owner,'sportlife_messages/owner_post'),{athlete:'owner',caption:'Teste',image:'',published:serverTimestamp()})
 assert.equal((await read(viewer)).size,1)
 await setDoc(doc(owner,'feedAuthors/owner'),{name:'Atleta',private:false})
 const like='sportlife_messages/owner_post/likes/viewer'
 await setDoc(doc(viewer,like),{created:serverTimestamp()})
 await assert.rejects(setDoc(doc(viewer,like),{created:serverTimestamp()}),{code:'permission-denied'})
 assert.equal((await getCountFromServer(collection(owner,'sportlife_messages/owner_post/likes'))).data().count,1)
 await deleteDoc(doc(viewer,like))
 assert.equal((await getCountFromServer(collection(owner,'sportlife_messages/owner_post/likes'))).data().count,0)
 const ownerService=community(owner,'owner')
 const demoPost={id:'retry1',author:'Atleta',text:'Publicação de homologação'}
 await ownerService.post(demoPost)
 await ownerService.post(demoPost)
 await assert.rejects(ownerService.post({...demoPost,text:'Outro conteúdo'}))
 assert.equal((await ownerService.feedPage('sportlife_messages','owner')).rows.filter(r=>r.id==='owner_retry1').length,1)
 await ownerService.deleteMessage('owner_retry1')
 await assert.rejects(ownerService.post({...demoPost,id:'foto',image:'data:image/webp;base64,'+'A'.repeat(266667)}),{code:'permission-denied'})
 const privateEntry='sportlife_private_v1/owner/entries/'
 for(const key of ['workouts_teste_00000','goals_teste_00000','planProgress_teste_00000']){
   await setDoc(doc(owner,privateEntry+key),{content:'{}'})
   await assert.rejects(getDocFromServer(doc(viewer,privateEntry+key)),{code:'permission-denied'})
   await assert.rejects(setDoc(doc(viewer,privateEntry+key),{content:'{}'}),{code:'permission-denied'})
 }
 await assert.rejects(setDoc(doc(viewer,'sportlife_profile_birthdays','owner'),{date:'2000-01-01'}),{code:'permission-denied'})
 await ownerService.setBirthday('1995-05-15')
 assert.equal(await ownerService.birthday(),'1995-05-15')
 await assert.rejects(community(viewer,'viewer').setBirthday('dados extras'),{code:'permission-denied'})
 await assert.rejects(getDocFromServer(doc(viewer,'sportlife_profile_birthdays','owner')),{code:'permission-denied'})
 await assert.rejects(getDocsFromServer(collection(viewer,'sportlife_profile_birthdays')),{code:'permission-denied'})
 await ownerService.publishProfileCard('',30,'')
 assert.equal((await community(viewer,'viewer').readProfile('owner')).age,30)
 await assert.rejects(ownerService.publishProfileCard('',17,''),{code:'permission-denied'})
 await assert.rejects(ownerService.publishProfileCard('',30,'inexistente'),{code:'permission-denied'})
 const race={id:'race1',title:'Prova no parque',day:'2027-01-01',time:'07:30',city:'Cidade teste',venue:'Parque',description:'Largada na entrada principal.',sports:['Corrida','Caminhada'],lat:-23.5,lon:-46.6,athletes:32,photoCredit:'Organização',registrationUrl:'https://example.org/inscricoes'}
 const image='data:image/webp;base64,UklGRg=='
 const regular=community(viewer,'viewer')
 assert.equal(await regular.canPublishRace(),false)
 await assert.rejects(regular.createRace(race,image),{code:'permission-denied'})
 await assert.rejects(setDoc(doc(viewer,'sportlife_event_publishers','viewer'),{enabled:true}),{code:'permission-denied'})
 await seed('sportlife_event_publishers/owner',{enabled:{booleanValue:true}})
 assert.equal(await ownerService.canPublishRace(),true)
 await ownerService.createRace(race,image)
 assert.equal((await regular.upcomingRaces('2027-01-01'))[0].athletes,32)
 assert.equal(await regular.racePhoto(race.id),image)
 await assert.rejects(ownerService.createRace({...race,id:'badGps',lat:91},image),{code:'permission-denied'})
 const challenge={id:'challenge1',title:'Treine no fim de semana',description:'Faça duas caminhadas.',sport:'Caminhada',start:'2027-01-01',end:'2027-01-03',target:2}
 await regular.createCommunityChallenge(challenge)
 assert.equal((await ownerService.communityChallenges('2027-01-01'))[0].title,challenge.title)
 await assert.rejects(updateDoc(doc(other,'sportlife_community_challenges',challenge.id),{target:50}),{code:'permission-denied'})
 const comment='sportlife_messages/owner_post/comments/first'
 const service=community(viewer,'viewer')
 const message={source:'sportlife_messages',id:'owner_post'}
 await community(owner,'owner').editMessage(message.id,'a'.repeat(500))
 await assert.rejects(community(owner,'owner').editMessage(message.id,'a'.repeat(501)),{code:'permission-denied'})
 await assert.rejects(service.editMessage(message.id,'Outro autor'),{code:'permission-denied'})
 await assert.rejects(service.comment(message,'Parabéns!'),{code:'permission-denied'})
 await assert.rejects(ownerService.comment(message,'Obrigado!'),{code:'permission-denied'})
 const oldComment={author:{stringValue:'viewer'},text:{stringValue:'Parabéns!'},created:{timestampValue:'2026-01-01T00:00:00Z'}}
 await seed(comment,oldComment)
 assert.equal((await service.comments(message)).rows[0].text,'Parabéns!')
 assert.equal(await service.likeCount(message),0)
 await seed('sportlife_feed/owner_training',{athlete:{stringValue:'owner'}})
 const activity={source:'sportlife_feed',id:'owner_training'}
 await assert.rejects(service.comment(activity,'Bom treino!'),{code:'permission-denied'})
 await seed('sportlife_feed/owner_training/comments/first',{...oldComment,text:{stringValue:'Bom treino!'}})
 assert.equal((await service.comments(activity)).rows[0].text,'Bom treino!')
 assert.equal((await getDocsFromServer(query(collection(viewer,'sportlife_feed'),where('athlete','==','owner')))).size,1)
 await assert.rejects(setDoc(doc(viewer,comment+'2'),{author:'viewer',text:'  ',created:serverTimestamp()}),{code:'permission-denied'})
 const publicFollow='feedAuthors/owner/followers/other'
 await setDoc(doc(other,publicFollow),{accepted:true})
 await deleteDoc(doc(other,publicFollow))
 await seed('sportlife_directory/owner',{private:{booleanValue:true}})
 await assert.rejects(getDocFromServer(doc(viewer,'sportlife_profile_cards','owner')),{code:'permission-denied'})
 await assert.rejects(service.comments(activity),{code:'permission-denied'})
 await assert.rejects(read(viewer),{code:'permission-denied'})
 await assert.rejects(getDocsFromServer(collection(viewer,'sportlife_messages/owner_post/comments')),{code:'permission-denied'})
 await assert.rejects(setDoc(doc(other,publicFollow),{accepted:true}),{code:'permission-denied'})
 const path='feedAuthors/owner/followers/viewer'
 await setDoc(doc(viewer,path),{accepted:false})
 await assert.rejects(updateDoc(doc(viewer,path),{accepted:true}),{code:'permission-denied'})
 await updateDoc(doc(owner,path),{accepted:true})
 assert.equal((await read(viewer)).size,1)
 assert.equal((await getDocsFromServer(collection(viewer,'sportlife_messages/owner_post/comments'))).size,1)
 await assert.rejects(read(other),{code:'permission-denied'})
 await seed('sportlife_clubs/club',{name:{stringValue:'Clube teste'},owner:{stringValue:'owner'},description:{stringValue:'Antes'},closed:{booleanValue:false},lastMember:{stringValue:'owner'},count:{integerValue:'1'}})
 await updateDoc(doc(owner,'sportlife_clubs/club'),{description:'Depois'})
 await assert.rejects(updateDoc(doc(viewer,'sportlife_clubs/club'),{closed:true}),{code:'permission-denied'})
 const clubActivity={source:'club',club:'club',id:'owner_training'}
 await seed('sportlife_clubs/club/activities/owner_training',{athlete:{stringValue:'owner'}})
 await seed('sportlife_clubs/club/members/viewer',{since:{timestampValue:'2026-01-01T00:00:00Z'}})
 await assert.rejects(service.comment(clubActivity,'Bom treino, equipe!'),{code:'permission-denied'})
 await seed('sportlife_clubs/club/activities/owner_training/comments/first',oldComment)
 assert.equal((await service.comments(clubActivity)).rows[0].id,'first')
 assert.equal(await service.commentCount(clubActivity),1)
 await assert.rejects(community(other,'other').comment(clubActivity,'Sem vínculo'),{code:'permission-denied'})
 await assert.rejects(community(other,'other').comments(clubActivity),{code:'permission-denied'})
 await seed('sportlife_directory/owner/blocks/viewer',{since:{timestampValue:'2026-01-01T00:00:00Z'}})
 await assert.rejects(service.comments(clubActivity),{code:'permission-denied'})
 await seed('sportlife_clubs/club/members/owner',{since:{timestampValue:'2026-01-01T00:00:00Z'}})
 const manager=community(owner,'owner')
 await manager.configureClub('club','Clube teste','Fechado',true)
 await assert.rejects(manager.membership('club',true,'other'),{code:'permission-denied'})
 await community(other,'other').request('club')
 await assert.rejects(community(other,'other').membership('club',true),{code:'permission-denied'})
 await manager.membership('club',true,'other')
 await manager.setClubAdmin('club','other',true)
 await assert.rejects(community(other,'other').setClubAdmin('club','viewer',true),{code:'permission-denied'})
 const event={club:'club',id:'evento',title:'Corrida',place:'Parque',time:'07:00',day:'2027-01-01'}
 await manager.createEvent(event)
 await service.answer('club','evento','Vou')
 await assert.rejects(service.createEvent({...event,id:'outro'}),{code:'permission-denied'})
 await manager.configureClub('club','Clube teste','Público',false,new Uint8Array([1,2,3]))
 await assert.rejects(service.configureClub('club','Outro','Outro',true),{code:'permission-denied'})
 await assert.rejects(manager.transferClub('club','ausente'),{code:'permission-denied'})
 await manager.transferClub('club','viewer')
 await assert.rejects(manager.retireClub('club'),{code:'permission-denied'})
 await service.retireClub('club')
 await assert.rejects(service.commentCount(clubActivity),{code:'permission-denied'})
 await setDoc(doc(owner,'feedAuthors/owner'),{name:'Atleta',private:true})
 for(let i=0;i<13;i++)await ownerService.post({...demoPost,id:'cursor'+i})
 let cursor
 const unique=new Set()
 for(let n=0;n<4;n++){
   const page=await ownerService.feedPage('sportlife_messages','owner',cursor)
   cursor=page.after
   for(const row of page.rows){assert.ok(!unique.has(row.id));unique.add(row.id)}
 }
 assert.equal(unique.size,14)
 console.log('OK novas gravações de comentários negadas e dados antigos preservados')
}finally{await Promise.all([owner,viewer,other].map(terminate))}
