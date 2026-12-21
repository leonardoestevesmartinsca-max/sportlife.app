// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sports } from '../src/domain.mjs'
import { SportProvider } from '../src/store'
import { WorkoutPage } from '../src/workout'

vi.mock('../src/workout-map', () => ({
  WorkoutMap: ({sections, live}: {sections: [number, number][][]; live?: {header: React.ReactNode; status?: string}}) => (
    <div data-testid="route" data-points={sections.flat().length}>
      {live?.header}{live?.status}
    </div>
  ),
}))

const permission = Object.assign(new EventTarget(), {state: 'prompt' as PermissionState})
const geolocation = {
  getCurrentPosition: vi.fn<(success: PositionCallback, error: PositionErrorCallback) => void>(),
  watchPosition: vi.fn<(success: PositionCallback, error: PositionErrorCallback) => number>(() => 1),
  clearWatch: vi.fn(),
}
let root: Root
let container: HTMLDivElement

async function openRecorder(account?: {user_id: string; weight_kg: number | null}) {
  await act(async () => root.render(<MemoryRouter initialEntries={['/workout']}>
    <SportProvider><Routes>
      <Route path="/workout" element={<WorkoutPage account={account}/>}/>
      <Route path="/history/:id" element={<h1>Histórico de treino</h1>}/>
    </Routes></SportProvider>
  </MemoryRouter>))
}

function tap(label: string) {
  const button = [...container.querySelectorAll('button')].find(item => item.textContent === label || item.getAttribute('aria-label') === label)
  expect(button).toBeDefined()
  act(() => button!.click())
}

function fix(timestamp: number, longitude: number): GeolocationPosition {
  return {timestamp, coords: {latitude: -23.55, longitude, accuracy: 5, altitude: null, altitudeAccuracy: null, speed: null, heading: null}} as GeolocationPosition
}

function storedRoute(key: string) {
  const started = Date.now() - 60000
  localStorage.setItem(key, JSON.stringify({
    id: 'weight-test', status: 'paused', mode: 'gps', sport: 'Corrida', elapsed: 60, segment: 0,
    started: new Date(started).toISOString(), weightKg: 70,
    points: [0, 30, 60].map(active => ({ts:started + active * 1000, lat:0, lon:.001 * active / 45, accuracy:5, alt:null, segment:0, active})),
  }))
}

function caloriesText() {
  return [...container.querySelectorAll('.gps-metrics dt')].find(metric => metric.textContent === 'Calorias')?.nextElementSibling?.textContent
}

describe('gravação por GPS', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.stubGlobal('isSecureContext', true)
    Object.defineProperty(navigator, 'geolocation', {configurable: true, value: geolocation})
    Object.defineProperty(navigator, 'permissions', {configurable: true, value: {query: vi.fn().mockResolvedValue(permission)}})
    permission.state = 'prompt'
    localStorage.clear()
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.unstubAllGlobals()
  })

  it.each([[true,true],[true,false],[false,true],[false,false]])('SL-05 aplica áudio %s e vibração %s de forma independente', async (audio,vibration)=>{
    const speak=vi.fn(), vibrate=vi.fn()
    vi.stubGlobal('speechSynthesis',{speak})
    vi.stubGlobal('SpeechSynthesisUtterance',class {})
    Object.defineProperty(navigator,'vibrate',{configurable:true,value:vibrate})
    localStorage.setItem('sportlife-demo-v2',JSON.stringify({settings:{audio,vibration}}))
    permission.state='granted'
    await openRecorder()
    tap('Corrida')
    expect(container.textContent).not.toMatch(/Áudio|Vibração/)
    tap('Caminhada')
    expect(container.querySelector('.sport-choice')).toBeNull()
    tap('Gravar atividade')
    const watch=geolocation.watchPosition.mock.calls[0][0]
    act(()=>{
      for(let i=0;i<=10;i++){
        const point=fix(10000+i*25000,i*100/6371000*180/Math.PI)
        watch({...point,coords:{...point.coords,latitude:0}})
      }
    })
    expect(speak).toHaveBeenCalledTimes(Number(audio))
    expect(vibrate).toHaveBeenCalledTimes(Number(vibration))
    expect(JSON.parse(localStorage.getItem('sportlife-demo-v2')!).settings).toMatchObject({audio,vibration})
  })

  it('SL-03 mantém o treino pendente e tenta novamente com o mesmo identificador', async()=>{
    const key='sportlife-workout-checkpoint'
    storedRoute(key)
    await openRecorder()
    const original=localStorage
    vi.stubGlobal('localStorage',{
      getItem:(key:string)=>original.getItem(key),
      removeItem:(key:string)=>original.removeItem(key),
      setItem:(key:string,value:string)=>{
        if(key==='sportlife-demo-v2') throw new Error('storage')
        original.setItem(key,value)
      }
    })
    await act(async()=>tap('Finalizar'))
    expect(container.textContent).toContain('Salvamento pendente')
    vi.stubGlobal('localStorage',original)
    const pending=JSON.parse(localStorage.getItem(key)!)
    expect(pending.status).toBe('review')
    await act(async()=>tap('Tentar salvar novamente'))
    expect(localStorage.getItem(key)).toBeNull()
    const {workouts}=JSON.parse(localStorage.getItem('sportlife-demo-v2')!)
    expect(workouts.filter((w:{id:string})=>w.id===pending.id)).toHaveLength(1)
    expect(workouts[0].savedAt).toBe(pending.finishedAt)
  })

  it('localiza para exibir o mapa e reaproveita a permissão ao gravar e retomar', async () => {
    await openRecorder()
    expect(geolocation.getCurrentPosition).not.toHaveBeenCalled()
    tap('Centralizar na minha localização')
    expect(geolocation.getCurrentPosition).toHaveBeenCalledTimes(1)
    const time = Date.now()
    act(() => {
      permission.state = 'granted'
      permission.dispatchEvent(new Event('change'))
      geolocation.getCurrentPosition.mock.calls[0][0](fix(time, -46.63))
    })
    expect(container.querySelector('[data-testid="route"]')?.getAttribute('data-points')).toBe('1')
    tap('Gravar atividade')
    expect(geolocation.watchPosition).toHaveBeenCalledTimes(1)
    expect([...container.querySelectorAll('.gps-metrics dt')].map(node => node.textContent)).toEqual(['Pace', 'Distância', 'Tempo ativo', 'Calorias'])
    act(() => geolocation.watchPosition.mock.calls[0][0](fix(time, -46.63)))
    act(() => geolocation.watchPosition.mock.calls[0][0](fix(time + 1000, -46.62995)))
    expect(container.querySelector('[data-testid="route"]')?.getAttribute('data-points')).toBe('2')
    tap('Pausar')
    expect(geolocation.clearWatch).toHaveBeenCalledWith(1)
    tap('Retomar')
    expect(geolocation.watchPosition).toHaveBeenCalledTimes(2)
    expect(geolocation.getCurrentPosition).toHaveBeenCalledTimes(1)
    tap('Finalizar')
    await act(async()=>{})
    expect(container.textContent).toContain('Histórico de treino')
    const saved = JSON.parse(localStorage.getItem('sportlife-demo-v2') ?? '{}').workouts[0]
    expect(saved.points).toHaveLength(2)
    expect(localStorage.getItem('sportlife-workout-checkpoint')).toBeNull()

    act(() => root.unmount())
    root = createRoot(container)
    const requestsBeforeReopen = geolocation.getCurrentPosition.mock.calls.length
    await openRecorder()
    expect(geolocation.getCurrentPosition).toHaveBeenCalledTimes(requestsBeforeReopen + 1)
    tap('Gravar atividade')
    expect(geolocation.getCurrentPosition).toHaveBeenCalledTimes(requestsBeforeReopen + 1)
    expect(geolocation.watchPosition).toHaveBeenCalledTimes(3)
  })

  it('respeita o bloqueio e permite iniciar um treino sem trajeto', async () => {
    await openRecorder()
    tap('Centralizar na minha localização')
    act(() => geolocation.getCurrentPosition.mock.calls[0][1]({
      code: 1, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3, message: 'denied',
    }))
    expect(container.textContent).toContain('Localização bloqueada')
    expect(geolocation.watchPosition).not.toHaveBeenCalled()
    tap('Corrida')
    expect(container.querySelector('.workout-mode')).toBeNull()
    tap('Caminhada')
    expect(container.querySelector('.sport-choice')).toBeNull()
    tap('Gravar atividade')
    expect(container.querySelector('.recording')).not.toBeNull()
    expect(geolocation.getCurrentPosition).toHaveBeenCalledTimes(1)
    expect(geolocation.watchPosition).not.toHaveBeenCalled()
  })

  it('exibe ícones exclusivos e grava Musculação pelo tempo ativo', async () => {
    await openRecorder()
    tap('Corrida')
    const choices = [...container.querySelectorAll('.sport-choice')]
    expect(choices).toHaveLength(sports.length)
    const icons = choices.map(choice=>choice.querySelector('.modality-icon svg')!)
    expect(icons.every(icon=>icon.getAttribute('viewBox')==='0 0 24 24' &&
      icon.getAttribute('stroke-width')==='1.85')).toBe(true)
    expect(new Set(icons.map(icon=>icon.innerHTML)).size).toBe(sports.length)
    expect([...container.querySelectorAll('[aria-label="Com opção de GPS"] .sport-choice')]
      .map(button=>button.textContent)).toContain('Trilha')

    tap('Musculação')
    expect(container.querySelector('.gps-setup-actions button')?.textContent).toBe('Musculação')
    expect(container.querySelector('.sport-choice')).toBeNull()
    tap('Gravar atividade')
    expect(container.textContent).toContain('Tempo ativo')
    expect(container.querySelector('.live-metrics')).toBeNull()
    expect(geolocation.getCurrentPosition).not.toHaveBeenCalled()
    expect(geolocation.watchPosition).not.toHaveBeenCalled()

    tap('Finalizar')
    await act(async()=>{})
    const {workouts:[saved]} = JSON.parse(localStorage.getItem('sportlife-demo-v2')!)
    expect(saved).toMatchObject({sport:'Musculação',distance:0,quality:'manual',points:[]})
    expect(container.textContent).toContain('Histórico de treino')
  })

  it('centraliza o mapa com permissão já concedida e oculta a posição ao revogá-la', async () => {
    permission.state = 'granted'
    await openRecorder()
    expect(geolocation.getCurrentPosition).toHaveBeenCalledTimes(1)
    act(() => geolocation.getCurrentPosition.mock.calls[0][0](fix(Date.now(), -46.63)))
    expect(container.querySelector('[data-testid="route"]')?.getAttribute('data-points')).toBe('1')

    act(() => {
      permission.state = 'denied'
      permission.dispatchEvent(new Event('change'))
    })
    expect(container.querySelector('[data-testid="route"]')?.getAttribute('data-points')).toBe('0')
    expect(container.textContent).toContain('Localização bloqueada')
    expect(geolocation.getCurrentPosition).toHaveBeenCalledTimes(1)
  })

  it('recalcula a sessão recuperada com o peso do perfil autenticado', async () => {
    localStorage.setItem('sportlife-demo-v2', JSON.stringify({settings:{profileWeightKg:55}}))
    storedRoute('sportlife-workout-checkpoint:profile-test')
    await openRecorder({user_id:'profile-test', weight_kg:110})
    expect(caloriesText()).toBe('14')
  })

  it('migra o peso que já foi informado na demonstração para o perfil local', async () => {
    localStorage.setItem('sportlife-demo-v2', JSON.stringify({settings:{workoutWeightKg:110}}))
    storedRoute('sportlife-workout-checkpoint')
    await openRecorder()
    expect(caloriesText()).toBe('14')
    const {settings} = JSON.parse(localStorage.getItem('sportlife-demo-v2')!)
    expect(settings.profileWeightKg).toBe(110)
    expect(settings).not.toHaveProperty('workoutWeightKg')
  })

  it('exibe calorias indisponíveis se o perfil não tiver peso cadastrado', async () => {
    storedRoute('sportlife-workout-checkpoint')
    await openRecorder()
    expect(caloriesText()).toBe('—')
    expect(container.textContent).toContain('Sem peso')
  })
})
