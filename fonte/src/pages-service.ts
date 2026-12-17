import {getAuth} from '@firebase/auth'
export async function readSocial<T>(path:string,signal?:AbortSignal,body?:unknown):Promise<T>{
  const origin=import.meta.env.VITE_SPORTLIFE_SOCIAL_ORIGIN
  if(!origin)throw Error('Serviço social aguardando configuração.')
  const token=await getAuth().currentUser?.getIdToken()
  if(!token)throw Error('Entre novamente na sua conta.')
  const response=await fetch(new URL(path,origin),{signal,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,redirect:'error',credentials:'omit',headers:{...(body?{'Content-Type':'application/json'}:{}),Authorization:'Bearer '+token}})
  if(!response.ok)throw Error(response.status===422?'Selecione sua região nas configurações.':response.status===403?'Acesso indisponível para esta conta.':response.status===404?'Perfil indisponível.':'Não foi possível carregar. Tente novamente.')
  if(response.status===204)return undefined as T
  return response.json()
}
