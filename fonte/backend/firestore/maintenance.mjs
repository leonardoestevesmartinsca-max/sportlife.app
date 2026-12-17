import { Documents } from './documents.mjs'

const batchSize=100
const collections=[
  'sessions','password_actions','workout_points','workouts','checkins','schedule_entries','water_logs',
  'consent_events','google_auth_flows','push_subscriptions','push_deliveries','grants','account_guards',
]
const postStage=collections.length
const reportStage=postStage+1
const pendingStage=reportStage+1

async function purgeAccount(db,user) {
  const job=await db.get('account_purge_jobs',user)
  if(!job)return
  let count
  if (job.stage<postStage) {
    count=await db.erasePage(collections[job.stage],['user_id','==',user],batchSize)
  } else if (job.stage===postStage) {
    const [post]=await db.firstPage('community_posts',['author_id','==',user],1)
    if (post) {
      const reports=await db.erasePage('community_reports',['post_id','==',post.id],batchSize)
      if (reports<batchSize) db.delete('community_posts',post.id)
      return
    }
    count=0
  } else if (job.stage===reportStage) {
    count=await db.erasePage('community_reports',['reporter_id','==',user],batchSize)
  } else if (job.stage===pendingStage) {
    count=await db.erasePage('pending_registrations',[
      ['email','==',job.email],['expires_at','<=',new Date(+job.cutoff+1800000)],
    ],batchSize)
  } else {
    db.delete('account_purge_jobs',user)
    return
  }
  if (count<batchSize) db.set('account_purge_jobs',user,{...job,stage:job.stage+1})
}

async function purgeHealth(db,user) {
  const job=await db.get('health_purge_jobs',user)
  if(!job)return
  const count=await db.erasePage('checkins',[
    ['user_id','==',user],['generation','<',job.generation],
  ],batchSize)
  if(count<batchSize)db.delete('health_purge_jobs',user)
}

export async function runFirestoreMaintenance(database) {
  const jobs=[
    ['account_purge_jobs',purgeAccount],['health_purge_jobs',purgeHealth],
  ]
  for(const [collection,purge] of jobs){
    const entries=await database.collection('sportlife_'+collection).limit(10).get()
    for(const entry of entries.docs){
      await database.runTransaction(async tx=>{
        const documents=new Documents(database,tx)
        await purge(documents,entry.get('user_id'))
        documents.flush()
      })
    }
  }
}

export function startFirestoreMaintenance(database) {
  let running=false
  const run=async()=>{
    if(running)return
    running=true
    try { await runFirestoreMaintenance(database) }
    catch { console.error(JSON.stringify({event:'firestore.maintenance_failed'})) }
    finally { running=false }
  }
  void run()
  const timer=setInterval(run,15000)
  timer.unref()
}
