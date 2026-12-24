import type {Race,CommunityChallenge} from './race-model'
import {Bytes,documentId,getCountFromServer,getDocsFromServer,getDocFromServer,startAfter,type QueryDocumentSnapshot,type FirestoreError,updateDoc,writeBatch,deleteDoc,collection, doc, increment, limit, onSnapshot, orderBy, query, runTransaction, serverTimestamp, setDoc, where, type Firestore} from '@firebase/firestore'
import type {Club,ClubEvent,Workout,Post} from './model'
import type {Published} from './rankings'

export type SharedClub = Club & {owner:string; count:number}
type Failure=()=>void
const clubs='sportlife_clubs'
const feed='sportlife_feed'
export const feedCollections = ['sportlife_messages', 'sportlife_feed'] as const
export type FeedCollection = typeof feedCollections[number]
export type FeedEntry = {id:string, source:FeedCollection, text:string, edited?:boolean, image:string, time:number,
  activity?: Pick<Published,'workoutId'|'sport'|'seconds'|'distance'|'trace'>}
export type CommentTarget = Pick<FeedEntry,'source'|'id'> | {source:'club';id:string;club:string}
export function community(db:Firestore,uid:string) {
  const clubRef=(id:string)=>doc(db,clubs,id)
  const member=(id:string,user=uid)=>doc(clubRef(id),'members',user)
  const application=(id:string,user=uid)=>doc(clubRef(id),'requests',user)
  const shares=(id:string)=>id ? collection(clubRef(id),'activities') : collection(db,feed)
  const receipt=(id:string)=>doc(db,'sportlife_private_v1',uid,'shared',id)
  function commentsRef(target:CommentTarget) {
    const parent=target.source==='club'?doc(clubRef(target.club),'activities',target.id):doc(db,target.source,target.id)
    return collection(parent,'comments')
  }
  return {
    async profileCounts(){
      const incoming=getCountFromServer(query(collection(db,'feedAuthors',uid,'followers'),where('accepted','==',true)))
      const authors=await getDocsFromServer(query(collection(db,'feedAuthors'),orderBy(documentId()),limit(51)))
      const outgoing=await Promise.all(authors.docs.slice(0,50).filter(a=>a.id!==uid).map(a=>getDocFromServer(doc(a.ref,'followers',uid))))
      return {followers:(await incoming).data().count,following:outgoing.filter(d=>d.get('accepted')===true).length,partial:authors.size>50}
    },
    async readProfile(id:string){
      const snap=await getDocFromServer(doc(db,'feedAuthors',id))
      if(!snap.exists())return undefined
      const brief=await getDocFromServer(doc(db,'sportlife_profile_cards',id)).catch(()=>undefined)
      return {name:String(snap.get('name')||'Atleta'),private:snap.get('private')!==false,
        photo:brief?.get('photo') as string|undefined,age:brief?.get('age') as number|undefined,club:brief?.get('club') as string|undefined}
    },
    async birthday(){
      return (await getDocFromServer(doc(db,'sportlife_profile_birthdays',uid))).get('date') as string|undefined
    },
    setBirthday(date:string){return setDoc(doc(db,'sportlife_profile_birthdays',uid),{date})},
    publishProfileCard(photo:string,age:number|null,club:string){
      return setDoc(doc(db,'sportlife_profile_cards',uid),{photo,age,club})
    },
    async feedAuthors(extra:string[],size=11){
      const ref=collection(db,'feedAuthors')
      const list=await getDocsFromServer(query(ref,orderBy(documentId()),limit(size)))
      const docs=await Promise.all([...new Set(extra)].filter(id=>id&&!id.includes('/')&&!list.docs.some(d=>d.id===id)).map(id=>getDocFromServer(doc(ref,id))))
      return [...list.docs,...docs].filter(d=>d.exists()).map(d=>({id:d.id,name:String(d.get('name')||'Atleta'),private:d.get('private')!==false}))
    },
    async feedPage(source:FeedCollection,author:string,after?:QueryDocumentSnapshot){
      const batch=4
      const snap=await getDocsFromServer(query(collection(db,source),where('athlete','==',author),orderBy('published','desc'),orderBy(documentId(),'desc'),...(after?[startAfter(after)]:[]),limit(batch)))
      const rows=snap.docs.map(d=>({id:d.id,source,edited:!!d.get('updatedAt'),text:String(d.get('caption')||''),image:d.get('image')||'',time:d.get('published')?.toMillis()||0,activity:source===feed?d.data() as FeedEntry['activity']:undefined}))
      return {rows,after:snap.docs.at(-1),done:snap.size<batch}
    },
    async liked(row:FeedEntry){return (await getDocFromServer(doc(db,row.source,row.id,'likes',uid))).exists()},
    watchAuthors(cb:(v:{id:string,name:string,private?:boolean}[])=>void,fail:Failure){return onSnapshot(collection(db,'feedAuthors'),s=>cb(s.docs.map(d=>({id:d.id,name:d.get('name'),private:d.get('private')}))),fail)},
    watchFollowers(cb:(v:{id:string,accepted:boolean}[])=>void,fail:Failure){return onSnapshot(collection(db,'feedAuthors',uid,'followers'),s=>cb(s.docs.map(d=>({id:d.id,accepted:d.get('accepted')}))),fail)},
    approve(id:string){return updateDoc(doc(db,'feedAuthors',uid,'followers',id),{accepted:true})},
    unfollow(author:string,viewer=uid){return deleteDoc(doc(db,'feedAuthors',author,'followers',viewer))},
    follow(author:string,publicProfile=false){return setDoc(doc(db,'feedAuthors',author,'followers',uid),{accepted:publicProfile})},
    watchFollow(author:string,cb:(state:string)=>void,fail:Failure){return onSnapshot(doc(db,'feedAuthors',author,'followers',uid),s=>cb(s.exists()?(s.get('accepted')?'accepted':'pending'):'none'),fail)},
    watchLinked(source:FeedCollection,id:string,update:(row:(FeedEntry&{athlete:string})|undefined)=>void){
      return onSnapshot(doc(db,source,id),{includeMetadataChanges:true},snap=>{
        if(!snap.exists()||snap.metadata.fromCache){update(undefined);return}
        update({id,source,edited:!!snap.get('updatedAt'),athlete:snap.get('athlete'),time:snap.get('published')?.toMillis()||0,text:snap.get('caption'),image:snap.get('image')||'',
          activity:source===feed?snap.data() as FeedEntry['activity']:undefined})
      },()=>update(undefined))
    },
    watchLiked({source,id}:Pick<FeedEntry,'source'|'id'>,cb:(liked:boolean)=>void,fail:Failure) {
      return onSnapshot(doc(db,source,id,'likes',uid),{includeMetadataChanges:true},snap=>{
        if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites)cb(snap.exists())
      },fail)
    },
    like({source,id}:Pick<FeedEntry,'source'|'id'>,liked:boolean) {
      const ref=doc(db,source,id,'likes',uid)
      return liked?setDoc(ref,{created:serverTimestamp()}):deleteDoc(ref)
    },
    async likeCount({source,id}:Pick<FeedEntry,'source'|'id'>) {
      return (await getCountFromServer(collection(db,source,id,'likes'))).data().count
    },
    async comments(target:CommentTarget,cursor?:{after?:QueryDocumentSnapshot;legacy:boolean}):Promise<{rows:{id:string,author:string,text:string,time:number}[],next?:{after?:QueryDocumentSnapshot;legacy:boolean}}> {
      const ref=commentsRef(target)
      const legacy=cursor?.legacy===true
      const page=await getDocsFromServer(query(ref,...(legacy?[]:[orderBy('created','desc')]),orderBy(documentId(),'desc'),...(cursor?.after?[startAfter(cursor.after)]:[]),limit(20)))
      const rows=page.docs.filter(d=>!legacy||d.get('created')===undefined).map(d=>({id:d.id,author:String(d.get('author')||''),text:String(d.get('text')||''),time:d.get('created')?.toMillis?.()||0}))
      // Legacy documents without created are omitted by a Firestore orderBy on that field.
      const next=page.size===20?{after:page.docs.at(-1),legacy}:!legacy&&page.size===0&&!cursor?undefined:!legacy?{legacy:true}:undefined
      if(!legacy&&!cursor&&page.empty)return this.comments(target,{legacy:true})
      return {rows,next}
    },
    async comment(target:CommentTarget,text:string,operation=crypto.randomUUID()) {
      const ref=doc(commentsRef(target),operation)
      const existingTime=await runTransaction(db,async tx=>{
        const existing=await tx.get(ref)
        if(existing.exists()){
          if(existing.get('author')!==uid||existing.get('text')!==text)throw Error('O comentário já foi enviado com outro conteúdo.')
          return existing.get('created')?.toMillis()
        }
        tx.set(ref,{author:uid,text,created:serverTimestamp()})
        return undefined
      })
      return {id:ref.id,author:uid,text,time:existingTime??Date.now()}
    },
    async commentCount(target:CommentTarget) {
      return (await getCountFromServer(commentsRef(target))).data().count
    },
    editMessage(id:string,caption:string){return updateDoc(doc(db,'sportlife_messages',id),{caption,updatedAt:serverTimestamp()})},
    deleteMessage(id:string){return deleteDoc(doc(db,'sportlife_messages',id))},
    configureClub(id:string,name:string,description:string,closed:boolean,banner?:Uint8Array|null){
      const batch=writeBatch(db)
      batch.update(clubRef(id),{name,description,closed,...(banner!==undefined?{image:''}:{})})
      const ref=doc(clubRef(id),'brand','cover')
      if(banner)batch.set(ref,{content:Bytes.fromUint8Array(banner),type:'image/webp'})
      if(banner===null)batch.delete(ref)
      return batch.commit()
    },
    watchCover(id:string,cb:(url:string)=>void){return onSnapshot(doc(clubRef(id),'brand','cover'),s=>cb(s.exists()?'data:image/webp;base64,'+s.get('content').toBase64():''),()=>cb(''))},
    transferClub(id:string,owner:string){const batch=writeBatch(db);batch.update(member(id),{admin:false});batch.update(clubRef(id),{owner});return batch.commit()},
    retireClub(id:string){return setDoc(clubRef(id),{deleted:true})},
    watchClubs(update:(rows:SharedClub[])=>void,fail:Failure) {
      const listeners=new Map<string,()=>void>()
      const joined=new Set<string>()
      let rows:SharedClub[]=[]
      const emit=()=>update(rows.map(row=>({...row,joined:row.mine||joined.has(row.id)})))
      const off=onSnapshot(collection(db,clubs),{includeMetadataChanges:true},snapshot=>{
        if(snapshot.metadata.hasPendingWrites)return
        rows=snapshot.docs.filter(d=>!d.get('deleted')).map(d=>({...d.data(),id:d.id,mine:d.data().owner===uid}) as SharedClub)
        for(const [id,stop] of listeners) if(!rows.some(c=>c.id===id)){stop();listeners.delete(id);joined.delete(id)}
        for(const c of rows) if(!listeners.has(c.id)&&!c.mine) listeners.set(c.id,onSnapshot(member(c.id),{includeMetadataChanges:true},d=>{
          if(d.metadata.hasPendingWrites)return
          if(d.exists())joined.add(c.id);else joined.delete(c.id)
          emit()
        },fail))
        emit()
      },fail)
      return ()=>{off();listeners.forEach(stop=>stop())}
    },
    async create(c:Club) {
      const {name,sport,city,description,closed,cityId,uf,image}=c
      await runTransaction(db,async tx=>{
        tx.set(clubRef(c.id),{name,sport,city,description,...(cityId?{cityId,uf,image:image??''}:{}),closed:!!closed,count:1,owner:uid,lastMember:uid})
        tx.set(member(c.id),{since:serverTimestamp()})
      })
    },
    block(other:string){return setDoc(doc(db,'sportlife_directory',uid,'blocks',other),{since:serverTimestamp()})},
    post(post:Post){
      const ref=doc(db,'sportlife_messages',uid+'_'+post.id)
      return runTransaction(db,async tx=>{
        const current=await tx.get(ref)
        if(current.exists()){
          if(current.get('caption')!==post.text||current.get('image')!==(post.image||''))throw Error('Essa publicação já foi enviada. Atualize o Feed.')
          return
        }
        tx.set(doc(db,'feedAuthors',uid),{name:post.author.slice(0,80)},{merge:true})
        tx.set(ref,{athlete:uid,caption:post.text,image:post.image||'',published:serverTimestamp()})
        const chunks=JSON.stringify(post).match(/[\s\S]{1,140000}/gu)||[]
        chunks.forEach((content,i)=>tx.set(doc(db,'sportlife_private_v1',uid,'entries','posts_'+post.id+'_'+String(i).padStart(5,'0')),{content}))
      })
    },
    refuse(id:string,user:string){return deleteDoc(application(id,user))},
    request(id:string){return setDoc(application(id),{requested:serverTimestamp()})},
    membership(id:string,join:boolean,user=uid) {
      return runTransaction(db,async tx=>{

        const m=await tx.get(member(id,user))
        if(m.exists()===join)return
        if(join)tx.set(member(id,user),{since:serverTimestamp()})
        else tx.delete(member(id,user))
        if(user!==uid)tx.delete(application(id,user))
        tx.update(clubRef(id),{count:increment(join?1:-1),lastMember:user})
      })
    },
    watchRequests(id:string,update:(users:string[])=>void,fail:Failure) {
      return onSnapshot(collection(clubRef(id),'requests'),s=>update(s.docs.map(d=>d.id)),fail)
    },
    async canPublishRace(){
      return (await getDocFromServer(doc(db,'sportlife_event_publishers',uid))).get('enabled')===true
    },
    async upcomingRaces(today:string){
      const rows=await getDocsFromServer(query(collection(db,'sportlife_races'),where('day','>=',today),orderBy('day'),limit(100)))
      return rows.docs.map(d=>({...(d.data() as Omit<Race,'id'>),id:d.id}))
    },
    async race(id:string){
      const entry=await getDocFromServer(doc(db,'sportlife_races',id))
      return entry.exists()?{...(entry.data() as Omit<Race,'id'>),id}:undefined
    },
    async racePhoto(id:string){
      return (await getDocFromServer(doc(db,'sportlife_races',id,'media','cover'))).get('image') as string|undefined
    },
    createRace(race:Race,image:string){
      const {id,...data}=race
      const ref=doc(db,'sportlife_races',id)
      const batch=writeBatch(db)
      batch.set(ref,{...data,author:uid,created:serverTimestamp()})
      batch.set(doc(ref,'media','cover'),{image})
      return batch.commit()
    },
    async communityChallenges(today:string){
      const rows=await getDocsFromServer(query(collection(db,'sportlife_community_challenges'),where('end','>=',today),orderBy('end'),limit(50)))
      return rows.docs.map(d=>({...(d.data() as Omit<CommunityChallenge,'id'>),id:d.id}))
    },
    createCommunityChallenge(challenge:CommunityChallenge){
      const {id,...data}=challenge
      return setDoc(doc(db,'sportlife_community_challenges',id),{...data,author:uid,created:serverTimestamp()})
    },
    watchEvents(id:string,update:(events:ClubEvent[])=>void,fail:Failure) {
      const ref=id?collection(clubRef(id),'events'):collection(db,'sportlife_general_events')
      return onSnapshot(query(ref,orderBy('day'),limit(100)),snap=>update(snap.docs.map(d=>({...d.data(),id:d.id,club:id}) as ClubEvent)),fail)
    },
    createEvent(event:ClubEvent) {
      const {title,day,time,place}=event
      return setDoc(doc(clubRef(event.club),'events',event.id),{title,day,time,place,author:uid,created:serverTimestamp()})
    },
    watchAnswer(id:string,event:string,update:(answer:ClubEvent['rsvp'])=>void,fail:Failure) {
      return onSnapshot(doc(clubRef(id),'events',event,'rsvp',uid),s=>update(s.data()?.answer),fail)
    },
    answer(id:string,event:string,answer:string) {
      return setDoc(doc(clubRef(id),'events',event,'rsvp',uid),{answer})
    },
    watchRoster(id:string,update:(v:{id:string,admin:boolean}[])=>void,fail:Failure){
      return onSnapshot(collection(clubRef(id),'members'),snap=>update(snap.docs.map(d=>({id:d.id,admin:d.get('admin')===true}))),fail)
    },
    setClubAdmin(id:string,who:string,admin:boolean){
      return updateDoc(member(id,who),{admin,changedBy:uid,changedAt:serverTimestamp()})
    },
    watchMembers(id:string,update:(m:Map<string,number>)=>void,fail:Failure) {
      return onSnapshot(collection(clubRef(id),'members'),s=>update(new Map(s.docs.map(d=>[d.id,d.get('since')?.toMillis()??Infinity]))),fail)
    },
    watchFeed(id:string,update:(rows:Published[])=>void,fail:Failure,from?:number) {
      const ref=from===undefined?query(shares(id),orderBy('published','desc'),limit(50)):query(shares(id),where('completed','>=',from))
      return onSnapshot(ref,{includeMetadataChanges:true},s=>{
        if(s.metadata.hasPendingWrites)return
        update(s.docs.map(d=>({...d.data(),published:d.get('published').toMillis()}) as Published))
      },fail)
    },
    watchShares(workout:string,update:(ids:string[])=>void,fail:Failure) {
      return onSnapshot(receipt(workout),s=>update(s.data()?.targets??[]),fail)
    },
    async publish(w:Workout,id:string,caption:string,trace:string) {
      if(navigator.onLine===false)throw Error('offline')
      await runTransaction(db,async tx=>{
        const receiptDoc=await tx.get(receipt(w.id))
        const targets:string[]=receiptDoc.data()?.targets??[]
        if(targets.includes(id))return
        const ref=doc(shares(id),uid+'_'+w.id)
        tx.set(ref,{athlete:uid,workoutId:w.id,completed:Math.min(Date.parse(w.savedAt||w.date),Date.now()),sport:w.sport,
          seconds:w.seconds,distance:w.distance,caption,trace,published:serverTimestamp()})
        tx.set(receipt(w.id),{targets:[...targets,id]})
      })
    },
    async withdraw(workout:string,target?:string) {
      await runTransaction(db,async tx=>{
        const row=await tx.get(receipt(workout))
        const targets:string[]=row.data()?.targets??[]
        for(const id of targets)if(target===undefined||target===id)tx.delete(doc(shares(id),uid+'_'+workout))
        if(target===undefined)tx.delete(receipt(workout))
        else tx.set(receipt(workout),{targets:targets.filter(id=>id!==target)})
      })
    }
  }
}
