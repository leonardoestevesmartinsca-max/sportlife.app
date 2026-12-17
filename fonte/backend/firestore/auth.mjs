import { randomUUID } from 'node:crypto'
import { accountForSession, byOwner, changed, live, one, owned, pick, remove, removeRows } from './shared.mjs'

async function accountByIndex(db, collection, key) {
  const entry=await db.get(collection,key)
  return entry ? db.get('accounts',entry.user_id) : null
}
const accountByEmail = (db,email) => accountByIndex(db,'account_emails',email)
const accountByGoogle = (db,subject) => accountByIndex(db,'account_google',subject)
async function makeAccount(db,email,{password_digest=null,google_subject=null}) {
  if (await db.get('account_emails',email)) return null
  if (google_subject && await db.get('account_google',google_subject)) return null
  const id=randomUUID(), now=new Date()
  const account={id,email,password_digest,google_subject,email_verified_at:now,created_at:now,access_status:'active',suspended_until:null,admin_version:1}
  db.set('accounts',id,account)
  db.set('account_emails',email,{user_id:id})
  if (google_subject) db.set('account_google',google_subject,{user_id:id})
  return account
}
function addProfile(db,user_id,display_name,fields={}) {
  return db.set('profiles',user_id,{
    user_id,display_name,timezone:'America/Sao_Paulo',private:true,onboarded:false,
    sex:null,height_cm:null,weight_kg:null,discovery_source:null,discovery_other:null,...fields,
  })
}
const readableSession=async(db,hash)=>{
  const value=await db.get('sessions',hash)
  return live(value) ? value : null
}
async function expire(db,collection) {
  const rowCount=await db.erasePage(collection,['expires_at','<=',new Date()],100)
  return {rows:[],rowCount}
}
const removeOwned = async(db,collection,user,key) => removeRows(db,collection,await owned(db,collection,user),key)
async function confirmDeletion(db,session_hash,proof_hash) {
  const account=await accountForSession(db,session_hash)
  if (!account) return one({user_id:null})
  const uid=account.id
  const proof=await db.get('account_deletion',uid)
  if (!live(proof) || proof.session_hash!==session_hash || proof.proof_hash!==proof_hash) return one({user_id:null})
  db.delete('accounts',uid)
  db.delete('profiles',uid)
  db.delete('account_emails',account.email)
  if (account.google_subject) db.delete('account_google',account.google_subject)
  db.delete('health_preferences',uid)
  const link=await db.get('panel_access',uid)
  if (link) db.delete('panel_principal',link.principal_id)
  db.delete('panel_access',uid)
  db.delete('account_deletion',uid)
  for (const purpose of ['health_terms','health_processing']) db.delete('consent_current',byOwner(uid,purpose))
  db.delete('health_epochs',uid)
  db.delete('health_purge_jobs',uid)
  db.set('account_purge_jobs',uid,{user_id:uid,email:account.email,stage:0,cutoff:new Date()})
  return one({user_id:uid})
}

export const authOperations = {
  async loginCandidate(db,[email]) {
    const account=await accountByEmail(db,email)
    const profile=account && await db.get('profiles',account.id)
    return one(profile && {id:account.id,password_digest:account.password_digest,onboarded:profile.onboarded})
  },
  async loginAccount(db,[id]) { return one(await db.get('accounts',id)) },
  async updatePasswordDigest(db,[id,password_digest]) { return changed(await db.patch('accounts',id,{password_digest})) },
  async sessionCreate(db,[hash,user_id,expires_at]) {
    return one(db.set('sessions',hash,{id:randomUUID(),key:hash,hash,user_id,expires_at,created_at:new Date()}))
  },
  async sessionDelete(db,[hash]) {
    const session=await remove(db,'sessions',hash)
    if (session) removeRows(db,'push_subscriptions',await db.find('push_subscriptions',['session_hash','==',hash]),row=>row.endpoint)
    return changed(session)
  },
  async sessionIdentity(db,[hash]) {
    const account=await accountForSession(db,hash)
    const profile=account && await db.get('profiles',account.id)
    return one(profile && {user_id:account.id,profile_required:Boolean(account.google_subject && !profile.onboarded)})
  },
  async sessionUser(db,[hash]) { return one(pick(await readableSession(db,hash),'user_id')) },
  async sessionAccount(db,[hash]) { return one(await accountForSession(db,hash)) },
  async passwordConfigured(db,[id]) {
    const account=await db.get('accounts',id)
    return one(account && {password_login:Boolean(account.password_digest)})
  },
  async cleanRegistrations(db) { return expire(db,'pending_registrations') },
  async registrationCreate(db,[hash,email,password_digest,profile,expires_at]) {
    if (await db.get('account_emails',email)) return one(null)
    return one(db.set('pending_registrations',hash,{id:hash,email,password_digest,profile,expires_at,created_at:new Date()}))
  },
  async registrationRead(db,[hash]) {
    const row=await db.get('pending_registrations',hash)
    return one(live(row) && pick(row,'password_digest'))
  },
  async registrationConsume(db,[hash]) {
    const row=await db.get('pending_registrations',hash)
    if (!live(row)) return one(null)
    db.delete('pending_registrations',hash)
    return one(row)
  },
  async passwordAccountCreate(db,[email,password_digest]) { return one(await makeAccount(db,email,{password_digest})) },
  async profileComplete(db,[uid,name,sex,height_cm,weight_kg,discovery_source,discovery_other,zone]) {
    return one(addProfile(db,uid,name,{sex,height_cm,weight_kg,discovery_source,discovery_other,onboarded:true,timezone:zone??'America/Sao_Paulo'}))
  },
  async passwordActionCleanup(db) { return expire(db,'password_actions') },
  async passwordActionCreate(db,[hash,user_id,expires_at]) {
    return one(db.set('password_actions',hash,{id:hash,user_id,expires_at}))
  },
  async passwordActionAccount(db,[email]) {
    const row=await accountByEmail(db,email)
    return one(row?.password_digest && row.email_verified_at && row)
  },
  async passwordActionRead(db,[hash]) {
    const row=await db.get('password_actions',hash)
    return one(live(row) && row)
  },
  async passwordAccount(db,[id]) {
    const row=await db.get('accounts',id)
    return one(row?.password_digest && row)
  },
  async passwordActionConsume(db,[hash,user]) {
    const row=await db.get('password_actions',hash)
    if (!live(row) || row.user_id!==user) return one(null)
    db.delete('password_actions',hash)
    return one(row)
  },
  async resetPassword(db,[id,password_digest]) {
    const row=await db.get('accounts',id)
    return changed(row && db.set('accounts',id,{...row,password_digest,email_verified_at:row.email_verified_at??new Date()}))
  },
  async passwordActionsRemove(db,[user]) { return removeOwned(db,'password_actions',user) },
  async sessionsRemove(db,[user]) {
    const subscriptions=await owned(db,'push_subscriptions',user)
    removeRows(db,'push_subscriptions',subscriptions,row=>row.endpoint)
    return removeOwned(db,'sessions',user,row=>row.hash)
  },
  async deletionRequest(db,[user_id,session_hash,proof_hash,expires_at]) {
    return one(db.set('account_deletion',user_id,{user_id,session_hash,proof_hash,expires_at}))
  },
  async deletionConfirm(db,[session,proof]) { return confirmDeletion(db,session,proof) },
  async googleFlowCleanup(db) { return expire(db,'google_auth_flows') },
  async googleFlowCreate(db,[hash,verifier,nonce,expires_at,previous_session_hash]) {
    const previous=previous_session_hash && await db.get('sessions',previous_session_hash)
    return one(db.set('google_auth_flows',hash,{id:hash,verifier,nonce,expires_at,previous_session_hash,user_id:previous?.user_id??null}))
  },
  async googleFlowConsume(db,[hash]) {
    const row=await db.get('google_auth_flows',hash)
    if (!live(row)) return one(null)
    db.delete('google_auth_flows',hash)
    return one(row)
  },
  async googleAccountRead(db,[subject]) { return one(await accountByGoogle(db,subject)) },
  async googleAccountCreate(db,[email,google_subject]) { return one(await makeAccount(db,email,{google_subject})) },
  async googleProfileCreate(db,[uid,name]) { return one(addProfile(db,uid,name)) },
  async googleProfileRead(db,[uid]) { return one(pick(await db.get('profiles',uid),'onboarded')) },
}
