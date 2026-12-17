import { createRemoteJWKSet, jwtVerify } from 'jose'
import { z } from 'zod'

export const emailAddress = z.string().trim().email().max(254).transform(email => email.toLowerCase())

export function authProviders(env = process.env) {
  const origin = env.APP_ORIGIN
  const sender = env.AUTH_EMAIL_FROM?.trim()
  const apiKey = env.RESEND_API_KEY?.trim()
  const clientId = env.GOOGLE_CLIENT_ID?.trim()
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim()
  if ((sender || apiKey) && (!origin || !sender || !apiKey || !emailAddress.safeParse(sender).success)) {
    throw new Error('Configure APP_ORIGIN, AUTH_EMAIL_FROM com o endereço completo e RESEND_API_KEY.')
  }
  if ((clientId || clientSecret) && (!origin || !clientId || !clientSecret)) {
    throw new Error('Configure APP_ORIGIN, GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET.')
  }
  return {
    authOrigin: origin,
    authMailer: sender && apiKey ? resendMailer(sender, apiKey) : undefined,
    googleAuth: clientId && clientSecret ? googleProvider({origin,clientId,clientSecret}) : undefined,
  }
}

function resendMailer(sender, apiKey) {
  return async ({to,url,code,kind}) => {
    const verify = kind === 'verify'
    const deletion = kind === 'deletion'
    const subject = deletion ? 'Confirme a exclusão da sua conta SportLife'
      : verify ? 'Confirme seu e-mail no SportLife' : 'Confirme a troca de senha no SportLife'
    const text = deletion
      ? `Para excluir sua conta SportLife, volte à tela de exclusão na mesma sessão e informe este código. Ele expira em 15 minutos.\n\n${code}`
      : verify
      ? `Para confirmar seu e-mail no SportLife, abra o link abaixo e digite a senha escolhida no cadastro. O link expira em 30 minutos.\n\n${url}`
      : `Para escolher uma nova senha no SportLife, abra o link abaixo. O link expira em 15 minutos.\n\n${url}`
    const response = await fetch('https://api.resend.com/emails',{
      method:'POST', redirect:'error', signal:AbortSignal.timeout(6000),
      headers:{Authorization:`Bearer ${apiKey}`,'Content-Type':'application/json'},
      body:JSON.stringify({from:sender,to:[to],subject,text:`${text}\n\nSe você não pediu isso, ignore esta mensagem.`}),
    })
    await response.body?.cancel()
    if (!response.ok) throw new Error('A solicitação de envio não foi aceita.')
  }
}

function googleProvider({origin,clientId,clientSecret}) {
  const redirectUri = new URL('/api/auth/google/callback',origin).href
  const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'),{timeoutDuration:5000})

  return {
    authorizationUrl({state,challenge,nonce}) {
      const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
      url.search = new URLSearchParams({
        client_id:clientId, redirect_uri:redirectUri, response_type:'code', scope:'openid email profile',
        state, nonce, code_challenge:challenge, code_challenge_method:'S256', prompt:'select_account',
      }).toString()
      return url.href
    },
    async identity({code,verifier,nonce}) {
      const response = await fetch('https://oauth2.googleapis.com/token',{
        method:'POST', redirect:'error', signal:AbortSignal.timeout(8000),
        body:new URLSearchParams({grant_type:'authorization_code',code,client_id:clientId,
          client_secret:clientSecret,redirect_uri:redirectUri,code_verifier:verifier}),
      })
      if (!response.ok) {await response.body?.cancel(); throw new Error('O código do Google foi recusado.')}
      const token = z.object({id_token:z.string().max(15000)}).parse(await response.json()).id_token
      const {payload} = await jwtVerify(token,keys,{
        algorithms:['RS256'],audience:clientId,issuer:['https://accounts.google.com','accounts.google.com'],
        maxTokenAge:'10 minutes',clockTolerance:30,requiredClaims:['sub','nonce','email','email_verified','iat','exp'],
      })
      if (payload.nonce !== nonce || payload.email_verified !== true ||
          ((payload.azp !== undefined || (Array.isArray(payload.aud) && payload.aud.length > 1)) && payload.azp !== clientId)) {
        throw new Error('As informações enviadas pelo Google foram recusadas.')
      }
      const email = emailAddress.parse(payload.email)
      // Google verifies current ownership for Gmail addresses and Workspace domains.
      if (!email.endsWith('@gmail.com') && !(typeof payload.hd === 'string' && payload.hd)) {
        throw new Error('O Google não verifica a propriedade atual deste endereço.')
      }
      return {subject:payload.sub,email,name:payload.name}
    },
  }
}
