// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { App } from '../src/main'
import { AdminApp } from '../src/admin/main'

const profile = {user_id:'mobile-fixture',display_name:'Atleta sintética',timezone:'America/Sao_Paulo',private:true,onboarded:true,weight_kg:70,password_login:true}
const row = {id:'admin-fixture',name:'Conta sintética',display_name:'Conta sintética',status:'active',version:1,body:'a'.repeat(600),pending_reports:1}
const records = {data:[row]}
const api:Record<string,unknown> = {
  '/api/health':{ok:true},
  '/api/profile':profile,
  '/api/auth/options':{email:true,google:true},
  '/api/auth/login':{onboarded:true},
  '/api/auth/register':{verification_required:true},
  '/api/auth/verify-email':{ok:true},
  '/api/auth/reset':{ok:true},
  '/api/auth/reset/confirm':{ok:true},
  '/api/auth/password-change':{ok:true},
  '/api/auth/account-deletion':{available:true},
  '/api/auth/account-deletion/confirm':{user_id:profile.user_id},
  '/api/workouts':{items:[],cursor:null},
  '/api/workouts/mobile-fixture':{id:'mobile-fixture',title:'Treino sintético',sport:'Corrida',date:'2026-11-25T12:00:00Z',seconds:360,distance:1000,quality:'manual',points:[]},
  '/api/wellness/water':{items:[]},
  '/api/wellness/overview':{today:'2026-11-25',consent:{granted:false,prior:false},prefs:{sleepGoal:480,waterGoal:2000,bodyModel:'female'},records:[],water:[],todayWater:[],training:[]},
  '/api/configuration':{flags:{},entitlements:[],maintenance_message:''},
  '/api/posts':{items:[]},
  '/admin/v1/auth/refresh':{access_token:'fixture'},
  '/admin/v1/me':{id:'admin-sintetico',name:'Administradora sintética',role:'super_admin',permissions:['*'],environment:'teste'},
  '/admin/v1/dashboard':{accounts:{total:1,new:1,previous:0,restricted:0},activities:[],active:1,updated_at:'2026-11-25T12:00:00Z',trend:[]},
  '/admin/v1/users':records, '/admin/v1/activities':records, '/admin/v1/moderation':records, '/admin/v1/plans':records,
  '/admin/v1/flags':records, '/admin/v1/settings':records, '/admin/v1/admins':records, '/admin/v1/audit':records,
  '/admin/v1/roles':{data:[]},
}
const paths = [
  ['/', /^Olá,/], ['/workout', /^Gravar atividade/], ['/history', 'Histórico'], ['/history/demo-0', /.+/],
  ['/records', 'Recordes pessoais'], ['/wellness', 'Saúde'], ['/goals', 'Metas e conquistas'], ['/medals', 'Medalhas'],
  ['/community', 'Comunidade'], ['/clubs', 'Clubes'], ['/clubs/club1', 'Corre Junto SP'], ['/challenges', 'Desafios globais'],
  ['/profile', /^Meu perfil · .+/], ['/profile/Lucas%20Almeida', 'Lucas Almeida'], ['/settings', 'Configurações'], ['/notifications', 'Notificações'],
  ['/subscription', 'Gratuito e Premium'], ['/recipes', 'Nutrição e receitas'], ['/meal-plans', 'Planos alimentares'],
  ['/shopping-list', 'Lista de compras'], ['/training-plans', 'Planos de treino'], ['/schedule', 'Agenda'],
  ['/stretching', 'Alongamento'], ['/saved', 'Salvos'], ['/login', 'Entrar'], ['/register', 'Criar conta'],
  ['/reset-password', 'Recuperar senha'], ['/verify-email', 'Confirmar e-mail'], ['/onboarding', 'Editar perfil'], ['/account', profile.display_name],
  ['/account/wellness', 'Saúde'], ['/account/workout', /^Gravar atividade/], ['/account/workouts/mobile-fixture', 'Treino sintético'],
  ['/delete-account', 'Excluir conta SportLife'],
  ['/admin', 'Página indisponível'], ['/página-inexistente', 'Página indisponível'],
] as const

const browser = window as Window & {happyDOM:{setWindowSize(size:{width:number;height:number}):void}}
let host:HTMLDivElement
let app:Root
let linkedStaff = false
const staffOrigin = location.hostname === 'localhost' ? 'http://localhost:8789' : 'http://127.0.0.1:8789'
const fetcher = vi.fn(async (url:string, _init?:RequestInit)=>{
  const path = url.split('?')[0]
  const payload = linkedStaff && path==='/api/configuration' ? {...api['/api/configuration'] as object,staff_panel:true}
    : linkedStaff && path==='/api/staff-panel' ? {origin:staffOrigin} : api[path]
  return Response.json(payload ?? {message:'Fixture indisponível'}, {status:payload ? 200 : 503})
})

beforeEach(()=>{
  linkedStaff = false
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true)
  vi.stubGlobal('fetch',fetcher)
  fetcher.mockClear()
  localStorage.clear()
  host=document.createElement('div')
  document.body.append(host)
  app=createRoot(host)
})

afterEach(()=>{
  act(()=>app.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

async function open(path:string, width=320, height=640) {
  browser.happyDOM.setWindowSize({width,height})
  history.replaceState({},'',path)
  await act(async ()=>app.render(<App/>))
}

it.each(paths)('renderiza a rota %s no viewport compacto', async(path,title)=>{
  await open(path)
  expect(host.querySelector('.error-fallback')).toBeNull()
  const headings = [...host.querySelectorAll('h1,h3')].map(el=>el.textContent)
  expect(headings.some(text=>typeof title==='string' ? text===title : title.test(text ?? ''))).toBe(true)
})

it('mantém os atalhos e o menu acessíveis nas larguras de referência e em paisagem', async()=>{
  await open('/', 320, 568)
  for (const width of [320,360,375,390,393,412,414,430,440,480]) {
    act(()=>browser.happyDOM.setWindowSize({width,height:800}))
    expect(window.innerWidth).toBe(width)
    expect(host.querySelectorAll('.mobile-tabs a')).toHaveLength(5)
  }
  act(()=>browser.happyDOM.setWindowSize({width:844,height:390}))
  const trigger=host.querySelector<HTMLButtonElement>('.mobile-menu')!
  act(()=>trigger.click())
  const menu=host.querySelector<HTMLDialogElement>('#mobile-drawer')!
  expect(menu.open).toBe(true)
  const health=menu.querySelector<HTMLAnchorElement>('a[href="/wellness"]')!
  act(()=>health.click())
  expect(menu.open).toBe(false)
  expect(host.querySelector('main h1')?.textContent).toBe('Saúde')
  expect(document.activeElement).toBe(host.querySelector('main'))
})

it('mantém o atalho e o painel fora da conta comum', async()=>{
  await open('/account')
  expect(host.querySelector('a[href="/api/staff-panel/view"]')).toBeNull()
})

it('exibe o atalho administrativo na conta vinculada', async()=>{
  linkedStaff = true
  await open('/account')
  expect(host.querySelector('a[href="/api/staff-panel/view"]')?.textContent).toContain('Painel administrativo')
})

it('só monta o quadro administrativo após autorização da API', async()=>{
  linkedStaff = true
  await open('/api/staff-panel/view')
  expect(host.querySelector('iframe')?.getAttribute('src')).toBe(staffOrigin+'/embedded')
  linkedStaff = false
  await act(async()=>window.dispatchEvent(new Event('focus')))
  expect(host.querySelector('iframe')).toBeNull()
  expect(host.textContent).toContain('Página indisponível')
})

it('entra com e-mail e senha e oferece a autenticação do Google', async()=>{
  await open('/login')
  const form=host.querySelector('form')!
  const email=form.querySelector<HTMLInputElement>('input[type=email]')!
  const password=form.querySelector<HTMLInputElement>('input[type=password]')!
  expect(email.inputMode).toBe('email')
  expect(password.autocomplete).toBe('current-password')
  expect(host.querySelector('a[href="/api/auth/google"]')?.textContent).toBe('Continuar com Google')
  email.value='teste@example.invalid'
  password.value='senha-sintetica-mobile'
  await act(async()=>form.requestSubmit())
  expect(fetcher).toHaveBeenCalledWith('/api/auth/login',expect.objectContaining({method:'POST'}))
  expect(location.pathname).toBe('/account')
})

it('envia os dados do cadastro e aguarda a confirmação do e-mail', async()=>{
  await open('/register')
  const form=host.querySelector('form')!
  const field=(name:string)=>form.querySelector<HTMLInputElement>(`[name="${name}"]`)!
  expect(field('password').autocomplete).toBe('new-password')
  expect(field('password').minLength).toBe(15)
  expect(field('discovery_other')).toBeNull()
  field('email').value='teste@example.invalid'
  field('password').value='senha-sintetica-mobile'
  field('name').value='Atleta sintética'
  field('sex').value='feminino'
  field('height_cm').value='170'
  field('weight_kg').value='61.5'
  act(()=>{
    field('discovery_source').value='outro'
    field('discovery_source').dispatchEvent(new Event('change',{bubbles:true}))
  })
  field('discovery_other').value='Evento de corrida'
  await act(async()=>form.requestSubmit())
  const match=fetcher.mock.calls.find(call=>call[0]==='/api/auth/register')
  expect(match).toBeDefined()
  expect(JSON.parse((match?.[1] as RequestInit)?.body as string)).toMatchObject({
    name:'Atleta sintética',sex:'feminino',height_cm:170,weight_kg:61.5,discovery_source:'outro',discovery_other:'Evento de corrida',
  })
  expect(host.querySelector('[role="status"]')?.textContent).toContain('link de confirmação')
  expect(location.pathname).toBe('/register')
})

it('confirma o e-mail sem manter o token na URL visível', async()=>{
  const token='a'.repeat(43)
  await open('/verify-email#token='+token)
  expect(location.hash).toBe('')
  const form=host.querySelector('form')!
  form.querySelector<HTMLInputElement>('input[name=password]')!.value='senha-sintetica-mobile'
  await act(async()=>form.requestSubmit())
  expect(fetcher).toHaveBeenCalledWith('/api/auth/verify-email',expect.objectContaining({
    method:'POST',body:JSON.stringify({token,password:'senha-sintetica-mobile'}),
  }))
  expect(host.querySelector('[role="status"]')?.textContent).toContain('E-mail confirmado')
})

it('redefine a senha depois de validar a confirmação digitada', async()=>{
  const token='b'.repeat(43)
  await open('/reset-password#token='+token)
  expect(location.hash).toBe('')
  const form=host.querySelector('form')!
  form.querySelector<HTMLInputElement>('input[name=password]')!.value='nova-senha-sintetica-mobile'
  const confirmation=form.querySelector<HTMLInputElement>('input[name=confirm_password]')!
  confirmation.value='outra-senha-sintetica-mobile'
  await act(async()=>form.requestSubmit())
  expect(fetcher).not.toHaveBeenCalledWith('/api/auth/reset/confirm',expect.anything())
  expect(host.querySelector('[role="alert"]')?.textContent).toContain('senhas precisam ser iguais')
  confirmation.value='nova-senha-sintetica-mobile'
  await act(async()=>form.requestSubmit())
  expect(fetcher).toHaveBeenCalledWith('/api/auth/reset/confirm',expect.objectContaining({
    method:'POST',body:JSON.stringify({token,password:'nova-senha-sintetica-mobile'}),
  }))
  expect(host.querySelector('[role="status"]')?.textContent).toContain('Senha atualizada')
})

it('solicita a troca de senha por e-mail na conta autenticada', async()=>{
  await open('/account')
  const change=[...host.querySelectorAll('button')].find(button=>button.textContent==='Trocar senha')!
  act(()=>change.click())
  const send=[...host.querySelectorAll('dialog button')].find(button=>button.textContent==='Enviar link por e-mail')!
  await act(async()=>send.click())
  expect(fetcher).toHaveBeenCalledWith('/api/auth/password-change',expect.objectContaining({method:'POST'}))
  expect(host.querySelector('dialog [role="status"]')?.textContent).toContain('Confira o e-mail')
})

it('envia o código de exclusão no corpo e limpa apenas o checkpoint da conta excluída', async()=>{
  const checkpoint = 'sportlife-workout-checkpoint'
  localStorage.setItem(checkpoint+':'+profile.user_id, '{}')
  localStorage.setItem(checkpoint+':outra-conta', '{}')
  await open('/delete-account')
  const send = [...host.querySelectorAll('button')].find(button=>button.textContent==='Enviar código por e-mail')!
  await act(async()=>send.click())
  const form = host.querySelector('form')!
  const code = 'a'.repeat(43)
  form.querySelector<HTMLInputElement>('[name="code"]')!.value=code
  await act(async()=>form.requestSubmit())
  expect(fetcher).toHaveBeenCalledWith('/api/auth/account-deletion/confirm', expect.objectContaining({
    method:'POST', body:JSON.stringify({code}),
  }))
  expect(location.href).not.toContain(code)
  expect(host.querySelector('[role="status"]')?.textContent).toContain('Sua conta foi excluída')
  expect(localStorage.getItem(checkpoint+':'+profile.user_id)).toBeNull()
  expect(localStorage.getItem(checkpoint+':outra-conta')).toBe('{}')
})

it('recupera a posição da lista ao voltar pelo histórico', async()=>{
  await open('/history')
  act(()=>{
    window.scrollTo(0, 375)
    window.dispatchEvent(new Event('scroll'))
    host.querySelector<HTMLAnchorElement>('a[href="/records"]')!.click()
  })
  expect(location.pathname).toBe('/records')
  expect(window.scrollY).toBe(0)
  await act(async()=>history.back())
  expect(location.pathname).toBe('/history')
  expect(window.scrollY).toBe(375)
})

it.each([
  ['dashboard','Visão geral'],['users','Usuários'],['activities','Atividades'],['moderation','Moderação'],
  ['plans','Planos e benefícios'],['flags','Feature flags'],['settings','Configurações'],['admins','Administradores'],['audit','Auditoria'],
])('renderiza o módulo administrativo %s em um viewport compacto', async(section,title)=>{
  browser.happyDOM.setWindowSize({width:320,height:640})
  history.replaceState({},'', '/?section='+section)
  await act(async()=>app.render(<BrowserRouter><AdminApp/></BrowserRouter>))
  expect(host.querySelector('main h1')?.textContent).toBe(title)
  if (section==='dashboard') {
    expect(host.querySelectorAll('.admin-kpis .kpi')).toHaveLength(4)
    return
  }
  const table=host.querySelector('.result-table')!
  expect(table).not.toBeNull()
  expect(table.querySelector('th')?.getAttribute('scope')).toBe('col')
  expect(table.querySelector('.table-field')?.getAttribute('aria-hidden')).toBe('true')
  if (section==='moderation') expect(table.querySelector('.post-snippet')?.textContent).toBe(row.body)
})
