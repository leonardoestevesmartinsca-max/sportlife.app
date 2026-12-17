import { localDay } from '../../src/domain.mjs'
import { activeGrants, asc, byOwner, changed, desc, insert, many, one, owned, pick, removeRows, workoutView } from './shared.mjs'

async function visibleWorkout(db,id,user) {
  const row=await db.get('workouts',id)
  return row?.user_id===user ? row : null
}
const dayMatches=(day,start,month)=>!start || day>=start || Boolean(month && day.slice(0,7)===month.slice(0,7))
function groupDays(rows, dayOf, valueOf, field) {
  const result=new Map()
  for (const row of rows) {
    const day=dayOf(row)
    result.set(day,(result.get(day)??0)+valueOf(row))
  }
  return many([...result].map(([day,value])=>({day,[field]:value})))
}

const healthGeneration = async (db,user) => (await db.get('health_epochs',user))?.generation??0
const healthRows = async (db,user,filter=()=>true) => {
  const generation=await healthGeneration(db,user)
  return owned(db,'checkins',user,row=>(row.generation??0)===generation && filter(row))
}
async function currentCheckin(db,user,day) {
  const generation=await healthGeneration(db,user)
  const id=byOwner(user,day)
  const row=await db.get('checkins',id)
  return {id,generation,row:(row?.generation??0)===generation?row:null}
}

export const athleteOperations = {
  async profileReference(db,[user]) { return one(pick(await db.get('profiles',user),'user_id')) },
  async profileZone(db,[user]) { return one(pick(await db.get('profiles',user),'timezone')) },
  async profileDetails(db,[user]) {
    return one(pick(await db.get('profiles',user),'user_id display_name timezone private onboarded weight_kg sex height_cm discovery_source discovery_other'))
  },
  async profileUpdate(db,[user,display_name,timezone,isPrivate,updateWeight,weight_kg,sex,height_cm,discovery_source,discovery_other]) {
    const row=await db.get('profiles',user)
    if (!row || (!row.onboarded && !discovery_source)) return one(null)
    return one(db.set('profiles',user,{
      ...row,display_name,timezone,private:isPrivate??row.private,onboarded:true,
      weight_kg:updateWeight?weight_kg:row.weight_kg,
      ...(discovery_source&&{sex,height_cm,discovery_source,discovery_other}),
    }))
  },
  async panelPermission(db,[user]) { return changed(await db.get('panel_access',user)) },
  async sessionsList(db,[user,hash]) {
    const rows=await owned(db,'sessions',user,row=>row.expires_at>new Date())
    const visible=rows.map(row=>({...pick(row,'id created_at expires_at'),current:row.hash===hash}))
    return many(visible.sort((a,b)=>Number(b.current)-Number(a.current)||desc('created_at')(a,b)).slice(0,50))
  },
  async sessionRevoke(db,[id,user,current]) {
    const [row]=await owned(db,'sessions',user,entry=>entry.id===id)
    if (!row) return one(null)
    db.delete('sessions',row.hash)
    removeRows(db,'push_subscriptions',await db.find('push_subscriptions',['session_hash','==',row.hash]),subscription=>subscription.endpoint)
    return one({current:row.hash===current})
  },
  async postsList(db) {
    const rows=await db.orderedPage('community_posts',['status','==','published'],'created_at',null,30)
    return many(rows.map(row=>pick(row,'id author_id body created_at')))
  },
  async postCreate(db,[author_id,body]) {
    return one(pick(insert(db,'community_posts',{author_id,body,status:'published',version:1,created_at:new Date()}),'id body created_at'))
  },
  async postReportable(db,[id,user]) {
    const row=await db.get('community_posts',id)
    return changed(row?.status==='published' && row.author_id!==user)
  },
  async reportCreate(db,[post_id,reporter_id,reason_code]) {
    const id=byOwner(reporter_id,post_id)
    if (await db.get('community_reports',id)) return one(null)
    return one(db.set('community_reports',id,{id,post_id,reporter_id,reason_code,created_at:new Date(),resolved_at:null}))
  },
  async workoutsList(db,[user,sport,cursor]) {
    const last=cursor?await visibleWorkout(db,cursor,user):null
    if (cursor&&!last) return many([])
    const filters=[['user_id','==',user]]
    if(sport) filters.push(['sport','==',sport])
    const rows=await db.orderedPage('workouts',filters,'started_at',last,31)
    return many(rows.map(workoutView))
  },
  async workoutCreate(db,[id,user_id,sport,title,started_at,active_s,distance_m,ascent_m,source,quality_status,payload_hash,splits]) {
    if (await db.get('workouts',id)) return one(null)
    return one(workoutView(db.set('workouts',id,{id,user_id,sport,title,started_at,active_s,distance_m,ascent_m,source,
      quality_status,payload_hash,splits:JSON.parse(splits),calc_version:'haversine-v1',created_at:new Date()})))
  },
  async workoutIdempotency(db,[id,user]) {
    const row=await visibleWorkout(db,id,user)
    return one(row && {...workoutView(row),payload_hash:row.payload_hash})
  },
  async workoutRead(db,[id,user]) { return one(workoutView(await visibleWorkout(db,id,user))) },
  async workoutPointsCreate(db,[workout_id,user_id,payload]) {
    const points=JSON.parse(payload)
    for (let offset=0;offset<points.length;offset+=500) {
      const id=byOwner(workout_id,offset)
      db.set('workout_points',id,{id,workout_id,user_id,offset,points:points.slice(offset,offset+500)})
    }
    return many([])
  },
  async workoutPointsRead(db,[id,user]) {
    if (!await visibleWorkout(db,id,user)) return many([])
    const chunks=await db.find('workout_points',['workout_id','==',id],row=>row.user_id===user)
    return many(chunks.sort((a,b)=>a.offset-b.offset).flatMap(row=>row.points))
  },
  async workoutDelete(db,[id,user]) {
    if (!await visibleWorkout(db,id,user)) return one(null)
    db.delete('workouts',id)
    removeRows(db,'workout_points',await db.find('workout_points',['workout_id','==',id],row=>row.user_id===user))
    for(const entry of await owned(db,'schedule_entries',user,row=>row.workout_id===id))
      db.set('schedule_entries',entry.key,{...entry,workout_id:null})
    return changed(true)
  },
  async consentRead(db,[user]) { return one(await db.get('consent_current',byOwner(user,'health_processing'))) },
  async consentRecord(db,[user_id,purpose,version,action]) {
    const row=insert(db,'consent_events',{user_id,purpose,version,action,created_at:new Date()})
    db.set('consent_current',byOwner(user_id,purpose),row)
    return changed(true)
  },
  async checkinsErase(db,[user]) {
    const generation=await healthGeneration(db,user)+1
    db.set('health_epochs',user,{generation})
    db.set('health_purge_jobs',user,{user_id:user,generation})
    return changed(true)
  },
  async checkinLegacyWrite(db,[user_id,local_date,start,end,mood,region,side,pain,persistent,health_details]) {
    const {id,generation}=await currentCheckin(db,user_id,local_date)
    return one(db.set('checkins',id,{id,user_id,local_date,generation,sleep_start:new Date(start),sleep_end:new Date(end),mood,region,side,pain,persistent,health_details}))
  },
  async checkinsLegacyList(db,[user,before]) {
    const rows=await healthRows(db,user,row=>row.sleep_start && (!before||row.local_date<before))
    return many(rows.sort(desc('local_date')).slice(0,31).map(row=>({
      ...pick(row,'sleep_start sleep_end mood region side pain persistent'),local_date:new Date(row.local_date+'T00:00:00Z'),
    })))
  },
  async waterCreate(db,[id,user_id,amount_ml,local_date]) {
    if (await db.get('water_logs',id)) return one(null)
    db.set('water_logs',id,{id,user_id,amount_ml,local_date,created_at:new Date(),reversed_at:null})
    return one({id})
  },
  async waterIdempotency(db,[id,user]) {
    const row=await db.get('water_logs',id)
    return one(row?.user_id===user && {id,amount_ml:row.amount_ml,day:row.local_date})
  },
  async waterList(db,[user,day]) {
    const rows=await owned(db,'water_logs',user,row=>row.local_date===day)
    return many(rows.sort(desc('created_at')).map(row=>({id:row.id,ml:row.amount_ml,reversed_at:row.reversed_at})))
  },
  async waterReverse(db,[id,user]) {
    const row=await db.get('water_logs',id)
    if(row?.user_id!==user) return one(null)
    if (!row.reversed_at) db.set('water_logs',id,{...row,reversed_at:new Date()})
    return changed(true)
  },
  async checkinsHistory(db,[user,zone,start,month]) {
    const format=new Intl.DateTimeFormat('pt-BR',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
    const rows=await healthRows(db,user,row=>dayMatches(row.local_date,start,month))
    return many(rows.sort(desc('local_date')).map(row=>({
      ...pick(row,'mood region side pain persistent health_details'),day:row.local_date,
      bed:row.sleep_start?format.format(row.sleep_start):null,
      wake:row.sleep_end?format.format(row.sleep_end):null,
      hours:row.sleep_start?(row.sleep_end-row.sleep_start)/3600000:null,
    })))
  },
  async checkinRead(db,[user,day]) { return one((await currentCheckin(db,user,day)).row) },
  async healthPrefsRead(db,[user]) { return one(await db.get('health_preferences',user)) },
  async healthPrefsWrite(db,[user,sleepGoal,waterGoal,bodyModel]) {
    return one(db.set('health_preferences',user,{sleepGoal,waterGoal,bodyModel}))
  },
  async waterHistory(db,[user,start,month]) {
    const rows=await owned(db,'water_logs',user,row=> !row.reversed_at && dayMatches(row.local_date,start,month))
    return groupDays(rows,row=>row.local_date,row=>row.amount_ml,'ml')
  },
  async waterToday(db,[user,day]) {
    const rows=await owned(db,'water_logs',user,row=> !row.reversed_at && row.local_date===day)
    return many(rows.sort(asc('created_at')).map(row=>({id:row.id,ml:row.amount_ml})))
  },
  async trainingHistory(db,[user,zone,start,month]) {
    const dayOf=row=>localDay(row.started_at,zone)
    const rows=await owned(db,'workouts',user,row=>row.sport==='Corrida' && row.source==='gps'
      && row.quality_status==='verified' && dayMatches(dayOf(row),start,month))
    return groupDays(rows,dayOf,row=>row.distance_m,'metres')
  },
  async checkinPatch(db,[user_id,local_date,patch]) {
    const {id,generation,row}=await currentCheckin(db,user_id,local_date)
    return one(db.set('checkins',id,{id,user_id,local_date,generation,...row,health_details:{...row?.health_details,...patch}}))
  },
  async premiumCheck(db,[user]) { return changed((await activeGrants(db,user)).some(row=>row.entitlement==='premium_access')) },
  async configurationFlag(db,[key='manual_workout']) { return one(await db.get('flags',key)) },
  async configurationFlags(db) { return many(await db.find('flags')) },
  async configurationGrants(db,[user]) {
    return many([...new Set((await activeGrants(db,user)).map(row=>row.entitlement))].sort().map(entitlement=>({entitlement})))
  },
  async configurationSetting(db,[key='maintenance_message']) { return one(await db.get('settings',key)) },
}
