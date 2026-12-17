import {useEffect, useState, type FormEvent} from 'react'
import {Link, useLocation, useNavigate} from 'react-router-dom'
import {accountRequest, AccountRequestError, type AccountProfile} from './account-client'
import {Brand} from './brand'
import {profileWeightLimits} from './domain.mjs'
import {Skeleton, SkeletonLoad} from './skeleton'
import {dataOf, Select} from './ui'
import './auth.css'

type Mode = 'login' | 'register' | 'reset' | 'onboarding' | 'verify'
type AuthOptions = {google: boolean; email: boolean}
type AuthNotice = 'registered' | 'reset-sent' | 'reset-complete' | 'verified'

const sexOptions = [
  ['feminino', 'Feminino'],
  ['masculino', 'Masculino'],
  ['intersexo', 'Intersexo'],
  ['prefiro_nao_informar', 'Prefiro não informar'],
] as const

const discoveryOptions = [
  ['site', 'Site'],
  ['propaganda', 'Propaganda'],
  ['influenciador', 'Influenciador'],
  ['outro', 'Outro'],
] as const

const noticeText: Record<AuthNotice, string> = {
  registered: 'Se o cadastro for possível, enviaremos um link de confirmação. Abra o link e use a senha que você criou.',
  'reset-sent': 'Se esse e-mail estiver vinculado a uma conta com senha, enviaremos um link para redefini-la.',
  'reset-complete': 'Senha atualizada. Entre com a nova senha.',
  verified: 'E-mail confirmado. Entre para acessar sua conta.',
}

export function ProfileFields({profile, required}: {profile?: AccountProfile; required: boolean}) {
  const [source, setSource] = useState(profile?.discovery_source ?? '')
  return <>
    <label>Nome<input name="name" autoComplete="name" maxLength={60} defaultValue={profile?.display_name} required/></label>
    <label>Sexo<Select name="sex" autoComplete="sex" defaultValue={profile?.sex ?? ''} required={required}>
      <option value="">Selecione</option>
      {sexOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </Select></label>
    <div className="auth-measures">
      <label>Altura (cm)<input type="number" name="height_cm" inputMode="numeric" min={90} max={250} step={1} defaultValue={profile?.height_cm ?? ''} required={required}/></label>
      <label>Peso (kg)<input type="number" name="weight_kg" inputMode="decimal" min={profileWeightLimits.min} max={profileWeightLimits.max} step="any" defaultValue={profile?.weight_kg ?? ''} required={required}/></label>
    </div>
    <p className="muted auth-help">O peso do seu perfil é usado para estimar calorias nos treinos.</p>
    <label>Como conheceu o SportLife?<Select name="discovery_source" value={source} onChange={e => setSource(e.currentTarget.value)} required={required}>
      <option value="">Selecione</option>
      {discoveryOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </Select></label>
    {source === 'outro' && <label>Onde conheceu o app?<input name="discovery_other" maxLength={120} defaultValue={profile?.discovery_other ?? ''} required/></label>}
  </>
}

export function profileValues(form: FormData) {
  const source = String(form.get('discovery_source') ?? '')
  const sex = String(form.get('sex') ?? '')
  const height = String(form.get('height_cm') ?? '')
  const weight = String(form.get('weight_kg') ?? '')
  return {
    name: String(form.get('name') ?? '').trim(),
    sex: sex || undefined,
    height_cm: height ? Number(height) : undefined,
    weight_kg: weight ? Number(weight) : null,
    discovery_source: source || undefined,
    discovery_other: source === 'outro' ? String(form.get('discovery_other') ?? '').trim() : undefined,
  }
}

function PasswordField({mode}: {mode: 'login' | 'register' | 'new' | 'verify'}) {
  const newPassword = mode === 'new' || mode === 'register'
  const label = mode === 'new' ? 'Nova senha' : mode === 'verify' ? 'Senha escolhida no cadastro' : 'Senha'
  return <label>{label}<input type="password" name="password" minLength={newPassword || mode === 'verify' ? 15 : 12}
    maxLength={128} autoComplete={newPassword ? 'new-password' : 'current-password'} required
    aria-describedby={newPassword ? 'auth-password-help' : undefined}/>
    {newPassword && <small id="auth-password-help" className="muted">Use de 15 a 128 caracteres.</small>}
  </label>
}

function AuthForm({mode}: {mode: Mode}) {
  const navigate = useNavigate()
  const location = useLocation()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<AuthNotice>()
  const [busy, setBusy] = useState(false)
  const [backend, setBackend] = useState<'checking' | 'available' | 'down'>('checking')
  const [options, setOptions] = useState<AuthOptions>()
  const [profile, setProfile] = useState<AccountProfile>()
  const [link] = useState(() => {
    const fragment = new URLSearchParams(location.hash.slice(1))
    const token = fragment.get('token')
    return {present: fragment.has('token'), token: /^[A-Za-z0-9_-]{43}$/.test(token ?? '') ? token : null}
  })
  const googleError = new URLSearchParams(location.search).get('google')
  const isResetLink = mode === 'reset' && link.present

  useEffect(() => {
    if ((mode === 'verify' || isResetLink) && location.hash) {
      navigate({pathname: location.pathname, search: location.search}, {replace: true})
    }
  }, [isResetLink, location.hash, location.pathname, location.search, mode, navigate])

  useEffect(() => {
    const controller = new AbortController()
    async function connect() {
      try {
        if (mode === 'onboarding') {
          const result = await accountRequest<AccountProfile>('profile', 'GET', undefined, controller.signal)
          if (!controller.signal.aborted) setProfile(result)
        } else {
          const result = await accountRequest<AuthOptions>('auth/options', 'GET', undefined, controller.signal)
          if (!controller.signal.aborted) setOptions(result)
        }
        if (!controller.signal.aborted) setBackend('available')
      } catch (issue) {
        if (controller.signal.aborted) return
        if (mode === 'onboarding' && issue instanceof AccountRequestError && issue.status === 401) {
          navigate('/login', {replace: true})
          return
        }
        setBackend('down')
      }
    }
    void connect()
    return () => controller.abort()
  }, [mode, navigate])

  const title = {
    login: 'Entrar',
    register: 'Criar conta',
    reset: isResetLink ? 'Redefinir senha' : 'Recuperar senha',
    onboarding: profile?.onboarded ? 'Editar perfil' : 'Configurar perfil',
    verify: 'Confirmar e-mail',
  }[mode]
  const mailNeeded = mode === 'register' || (mode === 'reset' && !isResetLink)
  const invalidLink = (mode === 'verify' || isResetLink) && !link.token
  const mailUnavailable = mailNeeded && options?.email === false
  const canUseGoogle = (mode === 'login' || mode === 'register') && options?.google === true && !notice
  const completeProfile = !profile?.onboarded || Boolean(profile.sex || profile.height_cm || profile.discovery_source)

  async function submit(e: FormEvent<HTMLFormElement>) {
    const form = dataOf(e)
    if (busy || invalidLink || mailUnavailable) return
    const email = String(form.get('email') ?? '').trim()
    const password = String(form.get('password') ?? '')
    if (isResetLink && password !== form.get('confirm_password')) {
      setError('As senhas precisam ser iguais.')
      return
    }
    const details = mode === 'onboarding' || mode === 'register' ? profileValues(form) : undefined
    if (details && (details.sex || details.height_cm || details.discovery_source) &&
      (!details.sex || !details.height_cm || !details.weight_kg || !details.discovery_source)) {
      setError('Para atualizar esses dados, preencha sexo, altura, peso e como conheceu o SportLife.')
      return
    }
    setBusy(true)
    setError('')
    try {
      switch (mode) {
        case 'login': {
          const result = await accountRequest<{onboarded: boolean}>('auth/login', 'POST', {email, password})
          navigate(result.onboarded ? '/account' : '/onboarding', {replace: true})
          break
        }
        case 'register':
          await accountRequest('auth/register', 'POST', {email, password, ...details})
          setNotice('registered')
          break
        case 'verify':
          await accountRequest('auth/verify-email', 'POST', {token: link.token, password})
          setNotice('verified')
          break
        case 'reset':
          if (isResetLink) {
            await accountRequest('auth/reset/confirm', 'POST', {token: link.token, password})
            setNotice('reset-complete')
          } else {
            await accountRequest('auth/reset', 'POST', {email})
            setNotice('reset-sent')
          }
          break
        case 'onboarding':
          await accountRequest('profile', 'PATCH', {...details, zone: String(form.get('zone') ?? '')})
          navigate('/account', {replace: true})
          break
      }
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Não foi possível concluir a operação.')
    } finally {
      setBusy(false)
    }
  }

  return <main className="auth-layout"><Brand/><section className="panel roomy" aria-labelledby="auth-title">
    <h1 id="auth-title">{title}</h1>
    {mode === 'login' && !error && googleError === 'account' && <p className="info auth-feedback" role="alert">Para acessar esta conta, entre com seu e-mail e senha.</p>}
    {mode === 'login' && !error && googleError === 'error' && <p className="info auth-feedback" role="alert">Não foi possível entrar com Google. Tente novamente.</p>}
    {canUseGoogle && <div className="auth-provider">
      <a className="button secondary" href="/api/auth/google">Continuar com Google</a>
      {!mailUnavailable && <span aria-hidden="true">ou</span>}
    </div>}
    {backend === 'down' ? <p className="info" role="status">O servidor de contas está indisponível. Tente novamente mais tarde.</p>
      : backend === 'checking' ? <SkeletonLoad label="Conectando ao servidor de contas…" className="skeleton-form">
        <div className="skeleton-lines"><Skeleton width="30%" height={12}/><Skeleton height={48}/></div>
        <Skeleton height={48}/>
      </SkeletonLoad>
      : notice ? <p className="info" role="status">{noticeText[notice]}</p>
      : invalidLink ? <p className="info danger" role="alert">Abra o link completo enviado ao seu e-mail.</p>
      : mailUnavailable ? <p className="info" role="status">{mode === 'register' ? 'A criação de conta por e-mail está indisponível no momento.' : 'A recuperação por e-mail está indisponível no momento.'}</p>
      : <form className="stack auth-form" onSubmit={submit}>
          {mode === 'onboarding' ? <>
            <ProfileFields profile={profile} required={completeProfile}/>
            <label>Fuso horário<Select name="zone" defaultValue={profile?.timezone ?? 'America/Sao_Paulo'}>
              {[...new Set([profile?.timezone ?? 'America/Sao_Paulo', 'America/Sao_Paulo', 'America/Manaus', 'Europe/Lisbon', 'UTC'])].map(zone => <option key={zone}>{zone}</option>)}
            </Select></label>
          </> : <>
            {(mode === 'login' || mode === 'register' || (mode === 'reset' && !isResetLink)) && <label>E-mail<input
              type="email" name="email" inputMode="email" autoCapitalize="none" spellCheck={false}
              autoComplete={mode === 'login' ? 'username' : 'email'} maxLength={254} required/></label>}
            {mode === 'register' && <ProfileFields required/>}
            {mode === 'login' && <PasswordField mode="login"/>}
            {mode === 'register' && <PasswordField mode="register"/>}
            {isResetLink && <PasswordField mode="new"/>}
            {mode === 'verify' && <PasswordField mode="verify"/>}
            {isResetLink && <label>Confirme a nova senha<input type="password" name="confirm_password" autoComplete="new-password" maxLength={128} required/></label>}
          </>}
          {error && <p className="info danger" role="alert">{error}</p>}
          <button className="button primary" disabled={busy}>{busy ? 'Aguarde…'
            : mode === 'onboarding' ? 'Salvar perfil'
            : mode === 'reset' ? isResetLink ? 'Salvar nova senha' : 'Enviar link por e-mail'
            : title}</button>
        </form>}
    <div className="actions auth-links">
      {mode === 'login' ? <>
        <Link className="text-button" to="/register">Criar conta</Link>
        <Link className="text-button" to="/reset-password">Esqueci a senha</Link>
      </> : <Link className="text-button" to={profile?.onboarded ? '/account' : '/login'}>{profile?.onboarded ? 'Voltar à conta' : 'Voltar ao login'}</Link>}
      <Link className="text-button" to="/">Voltar à demonstração</Link>
    </div>
  </section></main>
}

export function AuthPage({mode}: {mode: Mode}) {
  return <AuthForm key={mode} mode={mode}/>
}
