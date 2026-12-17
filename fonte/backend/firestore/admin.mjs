import { randomUUID } from 'node:crypto'
import { localDay, offsetDay } from '../../src/domain.mjs'
import { currentAccountStatus } from '../identity.mjs'
import { authOperations } from './auth.mjs'
import { byOwner, changed, desc, asc, insert, later, live, many, one, paged, pick, removeRows } from './shared.mjs'

const staff = 'admin_principals'
const sessions = 'admin_sessions'
const challenges = 'admin_challenges'
const refresh = 'admin_refresh_tokens'
const invites = 'admin_invites'
const audit = 'admin_audit'
const replay = 'admin_idempotency'
const minutes = n => n*60000
const bound = (date,interval)=>new Date(Math.min(+date,Date.now()+interval))
const statusOf=row=>currentAccountStatus(row.access_status,row.suspended_until)
const closed={closed_at:null,enrollment_seed:null,enrollment_password_digest:null,enrollment_hash:null}
const editable={flags:['description','enabled','rollout'],plans:['name','amount_cents','promo_cents','interval_months','entitlements'],settings:['value']}

async function first(db,collection,field,value,filter) {
  return (await db.find(collection,[field,'==',value],filter))[0]
}
async function staffByEmail(db,email) {
  const record=await db.get('admin_email',email)
  return record && db.get(staff,record.id)
}
async function updateSession(db,id,fields) { return changed(await db.patch(sessions,id,fields)) }
function inviteClose(db,row) {
  return db.set(invites,row.id,{...row,closed_at:new Date(),enrollment_seed:null,enrollment_hash:null,enrollment_password_digest:null})
}
async function newPrincipal(db,fields,id) {
  if(await db.get('admin_email',fields.staff_email)) return null
  const row=id?await db.get(staff,id):null
  if(id && (!row||row.active||row.staff_email||row.role!==fields.role)) return null
  const record={id:id??randomUUID(),created_at:row?.created_at??new Date(),...fields,active:true,last_totp_step:-1,version:(row?.version??0)+1}
  db.set(staff,record.id,record)
  db.set('admin_email',record.staff_email,{id:record.id})
  return record
}
function resourceFields(collection) {
  if (!Object.hasOwn(editable,collection)) throw new Error('Recurso administrativo inválido.')
  return editable[collection]
}
function saveResource(db,collection,record) {
  return db.set(collection,record.key,{
    ...record,version:(record.version??0)+1,updated_at:new Date(),
  })
}
async function adminAccount(db,row) {
  return row && {...pick(row,'id email created_at suspended_until admin_version'),
    display_name:(await db.get('profiles',row.id))?.display_name??null,status:statusOf(row)}
}
const brazil='America/Sao_Paulo'
const today=()=>localDay(new Date(),brazil)
const since=(day,count)=>offsetDay(day,1-count)
const dayCount=(rows,field,start)=>rows.filter(row=>localDay(row[field],brazil)>=start)

export const adminOperations={
  async adminAccess(db,[hash]) {
    const row=await first(db,sessions,'access_hash',hash)
    const now=new Date()
    if(!live(row,now)||row.revoked_at||row.access_until<=now||row.idle_until<=now)return one(null)
    const person=await db.get(staff,row.principal_id)
    return one(person && {...pick(person,'id role active display_name'),session_id:row.id,step_up_until:row.step_up_until})
  },
  async adminIdleBump(db,[id]) {
    const row=await db.get(sessions,id)
    return row && !row.revoked_at ? updateSession(db,id,{idle_until:bound(row.expires_at,minutes(30))}) : one(null)
  },
  async adminReplayRead(db,[actor,key]) { return one(await db.get(replay,byOwner(actor,key))) },
  async adminReplayWrite(db,[actor,key,fingerprint,response]) {
    return changed(db.set(replay,byOwner(actor,key),{actor_id:actor,request_key:key,fingerprint,response,created_at:new Date()}))
  },
  async staffByEmail(db,[email]) { return one(await staffByEmail(db,email)) },
  async expiredChallenges(db,[principal]) {
    const rows=await db.find(challenges,['principal_id','==',principal],row=>!live(row))
    return removeRows(db,challenges,rows)
  },
  async challengeCreate(db,[hash,principal_id]) {
    return changed(db.set(challenges,hash,{id:hash,principal_id,expires_at:later(minutes(3)),attempts:0}))
  },
  async challengePrincipal(db,[hash]) {
    const row=await db.get(challenges,hash)
    if(!live(row)||row.attempts>=5)return one(null)
    const person=await db.get(staff,row.principal_id)
    return one(person && {...pick(person,'id role active totp_secret'),attempts:row.attempts})
  },
  async challengeFail(db,[hash]) {
    const row=await db.get(challenges,hash)
    return changed(row && db.set(challenges,hash,{...row,attempts:row.attempts+1}))
  },
  async challengeRemove(db,[hash]) { db.delete(challenges,hash);return changed(true) },
  async invitationRead(db,[hash]) {
    return one(await first(db,invites,'token_hash',hash,row=>row.staff_email&&!row.closed_at&&live(row)&&!row.enrollment_hash))
  },
  async invitationEnroll(db,[id,enrollment_hash,enrollment_seed,enrollment_password_digest]) {
    return changed(await db.patch(invites,id,{enrollment_hash,enrollment_seed,enrollment_password_digest,enrollment_until:later(minutes(10)),attempts:0}))
  },
  async enrollmentRead(db,[hash]) {
    return one(await first(db,invites,'enrollment_hash',hash,row=>!row.closed_at&&live(row)&&row.enrollment_until>new Date()
      &&row.attempts<5&&row.staff_email&&row.enrollment_password_digest))
  },
  async staffCreate(db,[staff_email,display_name,password_digest,totp_secret,role]) {
    return one(await newPrincipal(db,{staff_email,display_name,password_digest,totp_secret,role}))
  },
  async staffMigrate(db,[staff_email,display_name,password_digest,totp_secret,role,id]) {
    return one(await newPrincipal(db,{staff_email,display_name,password_digest,totp_secret,role},id))
  },
  async invitationFail(db,[id]) {
    const row=await db.get(invites,id)
    if(!row)return one(null)
    const next={...row,attempts:row.attempts+1}
    return changed(next.attempts>=5?inviteClose(db,next):db.set(invites,id,next))
  },
  async invitationClose(db,[id]) {
    const row=await db.get(invites,id)
    return changed(row&&inviteClose(db,row))
  },
  async refreshRead(db,[hash]) {
    const token=await db.get(refresh,hash)
    const row=token && await db.get(sessions,token.session_id)
    const person=row && await db.get(staff,row.principal_id)
    return one(person && {...pick(person,'id role active'),...pick(row,'revoked_at expires_at idle_until'),session_id:row.id,used_at:token.used_at})
  },
  async adminRevoke(db,[id]) { return updateSession(db,id,{revoked_at:new Date()}) },
  async refreshUsed(db,[hash]) { return changed(await db.patch(refresh,hash,{used_at:new Date()})) },
  async adminAccessRotate(db,[id,access_hash]) {
    const row=await db.get(sessions,id)
    return row ? updateSession(db,id,{access_hash,access_until:bound(row.expires_at,minutes(15)),idle_until:bound(row.expires_at,minutes(30))}) : one(null)
  },
  async refreshCreate(db,[hash,session_id]) { return changed(db.set(refresh,hash,{id:hash,session_id,used_at:null})) },
  async principalRead(db,[id]) { return one(await db.get(staff,id)) },
  async adminStepUp(db,[id]) {
    return one(pick(await db.patch(sessions,id,{step_up_until:later(minutes(10))}),'step_up_until'))
  },
  async dashboardAccounts(db,[days]) {
    const rows=await db.find('accounts')
    const day=today(), fresh=dayCount(rows,'created_at',since(day,days)).length
    return one({total:rows.length,new:fresh,previous:dayCount(rows,'created_at',since(day,2*days)).length-fresh,
      restricted:rows.filter(row=>statusOf(row)!=='active').length})
  },
  async dashboardActivities(db,[days]) {
    const rows=dayCount(await db.find('workouts'),'started_at',since(today(),days))
    const counts=new Map()
    for(const row of rows)counts.set(row.sport,(counts.get(row.sport)??0)+1)
    return many([...counts].map(([sport,total])=>({sport,total})).sort((a,b)=>b.total-a.total||a.sport.localeCompare(b.sport)))
  },
  async dashboardFlags(db) { return one({enabled:(await db.find('flags',['enabled','==',true])).length}) },
  async dashboardReports(db) { return one({pending:(await db.find('community_reports',['resolved_at','==',null])).length}) },
  async dashboardTrend(db,[days]) {
    const day=today()
    const counts=new Map(Array.from({length:days},(_,i)=>[offsetDay(day,i-days+1),0]))
    const rows=dayCount(await db.find('accounts'),'created_at',since(day,days))
    for(const row of rows){
      const key=localDay(row.created_at,brazil)
      if(counts.has(key)) counts.set(key,counts.get(key)+1)
    }
    return many([...counts].map(([day,total])=>({day,total})))
  },
  async dashboardActive(db) {
    const config=await db.get('settings','active_days')
    const rows=await db.find('workouts',['started_at','>=',new Date(Date.now()-(config?.value??30)*86400000)])
    return one({active:new Set(rows.map(row=>row.user_id)).size})
  },
  async adminAccountsList(db,[text,status,cursor,limit]) {
    if(!text&&!status){
      const last=cursor?await db.get('accounts',cursor):null
      if(cursor&&!last)return many([])
      const entries=await db.orderedPage('accounts',null,'created_at',last,limit)
      return many(await Promise.all(entries.map(row=>adminAccount(db,row))))
    }
    const rows=await db.find('accounts',null,row=>!status||statusOf(row)===status)
    if(!text) return many(await Promise.all((await paged(db,'accounts',rows,'created_at',cursor,limit)).map(row=>adminAccount(db,row))))
    const term=text.toLowerCase(), shaped=await Promise.all(rows.map(row=>adminAccount(db,row)))
    const matching=shaped.filter(row=>row.email.toLowerCase()===term||row.id===text||row.display_name?.toLowerCase().includes(term))
    return many(await paged(db,'accounts',matching,'created_at',cursor,limit))
  },
  async adminAccountRead(db,[id]) { return one(await adminAccount(db,await db.get('accounts',id))) },
  async adminAccountTimeline(db,[id]) {
    const rows=await db.find(audit,['resource_id','==',id],row=>row.result==='success'&&row.action.startsWith('users:'))
    return many(rows.sort(desc('occurred_at')).slice(0,25).map(row=>pick(row,'occurred_at action reason after_state')))
  },
  async adminAccountStatus(db,[id]) {
    const row=await db.get('accounts',id)
    return one(row && {id,status:statusOf(row),suspended_until:row.suspended_until,version:row.admin_version,administrator:Boolean(await db.get(staff,id))})
  },
  async adminAccountStateUpdate(db,[id,access_status,until]) {
    const row=await db.get('accounts',id)
    if(!row)return one(null)
    const next=db.set('accounts',id,{...row,access_status,suspended_until:until?new Date(until):null,admin_version:row.admin_version+1})
    return one({status:next.access_status,suspended_until:next.suspended_until,version:next.admin_version})
  },
  async athleteSessionsRevoke(db,args) { return authOperations.sessionsRemove(db,args) },
  async principalsList(db) {
    const rows=await db.find(staff,null,row=>!!row.staff_email)
    return many(rows.sort(asc('created_at')).slice(0,100).map(row=>({...pick(row,'id role active version created_at display_name'),email:row.staff_email})))
  },
  async editablePrincipal(db,[id]) {
    const row=await db.get(staff,id)
    return one(row?.staff_email && pick(row,'role active version'))
  },
  async principalUpdate(db,[id,role,active]) {
    const row=await db.get(staff,id)
    return one(row && pick(db.set(staff,id,{...row,role,active,version:row.version+1}),'role active version'))
  },
  async principalSessionsRevoke(db,[id]) {
    const rows=await db.find(sessions,['principal_id','==',id],row=>!row.revoked_at)
    const now=new Date()
    for(const row of rows) db.set(sessions,row.id,{...row,revoked_at:now})
    return many(rows)
  },
  async principalChallengesRemove(db,[id]) {
    return removeRows(db,challenges,await db.find(challenges,['principal_id','==',id]))
  },
  async adminActivitiesList(db,[sport,cursor,limit]) {
    const last=cursor?await db.get('workouts',cursor):null
    if(cursor&&!last)return many([])
    const rows=await db.orderedPage('workouts',sport?['sport','==',sport]:null,'started_at',last,limit)
    return many(rows.map(row=>pick(row,'id sport started_at source quality_status')))
  },
  async moderationList(db,[pending,cursor,limit]) {
    const reports=await db.find('community_reports',['resolved_at','==',null])
    const summary=new Map()
    for(const row of reports){
      if(!summary.has(row.post_id))summary.set(row.post_id,{pending_reports:0,reasons:new Set()})
      const record=summary.get(row.post_id)
      record.pending_reports++
      record.reasons.add(row.reason_code)
    }
    const posts=await db.find('community_posts',null,row=>!pending||summary.has(row.id))
    return many((await paged(db,'community_posts',posts,'created_at',cursor,limit)).map(row=>{
      const totals=summary.get(row.id)
      return {...pick(row,'id body status version created_at'),pending_reports:totals?.pending_reports??0,reasons:totals?[...totals.reasons]:null}
    }))
  },
  async moderationRead(db,[id]) { return one(pick(await db.get('community_posts',id),'author_id status version')) },
  async moderationUpdate(db,[id,status]) {
    const row=await db.get('community_posts',id)
    return one(row && pick(db.set('community_posts',id,{...row,status,version:row.version+1}),'status version'))
  },
  async moderationResolveReports(db,[id]) {
    const rows=await db.find('community_reports',['post_id','==',id],row=>!row.resolved_at)
    const now=new Date()
    for(const row of rows) db.set('community_reports',row.id,{...row,resolved_at:now})
    return many(rows)
  },
  async resourceList(db,[collection]) {
    resourceFields(collection)
    return many((await db.find(collection)).sort((a,b)=>a.key.localeCompare(b.key)).slice(0,100))
  },
  async resourceRead(db,[collection,key]) {
    resourceFields(collection)
    return one(await db.get(collection,key))
  },
  async resourceUpdate(db,[collection,key,input]) {
    const fields=resourceFields(collection)
    const row=await db.get(collection,key)
    return one(row&&saveResource(db,collection,{...row,...pick(input,fields.join(' '))}))
  },
  async planCreate(db,[key,name,amount_cents,promo_cents,interval_months,entitlements]) {
    if(await db.get('plans',key)) return one(null)
    return one(saveResource(db,'plans',{key,name,amount_cents,promo_cents,interval_months,entitlements,currency:'BRL'}))
  },
  async flagCreate(db,[key,description,enabled,rollout]) {
    if(await db.get('flags',key))return one(null)
    return one(saveResource(db,'flags',{key,description,enabled,rollout}))
  },
  async grantAccount(db,[id]) { return changed(await db.get('accounts',id)) },
  async grantConfigured(db,[entitlement]) {
    return changed((await db.find('plans',null,row=>row.entitlements.includes(entitlement))).length)
  },
  async grantCreate(db,[user_id,entitlement,granted_by,until]) {
    return one(pick(insert(db,'grants',{user_id,entitlement,granted_by,starts_at:new Date(),expires_at:new Date(until)}),'id entitlement expires_at'))
  },
  async auditList(db,[result,cursor,limit,details]) {
    const last=cursor?await db.get(audit,cursor):null
    if(cursor&&!last)return many([])
    const rows=await db.orderedPage(audit,result?['result','==',result]:null,'occurred_at',last,limit)
    const fields='id occurred_at actor_role action resource_id result request_id'+(details?' before_state after_state reason actor_id':'')
    return many(rows.map(row=>({...pick(row,fields),outcome:row.result})))
  },
  async otpConsume(db,[id,counter]) {
    const row=await db.get(staff,id)
    if(!row||row.last_totp_step>=counter)return one(null)
    return changed(db.set(staff,id,{...row,last_totp_step:counter}))
  },
  async auditAppend(db,[actor_id,actor_role,action,resource_id,before_state,after_state,reason,result,request_id]) {
    return one(insert(db,audit,{actor_id,actor_role,action,resource_id,before_state,after_state,reason,result,request_id,occurred_at:new Date()}))
  },
  async adminSessionCreate(db,[principal_id,access_hash]) {
    return one(insert(db,sessions,{principal_id,access_hash,access_until:later(minutes(15)),idle_until:later(minutes(30)),
      expires_at:later(minutes(480)),revoked_at:null,step_up_until:null,created_at:new Date()}))
  },
  async inviteLock(db,[kind,value]) {
    const key=byOwner(kind,value), row=await db.get('admin_guards',key)
    db.set('admin_guards',key,{version:(row?.version??0)+1})
    return changed(true)
  },
  async closePriorInvites(db,[email,oldId]) {
    const rows=await db.find(invites,['staff_email','==',email],row=>!row.closed_at)
    if(oldId) rows.push(...await db.find(invites,['migration_principal_id','==',oldId],row=>!row.closed_at))
    for(const row of rows)inviteClose(db,row)
    return changed(true)
  },
  async principalMigrationRead(db,[id,role]) {
    const row=await db.get(staff,id)
    return changed(row?.role===role&&!row.active&&!row.staff_email)
  },
  async inviteCreate(db,[staff_email,display_name,role,author_id,migration_principal_id,token_hash]) {
    return one(pick(insert(db,invites,{staff_email,display_name,role,author_id,migration_principal_id,token_hash,
      expires_at:later(minutes(2880)),attempts:0,...closed}),'id expires_at'))
  },
  async panelLinkDelete(db,[athlete,principal]) {
    const row=await db.get('panel_access',athlete)
    if(row?.principal_id!==principal)return one(null)
    db.delete('panel_access',athlete)
    db.delete('panel_principal',principal)
    return changed(true)
  },
  async panelLinkCreate(db,[athlete_id,principal_id]) {
    if(await db.get('panel_access',athlete_id)||await db.get('panel_principal',principal_id))return one(null)
    db.set('panel_access',athlete_id,{athlete_id,principal_id})
    db.set('panel_principal',principal_id,{athlete_id,principal_id})
    return changed(true)
  },
}

export async function seedAdminSettings(db) {
  const defaults={
    flags:[{key:'manual_workout',description:'Permite registrar atividades manualmente pela conta autenticada.',enabled:true,rollout:100}],
    settings:[{key:'active_days',value:30},{key:'maintenance_message',value:''}],
    plans:[
      {key:'free',name:'Gratuito',amount_cents:null,promo_cents:null,interval_months:1,entitlements:[],currency:'BRL'},
      {key:'premium',name:'Premium',amount_cents:1990,promo_cents:490,interval_months:1,entitlements:['premium_access'],currency:'BRL'},
    ],
  }
  for(const [collection,entries] of Object.entries(defaults)) {
    for(const entry of entries) if(!await db.get(collection,entry.key)) saveResource(db,collection,entry)
  }
}
