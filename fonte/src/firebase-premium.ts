import {getFirestore,doc,getDocFromServer} from '@firebase/firestore'
import {getAuth} from '@firebase/auth'
import type {NutritionCatalog,TrainingCatalog} from './premium'
export async function access(){
  const user=getAuth().currentUser
  if(!user)return false
  const entitlement=await getDocFromServer(doc(getFirestore(),'sportlife_entitlements',user.uid))
  return entitlement.exists() && entitlement.get('active')===true && entitlement.get('expiresAt')?.toMillis()>Date.now()
}
export async function catalog<K extends 'training'|'nutrition'>(kind:K){
  const result=await getDocFromServer(doc(getFirestore(),'sportlife_catalog',kind))
  if(!result.exists())throw Error('Catálogo indisponível.')
  return JSON.parse(result.get('content')) as {training:TrainingCatalog;nutrition:NutritionCatalog}[K]
}
