import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { accountRequest, AccountRequestError } from './account-client'
import { Brand } from './brand'
import { Skeleton, SkeletonLoad } from './skeleton'
import { clearAccountWorkoutCheckpoint } from './workout'
import './auth.css'

type Status = {available: boolean}

export function AccountDeletionPage() {
  const [status, setStatus] = useState<Status>()
  const [loading, setLoading] = useState(true)
  const [stage, setStage] = useState<'ready' | 'sent' | 'done'>('ready')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const confirmationForm = useRef<HTMLFormElement>(null)

  useEffect(() => {
    const controller = new AbortController()
    accountRequest<Status>('auth/account-deletion', 'GET', undefined, controller.signal).then(value => {
      if (!controller.signal.aborted) setStatus(value)
    }).catch(issue => {
      if (!controller.signal.aborted && !(issue instanceof AccountRequestError && issue.status === 401)) {
        setError('O serviço de contas está indisponível. Tente novamente mais tarde.')
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [])

  async function perform(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try { await action() }
    catch (issue) {
      setError(issue instanceof AccountRequestError ? issue.message : 'Confira a conexão e tente novamente.')
    } finally { setBusy(false) }
  }

  function sendCode() {
    void perform(async () => {
      await accountRequest('auth/account-deletion', 'POST', {})
      confirmationForm.current?.reset()
      setStage('sent')
    })
  }

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!status) return
    const code = String(new FormData(event.currentTarget).get('code') ?? '').trim()
    void perform(async () => {
      const deleted = await accountRequest<{user_id:string}>('auth/account-deletion/confirm', 'POST', {code})
      setStage('done')
      try { clearAccountWorkoutCheckpoint(deleted.user_id) }
      catch { setError('Para apagar um treino em andamento retido neste aparelho, limpe os dados do site nas configurações do navegador.') }
    })
  }

  return <main className="auth-layout"><Brand/><section className="panel roomy" aria-labelledby="account-deletion-title">
    <h1 id="account-deletion-title">Excluir conta SportLife</h1>
    {stage === 'done' ? <p role="status">Sua conta foi excluída e as sessões foram encerradas.</p> : <>
      <p>Esta ação é permanente. Ela remove o perfil, os treinos, os registros de saúde, a agenda e as publicações vinculados à sua conta.</p>
      {loading ? <SkeletonLoad label="Verificando sua sessão…"><Skeleton height={48}/></SkeletonLoad>
        : !status ? <div className="actions auth-links"><Link className="button primary" to="/login">Entrar para excluir a conta</Link></div>
        : !status.available ? <p className="info" role="status">O envio de códigos está indisponível neste ambiente.</p>
        : stage === 'ready' ? <div className="actions auth-links">
          <button type="button" className="button secondary" disabled={busy} onClick={sendCode}>{busy ? 'Enviando…' : 'Enviar código por e-mail'}</button>
        </div> : <form ref={confirmationForm} className="stack auth-form" onSubmit={confirm}>
          <p role="status">Confira seu e-mail. Use o código nesta mesma sessão em até 15 minutos.</p>
          <label>Código de confirmação<input name="code"
            autoComplete="off" autoCapitalize="none" spellCheck={false} pattern="[A-Za-z0-9_\-]{43}" maxLength={43} required/></label>
          <div className="actions"><button type="submit" className="button primary" disabled={busy}>{busy ? 'Aguarde…' : 'Excluir minha conta'}</button>
          <button type="button" className="button secondary" disabled={busy} onClick={sendCode}>Enviar novo código</button></div>
        </form>}
    </>}
    {error && <p className="info danger" role="alert">{error}</p>}
    <div className="actions auth-links"><Link className="text-button" to={stage === 'done' ? '/' : '/account'}>
      {stage === 'done' ? 'Voltar ao início' : 'Voltar à conta'}
    </Link></div>
  </section></main>
}
