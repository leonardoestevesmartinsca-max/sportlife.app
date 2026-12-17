export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string, readonly requestId?: string) { super(message) }
}
type Call = {method?: 'POST'|'PATCH'|'GET'; body?: object; version?: number; idempotency?: string}
let token = ''
let pendingRefresh: Promise<void> | undefined

export function setAccess(value: string) { token = value }
async function send<T>(path: string, options: Call = {}) {
  const {method='GET',body,version,idempotency}=options
  const headers: Record<string,string> = {Accept:'application/json'}
  if (token) headers.Authorization='Bearer '+token
  if (method!=='GET') {
    headers['Content-Type']='application/json'
    headers['X-SportLife-Admin']='1'
  }
  if (version !== undefined) headers['If-Match']=String(version)
  if (idempotency) headers['Idempotency-Key']=idempotency
  const response=await fetch('/admin/v1'+path,{method,headers,credentials:'same-origin',body:method==='GET'?undefined:JSON.stringify(body??{})})
  if(!response.headers.get('Content-Type')?.includes('application/json')) throw new ApiError('O serviço administrativo está indisponível neste endereço.',503)
  const payload=await response.json()
  if(!response.ok) throw new ApiError(payload.error?.message??'Não foi possível concluir a operação.',response.status,payload.error?.code,payload.error?.request_id)
  return payload as T
}

export function refresh() {
  if(!pendingRefresh) {
    pendingRefresh=send<{access_token:string}>('/auth/refresh',{method:'POST'}).then(value=>setAccess(value.access_token)).finally(()=>{pendingRefresh=undefined})
  }
  return pendingRefresh
}
export async function api<T>(path:string,options:Call={}) {
  const previous=token
  try {return await send<T>(path,options)}
  catch(error){
    if(!(error instanceof ApiError)||error.status!==401||path.startsWith('/auth/')) throw error
    try {if(token===previous)await refresh()} catch {setAccess('');window.dispatchEvent(new Event('admin-session-ended'));throw error}
    return send<T>(path,options)
  }
}
