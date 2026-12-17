export class AccountRequestError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message)
  }
}

export async function accountRequest<T>(path:string,method:'GET'|'POST'|'PATCH'|'DELETE'='GET',payload?:unknown,signal?:AbortSignal):Promise<T>{
  if (import.meta.env.MODE === 'github-pages') throw new AccountRequestError('A conta online está indisponível nesta versão do GitHub Pages.',503)
  const response=await fetch('/api/'+path,{method,credentials:'same-origin',redirect:'error',signal,
    headers:payload===undefined?{}:{'Content-Type':'application/json'},body:payload===undefined?undefined:JSON.stringify(payload)})
  if(!response.headers.get('content-type')?.includes('application/json'))throw new AccountRequestError('A área de conta está indisponível nesta demonstração.',response.status)
  const result=await response.json()
  if(!response.ok)throw new AccountRequestError(result.message??'Não foi possível concluir a operação.',response.status,result.code)
  return result
}

export type AccountProfile = {
  user_id: string
  display_name: string
  timezone: string
  private: boolean
  onboarded: boolean
  weight_kg: number | null
  sex?: string | null
  height_cm?: number | null
  discovery_source?: string | null
  discovery_other?: string | null
  password_login?: boolean
}
