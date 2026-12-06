import { createECDH, createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import webPush from 'web-push'
import { serviceDatabase, transaction } from './db.mjs'
import { isPushEndpoint, pushRuntimeKey } from './push-protocol.mjs'

const graceSeconds = 120

export function pushCredentials(env = process.env) {
  const publicKey = pushRuntimeKey(env)
  const privateKey = env.PUSH_VAPID_PRIVATE_KEY?.trim()
  const subject = env.PUSH_VAPID_SUBJECT?.trim()
  if (!publicKey || !/^[A-Za-z0-9_-]{43}$/.test(privateKey ?? '') ||
      !/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/.test(subject ?? '')) {
    throw new Error('Configure as chaves VAPID e um e-mail de contato no worker.')
  }
  const curve = createECDH('prime256v1')
  curve.setPrivateKey(Buffer.from(privateKey,'base64url'))
  if (curve.getPublicKey('base64url','uncompressed') !== publicKey) {
    throw new Error('As chaves VAPID não formam um par.')
  }
  return {publicKey,privateKey,subject}
}

export function makeWebPushSender(vapidDetails, request = globalThis.fetch) {
  return async ({endpoint,p256dh,auth,payload,ttl,topic}) => {
    if (!isPushEndpoint(endpoint)) return {status:400}
    const details = webPush.generateRequestDetails({endpoint,keys:{p256dh,auth}}, JSON.stringify(payload),{
      vapidDetails,TTL:ttl,topic,urgency:'normal',contentEncoding:'aes128gcm',
    })
    const response = await request(details.endpoint,{
      method:'POST',headers:details.headers,body:details.body,redirect:'error',signal:AbortSignal.timeout(8000),
    })
    await response.body?.cancel()
    return {status:response.status}
  }
}

async function claim(database,key,now) {
  return transaction(database,'push',async db => {
    await db.execute("pushHeartbeat",[key])
    const {rows} = await db.execute("pushClaim",[key,now,graceSeconds])
    return rows
  })
}

async function dispatch(database,key,send,job,clock) {
  const keys = [job.user_id,job.activity_id,job.subscription_id,job.starts_at,job.lead_minutes]
  const payload = await transaction(database,'push',async db => {
    const {rows:[row]} = await db.execute("pushPayload",[...keys,key])
    return row
  })
  const due = job.starts_at.getTime()-job.lead_minutes*60000
  const ttl = Math.floor((due+graceSeconds*1000-clock().getTime())/1000)
  let outcome = 'skipped'
  let gone = false
  if (payload && ttl > 0) {
    const topic = createHash('sha256').update(JSON.stringify(keys)).digest('base64url').slice(0,32)
    try {
      const result = await send({endpoint:payload.endpoint,p256dh:payload.public_key,auth:payload.auth_secret,ttl,topic,payload:{
        kind:'schedule-reminder',
        id:job.activity_id, day:payload.day, time:payload.time, title:payload.title, sport:payload.sport,
        zone:payload.timezone, startsAt:payload.starts_at.toISOString(), lead:job.lead_minutes, tag:topic,
      }})
      outcome = result.status >= 200 && result.status < 300 ? 'sent' : 'failed'
      gone = result.status === 404 || result.status === 410
    } catch {
      // A failed acknowledgement is ambiguous. Do not retry a claimed notification.
      outcome = 'failed'
    }
  }
  await transaction(database,'push',db => gone
    ? db.execute("pushSubscriptionGone",
      [job.subscription_id,payload.endpoint,payload.public_key,payload.auth_secret])
    : db.execute("pushOutcome",[...keys,outcome]))
  return outcome
}

export async function runPushCycle(database,{publicKey,send,clock=()=>new Date()}) {
  const jobs = await claim(database,publicKey,clock())
  const counts = {sent:0,failed:0,skipped:0}
  for (let index=0;index<jobs.length;index+=5) {
    const batch = jobs.slice(index,index+5)
    const results = await Promise.allSettled(batch.map(job=>dispatch(database,publicKey,send,job,clock)))
    for (const result of results) counts[result.status === 'fulfilled' ? result.value : 'failed']++
  }
  return counts
}

async function start() {
  const vapid = pushCredentials()
  const production = process.env.NODE_ENV === 'production'
  const database = serviceDatabase({production})
  try {
    const send = makeWebPushSender(vapid)
    const stop = new AbortController()
    process.once('SIGTERM',()=>stop.abort())
    process.once('SIGINT',()=>stop.abort())
    let nextCleanup = 0
    while (!stop.signal.aborted) {
      try {
        const counts = await runPushCycle(database,{publicKey:vapid.publicKey,send})
        if (counts.sent || counts.failed || counts.skipped) console.info(JSON.stringify({event:'schedule.push_cycle',...counts}))
        if (Date.now() >= nextCleanup) {
          await transaction(database,'push',db=>db.execute("pushCleanup"))
          nextCleanup = Date.now()+60*60*1000
        }
      } catch {
        console.error(JSON.stringify({event:'schedule.push_cycle_failed'}))
      }
      await delay(15000,undefined,{signal:stop.signal}).catch(error => {
        if (error.name !== 'AbortError') throw error
      })
    }
  } finally {
    await database.terminate()
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await start()
