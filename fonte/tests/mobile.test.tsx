// @vitest-environment happy-dom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { watchMobileKeyboard } from '../src/mobile'
import { Modal } from '../src/ui'
import { WorkoutMap } from '../src/workout-map'

const mapModule = vi.hoisted(() => ({fail: undefined as undefined | ((reason: Error) => void)}))
vi.mock('../src/satellite-map', () => new Promise((_resolve, reject) => {mapModule.fail = reject}))

describe('viewport dos formulários', () => {
  const viewport = Object.assign(new EventTarget(), {height:720, offsetTop:0, scale:1})
  let stop: ReturnType<typeof watchMobileKeyboard>
  let form: HTMLFormElement
  const root = document.documentElement

  beforeEach(() => {
    viewport.height = 720
    viewport.offsetTop = 0
    viewport.scale = 1
    vi.stubGlobal('visualViewport', viewport)
    vi.stubGlobal('innerHeight', 720)
    form = document.createElement('form')
    form.innerHTML = '<input type="email"><input type="password"><input type="checkbox"><button>Avançar</button>'
    document.body.append(form)
    stop = watchMobileKeyboard(window)
  })

  afterEach(() => {
    stop?.()
    form.remove()
    vi.unstubAllGlobals()
  })

  function resize(height:number, top=0) {
    viewport.height = height
    viewport.offsetTop = top
    viewport.dispatchEvent(new Event('resize'))
  }

  it('acompanha teclado e deslocamento da área visível durante a digitação', () => {
    form.querySelector('input')!.focus()
    resize(415, 48)
    expect(root.hasAttribute('data-keyboard-open')).toBe(true)
    expect(root.style.getPropertyValue('--keyboard-inset')).toBe('305px')
    expect(root.style.getPropertyValue('--viewport-height')).toBe('415px')
    expect(root.style.getPropertyValue('--viewport-top')).toBe('48px')
    viewport.offsetTop = 62
    viewport.dispatchEvent(new Event('scroll'))
    expect(root.style.getPropertyValue('--viewport-top')).toBe('62px')
    form.querySelector<HTMLInputElement>('[type=password]')!.focus()
    expect(root.hasAttribute('data-keyboard-open')).toBe(true)
    form.querySelector('button')!.focus()
    expect(root.hasAttribute('data-keyboard-open')).toBe(false)
    expect(root.style.getPropertyValue('--keyboard-inset')).toBe('')
  })

  it('preserva zoom e restaura o layout quando a área visível volta a crescer', () => {
    form.querySelector('input')!.focus()
    viewport.scale = 1.8
    resize(390)
    expect(root.hasAttribute('data-keyboard-open')).toBe(false)
    viewport.scale = 1
    resize(390)
    expect(root.hasAttribute('data-keyboard-open')).toBe(true)
    resize(710)
    expect(root.hasAttribute('data-keyboard-open')).toBe(false)
    form.querySelector<HTMLInputElement>('[type=checkbox]')!.focus()
    resize(390)
    expect(root.hasAttribute('data-keyboard-open')).toBe(false)
  })
})

it('identifica a janela pelo título e devolve o foco ao controle que a abriu', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const app = createRoot(host)
  function Fixture() {
    const [open, setOpen] = useState(false)
    return <><button onClick={() => setOpen(true)}>Editar</button>
      {open && <Modal title="Editar atividade" close={() => setOpen(false)}><label>Título<input/></label></Modal>}
    </>
  }

  try {
    act(() => app.render(<Fixture/>))
    const trigger = host.querySelector('button')!
    trigger.focus()
    act(() => trigger.click())
    const dialog = host.querySelector('dialog')!
    expect(dialog.open).toBe(true)
    expect(document.getElementById(dialog.getAttribute('aria-labelledby')!)?.textContent).toBe('Editar atividade')
    dialog.querySelector('input')!.focus()
    act(() => dialog.querySelector('button')!.click())
    expect(host.querySelector('dialog')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  } finally {
    act(() => app.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})

it('mantém o modal aberto quando a operação em andamento impede fechá-lo', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const app = createRoot(host)
  const close = vi.fn()

  try {
    act(() => app.render(<Modal title="Salvando sessão" close={close}>Aguarde…</Modal>))
    const dialog = host.querySelector('dialog')!
    const cancel = new Event('cancel', {cancelable: true})
    act(() => {dialog.dispatchEvent(cancel)})
    expect(close).toHaveBeenCalledOnce()
    expect(cancel.defaultPrevented).toBe(true)
    expect(dialog.open).toBe(true)
  } finally {
    act(() => app.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})

it('mantém o traçado visível durante o carregamento e a falha do módulo de mapa', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const report = vi.spyOn(console, 'error').mockImplementation(() => {})
  const host = document.createElement('div')
  document.body.append(host)
  const app = createRoot(host)
  try {
    act(() => app.render(<WorkoutMap sections={[[[-23.55,-46.63],[-23.55,-46.62]]]}/>))
    expect(host.querySelector('.satellite-surface')?.getAttribute('aria-busy')).toBe('true')
    expect(host.querySelector('.satellite-track-preview polyline')).not.toBeNull()
    await vi.waitFor(() => expect(mapModule.fail).toBeTypeOf('function'))
    await act(async () => {
      mapModule.fail!(new Error('Fixture de rede indisponível'))
      await vi.dynamicImportSettled()
    })
    expect(host.querySelector('[role=status]')?.textContent).toContain('Mapa interativo indisponível')
    expect(host.querySelector('.satellite-track-preview polyline')).not.toBeNull()
  } finally {
    act(() => app.unmount())
    host.remove()
    report.mockRestore()
    vi.unstubAllGlobals()
  }
})
