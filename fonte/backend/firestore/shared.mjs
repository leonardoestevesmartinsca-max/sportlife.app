import { randomUUID } from 'node:crypto'
import { currentAccountStatus } from '../identity.mjs'
import { documentKey } from './documents.mjs'

export const one = record => record ? {rows: [record], rowCount: 1} : {rows: [], rowCount: 0}
export const many = rows => ({rows, rowCount: rows.length})
export const changed = record => one(record && {})
export const byOwner = (owner, ...parts) => documentKey(owner, ...parts)
export const owned = (db, collection, user, filter) => db.find(collection, ['user_id', '==', user], filter)
export const pick = (record, fields) => record && Object.fromEntries(fields.split(' ').map(field => [field, record[field] ?? null]))
export const active = account => !!account && currentAccountStatus(account.access_status, account.suspended_until) === 'active'
export const live = (row, now = new Date()) => !!row && row.expires_at > now
export const later = milliseconds => new Date(Date.now() + milliseconds)
export const desc = field => (a, b) => (b[field]?.valueOf?.() > a[field]?.valueOf?.() ? 1 : b[field]?.valueOf?.() < a[field]?.valueOf?.() ? -1 : 0) || String(b.id).localeCompare(String(a.id))
export const asc = field => (a, b) => -desc(field)(a, b)
export async function paged(db, collection, records, field, cursor, limit) {
  const order = desc(field)
  const row = cursor ? await db.get(collection, cursor) : null
  if (cursor && !row) return []
  return records.filter(record => !row || order(record, row) > 0).sort(order).slice(0, limit)
}
export function insert(db, collection, fields, key) {
  const record = {id:randomUUID(), ...fields}
  return db.set(collection, key ?? record.id, record)
}
export async function remove(db, collection, key) {
  const row = await db.get(collection, key)
  if (row) db.delete(collection, key)
  return row
}
export function removeRows(db, collection, rows, key = row => row.id) {
  for (const row of rows) db.delete(collection, key(row))
  return many(rows)
}
export async function accountForSession(db, hash) {
  const session = await db.get('sessions', hash)
  if (!live(session)) return null
  const account = await db.get('accounts', session.user_id)
  return active(account) ? account : null
}
export async function activeGrants(db, user) {
  const now = new Date()
  return owned(db, 'grants', user, row => row.starts_at <= now && row.expires_at > now)
}
export const workoutView = row => row && ({
  id:row.id,title:row.title,sport:row.sport,date:row.started_at,seconds:row.active_s,
  distance:row.distance_m,ascent:row.ascent_m,quality:row.quality_status,source:row.source,splits:row.splits,
})
export const scheduleView = row => row && ({
  id:row.id,title:row.title,sport:row.sport,day:row.activity_day,time:row.activity_time,
  minutes:row.minutes,done:row.done,workoutId:row.workout_id,planId:row.plan_id,
  timezone:row.timezone,
})
