'use client'

import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { Z, TIMING, CARD } from '@/lib/agent-types'
import { COLORS } from '@/lib/colors'
import { GlassCard } from './glass-card'
import { useClickOutside } from '@/hooks/use-click-outside'
import { useIsMobile } from '@/hooks/use-is-mobile'
import { useEscapeKey } from '@/hooks/use-escape-key'
import { stopPropagationHandlers } from './shared-ui'
import { useMenuNav } from '@/hooks/use-menu-nav'
import { getBottomInset } from '@/lib/layout-insets'
import { placeMenuTop } from '@/lib/menu-keys'

/** Approximate width used only to keep the menu on-screen on narrow viewports (below) */
const ESTIMATED_MENU_WIDTH = 180

interface ContextMenuProps {
  position: { x: number; y: number }
  items: Array<{
    label: string
    onClick: () => void
    danger?: boolean
    separator?: boolean
  }>
  onClose: () => void
}

export function GlassContextMenu({ position, items, onClose }: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null)
  const isMobile = useIsMobile()

  useClickOutside(ref, onClose, TIMING.contextMenuDelayMs)
  useEscapeKey(onClose)
  const menuRef = useRef<HTMLDivElement | null>(null)
  // GlassCard mounts its children one effect after this component, so the menu (and its height) only
  // exists on a later render: track it, so focus-first-item and the flip measurement wait for it.
  const [menuEl, setMenuEl] = useState<HTMLDivElement | null>(null)
  const setMenuNode = useCallback((el: HTMLDivElement | null) => { menuRef.current = el; setMenuEl(el) }, [])
  const nav = useMenuNav(menuRef, menuEl !== null, onClose)

  // If the menu would run into the bottom control bar / viewport bottom, open it upward instead.
  const [flipTop, setFlipTop] = useState<number | null>(null)
  useLayoutEffect(() => {
    const h = ref.current?.getBoundingClientRect().height ?? 0
    const limit = window.innerHeight - getBottomInset() - CARD.margin
    setFlipTop(placeMenuTop(position.y, h, limit))
  }, [position.x, position.y, menuEl])

  // On mobile, clamp so a long-press/right-click near a screen edge doesn't
  // render the menu partially or fully off-screen. Desktop keeps the exact
  // original unclamped positioning.
  const left = isMobile && typeof window !== 'undefined'
    ? Math.min(position.x, window.innerWidth - ESTIMATED_MENU_WIDTH - CARD.margin)
    : position.x
  const top = isMobile && typeof window !== 'undefined'
    ? Math.min(position.y, window.innerHeight - CARD.margin)
    : position.y

  return (
    <div
      ref={ref}
      {...stopPropagationHandlers}
      style={{
        position: 'fixed',
        left,
        top: flipTop ?? top,
        zIndex: Z.contextMenu,
      }}
    >
      <GlassCard
        visible={true}
        style={{ minWidth: 160 }}
      >
        <div ref={setMenuNode} className="py-1" role="menu" aria-label="Context menu" {...nav}>
          {items.map((item, i) =>
            item.separator ? (
              <div key={i} role="separator" className="my-1 h-px" style={{ background: COLORS.holoBg10 }} />
            ) : (
              <button
                key={i}
                type="button"
                role="menuitem"
                onClick={() => {
                  item.onClick()
                  onClose()
                }}
                className="af-hit af-min24 af-row44 w-full px-3 py-1.5 text-left text-[length:var(--af-fs-body)] font-mono transition-colors hover:bg-white/5"
                style={{ color: item.danger ? COLORS.error : COLORS.textPrimary, justifyContent: 'flex-start' }}
              >
                {item.label}
              </button>
            )
          )}
        </div>
      </GlassCard>
    </div>
  )
}
