// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SchedulePage } from '../src/schedule-page'
import { ScheduleProvider } from '../src/schedule-store'
import { scheduleMonthCells, shiftScheduleMonth } from '../src/schedule-calendar.mjs'
import { SportProvider } from '../src/store'

let host: HTMLDivElement
let root: Root
const storageKey = 'sportlife-demo-v2'

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true)
  vi.stubGlobal('fetch',vi.fn(async () => new Response('',{status:404})))
  localStorage.clear()
  host=document.createElement('div')
  document.body.append(host)
  root=createRoot(host)
})

afterEach(() => {
  act(()=>root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

async function open(path='/schedule') {
  await act(async ()=>root.render(<MemoryRouter initialEntries={[path]}><SportProvider>
    <ScheduleProvider><SchedulePage/></ScheduleProvider>
  </SportProvider></MemoryRouter>))
}

async function press(label:string, container:ParentNode=host) {
  const button=[...container.querySelectorAll<HTMLButtonElement>('button')].find(node=>
    node.textContent===label || node.getAttribute('aria-label')===label)
  expect(button).toBeDefined()
  await act(async ()=>button?.click())
}

async function save(title:string,time:string,day?:string,sport?:string) {
  const form=host.querySelector<HTMLFormElement>('.agenda-form')!
  form.querySelector<HTMLInputElement>('[name=title]')!.value=title
  form.querySelector<HTMLInputElement>('[name=time]')!.value=time
  if (day) form.querySelector<HTMLInputElement>('[name=day]')!.value=day
  if (sport) await act(async ()=>{
    const field=form.querySelector<HTMLSelectElement>('[name=sport]')!
    field.value=sport
    field.dispatchEvent(new Event('change',{bubbles:true}))
  })
  await act(async ()=>form.requestSubmit())
}

it('preenche a grade, inclui o 29 de fevereiro e navega entre anos', () => {
  expect(shiftScheduleMonth('2027-01',-1)).toBe('2026-12')
  expect(shiftScheduleMonth('2026-12',1)).toBe('2027-01')
  const cells=scheduleMonthCells('2028-02')
  expect(cells.slice(0,3)).toEqual([null,null,'2028-02-01'])
  expect(cells.filter(Boolean)).toHaveLength(29)
  expect(cells).toContain('2028-02-29')
  expect(cells.length%7).toBe(0)
  expect(scheduleMonthCells('2027-02').filter(Boolean)).toHaveLength(28)
})

it('destaca hoje e mantém as sessões do usuário após recarregar, editar e cancelar',async ()=>{
  localStorage.setItem(storageKey,JSON.stringify({schedule:[
    {id:'s1',title:'Corrida regenerativa',sport:'Corrida',day:'2028-02-19',time:'07:00',minutes:30},
  ]}))
  await open()
  expect(host.querySelector('[aria-current=date]')).toBeTruthy()
  expect(host.querySelectorAll('.agenda-weekday')).toHaveLength(7)

  act(()=>root.unmount())
  root=createRoot(host)
  await open('/schedule?day=2028-02-19')
  const cell=()=>host.querySelector<HTMLButtonElement>('[data-day="2028-02-19"]')!
  expect(cell().querySelectorAll('[data-sport]')).toHaveLength(0)
  for (const [title,time,sport] of [['Treino de pista','08:00','Corrida'],['Yoga matinal','09:20','Yoga'],['Piscina','11:10','Natação']]) {
    await press('Agendar neste dia')
    await save(title,time,undefined,sport)
  }
  expect(cell().getAttribute('aria-label')).toContain('3 sessões')
  expect([...cell().querySelectorAll('[data-sport]')].map(el=>el.getAttribute('data-sport'))).toEqual(['Corrida','Yoga'])
  expect(cell().querySelector('.agenda-more')?.textContent).toBe('+1')
  expect(host.querySelector('.agenda-selected')?.textContent).toContain('11:10')
  await press('Próximo mês')
  expect(host.querySelector('#agenda-month-title')?.textContent).toBe('março de 2028')
  await press('Mês anterior')
  await act(async ()=>cell().click())
  expect(host.querySelectorAll('.agenda-selected [data-session]')).toHaveLength(3)

  act(()=>root.unmount())
  root=createRoot(host)
  await open('/schedule?day=2028-02-19')
  const first=host.querySelector('.agenda-selected [data-session]')!
  await press('Editar',first)
  await save('Treino de pista','15:30','2028-02-20')
  expect(host.querySelector('.agenda-selected')?.textContent).toContain('15:30')
  expect(cell().querySelectorAll('[data-sport]')).toHaveLength(2)
  await press('Editar',host.querySelector('.agenda-selected')!)
  await press('Cancelar sessão')
  await press('Confirmar cancelamento')
  expect(host.querySelector('[data-day="2028-02-20"] [data-sport]')).toBeNull()
})

it('explica a falha na lista de treinos e preserva o vínculo ao salvar', async () => {
  const session = {
    id: 's1', title: 'Corrida', sport: 'Corrida', day: '2028-02-19', time: '07:00',
    minutes: 30, workoutId: 'w1', done: true,
  }
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
    if (path === '/api/schedule') return Response.json({
      items: [session], today: session.day, timezone: 'America/Sao_Paulo',
      push: {publicKey: null, available: false},
    })
    if (path.startsWith('/api/workouts?')) return Response.json({message: 'Serviço indisponível'}, {status: 503})
    if (path === '/api/schedule/items/s1' && init?.method === 'PATCH') {
      return Response.json({...session, ...JSON.parse(String(init.body))})
    }
    return new Response('', {status: 404})
  })
  vi.stubGlobal('fetch', fetchMock)

  await open()
  await press('Editar sessão: Corrida, 07:00', host.querySelector('.agenda-selected')!)

  const link = host.querySelector<HTMLSelectElement>('[name=workoutId]')!
  const feedback = document.getElementById(link.getAttribute('aria-describedby')!)
  expect(link.value).toBe('w1')
  expect(feedback?.textContent).toContain('Não foi possível carregar os treinos')
  await save('Corrida leve', '08:00')

  const patch = fetchMock.mock.calls.find(([path, options]) => path === '/api/schedule/items/s1' && options?.method === 'PATCH')
  expect(patch).toBeDefined()
  expect(JSON.parse(String(patch![1]?.body))).toMatchObject({workoutId: 'w1', time: '08:00'})
  expect(host.querySelector('.agenda-selected')?.textContent).toContain('Corrida leve')
})
