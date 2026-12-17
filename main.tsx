import { useEffect,useState,type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { useMobileKeyboard } from '../mobile'
import { BrowserRouter,useSearchParams } from 'react-router-dom'
import { Activity, BadgeCheck, ChevronRight, CreditCard, FileClock, Flag, Gauge, KeyRound, LogOut, Menu, Search, Settings2, ShieldCheck, UsersRound } from 'lucide-react'
import { BrandMark } from '../brand'
import brandIcon from '../../public/assets/logo.svg?inline'
import { api,ApiError,refresh,setAccess } from './client'
import { Dashboard,Module,permitted,roles,type Section,type Viewer } from './modules'
import { Dialog,ErrorBox,Loading,MutationForm,shortDate,type Mutation } from './ui'
import './style.css'

const sections=[
  {key:'dashboard',name:'Visão geral',category:'Painel',description:'Indicadores e pendências da operação.',icon:Gauge,permission:'dashboard:overview:read'},
  {key:'users',name:'Usuários',category:'Operação',description:'Consulte contas, sessões e intervenções.',icon:UsersRound,permission:'users:account:read'},
  {key:'activities',name:'Atividades',category:'Operação',description:'Consulte modalidade, origem e qualidade dos registros.',icon:Activity,permission:'activities:activity:read'},
  {key:'moderation',name:'Moderação',category:'Operação',description:'Revise denúncias e decida sobre publicações.',icon:ShieldCheck,permission:'moderation:post:read'},
  {key:'plans',name:'Planos e benefícios',category:'Plataforma',description:'Configure preços, promoções e direitos de acesso.',icon:CreditCard,permission:'billing:plan:read'},
  {key:'flags',name:'Feature flags',category:'Plataforma',description:'Controle quais contas podem usar cada funcionalidade.',icon:Flag,permission:'platform:flag:read'},
  {key:'settings',name:'Configurações',category:'Plataforma',description:'Gerencie parâmetros operacionais versionados.',icon:Settings2,permission:'platform:setting:read'},
  {key:'admins',name:'Administradores',category:'Segurança',description:'Gerencie papéis e acesso ao painel.',icon:KeyRound,permission:'admins:account:read'},
  {key:'audit',name:'Auditoria',category:'Segurança',description:'Consulte o registro das operações e decisões de acesso.',icon:FileClock,permission:'security:audit:read'},
] as const
const groups=['Painel','Operação','Plataforma','Segurança']

function Brand(){
  return <div className="admin-brand" role="img" aria-label="SportLife Admin">
    <BrandMark/>
    <img className="admin-brand-symbol" src={brandIcon} width={44} height={44} alt=""/>
    <small>Admin</small>
  </div>
}

function Login({onLogin}:{onLogin:(viewer:Viewer)=>void}){
  const [challenge,setChallenge]=useState('')
  const [invitation,setInvitation]=useState(()=>new URLSearchParams(location.hash.slice(1)).get('invite')??'')
  const [enrollment,setEnrollment]=useState<{enrollment:string;seed:string}>()
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState<unknown>()
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setBusy(true);setError(undefined)
    const f=new FormData(e.currentTarget)
    try {
      if(enrollment){
        const session=await api<{access_token:string}>('/auth/activate/verify',{method:'POST',body:{enrollment:enrollment.enrollment,code:String(f.get('code'))}})
        setAccess(session.access_token)
        history.replaceState(history.state,'',location.pathname+location.search)
        onLogin(await api<Viewer>('/me'))
      }else if(invitation){
        const password=String(f.get('password'))
        if(password!==f.get('confirm-password'))throw new Error('As senhas precisam ser iguais.')
        const result=await api<{enrollment:string;seed:string}>('/auth/activate',{method:'POST',body:{invitation,password}})
        history.replaceState(history.state,'',location.pathname+location.search)
        setEnrollment(result)
      }else if(challenge){
        const session=await api<{access_token:string}>('/auth/mfa/verify',{method:'POST',body:{challenge,code:String(f.get('code'))}})
        setAccess(session.access_token)
        onLogin(await api<Viewer>('/me'))
      }else{
        const result=await api<{challenge:string}>('/auth/login',{method:'POST',body:{email:String(f.get('email')),password:String(f.get('password'))}})
        setChallenge(result.challenge)
      }
    } catch(issue) {setError(issue)} finally {setBusy(false)}
  }
  const requiresCode=Boolean(challenge||enrollment)
  const title=enrollment?'Configure seu autenticador':invitation?'Ativar convite':challenge?'Confirme sua identidade':'Acesso administrativo'
  const copy=enrollment?'Cadastre a chave em um autenticador TOTP. Selecione seis dígitos, período de 30 segundos e SHA-1.':
    invitation?'Crie uma senha para sua conta administrativa.':challenge?'Digite o código de seis dígitos do seu aplicativo autenticador.':'Use seu e-mail e sua senha de administrador.'
  function reset(){
    setChallenge('');setInvitation('');setEnrollment(undefined);setError(undefined)
    history.replaceState(history.state,'',location.pathname+location.search)
  }
  return <main className="admin-login">
    <section className="login-content">
      <Brand/>
      <div className="login-card">
        <span className="admin-tile red">{requiresCode?<BadgeCheck size={22}/>:<KeyRound size={22}/>}</span>
        <h1>{title}</h1>
        <p>{copy}</p>{enrollment&&<code className="mfa-seed">{enrollment.seed}</code>}
        <form className="admin-form" key={requiresCode?'mfa':'credentials'} onSubmit={submit}>
          {requiresCode?<label>Código MFA<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus/></label>:<>
            {!invitation&&<label>E-mail<input name="email" type="email" inputMode="email" autoCapitalize="none" autoComplete="username" required maxLength={254} placeholder="nome@exemplo.com"/></label>}
            <label>{invitation?'Nova senha administrativa':'Senha administrativa'}<input name="password" type="password" autoComplete={invitation?'new-password':'current-password'} minLength={12} maxLength={128} required/></label>
            {invitation&&<label>Confirme a nova senha<input name="confirm-password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required/></label>}
          </>}
          {error!==undefined&&<ErrorBox error={error}/>}
          <button className="admin-button primary" disabled={busy}>{busy?'Aguarde…':requiresCode?'Confirmar e entrar':'Continuar'}</button>
          {(challenge||invitation)&&<button type="button" className="admin-text" onClick={reset}>Voltar ao login</button>}
        </form>
      </div>
    </section>
    <aside className="login-visual" aria-label="SportLife Admin">
      <div className="login-art" aria-hidden="true"><div/><div/><div/></div>
      <div className="login-visual-text"><ShieldCheck size={28}/><strong>SportLife<br/><em>Admin.</em></strong><p>Gestão de contas, moderação e configuração da plataforma.</p></div>
    </aside>
  </main>
}

function Workspace({viewer,onLogout}:{viewer:Viewer;onLogout:()=>void}){
  const [params,setParams]=useSearchParams()
  const requested=params.get('section')??'dashboard'
  const available=sections.filter(item=>permitted(viewer,item.permission))
  const current=available.find(item=>item.key===requested)
  const [search,setSearch]=useState(false)
  const [searchText,setSearchText]=useState('')
  const [menu,setMenu]=useState(false)
  const [collapsed,setCollapsed]=useState(false)
  const [mutation,setMutation]=useState<Mutation>()
  const [invite,setInvite]=useState<{link:string;expires_at:string}>()
  const [revision,setRevision]=useState(0)
  const [notice,setNotice]=useState('')
  const [logoutError,setLogoutError]=useState<unknown>()
  const days=['1','7','30','90'].includes(params.get('days')??'')?params.get('days')!:'30'

  useEffect(()=>{
    const handler=(e:KeyboardEvent)=>{
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setSearch(true)}
    }
    window.addEventListener('keydown',handler)
    return ()=>window.removeEventListener('keydown',handler)
  },[])
  useEffect(()=>{
    if(!notice)return
    const timeout=window.setTimeout(()=>setNotice(''),4800)
    return ()=>window.clearTimeout(timeout)
  },[notice])
  function open(section:Section){
    setParams(section==='dashboard'?{}:{section})
    setMenu(false);setSearch(false);setSearchText('')
  }
  function update(key:string,value:string){
    setParams(p=>{
      const next=new URLSearchParams(p)
      if(value)next.set(key,value);else next.delete(key)
      if(key!=='cursor'&&key!=='user')next.delete('cursor')
      return next
    })
  }
  async function logout(){
    setLogoutError(undefined)
    try {
      try {await api('/auth/logout',{method:'POST'})}
      catch(error){
        if(!(error instanceof ApiError)||error.status!==401)throw error
        await refresh()
        await api('/auth/logout',{method:'POST'})
      }
      setAccess('');onLogout()
    } catch(error) {setLogoutError(error)}
  }
  function openPeople(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    if(!searchText.trim()||!permitted(viewer,'users:account:read')) return
    setParams({section:'users',q:searchText.trim()})
    setSearch(false);setSearchText('')
  }
  const nav=<nav aria-label="Módulos do painel">{groups.map(group=>{
    const list=available.filter(item=>item.category===group)
    return list.length?<div className="admin-nav-group" key={group}><span>{group}</span>{list.map(({key,name,icon:Icon})=><button key={key} className={key===requested?'selected':''} title={name} aria-current={key===requested?'page':undefined} onClick={()=>open(key)}><Icon size={18}/><span>{name}</span></button>)}</div>:null
  })}</nav>
  return <div className={`admin-shell${collapsed?' collapsed':''}`}>
    <aside className="admin-sidebar"><Brand/>{nav}<div className="sidebar-bottom"><ShieldCheck size={16}/> <span>Acesso por perfil e MFA</span></div></aside>
    <div className="admin-viewport">
      <header className="admin-topbar">
        <div className="admin-breadcrumb"><button className="admin-icon desktop-menu" aria-label={collapsed?'Expandir menu':'Recolher menu'} onClick={()=>setCollapsed(!collapsed)}><Menu size={19}/></button><button className="admin-icon mobile-menu" aria-label="Abrir menu" aria-haspopup="dialog" aria-expanded={menu} onClick={()=>setMenu(true)}><Menu size={21}/></button><span>Admin</span><ChevronRight size={14}/><strong>{current?.name??'Acesso restrito'}</strong></div>
        <div className="topbar-right"><button className="search-trigger" aria-label="Pesquisar no painel" onClick={()=>setSearch(true)}><Search size={17}/><span>Pesquisar</span><kbd>Ctrl K</kbd></button><span className="environment" title="Ambiente atual">{viewer.environment}</span><div className="viewer"><span className="viewer-avatar">{viewer.name.slice(0,1).toUpperCase()}</span><div><strong>{viewer.name}</strong><small>{roles[viewer.role]??viewer.role}</small></div></div><button className="admin-icon" title="Sair" aria-label="Sair" onClick={logout}><LogOut size={18}/></button></div>
      </header>
      <main className="admin-main">
        <div className="admin-heading"><h1>{current?.name??'Acesso restrito'}</h1><p>{current?.description??'Seu perfil não tem autorização para abrir este módulo.'}</p></div>
        {logoutError!==undefined&&<ErrorBox error={logoutError} retry={logout}/>}
        {current?.key==='dashboard'?<Dashboard days={days} change={value=>update('days',value)} revision={revision} open={open}/>:current?<Module section={current.key} viewer={viewer} query={params} set={update} edit={setMutation} revision={revision}/>:null}
      </main>
    </div>
    {menu&&<Dialog title="Menu administrativo" close={()=>setMenu(false)}>{nav}</Dialog>}
    {search&&<Dialog title="Pesquisar" close={()=>{setSearch(false);setSearchText('')}}>
      <form className="search-form admin-form" onSubmit={openPeople}><label>Pesquise módulos ou contas<input autoFocus value={searchText} onChange={e=>setSearchText(e.target.value)} placeholder="Ex. moderação, nome ou ID" maxLength={100}/></label>{permitted(viewer,'users:account:read')&&<button className="admin-button" disabled={!searchText.trim()}>Buscar contas</button>}</form>
      <div className="search-results">{available.filter(i=>i.name.toLocaleLowerCase('pt-BR').includes(searchText.toLocaleLowerCase('pt-BR'))).map(({key,name,icon:Icon})=><button className="admin-button" onClick={()=>open(key)} key={key}><Icon size={16}/>{name}</button>)}</div>
    </Dialog>}
    {mutation&&<MutationForm mutation={mutation} close={()=>setMutation(undefined)} done={response=>{
      setMutation(undefined);setRevision(v=>v+1);setNotice('Alteração registrada na auditoria.')
      if(response&&typeof response==='object'&&'invitation' in response&&'expires_at' in response){
        setInvite({link:location.origin+'/#invite='+String(response.invitation),expires_at:String(response.expires_at)})
      }
    }}/>}
    {invite&&<Dialog title="Convite criado" close={()=>setInvite(undefined)}>
      <p className="muted">Use um canal privado para entregar o link ao destinatário. O convite vence em {shortDate(invite.expires_at)}.</p>
      <div className="admin-form"><label>Link de uso único<input readOnly value={invite.link} onFocus={e=>e.currentTarget.select()}/></label></div>
    </Dialog>}
    {notice&&<div role="status" className="admin-toast"><BadgeCheck size={18}/>{notice}</div>}
  </div>
}

export function AdminApp(){
  useMobileKeyboard()
  const [viewer,setViewer]=useState<Viewer>()
  const [loading,setLoading]=useState(true)
  useEffect(()=>{
    let canceled=false
    const ended=()=>setViewer(undefined)
    window.addEventListener('admin-session-ended',ended)
    if(new URLSearchParams(location.hash.slice(1)).has('invite')){
      setLoading(false)
      return ()=>window.removeEventListener('admin-session-ended',ended)
    }
    refresh().then(()=>api<Viewer>('/me')).then(value=>{if(!canceled)setViewer(value)}).catch(()=>setAccess('')).finally(()=>{if(!canceled)setLoading(false)})
    return ()=>{canceled=true;window.removeEventListener('admin-session-ended',ended)}
  },[])
  if(loading)return <main className="login-loading"><Brand/><Loading label="Verificando a sessão administrativa…"/></main>
  return viewer?<Workspace viewer={viewer} onLogout={()=>setViewer(undefined)}/>:<Login onLogin={setViewer}/>
}

const root = document.getElementById('admin-root')
if (root) createRoot(root).render(<BrowserRouter><AdminApp/></BrowserRouter>)
