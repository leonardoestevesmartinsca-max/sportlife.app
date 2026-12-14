import { z } from 'zod'
import { localDay, sports } from '../src/domain.mjs'
import { isPushEndpoint, isPushPublicKey } from './push-protocol.mjs'

const limit = 2000
const id = z.string().regex(/^[A-Za-z0-9_-]{1,96}$/)
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  if (value < '1900-01-01' || value > '2100-12-31') return false
  const date = new Date(value+'T12:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value
})
const fields = {
  title: z.string().trim().min(1).max(70),
  sport: z.enum(sports),
  day,
  time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  minutes: z.number().int().min(1).max(1440),
  done: z.boolean().optional(),
  planId: id.nullish(),
  workoutId: z.string().uuid().nullish(),
}
const create = z.object({items:z.array(z.object({id,...fields}).strict()).min(1).max(25)}).strict()
const edit = z.object(fields).strict().partial().refine(value => Object.keys(value).length > 0)
const endpoint = z.string().refine(isPushEndpoint)
const address = z.object({endpoint}).strict()
const subscription = z.object({endpoint,keys:z.object({
  p256dh:z.string().refine(isPushPublicKey),
  auth:z.string().regex(/^[A-Za-z0-9_-]{22}$/).refine(value => Buffer.from(value,'base64url').toString('base64url') === value),
}).strict()}).strict()


async function profileZone(db, user) {
  const {rows:[profile]} = await db.execute(
    "profileZone",[user])
  return profile?.timezone ?? 'America/Sao_Paulo'
}

async function onlinePush(db, pushKey) {
  if (!pushKey) return false
  const {rowCount} = await db.execute("onlinePush",[pushKey])
  return rowCount > 0
}

export function registerScheduleRoutes(router, {handler, error, pushKey, requirePremium}) {
  const notFound = () => error(404,'ACTIVITY_NOT_FOUND','Sessão indisponível na agenda.')
  const pushUnavailable = () => error(503,'PUSH_UNAVAILABLE','O envio de lembretes está indisponível no momento.')

  async function checkedTime(db, item, timezone) {
    const {rows:[result]} = await db.execute("scheduleTime",[item.day,item.time,timezone])
    if (!result.valid) throw error(400,'INVALID_LOCAL_TIME','Esse horário não existe no fuso indicado. Escolha outro horário.')
    return result.instant
  }

  async function checkWorkout(db,user,item) {
    if (!item.workoutId) return
    const {rowCount} = await db.execute("scheduleWorkout",
      [user,item.workoutId,item.sport])
    if (!rowCount) throw error(400,'INVALID_WORKOUT','Escolha um treino dessa modalidade na sua conta.')
  }

  router.get('/schedule',handler(async (req,res) => {
    const snapshot = await req.data(async db => {
      const timezone = await profileZone(db,req.user)
      const {rows:items} = await db.execute("scheduleList",[req.user])
      return {
        items, timezone, today: localDay(new Date(),timezone),
        push:{publicKey:pushKey,available:await onlinePush(db,pushKey)},
      }
    })
    res.json(snapshot)
  }))

  router.post('/schedule/items',handler(async (req,res) => {
    const {items} = create.parse(req.body)
    const inserted = await req.data(async db => {
      if (items.some(item=>item.planId)) await requirePremium(db,req.user)
      const timezone = await profileZone(db,req.user)
      const ids = [...new Set(items.map(item=>item.id))]
      const {rows:[count]} = await db.execute("scheduleCount",[req.user,ids])
      if (count.total + ids.length - count.existing > limit) {
        throw error(409,'SCHEDULE_LIMIT','A agenda está cheia. Remova sessões antigas para continuar.')
      }
      const added = []
      for (const item of items) {
        const instant = await checkedTime(db,item,timezone)
        await checkWorkout(db,req.user,item)
        const {rows:[row]} = await db.execute("scheduleCreate",
        [req.user,item.id,item.title,item.sport,item.day,item.time,timezone,instant,item.minutes,
          item.done ?? false,item.planId ?? null,item.workoutId ?? null])
        if (row) added.push(row)
      }
      return added
    })
    res.status(201).json({items:inserted})
  }))

  router.patch('/schedule/items/:id',handler(async (req,res) => {
    const itemId = id.parse(req.params.id)
    const patch = edit.parse(req.body)
    const updated = await req.data(async db => {
      const {rows:[current]} = await db.execute("scheduleRead",[req.user,itemId])
      if (!current) throw notFound()
      if (patch.planId && patch.planId!==current.planId) await requirePremium(db,req.user)
      const item = {...current,...patch}
      const instant = await checkedTime(db,item,current.timezone)
      await checkWorkout(db,req.user,item)
      const {rows:[row]} = await db.execute("scheduleUpdate",
      [req.user,itemId,item.title,item.sport,item.day,item.time,instant,item.minutes,item.done,item.planId,item.workoutId])
      return row
    })
    res.json(updated)
  }))

  router.delete('/schedule/items/:id',handler(async (req,res) => {
    const itemId = id.parse(req.params.id)
    const {rowCount} = await req.data(db=>db.execute("scheduleDelete",[req.user,itemId]))
    if (!rowCount) throw notFound()
    res.json({ok:true})
  }))

  router.post('/schedule/push/status',handler(async (req,res) => {
    const {endpoint:addressValue} = address.parse(req.body)
    const {rowCount} = await req.data(db=>db.execute("pushSubscriptionStatus",
    [req.user,addressValue,pushKey,req.sessionHash]))
    res.json({active:rowCount>0})
  }))

  router.post('/schedule/push',handler(async (req,res) => {
    const input = subscription.parse(req.body)
    await req.data(async db => {
      if (!await onlinePush(db,pushKey)) throw pushUnavailable()
      await profileZone(db,req.user)
      const values = [req.user,req.sessionHash,input.endpoint,input.keys.p256dh,input.keys.auth,pushKey]
      const {rowCount:updated} = await db.execute("pushSubscriptionUpdate",values)
      if (updated) return
      const {rows:[{count}]} = await db.execute("pushSubscriptionCount",[req.user])
      if (count>=20) throw error(409,'PUSH_DEVICE_LIMIT','Desative os lembretes em outro dispositivo para continuar.')
      const {rowCount:created} = await db.execute("pushSubscriptionCreate",values)
      if (!created) throw error(409,'PUSH_DEVICE_CONFLICT','Reative os lembretes neste dispositivo para vinculá-lo à conta atual.')
    })
    res.json({active:true})
  }))

  router.delete('/schedule/push',handler(async (req,res) => {
    const {endpoint:addressValue} = address.parse(req.body)
    await req.data(db=>db.execute("pushSubscriptionDelete",[req.user,addressValue]))
    res.json({active:false})
  }))
}
