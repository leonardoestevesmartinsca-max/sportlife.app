import { randomUUID } from 'node:crypto'
import { active, byOwner, changed, desc, live, many, one, owned, remove, removeRows, scheduleView } from './shared.mjs'

function wallTime(day,time,zone) {
  const format=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',
    hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
  const wall=Date.parse(day+'T'+time+':00Z')
  // Offset candidates on either side of a transition cover repeated and missing local times.
  const offsets=new Set([-86400000,0,86400000].map(delta=>{
    const utc=wall+delta
    return Date.parse(format.format(utc).replace(' ','T')+'Z')-utc
  }))
  const candidates=[...offsets].map(offset=>new Date(wall-offset))
    .filter(value=>format.format(value).slice(0,16)===day+' '+time)
  return candidates.sort((a,b)=>b-a)[0]
}
async function guard(db,area,user_id) {
  const key=byOwner(user_id,area)
  const current=await db.get('account_guards',key)
  db.set('account_guards',key,{id:key,user_id,version:(current?.version??0)+1})
}
const scheduleOrder=(a,b)=>a.activity_day.localeCompare(b.activity_day) ||
  a.activity_time.localeCompare(b.activity_time) || a.id.localeCompare(b.id)
const pushValues=(user_id,session_hash,endpoint,public_key,auth_secret,vapid_public_key)=>(
  {user_id,session_hash,endpoint,public_key,auth_secret,vapid_public_key}
)
const isSameKeys=(a,b)=>a.public_key===b.public_key && a.auth_secret===b.auth_secret && a.vapid_public_key===b.vapid_public_key

export const scheduleOperations={
  async onlinePush(db,[key]) {
    const row=await db.get('push_worker_health',key)
    return changed(row?.seen_at>=new Date(Date.now()-90000))
  },
  async scheduleTime(_db,[day,time,zone]) {
    const instant=wallTime(day,time,zone)
    return one({instant,valid:Boolean(instant)})
  },
  async scheduleWorkout(db,[user,id,sport]) {
    const row=await db.get('workouts',id)
    return changed(row?.user_id===user&&row.sport===sport)
  },
  async scheduleList(db,[user]) { return many((await owned(db,'schedule_entries',user)).sort(scheduleOrder).map(scheduleView)) },
  async scheduleCount(db,[user,ids]) {
    await guard(db,'schedule',user)
    const rows=await owned(db,'schedule_entries',user)
    return one({total:rows.length,existing:rows.filter(row=>ids.includes(row.id)).length})
  },
  async scheduleCreate(db,[user_id,id,title,sport,activity_day,activity_time,timezone,starts_at,minutes,done,plan_id,workout_id]) {
    const key=byOwner(user_id,id)
    if (await db.get('schedule_entries',key)) return one(null)
    const now=new Date()
    return one(scheduleView(db.set('schedule_entries',key,{id,key,user_id,title,sport,activity_day,activity_time,
      timezone,starts_at,minutes,done,plan_id,workout_id,timing_changed_at:now,updated_at:now})))
  },
  async scheduleRead(db,[user,id]) { return one(scheduleView(await db.get('schedule_entries',byOwner(user,id)))) },
  async scheduleUpdate(db,[user,id,title,sport,activity_day,activity_time,starts_at,minutes,done,plan_id,workout_id]) {
    const key=byOwner(user,id), row=await db.get('schedule_entries',key)
    if(!row)return one(null)
    const now=new Date()
    const changedTime=+row.starts_at!==+starts_at || (row.done && !done)
    return one(scheduleView(db.set('schedule_entries',key,{
      ...row,title,sport,activity_day,activity_time,starts_at,minutes,done,plan_id,workout_id,
      timing_changed_at:changedTime?now:row.timing_changed_at,updated_at:now,
    })))
  },
  async scheduleDelete(db,[user,id]) { return changed(await remove(db,'schedule_entries',byOwner(user,id))) },
  async pushSubscriptionStatus(db,[user,endpoint,key,hash]) {
    const row=await db.get('push_subscriptions',endpoint)
    return changed(row?.user_id===user && row.vapid_public_key===key && row.session_hash===hash)
  },
  async pushSubscriptionUpdate(db,params) {
    const next=pushValues(...params)
    const row=await db.get('push_subscriptions',next.endpoint)
    if (row?.user_id!==next.user_id) return one(null)
    return changed(db.set('push_subscriptions',next.endpoint,{
      ...row,...next,registered_at:isSameKeys(row,next)?row.registered_at:new Date(),
    }))
  },
  async pushSubscriptionCount(db,[user]) {
    await guard(db,'subscriptions',user)
    const rows=await owned(db,'push_subscriptions',user)
    return one({count:rows.length})
  },
  async pushSubscriptionCreate(db,params) {
    const next=pushValues(...params)
    if(await db.get('push_subscriptions',next.endpoint))return one(null)
    return changed(db.set('push_subscriptions',next.endpoint,{id:randomUUID(),...next,registered_at:new Date()}))
  },
  async pushSubscriptionDelete(db,[user,endpoint]) {
    const row=await db.get('push_subscriptions',endpoint)
    if(row?.user_id!==user)return one(null)
    db.delete('push_subscriptions',endpoint)
    return changed(true)
  },
}

const deliveryKey=(user,activity,subscription,starts,lead)=>byOwner(user,activity,subscription,starts.toISOString(),lead)
async function eligible(db,activity,subscription,key,at,lead) {
  const due=+at-lead*60000
  if (!activity || activity.done || +activity.starts_at!==+at || +activity.timing_changed_at>due ||
      subscription?.user_id!==activity.user_id || subscription.vapid_public_key!==key || +subscription.registered_at>due) return false
  const [account,session]=await Promise.all([db.get('accounts',activity.user_id),db.get('sessions',subscription.session_hash)])
  return active(account) && live(session) && session.user_id===activity.user_id
}
export const pushOperations={
  async pushHeartbeat(db,[vapid_public_key]) {
    return changed(db.set('push_worker_health',vapid_public_key,{vapid_public_key,seen_at:new Date()}))
  },
  async pushClaim(db,[key,now,grace]) {
    const candidates=[]
    for (const lead of [60,30]) {
      const activities=await db.find('schedule_entries',[
        ['starts_at','>',new Date(+now+(lead*60-grace)*1000)],['starts_at','<=',new Date(+now+lead*60000)],
      ],row=>!row.done)
      for (const activity of activities) candidates.push({lead,activity,due:+activity.starts_at-lead*60000})
    }
    candidates.sort((a,b)=>a.due-b.due||scheduleOrder(a.activity,b.activity))
    const subscriptions=new Map(), rows=[]
    for (const {lead,activity} of candidates) {
      const {user_id,starts_at,id:activity_id}=activity
      if(!subscriptions.has(user_id)) subscriptions.set(user_id,await owned(db,'push_subscriptions',user_id))
      for(const subscription of subscriptions.get(user_id)){
        if (!await eligible(db,activity,subscription,key,starts_at,lead)) continue
        const id=deliveryKey(user_id,activity_id,subscription.id,starts_at,lead)
        if (await db.get('push_deliveries',id)) continue
        rows.push(db.set('push_deliveries',id,{id,user_id,activity_id,subscription_id:subscription.id,starts_at,
          lead_minutes:lead,outcome:'claimed'}))
        if(rows.length===20) return many(rows)
      }
    }
    return many(rows)
  },
  async pushPayload(db,[user,id,subscriptionId,at,lead,key]) {
    const activity=await db.get('schedule_entries',byOwner(user,id))
    const [sub]=await db.find('push_subscriptions',['id','==',subscriptionId])
    if (!await eligible(db,activity,sub,key,at,lead)) return one(null)
    return one({title:activity.title,sport:activity.sport,day:activity.activity_day,time:activity.activity_time,timezone:activity.timezone,
      starts_at:activity.starts_at,endpoint:sub.endpoint,public_key:sub.public_key,auth_secret:sub.auth_secret})
  },
  async pushSubscriptionGone(db,[id,endpoint,publicKey,auth]) {
    const row=await db.get('push_subscriptions',endpoint)
    if(row?.id!==id||row.public_key!==publicKey||row.auth_secret!==auth)return one(null)
    db.delete('push_subscriptions',endpoint)
    return changed(true)
  },
  async pushOutcome(db,[user,id,sub,at,lead,outcome]) {
    return changed(await db.patch('push_deliveries',deliveryKey(user,id,sub,at,lead),{outcome}))
  },
  async pushCleanup(db) {
    const rows=await db.find('push_deliveries',['starts_at','<',new Date(Date.now()-30*86400000)])
    return removeRows(db,'push_deliveries',rows.sort(desc('starts_at')).slice(-100))
  },
}
