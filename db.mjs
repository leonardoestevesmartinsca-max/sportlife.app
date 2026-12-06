import { Documents, openFirestore } from './firestore/documents.mjs'
import { authOperations } from './firestore/auth.mjs'
import { athleteOperations } from './firestore/athlete.mjs'
import { scheduleOperations, pushOperations } from './firestore/schedule.mjs'
import { adminOperations, seedAdminSettings } from './firestore/admin.mjs'

const operations = {
  athlete:{...athleteOperations,...scheduleOperations},
  auth:authOperations,
  admin:adminOperations,
  push:pushOperations,
}

export function transaction(database,role,operation,session) {
  if (!Object.hasOwn(operations,role)) throw new Error('Serviço de persistência indisponível.')
  const allowed=operations[role]
  return database.runTransaction(async tx=>{
    const documents=new Documents(database,tx)
    if (session) {
      const {rows:[current]}=await authOperations.sessionIdentity(documents,[session.hash])
      if (current?.user_id!==session.user) throw session.denied()
    }
    const result=await operation({
      async execute(name,params=[]) {
        if (!Object.hasOwn(allowed,name)) throw new Error('Operação indisponível para este serviço.')
        return allowed[name](documents,params)
      },
      checkpoint:()=>documents.checkpoint(),
      restore:checkpoint=>documents.restore(checkpoint),
    })
    documents.flush()
    return result
  })
}

export function serviceDatabase(options) {
  return openFirestore(process.env.FIREBASE_PROJECT_ID,{
    databaseId:process.env.FIREBASE_DATABASE_ID??'(default)',
    ...options,
  })
}

export function bootstrapAdmin(database) {
  return database.runTransaction(async tx => {
    const documents=new Documents(database,tx)
    await seedAdminSettings(documents)
    documents.flush()
  })
}
