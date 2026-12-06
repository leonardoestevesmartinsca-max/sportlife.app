import { useEffect, useRef } from 'react'

const keyboardFields = 'textarea:not([readonly]), input:not([readonly]):is([type=text],[type=email],[type=password],[type=search],[type=tel],[type=url],[type=number],:not([type])), [contenteditable=true]'

export function watchMobileKeyboard(browser: Window) {
  const viewport = browser.visualViewport
  if (!viewport) return
  const {document} = browser
  const root = document.documentElement
  const reset = () => {
    delete root.dataset.keyboardOpen
    root.style.removeProperty('--keyboard-inset')
    root.style.removeProperty('--viewport-height')
    root.style.removeProperty('--viewport-top')
  }
  const update = () => {
    const hidden = browser.innerHeight - viewport.height
    if (Math.abs(viewport.scale - 1) > .01 || hidden < 100 || !document.activeElement?.matches(keyboardFields)) {
      reset()
      return
    }
    root.dataset.keyboardOpen = ''
    root.style.setProperty('--keyboard-inset', `${Math.ceil(hidden)}px`)
    root.style.setProperty('--viewport-height', `${Math.floor(viewport.height)}px`)
    root.style.setProperty('--viewport-top', `${Math.max(0, Math.round(viewport.offsetTop))}px`)
  }
  viewport.addEventListener('resize', update)
  viewport.addEventListener('scroll', update)
  document.addEventListener('focusin', update)
  document.addEventListener('focusout', reset)
  update()
  return () => {
    viewport.removeEventListener('resize', update)
    viewport.removeEventListener('scroll', update)
    document.removeEventListener('focusin', update)
    document.removeEventListener('focusout', reset)
    reset()
  }
}

export function useMobileKeyboard() {
  useEffect(() => watchMobileKeyboard(window), [])
}

export function useSurfaceDialog() {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    const trigger = document.activeElement
    dialog?.showModal()
    return () => {
      if (dialog?.open) dialog.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({preventScroll:true})
    }
  }, [])
  return ref
}
