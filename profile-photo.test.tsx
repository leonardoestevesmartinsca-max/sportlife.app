// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { clearProfilePhoto, ProfileAvatar, ProfilePhotoEditor } from '../src/profile-photo'

it('salva, troca e restaura a foto de perfil no navegador', async () => {
  localStorage.clear()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true)
  const bitmap = {width:1200,height:800,close:vi.fn()}
  const decode = vi.fn().mockResolvedValue(bitmap)
  vi.stubGlobal('createImageBitmap',decode)
  const drawImage = vi.fn()
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({
    drawImage,fillRect:vi.fn(),
  } as unknown as CanvasRenderingContext2D)
  const first = 'data:image/jpeg;base64,Zmlyc3Q='
  const second = 'data:image/jpeg;base64,c2Vjb25k'
  vi.spyOn(HTMLCanvasElement.prototype,'toDataURL').mockReturnValueOnce(first).mockReturnValueOnce(second)
  const host = document.createElement('div')
  document.body.append(host)
  let root = createRoot(host)

  function render() {
    act(()=>root.render(<><ProfileAvatar initials="SL" large/><ProfileAvatar initials="SL"/><ProfilePhotoEditor/></>))
  }
  async function select(file:File) {
    const input=host.querySelector('input')!
    Object.defineProperty(input,'files',{value:[file],configurable:true})
    await act(async()=>input.dispatchEvent(new Event('change',{bubbles:true})))
  }
  const photos=()=>[...host.querySelectorAll('img')].map(el=>el.getAttribute('src'))
  const file=(mime:string)=>new File(['fixture'],'foto',{type:mime})

  try {
    render()
    expect(host.querySelector('button')?.textContent).toBe('Adicionar foto')
    expect(photos()).toEqual([])
    await select(file('image/png'))
    expect(photos()).toEqual([first,first])
    expect(drawImage).toHaveBeenCalledWith(bitmap,200,0,800,800,0,0,384,384)
    expect(host.querySelector('button')?.textContent).toBe('Trocar foto')
    expect(host.querySelector('[role=status]')?.textContent).toContain('salva neste navegador')
    await select(file('image/jpeg'))
    expect(photos()).toEqual([second,second])

    act(()=>root.unmount())
    root=createRoot(host)
    render()
    expect(photos()).toEqual([second,second])
    await select(file('image/svg+xml'))
    expect(host.querySelector('[role=alert]')?.textContent).toContain('JPG, PNG ou WebP')
    expect(decode).toHaveBeenCalledTimes(2)
    expect(photos()).toEqual([second,second])
    act(()=>clearProfilePhoto())
    expect(photos()).toEqual([])
  } finally {
    act(()=>root.unmount())
    host.remove()
    localStorage.clear()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
})
