import { Firestore, Timestamp } from '@google-cloud/firestore'
import { digestToken } from '../identity.mjs'

export const documentKey = (...parts) => JSON.stringify(parts)
const source = name => 'sportlife_' + name

function fromFirestore(value) {
  if (value instanceof Timestamp) return value.toDate()
  if (Array.isArray(value)) return value.map(fromFirestore)
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([key, val]) => [key, fromFirestore(val)]))
  }
  return value
}
function withoutUndefined(value) {
  if (value === undefined) return null
  if (Array.isArray(value)) return value.map(withoutUndefined)
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value)
      .filter(([, entry]) => entry !== undefined).map(([key, entry]) => [key, withoutUndefined(entry)]))
  }
  return value
}

function comparable(value) {
  return value instanceof Date ? value.getTime() : value
}
function matches(value, operation, comparison) {
  const a = comparable(value)
  const b = comparable(comparison)
  switch (operation) {
    case '==': return a === b
    case '<=': return a != null && a <= b
    case '>=': return a != null && a >= b
    case '<': return a != null && a < b
    case '>': return a != null && a > b
    default: throw new Error('Operador de consulta indisponível.')
  }
}

// Firestore requires its reads before its writes. Buffer this request's writes,
// and merge them into later reads to preserve read-your-writes semantics.
export class Documents {
  #database
  #transaction
  #writes = new Map()
  #reads = new Map()

  constructor(database, transaction) {
    this.#database = database
    this.#transaction = transaction
  }

  #reference(collection, key) {
    return this.#database.collection(source(collection)).doc(digestToken(String(key)))
  }

  async get(collection, key) {
    const ref = this.#reference(collection, key)
    if (this.#writes.has(ref.path)) return this.#writes.get(ref.path).value
    if (!this.#reads.has(ref.path)) {
      this.#reads.set(ref.path, this.#transaction.get(ref).then(doc => doc.exists ? fromFirestore(doc.data()) : null))
    }
    return this.#reads.get(ref.path)
  }

  #query(collection, condition) {
    const ref = this.#database.collection(source(collection))
    const conditions = !condition ? [] : Array.isArray(condition[0]) ? condition : [condition]
    return {query:conditions.reduce((query, filter) => query.where(...filter), ref),conditions}
  }

  async find(collection, condition, predicate = () => true) {
    const {query,conditions} = this.#query(collection,condition)
    const snapshot = await this.#transaction.get(query)
    const records = new Map(snapshot.docs.map(doc => [doc.ref.path, fromFirestore(doc.data())]))
    for (const [path, entry] of this.#writes) {
      if (entry.collection !== collection) continue
      if (entry.value && conditions.every(([field, operator, value]) => matches(entry.value[field], operator, value))) {
        records.set(path, entry.value)
      } else records.delete(path)
    }
    return [...records.values()].filter(predicate)
  }

  async firstPage(collection, condition, limit) {
    const {query}=this.#query(collection,condition)
    const snapshot=await this.#transaction.get(query.limit(limit))
    return snapshot.docs.map(doc=>fromFirestore(doc.data()))
  }

  async orderedPage(collection, condition, field, cursor, limit) {
    let {query}=this.#query(collection,condition)
    query=query.orderBy(field,'desc').orderBy('id','desc')
    if(cursor) query=query.startAfter(cursor[field],cursor.id)
    const snapshot=await this.#transaction.get(query.limit(limit))
    return snapshot.docs.map(doc=>fromFirestore(doc.data()))
  }

  async erasePage(collection, condition, limit) {
    const {query}=this.#query(collection,condition)
    const snapshot=await this.#transaction.get(query.limit(limit))
    for(const {ref} of snapshot.docs) this.#writes.set(ref.path,{ref,collection,value:null})
    return snapshot.size
  }

  set(collection, key, value) {
    const ref = this.#reference(collection, key)
    this.#writes.set(ref.path, {ref, collection, value: withoutUndefined(value)})
    return value
  }

  delete(collection, key) {
    const ref = this.#reference(collection, key)
    this.#writes.set(ref.path, {ref, collection, value: null})
  }

  async patch(collection, key, fields) {
    const record = await this.get(collection, key)
    return record ? this.set(collection, key, {...record, ...fields}) : null
  }

  checkpoint() { return new Map(this.#writes) }

  restore(checkpoint) { this.#writes = new Map(checkpoint) }

  flush() {
    for (const {ref, value} of this.#writes.values()) {
      if (value === null) this.#transaction.delete(ref)
      else this.#transaction.set(ref, value)
    }
  }
}

export function openFirestore(projectId, {production = false, databaseId = '(default)'} = {}) {
  if (!/^[a-z][a-z0-9-]{4,61}[a-z0-9]$/.test(projectId ?? '')) {
    throw new Error('Defina FIREBASE_PROJECT_ID com o ID do projeto Firebase.')
  }
  if (production && (process.env.FIRESTORE_EMULATOR_HOST || process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0')) {
    throw new Error('A produção exige o Cloud Firestore com TLS verificado.')
  }
  return new Firestore({projectId, databaseId})
}
