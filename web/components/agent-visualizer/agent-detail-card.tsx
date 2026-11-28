'use client'

import { memo, useEffect, useId, useState } from 'react'
import { CARD, Z, type AgentState } from '@/lib/agent-types'
import { useIsMobile } from '@/hooks/use-is-mobile'
import { useFocusReturn } from '@/hooks/use-focus-return'
import { useDialogFocus } from '@/hooks/use-dialog-focus'
import { useAutoScroll } from '@/hooks/use-auto-scroll'
import type { ConversationMessage } from '@/hooks/simulation/types'
import { COLORS, getStateColor } from '@/lib/colors'
import { stateLabel } from '@/lib/state-labels'
import { formatTokens, formatModelName, formatDuration } from '@/lib/utils'
import { GlassCard } from './glass-card'
import { PanelHeader, ProgressBar } from './shared-ui'
import { TranscriptMessage } from './transcript-message'

interface AgentDetailCardProps {
  agent: {
    id: string
    name: string
    state: AgentState
    model?: string
    tokensUsed: number
    tokensMax: number
    toolCalls: number
    timeAlive: number
    currentTool?: string
  }
  onClose: () => void
  /** All view only: switch to this node's own session tab */
  onOpenSession?: () => void
  /** Move focus into the card when it opens (default true). Pass false for keyboard (arrow-key) selection so focus stays on the canvas. */
  autoFocus?: boolean
  /** Phone only: this agent's conversation, shown as a collapsible "Messages (N)" section of the one combined sheet */
  conversation?: ConversationMessage[]
  runtime?: 'claude' | 'codex'
}

interface AgentMessagesSectionProps {
  agentId: string
  conversation: ConversationMessage[]
  runtime?: 'claude' | 'codex'
}

/** Memoized so per-tick agent prop changes (timeAlive) never re-render the message list. */
const AgentMessagesSection = memo(function AgentMessagesSection({ agentId, conversation, runtime }: AgentMessagesSectionProps) {
  // Default expanded only when there are messages; the user's choice sticks per agent
  const messageCount = conversation.length
  const [choice, setChoice] = useState<{ id: string; open: boolean } | null>(null)
  const messagesOpen = choice && choice.id === agentId ? choice.open : messageCount > 0
  const messagesId = useId()
  const { ref: logRef } = useAutoScroll(messageCount, messagesOpen)

  return (
    <div className="flex flex-col min-h-0 flex-shrink-0" style={{ flex: messagesOpen ? '1 1 auto' : undefined }}>
      <button
        type="button"
        aria-expanded={messagesOpen}
        aria-controls={messagesId}
        onClick={() => setChoice({ id: agentId, open: !messagesOpen })}
        className="af-hit flex items-center gap-1.5 py-1 text-left text-[length:var(--af-fs-meta)] font-mono tracking-wider"
        style={{ color: COLORS.textPrimary, borderTop: `1px solid ${COLORS.holoBorder08}` }}
      >
        <span aria-hidden="true">{messagesOpen ? '▾' : '▸'}</span>
        Messages ({messageCount})
      </button>
      <div
        id={messagesId}
        ref={logRef}
        hidden={!messagesOpen}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain space-y-1.5 mt-1 [overflow-wrap:anywhere]"
        style={{ minHeight: messagesOpen ? 80 : undefined }}
      >
        {messageCount === 0 ? (
          <p className="text-[length:var(--af-fs-body)] font-mono py-3 text-center" style={{ color: COLORS.textMuted }}>
            No messages yet...
          </p>
        ) : (
          conversation.map((msg) => (
            <TranscriptMessage key={msg.id} message={msg} assistantLabel={runtime === 'codex' ? 'CODEX' : 'CLAUDE'} />
          ))
        )}
      </div>
    </div>
  )
})

export function AgentDetailCard({
  agent,
  onClose,
  onOpenSession,
  autoFocus = true,
  conversation,
  runtime,
}: AgentDetailCardProps) {
  const contextPercent = Math.round((agent.tokensUsed / agent.tokensMax) * 100)
  const stateColor = getStateColor(agent.state)

  const isMobile = useIsMobile()
  useFocusReturn(true)
  // State (not a ref object): GlassCard mounts its element a tick after this component,
  // so the effect below must re-run once the element exists or --af-detail-h stays 0.
  const [cardEl, setCardEl] = useState<HTMLDivElement | null>(null)
  // useFocusReturn (above) already restores the opener on close
  useDialogFocus(cardEl, { enabled: autoFocus, restore: false })

  const showMessages = isMobile && !!conversation

  // Track the viewport height so the card re-centers on resize / rotation
  const [viewportH, setViewportH] = useState(() => typeof window !== 'undefined' ? window.innerHeight : 600)
  useEffect(() => {
    const update = () => setViewportH(window.visualViewport?.height ?? window.innerHeight)
    update()
    window.addEventListener('resize', update)
    window.addEventListener('orientationchange', update)
    window.visualViewport?.addEventListener('resize', update)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('orientationchange', update)
      window.visualViewport?.removeEventListener('resize', update)
    }
  }, [])

  // Mobile: publish the sheet's height so the chat sheet can stack above it
  useEffect(() => {
    const root = document.documentElement
    const el = cardEl
    if (!isMobile || !el) {
      root.style.setProperty('--af-detail-h', '0px')
      return
    }
    const publish = () => root.style.setProperty('--af-detail-h', `${Math.round(el.getBoundingClientRect().height)}px`)
    publish()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(publish) : null
    ro?.observe(el)
    return () => {
      ro?.disconnect()
      root.style.setProperty('--af-detail-h', '0px')
    }
  }, [isMobile, cardEl, agent.currentTool])

  // Desktop: fixed position, middle-left of the screen (below message feed panel)
  const left = CARD.margin
  const top = Math.max(100, (viewportH - CARD.detail.height) / 2)

  const style: React.CSSProperties = isMobile
    ? {
        // Mobile: bottom sheet that scrolls when the viewport is short (landscape)
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: Z.sheet,
        display: 'flex',
        flexDirection: 'column',
        overflowY: 'auto',
        overscrollBehavior: 'contain',
        borderRadius: 'var(--af-radius-sheet) var(--af-radius-sheet) 0 0',
      }
    : { position: 'absolute', left, top, width: CARD.detail.width, zIndex: Z.detailCard }

  return (
    <GlassCard
      visible={true}
      innerRef={setCardEl}
      role="dialog"
      aria-label={`${agent.name} details`}
      tabIndex={-1}
      className={`agent-detail-card${isMobile ? ' af-sheet af-mh-detail' : ''}`}
      style={{ ...style, outline: 'none' }}
    >
      <PanelHeader onClose={onClose} className="mb-3">
        <div
          className="w-2 h-2 rounded-full"
          style={{ background: stateColor, boxShadow: `0 0 8px ${stateColor}` }}
        />
        <div className="flex flex-col min-w-0">
          <span className="text-xs font-mono truncate" title={agent.name} style={{ color: COLORS.textPrimary }}>
            {agent.name}
          </span>
          {agent.model && (
            <span className="text-[length:var(--af-fs-meta)] font-mono" style={{ color: COLORS.textDim }}>
              {formatModelName(agent.model)}
            </span>
          )}
        </div>
      </PanelHeader>

      {/* Context bar */}
      <div className="mb-3">
        <div className="flex justify-between mb-1">
          <span className="text-[length:var(--af-fs-meta)] font-mono" style={{ color: COLORS.textMuted }}>Context</span>
          <span className="text-[length:var(--af-fs-meta)] font-mono" style={{ color: COLORS.textDim }}>
            {formatTokens(agent.tokensUsed)} / {formatTokens(agent.tokensMax)} ({contextPercent}%)
          </span>
        </div>
        <ProgressBar percent={contextPercent} color={stateColor} />
      </div>

      {/* Stats row */}
      <div className="flex flex-wrap gap-x-3 gap-y-1 mb-3 text-[length:var(--af-fs-meta)] font-mono" style={{ color: COLORS.textDim }}>
        <span>{agent.toolCalls} tools</span>
        <span>{formatDuration(agent.timeAlive)} alive</span>
        <span style={{ color: stateColor }}>{stateLabel(agent.state)}</span>
      </div>

      {onOpenSession && (
        <button
          type="button"
          onClick={onOpenSession}
          className="af-hit mb-3 px-2 py-1 rounded text-[length:var(--af-fs-meta)] font-mono"
          style={{ background: COLORS.tabInactiveBg, border: `1px solid ${COLORS.tabSelectedBorder}`, color: COLORS.holoBright }}
        >
          Open session
        </button>
      )}

      {/* Current tool */}
      {agent.currentTool && (
        <div
          className="mb-3 px-2 py-1.5 rounded text-[length:var(--af-fs-meta)] font-mono flex items-center gap-2"
          style={{
            background: COLORS.toolIndicatorBg,
            border: `1px solid ${COLORS.toolIndicatorBorder}`,
            color: COLORS.toolIndicatorText,
          }}
        >
          <span className="animate-spin inline-block">⚙</span>
          {agent.currentTool}
        </div>
      )}

      {/* Phone: messages live in this same sheet instead of a second stacked one */}
      {showMessages && <AgentMessagesSection key={agent.id} agentId={agent.id} conversation={conversation!} runtime={runtime} />}
    </GlassCard>
  )
}
