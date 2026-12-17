import { z } from 'zod'
import { foods, plans, recipes } from './premium-catalog.mjs'

export function parseOwnerAthleteId(value) {
  return value ? z.string().uuid().parse(value).toLowerCase() : null
}

export function registerPremiumRoutes(api,{handler,error,ownerAthleteId}) {
  async function hasPremium(db,user) {
    if (ownerAthleteId && user===ownerAthleteId) return true
    const {rowCount}=await db.execute("premiumCheck",[user])
    return rowCount>0
  }
  async function requirePremium(db,user) {
    if (!await hasPremium(db,user)) {
      throw error(403,'PREMIUM_REQUIRED','Este recurso faz parte do SportLife Premium.')
    }
  }

  api.get('/premium/access',handler(async (req,res) => {
    res.json({premium:await req.data(db=>hasPremium(db,req.user))})
  }))
  api.get('/premium/training',handler(async (req,res) => {
    await req.data(db=>requirePremium(db,req.user))
    res.json({plans})
  }))
  api.get('/premium/nutrition',handler(async (req,res) => {
    await req.data(db=>requirePremium(db,req.user))
    res.json({recipes,foods})
  }))
  return {hasPremium,requirePremium}
}
