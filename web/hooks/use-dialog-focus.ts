import { useEffect, useRef } from 'react'

/** Minimal shape so the restore decision is testable without a DOM. */
export interface DialogFocusLike {
  isConnected?: boolean
  focus?: (opts?: { preventScroll?: boolean }) => void
  tagName?: string
}

/** Give focus back to the opener only if the dialog still owned focus (or focus was dropped to
 *  <body>) when it closed, and the opener is still in the DOM. Never steals focus the user moved on. */
export function shouldRestoreDialogFocus(
  active: DialogFocusLike | null,
  opener: DialogFocusLike | null,
  activeWasInsideDialog: boolean,
): boolean {
  if (!opener || opener.isConnected === false || typeof opener.focus !== 'function') return false
  if (!active || active.tagName === 'BODY') return true
  return activeWasInsideDialog
}

/**
 * Non-modal dialog focus: on open, remember the focused element and move focus into the dialog
 * container (give it tabIndex={-1}); on close, restore the opener. No focus trap.
 * Pass the container as state (not a ref) so the effect re-runs once a lazily mounted element exists.
 * `enabled=false` skips moving focus (e.g. selection by arrow keys must not steal it from the canvas).
 */
export function useDialogFocus(
  container: HTMLElement | null,
  { enabled = true, restore = true }: { enabled?: boolean; restore?: boolean } = {},
): void {
  const openerRef = useRef<HTMLElement | null>(null)
  const capturedRef = useRef(false)
  const focusedRef = useRef<HTMLElement | null>(null)

  // Capture the opener on the first effect pass, before anything is focused
  useEffect(() => {
    if (!capturedRef.current) {
      capturedRef.current = true
      const a = document.activeElement
      openerRef.current = a instanceof HTMLElement && a !== document.body ? a : null
    }
  }, [])

  useEffect(() => {
    if (!enabled || !container) return
    const target = container.hasAttribute('tabindex')
      ? container
      : (container.querySelector<HTMLElement>('button, [href], input, select, textarea, [tabindex]') ?? container)
    focusedRef.current = container
    target.focus({ preventScroll: true })
  }, [enabled, container])

  useEffect(() => {
    return () => {
      if (!restore) return
      const opener = openerRef.current
      const el = focusedRef.current
      const active = document.activeElement as HTMLElement | null
      const inside = !!(el && active && el.contains(active))
      if (shouldRestoreDialogFocus(active, opener, inside)) opener?.focus({ preventScroll: true })
    }
  }, [restore])
}
