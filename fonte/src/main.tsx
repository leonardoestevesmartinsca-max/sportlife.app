import {lazy, Suspense} from 'react'
import { ProfileAvatar } from './profile-photo'
import { Component, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter, Link, NavLink, Outlet, Route, Routes, useLocation, useNavigationType } from 'react-router-dom'
import { Activity, Bell, Bookmark, CalendarDays, ChevronDown, CircleHelp, Crown, Dumbbell, HeartPulse, History, House, LayoutGrid, LogIn, Menu, Plus, Settings, Shield, Target, UserRound, UsersRound, Utensils, X, type LucideIcon } from 'lucide-react'
import { Brand } from './brand'
import { SportProvider, useSport } from './store'
import { Dashboard } from './dashboard'
import { WorkoutPage, WorkoutDetail, HistoryPage, RecordsPage } from './workout'
import { WellnessPage } from './health/page'
import { AccountWellness } from './health/account'
import {GeneralEvents} from './club-manage'
import {AthletePage} from './public-community'
import { GoalsPage, MedalsPage, SettingsPage, ProfilePage, NotificationsPage, SubscriptionPage, AuthPage } from './athlete'
import { CommunityPage, ClubsPage, ClubDetail, ChallengesPage } from './social'
import { MealPlansPage, RecipesPage, ShoppingPage, StretchingPage, SavedPage, TrainingPage } from './routine'
import { Empty } from './ui'
import { SchedulePage } from './schedule-page'
import { PremiumAccessProvider, PremiumPage, usePremiumAccess } from './premium'
import { ScheduleProvider } from './schedule-store'
import { AccountPage, AccountWorkoutDetail, AccountWorkoutRecorder, StaffPanelPage } from './account'
import { AccountDeletionPage } from './account-deletion'
import { useMobileKeyboard } from './mobile'
import './style.css'

type NavItem = { to: string; name: string; icon: LucideIcon }
const groups: {name: string; items: NavItem[]}[] = [
  {name: 'PRINCIPAL', items: [
    {to: '/', name: 'Início', icon: House},
    {to: '/community', name: 'Comunidade', icon: UsersRound},
    {to: '/clubs', name: 'Clubes', icon: Shield},
    {to: '/profile', name: 'Meu perfil', icon: UserRound},
  ]},
  {name: 'MEU TREINO', items: [
    {to: '/history', name: 'Histórico', icon: History},
    {to: '/goals', name: 'Metas e conquistas', icon: Target},
    {to: '/wellness', name: 'Saúde', icon: HeartPulse},
    {to: '/schedule', name: 'Agenda', icon: CalendarDays},
  ]},
  {name: 'EXPLORAR', items: [
    {to: '/training-plans', name: 'Planos de treino', icon: Dumbbell},
    {to: '/recipes', name: 'Nutrição', icon: Utensils},
    {to: '/stretching', name: 'Alongamento', icon: Activity},
    {to: '/saved', name: 'Salvos', icon: Bookmark},
  ]},
]
const labels = Object.fromEntries(groups.flatMap(group => group.items.map(item => [item.to, item.name])))
Object.assign(labels, {'/workout': 'Gravar atividade', '/records': 'Recordes pessoais', '/medals': 'Medalhas', '/challenges': 'Desafios', '/shopping-list': 'Lista de compras', '/meal-plans': 'Planos alimentares', '/settings': 'Configurações', '/subscription': 'SportLife Premium', '/notifications': 'Notificações'})

class Boundary extends Component<{children: ReactNode}, {error: boolean}> {
  state = {error: false}
  static getDerivedStateFromError() { return {error: true} }
  render() {
    if (!this.state.error) return this.props.children
    return <div className="panel roomy error-fallback" role="alert"><h1>Não foi possível abrir esta tela</h1><p>Recarregue para tentar novamente.</p><div className="actions"><button className="button primary" onClick={() => location.reload()}>Tentar novamente</button><a className="button secondary" href="/">Voltar ao início</a></div></div>
  }
}

function SideNavigation({close}: {close?: () => void}) {
  return <>
    <div className="sidebar-brand"><Brand/>{close && <button className="icon-button drawer-close" aria-label="Fechar menu" onClick={close}><X size={20}/></button>}</div>
    <div className="sidebar-nav">
      {groups.map(group => <div className="nav-group" key={group.name}><div className="nav-caption">{group.name}</div>{group.items.map(({to, name, icon: Icon}) => <NavLink key={to} to={to} end={to === '/'} onClick={close}><Icon size={19} strokeWidth={1.8}/><span>{name}</span></NavLink>)}</div>)}
    </div>
    <div className="sidebar-footer">
      <NavLink to="/subscription" onClick={close} className="premium-nav"><span><Crown size={17}/></span><div><strong>SportLife Premium</strong><small>Conheça o plano</small></div></NavLink>
      <NavLink to="/account" onClick={close} className="settings-nav"><LogIn size={19} strokeWidth={1.8}/>Minha conta</NavLink>
      <NavLink to="/settings" onClick={close} className="settings-nav"><Settings size={19} strokeWidth={1.8}/>Configurações</NavLink>
    </div>
  </>
}

function MobileTabs() {
  const [home, community, clubs, profile] = groups[0].items
  const tabs = [
    home,
    {...community, name: 'Feed da comunidade', label: 'Feed'},
    {to: '/workout', name: 'Gravar atividade', label: 'Gravar', icon: Plus},
    clubs,
    {...profile, label: 'Perfil'},
  ]
  return <nav className="mobile-tabs" aria-label="Atalhos principais">{tabs.map(({to, name, icon: Icon, ...tab}) =>
    <NavLink key={to} to={to} end={to === '/'} aria-label={name} className={to === '/workout' ? 'mobile-add' : undefined}>
      <span className={to === '/workout' ? 'mobile-tab-icon glow-primary' : 'mobile-tab-icon'}><Icon size={21} aria-hidden="true"/></span>
      <span className="mobile-tab-label">{'label' in tab ? tab.label : name}</span>
    </NavLink>
  )}</nav>
}

function Layout() {
  const premium=usePremiumAccess()==='premium'
  const {state} = useSport()
  const {pathname, key} = useLocation()
  const navigation = useNavigationType()
  const [mobile, setMobile] = useState(false)
  const drawer = useRef<HTMLDialogElement>(null)
  const main = useRef<HTMLElement>(null)
  const previous = useRef(key)
  const positions = useRef(new Map<string, number>())

  function closeMenu() {
    if (drawer.current?.open) {
      drawer.current.close()
      setMobile(false)
    }
  }
  function openMenu() {
    drawer.current?.showModal()
    drawer.current?.querySelector<HTMLButtonElement>('.drawer-close')?.focus()
    setMobile(true)
  }
  const section = '/' + pathname.split('/')[1]
  const title = labels[section] ?? 'SportLife'
  const unread = state.notices.filter(n => !n.read).length
  const initials = state.settings.name.split(/\s+/).map(x => x.at(0)).filter(Boolean).slice(0,2).join('').toUpperCase() || 'SL'
  useLayoutEffect(() => {
    closeMenu()
    if (previous.current !== key) {
      main.current?.focus({preventScroll:true})
      window.scrollTo({top:navigation === 'POP' ? positions.current.get(key) ?? 0 : 0, behavior:'instant'})
      previous.current = key
    }
    const store = () => {
      const history = positions.current
      history.delete(key)
      history.set(key, window.scrollY)
      if (history.size > 40) history.delete(history.keys().next().value!)
    }
    window.addEventListener('scroll', store, {passive:true})
    return () => window.removeEventListener('scroll', store)
  }, [key, navigation])
  useEffect(() => {
    const restoration = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'
    const compact = window.matchMedia('(max-width: 900px), (orientation: landscape) and (max-height: 500px) and (pointer: coarse)')
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (!event.matches) closeMenu()
    }
    compact.addEventListener('change', closeOnDesktop)
    return () => {
      compact.removeEventListener('change', closeOnDesktop)
      window.history.scrollRestoration = restoration
    }
  }, [])
  return <div className={`shell mobile-nav-${state.settings.nav}`}>
    <a className="skip-link" href="#main" onClick={event => {event.preventDefault(); document.getElementById('main')?.focus()}}>Ir para o conteúdo</a>
    <aside className="sidebar" aria-label="Navegação principal"><SideNavigation/></aside>
    <dialog ref={drawer} id="mobile-drawer" className="drawer" aria-label="Menu SportLife" onClose={() => setMobile(false)} onClick={event => {if (event.target === event.currentTarget) closeMenu()}}>
      <nav className="drawer-content" aria-label="Navegação do SportLife"><SideNavigation close={closeMenu}/></nav>
    </dialog>
    <div className="main-column">
      <div className="navigation-chrome">
        <header className="topbar">
          <div className="topbar-left"><button className="icon-button mobile-menu" aria-label="Abrir menu" aria-expanded={mobile} aria-controls="mobile-drawer" aria-haspopup="dialog" onClick={openMenu}><Menu size={22}/></button><div className="mobile-brand"><Brand compact/></div><div className="breadcrumb"><LayoutGrid size={17} aria-hidden="true"/><span>Painel</span><b aria-hidden="true">/</b><strong>{title}</strong></div></div>
          <div className="topbar-actions"><Link className="button secondary top-record" to="/workout"><Plus size={17}/>Gravar</Link>{!pages && <span className="demo-label" title="Os dados desta demonstração ficam neste navegador">Demonstração</span>}<Link className="icon-button notification-button" to="/notifications" title="Notificações" aria-label={unread ? `Notificações, ${unread} {unread === 1 ? 'não lida' : 'não lidas'}` : 'Notificações'}><Bell size={21}/>{unread > 0 && <span className="notification-dot"/>}</Link><span className="top-divider"/><Link className="user-link" to="/profile"><ProfileAvatar initials={initials}/><span className="user-text"><strong>{state.settings.name}</strong><small>{premium?'Plano Premium':'Plano Gratuito'}</small></span><ChevronDown size={14} aria-hidden="true"/></Link></div>
        </header>
        <MobileTabs/>
      </div>
      <main ref={main} id="main" className="main-content" tabIndex={-1}><Boundary key={key}><Outlet/></Boundary></main>
    </div>
  </div>
}

const FirebaseSession = lazy(() => import('./firebase-session'))
const pages = import.meta.env.MODE === 'github-pages'

export function App() {
  useMobileKeyboard()
  const Router = location.protocol === 'file:' || import.meta.env.MODE === 'github-pages' ? HashRouter : BrowserRouter
  const content = <ScheduleProvider><PremiumAccessProvider><Routes>
    <Route element={<Layout/>}>
      <Route path="events" element={<GeneralEvents/>}/><Route index element={<Dashboard/>}/><Route path="athletes/:id" element={<AthletePage/>}/>
      <Route path="workout" element={<WorkoutPage/>}/>
      <Route path="history" element={<HistoryPage/>}/>
      <Route path="history/:id" element={<WorkoutDetail/>}/>
      <Route path="records" element={<RecordsPage/>}/>
      <Route path="wellness" element={<WellnessPage/>}/>
      <Route path="goals" element={<GoalsPage/>}/>
      <Route path="medals" element={<MedalsPage/>}/>
      <Route path="community" element={<CommunityPage/>}/>
      <Route path="clubs" element={<ClubsPage/>}/>
      <Route path="clubs/:id" element={<ClubDetail/>}/>
      <Route path="challenges" element={<ChallengesPage/>}/>
      <Route path="profile" element={<ProfilePage/>}/>
      <Route path="profile/:name" element={<ProfilePage/>}/>
      <Route path="settings" element={<SettingsPage/>}/>
      <Route path="notifications" element={<NotificationsPage/>}/>
      <Route path="subscription" element={<SubscriptionPage/>}/>
      <Route path="recipes" element={<PremiumPage kind="nutrition" title="Nutrição e receitas">{data=><RecipesPage {...data}/>}</PremiumPage>}/>
      <Route path="meal-plans" element={<PremiumPage kind="nutrition" title="Planos alimentares">{data=><MealPlansPage foods={data.foods}/>}</PremiumPage>}/>
      <Route path="shopping-list" element={<ShoppingPage/>}/>
      <Route path="training-plans" element={<PremiumPage kind="training" title="Planos de treino">{data=><TrainingPage {...data}/>}</PremiumPage>}/>
      <Route path="schedule" element={<SchedulePage/>}/>
      <Route path="stretching" element={<StretchingPage/>}/>
      <Route path="saved" element={<SavedPage/>}/>
      <Route path="*" element={<Empty icon={CircleHelp} title="Página indisponível" action={<Link className="button primary" to="/">Voltar ao início</Link>}/>}/>
    </Route>
    <Route path="login" element={<AuthPage mode="login"/>}/>
    <Route path="register" element={<AuthPage mode="register"/>}/>
    <Route path="verify-email" element={<AuthPage mode="verify"/>}/>
    <Route path="reset-password" element={<AuthPage mode="reset"/>}/>
    <Route path="onboarding" element={<AuthPage mode="onboarding"/>}/>
    <Route path="account" element={<AccountPage/>}/>
    <Route path="delete-account" element={<AccountDeletionPage/>}/>
    <Route path="api/staff-panel/view" element={<StaffPanelPage/>}/>
    <Route path="account/wellness" element={<AccountWellness/>}/>
    <Route path="account/workout" element={<AccountWorkoutRecorder/>}/>
    <Route path="account/workouts/:id" element={<AccountWorkoutDetail/>}/>
  </Routes></PremiumAccessProvider></ScheduleProvider>
  return <Router><Boundary>{pages
    ? <Suspense fallback={<p role="status">Carregando conta…</p>}><FirebaseSession>{content}</FirebaseSession></Suspense>
    : <SportProvider>{content}</SportProvider>}</Boundary></Router>
}

const root = document.getElementById('root')
if (root) createRoot(root).render(<App/>)

if (import.meta.env.PROD && location.protocol !== 'file:' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => {}) })
}
