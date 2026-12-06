import { createHash } from 'node:crypto'
export function inRollout(user,key,percentage) {
  return createHash('sha256').update(`${user}:${key}`).digest().readUInt32BE(0) / 0x100000000 * 100 < percentage
}
export const safeDefault = {manual_workout:true}
export async function manualWorkoutAllowed(db,user) {
  const {rows:[flag]}=await db.execute("configurationFlag")
  return flag ? flag.enabled&&inRollout(user,'manual_workout',flag.rollout) : safeDefault.manual_workout
}
export async function resolvedConfiguration(db,user) {
  const flags=await db.execute("configurationFlags")
  const grants=await db.execute("configurationGrants",[user])
  const settings=await db.execute("configurationSetting")
  return {
    flags:{...safeDefault,...Object.fromEntries(flags.rows.map(f=>[f.key,f.enabled&&inRollout(user,f.key,f.rollout)]))},
    entitlements:grants.rows.map(r=>r.entitlement),
    maintenance_message:settings.rows[0]?.value??'',
  }
}
export function maskEmail(email) {
  const separator=email.indexOf('@')
  return separator>0 ? email.slice(0,1)+'•••'+email.slice(separator) : '•••'
}
