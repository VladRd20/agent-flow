'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Z } from '@/lib/agent-types'
import { COLORS } from '@/lib/colors'
import { OPEN_SHORTCUTS_EVENT, SHORTCUTS } from '@/hooks/use-keyboard-shortcuts'
import { useEscapeKey } from '@/hooks/use-escape-key'

/** Small glass sheet listing the keyboard shortcuts. Opens on the `?` key / top-bar button event. */
export function ShortcutsSheet() {
  const [open, setOpen] = useState(false)
  const returnRef = useRef<HTMLElement | null>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const openRef = useRef(false)
  openRef.current = open

  useEffect(() => {
    const onOpen = () => {
      if (openRef.current) { closeRef2.current(); return } // `?` again closes, with focus restore
      returnRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      setOpen(true)
    }
    window.addEventListener(OPEN_SHORTCUTS_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_SHORTCUTS_EVENT, onOpen)
  }, [])

  const close = useCallback(() => {
    setOpen(false)
    const el = returnRef.current
    returnRef.current = null
    if (el && el.isConnected) el.focus()
  }, [])
  const closeRef2 = useRef(close)
  closeRef2.current = close
  useEscapeKey(close, open)

  useEffect(() => {
    if (open) closeRef.current?.focus()
  }, [open])

  if (!open) return null
  return (
    <div
      className="fixed inset-0 flex items-center justify-center pointer-events-auto"
      style={{ zIndex: Z.contextMenu }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) close() }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard shortcuts"
        onKeyDown={(e) => { if (e.key === 'Tab') { e.preventDefault(); closeRef.current?.focus() } }}
        className="font-mono rounded p-3"
        style={{
          minWidth: 260,
          maxWidth: 'calc(100vw - 16px)',
          maxHeight: 'calc(100vh - 16px)',
          overflowY: 'auto',
          background: 'var(--af-glass-bg)',
          backdropFilter: 'blur(var(--af-blur))',
          WebkitBackdropFilter: 'blur(var(--af-blur))',
          border: `1px solid ${COLORS.holoBorder10}`,
          borderRadius: 'var(--af-radius-sheet)',
          color: COLORS.textPrimary,
          boxShadow: '0 4px 20px rgba(0,0,0,0.4)',
        }}
      >
        <div className="flex items-center justify-between gap-4 pb-2">
          <span className="text-[length:var(--af-fs-title)] font-semibold">Keyboard shortcuts</span>
          <button
            ref={closeRef}
            type="button"
            aria-label="Close shortcuts"
            onClick={close}
            className="af-hit af-min24 rounded px-1.5"
            style={{ color: COLORS.textMuted }}
          >
            ✕
          </button>
        </div>
        <dl className="grid gap-x-4 gap-y-1 text-[length:var(--af-fs-body)]" style={{ gridTemplateColumns: 'auto 1fr' }}>
          {SHORTCUTS.map(s => (
            <div key={s.label} className="contents">
              <dt className="flex gap-1 items-center">
                {s.keys.map(k => (
                  <kbd key={k} className="rounded px-1.5" style={{ background: COLORS.holoBg10, border: `1px solid ${COLORS.holoBorder10}`, color: COLORS.holoBright }}>{k}</kbd>
                ))}
              </dt>
              <dd style={{ color: COLORS.textMuted }}>{s.label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}
