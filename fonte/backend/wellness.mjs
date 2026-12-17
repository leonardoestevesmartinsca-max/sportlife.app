import { z } from 'zod'
import { healthConsentVersion, healthDefaults, lowMoodStreak, moodTags, normalizeCheckin, sleepMinutes, sleepTags, warningFlags } from '../src/wellness.mjs'
import { localDay, offsetDay } from '../src/domain.mjs'

const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
const scale = z.number().int().min(1).max(5)
const tagged = options => z.array(z.enum(options)).max(options.length).transform(values=>[...new Set(values)])
const patchSchema = z.object({
  sleep: z.object({bed:time,wake:time,rested:scale.nullable(),tags:tagged(sleepTags)}).strict().refine(s=>sleepMinutes(s.bed,s.wake)>0).optional(),
  mood: z.object({rating:scale,tags:tagged(moodTags)}).strict().optional(),
  pain: z.object({intensity:z.number().int().min(0).max(10),region:z.string().trim().min(1).max(45).nullable(),
    side:z.enum(['Esquerdo','Direito','Ambos','Central']).nullable(),flags:tagged(Object.keys(warningFlags)),note:z.string().trim().max(400),
  }).strict().refine(p=>p.intensity>0?Boolean(p.region&&p.side):!p.region&&!p.side).optional(),
}).strict().refine(v=>Boolean(v.sleep||v.mood||v.pain))
const preferencesSchema=z.object({
  sleepGoal:z.number().int().min(60).max(960),waterGoal:z.number().int().min(1).max(100000),
  bodyModel:z.enum(['neutro','masculino','feminino']),
}).strict()
const monthKey=z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).refine(x=>Number(x.slice(0,4))>=1900)

async function profile(db,user) {
  const {rows:[row]}=await db.execute("profileZone",[user])
  return row.timezone
}
async function lastConsent(db,user) {
  const {rows:[row]}=await db.execute("consentRead",[user])
  return {granted:row?.action==='accepted'&&row.version===healthConsentVersion,prior:row?.action==='accepted'}
}
async function history(db,user,zone,start=null,month=null) {
  const {rows}=await db.execute("checkinsHistory",[user,zone,start,month])
  return rows.map(({health_details:detail,...old})=>normalizeCheckin({...old,...detail}))
}

export async function updateLegacyDetails(db,user,value,elapsed){
  const {rows:[existing]}=await db.execute("checkinRead",[user,value.day])
  const details=existing?.health_details??{}
  if(!Object.keys(details).length)return details
  const zone=await profile(db,user)
  const localTime=new Intl.DateTimeFormat('pt-BR',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
  return {
    sleep:{rested:null,tags:[],...details.sleep,bed:localTime.format(new Date(value.sleepStart)),wake:localTime.format(new Date(value.sleepEnd)),minutes:Math.round(elapsed/60000)},
    mood:{tags:[],...details.mood,rating:value.mood},
    pain:{flags:[],note:'',...details.pain,intensity:value.pain,region:value.region,side:value.side==='Bilateral'?'Ambos':value.side,persistent:value.persistent},
  }
}

export function registerWellnessRoutes(api,{handler,error,lockProfile,date,hasPremium}) {
  api.get('/wellness/overview',handler(async(req,res)=>{
    const {month}=z.object({month:monthKey.optional()}).strict().parse(req.query)
    const data=await req.data(async db=>{
      await lockProfile(db,req.user)
      const zone=await profile(db,req.user)
      const premium=await hasPremium(db,req.user)
      if (month && !premium) throw error(403,'PREMIUM_REQUIRED','O arquivo mensal faz parte do SportLife Premium.')
      const today=localDay(new Date(),zone)
      const start=premium?offsetDay(today,-29):today
      const archive=month?month+'-01':null
      const consent=await lastConsent(db,req.user)
      const {rows:[prefs]}=await db.execute("healthPrefsRead",[req.user])
      const {rows:water}=await db.execute("waterHistory",[req.user,start,archive])
      const {rows:todayWater}=await db.execute("waterToday",[req.user,today])
      let records=[],training=[],safetyMoodStreak=0
      if(consent.granted){
        const recent=await history(db,req.user,zone,premium?start:offsetDay(today,-2),archive)
        safetyMoodStreak=lowMoodStreak(recent,today)
        records=premium?recent:recent.filter(record=>record.day===today)
      }
      if(consent.granted && premium){
        const result=await db.execute("trainingHistory",[req.user,zone,start,archive])
        training=result.rows
      }
      return {today,premium,safetyMoodStreak,consent,prefs:prefs??healthDefaults,records,water,todayWater,training}
    })
    res.json(data)
  }))

  api.patch('/wellness/records/:day',handler(async(req,res)=>{
    const on=date.parse(req.params.day),patch=patchSchema.parse(req.body)
    if(patch.sleep)patch.sleep.minutes=sleepMinutes(patch.sleep.bed,patch.sleep.wake)
    await req.data(async db=>{
      await lockProfile(db,req.user)
      if(!(await lastConsent(db,req.user)).granted)throw error(403,'HEALTH_CONSENT_REQUIRED','Autorize o uso dos dados de saúde antes de registrar.')
      if(process.env.ALLOW_DEMO_HEALTH!=='true')throw error(503,'INTEGRATION_UNAVAILABLE','O registro de saúde depende da configuração do ambiente.')
      if(on>localDay(new Date(),await profile(db,req.user)))throw error(400,'VALIDATION','Informe uma data até hoje.')
      await db.execute("checkinPatch",[req.user,on,patch])
    })
    res.json({ok:true})
  }))

  api.patch('/wellness/preferences',handler(async(req,res)=>{
    const prefs=preferencesSchema.parse(req.body)
    await req.data(db=>db.execute("healthPrefsWrite",
      [req.user,prefs.sleepGoal,prefs.waterGoal,prefs.bodyModel]))
    res.json({ok:true})
  }))

  api.get('/wellness/export',handler(async(req,res)=>{
    const records=await req.data(async db=>history(db,req.user,await profile(db,req.user)))
    res.json({version:2,exportedAt:new Date().toISOString(),records})
  }))

  api.delete('/wellness/records',handler(async(req,res)=>{
    await req.data(async db=>{
      await lockProfile(db,req.user)
      await db.execute("checkinsErase",[req.user])
    })
    res.json({ok:true})
  }))
}
