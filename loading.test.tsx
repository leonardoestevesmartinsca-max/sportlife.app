// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AccountPage } from '../src/account'
import { accountRequest, type AccountProfile } from '../src/account-client'

vi.mock('../src/account-client', () => ({accountRequest: vi.fn()}))

let wrapper: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.mocked(accountRequest).mockReset()
  wrapper = document.body.appendChild(document.createElement('div'))
  root = createRoot(wrapper)
})

afterEach(() => {
  act(() => root.unmount())
  wrapper.remove()
  vi.unstubAllGlobals()
})

function openAccount() {
  act(() => root.render(<MemoryRouter><AccountPage/></MemoryRouter>))
}

it('mostra o esqueleto somente enquanto a conta e suas atividades carregam', async () => {
  let finishProfile: (result: AccountProfile) => void = () => {}
  let finishHistory: (result: {items: []; cursor: null}) => void = () => {}
  const profile = new Promise<AccountProfile>(resolve => { finishProfile = resolve })
  const history = new Promise<{items: []; cursor: null}>(resolve => { finishHistory = resolve })
  vi.mocked(accountRequest).mockImplementation(async path => {
    if (path === 'profile') return profile
    if (path === 'workouts') return history
    if (path === 'configuration') return {flags:{},entitlements:[],maintenance_message:''}
    return {items:[]}
  })

  openAccount()
  expect(wrapper.querySelector('.skeleton-load[role="status"]')?.textContent).toBe('Carregando sua conta…')
  expect(wrapper.querySelector('.skeleton-load div[aria-hidden="true"] .skeleton-shape')).not.toBeNull()
  await act(async () => finishProfile({user_id:'athlete-1', display_name:'Atleta', timezone:'America/Sao_Paulo', private:true, onboarded:true, weight_kg:70}))
  expect(wrapper.querySelector('.skeleton-load')).not.toBeNull()
  expect(wrapper.textContent).not.toContain('Nenhuma atividade')
  await act(async () => finishHistory({items:[],cursor:null}))
  expect(wrapper.querySelector('.skeleton-load')).toBeNull()
  expect(wrapper.querySelector('h1')?.textContent).toBe('Atleta')
  expect(wrapper.textContent).toContain('Nenhuma atividade registrada nesta conta.')
})

it('encerra o esqueleto quando a conta não pode ser carregada', async () => {
  vi.mocked(accountRequest).mockRejectedValue(new Error('Não foi possível acessar sua conta.'))
  await act(async () => openAccount())
  expect(wrapper.querySelector('.skeleton-load')).toBeNull()
  expect(wrapper.textContent).toContain('Não foi possível acessar sua conta.')
})
