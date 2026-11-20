import { useCallback, useEffect } from 'react'
import { menuKeyAction } from '@/lib/menu-keys'

const ITEM_SELECTOR = '[role="menuitem"],[role="menuitemcheckbox"],[role="menuitemradio"]'

function items(root: HTMLElement | null): HTMLElement[] {
  return root ? Array.from(root.querySelectorAll<HTMLElement>(ITEM_SELECTOR)) : []
}

function setRoving(list: HTMLElement[], active: number) {
  list.forEach((el, i) => el.setAttribute('tabindex', i === active ? '0' : '-1'))
}

/**
 * Menu behaviour for a `role="menu"` container (pass the element held in state, so it works when the menu mounts after the host component): focus the first item on open, restore the previously
 * focused element on close, roving tabindex, Arrow/Home/End, Tab closes once focus leaves the popup (Escape is handled by the
 * caller's layered useEscapeKey). Spread the returned handlers on the menu element.
 */
export function useMenuNav(menuEl: HTMLElement | null, open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open || !menuEl) return
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const list = items(menuEl)
    setRoving(list, 0)
    list[0]?.focus()
    return () => {
      // Tabbing out already moved focus to the next control: don't pull it back to the opener.
      const moved = document.activeElement instanceof HTMLElement && document.activeElement !== document.body
        && document.activeElement.isConnected && !menuEl.contains(document.activeElement)
      if (!moved && prev && prev.isConnected) prev.focus()
    }
  }, [open, menuEl])

  const onKeyDown = useCallback((e: React.KeyboardEvent) => {
    const list = items(menuEl)
    const cur = list.indexOf(document.activeElement as HTMLElement)
    const action = menuKeyAction(e.key, cur, list.length)
    if (action.type === 'focus') {
      e.preventDefault()
      setRoving(list, action.index)
      list[action.index]?.focus()
    } else if (action.type === 'close' && e.key === 'Tab') {
      // Let the browser move focus first; close only if it left the popup. A host can mark a wider
      // popup with data-menu-popup (e.g. the mobile menu's status rows sit above the menu items).
      const root = menuEl?.closest<HTMLElement>('[data-menu-popup]') ?? menuEl
      setTimeout(() => {
        if (root && !root.contains(document.activeElement)) onClose()
      }, 0)
    }
  }, [menuEl, onClose])

  const onFocus = useCallback((e: React.FocusEvent) => {
    const list = items(menuEl)
    const i = list.indexOf(e.target as HTMLElement)
    if (i >= 0) setRoving(list, i)
  }, [menuEl])

  return { onKeyDown, onFocus }
}
