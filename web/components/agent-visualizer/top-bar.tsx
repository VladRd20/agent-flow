"use client"

import { memo, useCallback, useEffect, useRef, useState } from "react"
import { Z } from "@/lib/agent-types"
import { COLORS } from "@/lib/colors"
import { CostChip, CostLiveSummary } from "./cost-chip"
import { SessionTabs } from "./session-tabs"
import type { SessionInfo, ConnectionStatus } from "@/lib/bridge-types"
import { useIsMobile } from "@/hooks/use-is-mobile"
import { useClickOutside } from "@/hooks/use-click-outside"
import { useEscapeKey } from "@/hooks/use-escape-key"
import { getBottomInset } from "@/lib/layout-insets"
import { useTopChromeInset } from "@/hooks/use-top-chrome-inset"
import { useOfflineVisible } from "@/hooks/use-offline-visible"
import type { AgentStatusSummary } from "@/lib/agent-status-summary"
import { useMenuNav } from "@/hooks/use-menu-nav"
import { statusSentence } from "@/lib/status-sentence"
import { OPEN_SHORTCUTS_EVENT } from "@/hooks/use-keyboard-shortcuts"
import { ShortcutsSheet } from "./shortcuts-sheet"

// ─── Mute/Unmute SVG Icons ───────────────────────────────────────────────────

function MutedIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <line x1="23" y1="9" x2="17" y2="15" />
      <line x1="17" y1="9" x2="23" y2="15" />
    </svg>
  )
}

function UnmutedIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
    </svg>
  )
}

// ─── Toggle Button ──────────────────────────────────────────────────────────

function ToggleButton({ active, onClick, children, style, activeColor, label, title }: {
  active: boolean
  label?: string
  title?: string
  onClick: () => void
  children: React.ReactNode
  style?: React.CSSProperties
  activeColor?: { bg: string; text: string }
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={label}
      title={title}
      className="af-hit af-min24 px-1.5 py-0.5 rounded transition-all"
      style={{
        background: active ? (activeColor?.bg ?? COLORS.toggleActive) : COLORS.toggleInactive,
        border: `1px solid ${COLORS.toggleBorder}`,
        color: active ? (activeColor?.text ?? COLORS.holoBright) : COLORS.textMuted,
        ...style,
      }}
    >
      {children}
    </button>
  )
}

// ─── Connection Status Indicator ────────────────────────────────────────────

function connectionMeta(status: ConnectionStatus) {
  const color = status === 'watching' ? COLORS.complete
    : status === 'connected' ? COLORS.holoBase : COLORS.error
  const label = status === 'watching' ? 'WATCHING'
    : status === 'connected' ? 'CONNECTED' : 'OFFLINE'
  return { color, label }
}

function ConnectionIndicator({ status }: { status: ConnectionStatus }) {
  const { color, label } = connectionMeta(status)

  return (
    <span className="flex items-center gap-1.5" role="status">
      <span
        className="w-1.5 h-1.5 rounded-full"
        style={{ background: color, boxShadow: `0 0 4px ${color}` }}
      />
      {label}
    </span>
  )
}

/** Tiny dot-only variant for the cramped mobile bar. */
function ConnectionDot({ status }: { status: ConnectionStatus }) {
  const { color, label } = connectionMeta(status)
  return (
    <span
      role="status"
      aria-label={`Connection: ${label}`}
      title={label}
      className="flex-shrink-0 w-2 h-2 rounded-full"
      style={{ background: color, boxShadow: `0 0 4px ${color}` }}
    />
  )
}

/** Short text pill for the cramped mobile bar. The live region stays mounted so the change is announced. */
function OfflinePill({ status }: { status: ConnectionStatus }) {
  const offline = useOfflineVisible(status)
  return (
    <span aria-live="polite" className="flex-shrink-0">
      {offline && (
        <span
          className="inline-block rounded px-1.5 py-0.5 whitespace-nowrap"
          style={{ color: COLORS.error, background: `${COLORS.error}1f`, border: `1px solid ${COLORS.error}66` }}
        >
          Offline · retrying
        </span>
      )}
    </span>
  )
}

/** "3 active · 1 waiting · 1 error": counts as text, warning/error colours are secondary to the words. */
function StatusSummary({ summary, onSelectAgent }: {
  summary: AgentStatusSummary
  onSelectAgent: (id: string) => void
}) {
  const { active, waiting, error, firstWaitingId } = summary
  const empty = active + waiting + error === 0
  const parts: React.ReactNode[] = []
  if (active > 0) parts.push(<span key="active">{active} active</span>)
  if (waiting > 0) {
    const label = `${waiting} waiting`
    parts.push(firstWaitingId ? (
      <button
        key="waiting"
        type="button"
        onClick={() => onSelectAgent(firstWaitingId)}
        aria-label={`${label} for permission. Select the first one`}
        title="Select the first agent waiting for permission"
        className="af-hit af-min24 underline decoration-dotted underline-offset-2"
        style={{ color: COLORS.waiting_permission }}
      >
        <span aria-hidden="true">⚠ </span>{label}
      </button>
    ) : <span key="waiting" style={{ color: COLORS.waiting_permission }}>⚠ {label}</span>)
  }
  if (error > 0) parts.push(<span key="error" style={{ color: COLORS.error }}><span aria-hidden="true">✕ </span>{error} error{error === 1 ? '' : 's'}</span>)
  // Plain-text sentence for assistive tech; the live region stays mounted so changes are announced.
  // Debounced like CostLiveSummary: busy sessions flip counts every second or two, so the spoken text
  // only updates once the figures have been stable for 3 s. The visible text stays immediate.
  // A new permission wait or error needs the user, so a rise in either is spoken at once.
  const target = statusSentence(active, waiting, error)
  const [sentence, setSentence] = useState(target)
  const spoken = useRef({ waiting, error })
  useEffect(() => {
    // Track drops too, so 1 → 0 → 1 within the debounce still counts as a new wait.
    spoken.current = {
      waiting: Math.min(spoken.current.waiting, waiting),
      error: Math.min(spoken.current.error, error),
    }
    const urgent = waiting > spoken.current.waiting || error > spoken.current.error
    const speak = () => { spoken.current = { waiting, error }; setSentence(target) }
    if (urgent) { speak(); return }
    const t = setTimeout(speak, 3000)
    return () => clearTimeout(t)
  }, [target, waiting, error])
  return (
    <span className="whitespace-nowrap">
      {/* Only the plain sentence is live; the visible parts stay outside it so the waiting button stays reachable. */}
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{sentence}</span>
      {!empty && (
        <span>
          {parts.map((p, i) => <span key={i}>{i > 0 && <span aria-hidden="true" style={{ opacity: 0.6 }}> · </span>}{p}</span>)}
        </span>
      )}
    </span>
  )
}

/** "Finished 3" label shared by the desktop toggle and the mobile menu (count hidden at 0). */
function finishedLabel(base: string, n: number) {
  return n > 0 ? `${base} ${n}` : base
}

function Sep() {
  return <span aria-hidden="true" className="af-chrome-sep" style={{ background: COLORS.holoBorder10 }} />
}

// ─── Top Bar ────────────────────────────────────────────────────────────────

export interface TopBarProps {
  // Session tabs
  sessions: SessionInfo[]
  selectedSessionId: string | null
  sessionsWithActivity: Set<string>
  /** Sessions with an agent waiting for permission */
  waitingSessionIds: Set<string>
  onSelectSession: (id: string) => void
  onCloseSession: (id: string) => void
  // Connection
  isVSCode: boolean
  connectionStatus: ConnectionStatus
  // Stats
  agentCount: number
  /** Active / waiting / error counts for the selected session's agents */
  statusSummary: AgentStatusSummary
  /** Select an agent on the canvas (used by the "waiting" segment) */
  onSelectAgent: (id: string) => void
  /** Hidden (finished, not yet expired) agents available as ghosts */
  finishedCount: number
  showFinished: boolean
  onToggleFinished: () => void
  totalTokens: number
  /** Cumulative session cost (USD) from the usage ledger */
  totalCost: number
  // Panel toggles
  showFileAttention: boolean
  showTranscript: boolean
  showCostOverlay: boolean
  showTimeline: boolean
  isMuted: boolean
  onTogglePanel: (panel: 'files' | 'transcript' | 'cost') => void
  onToggleTimeline: () => void
  onToggleMute: () => void
}

export const TopBar = memo(function TopBar(props: TopBarProps) {
  const isMobile = useIsMobile()
  return (
    <>
      {isMobile ? <MobileTopBar {...props} /> : <DesktopTopBar {...props} />}
      <ShortcutsSheet />
    </>
  )
})

// ─── Desktop Top Bar ────────────────────────────────────────────

function DesktopTopBar({
  sessions, selectedSessionId, sessionsWithActivity, waitingSessionIds,
  onSelectSession, onCloseSession,
  connectionStatus,
  agentCount, statusSummary, onSelectAgent, finishedCount, showFinished, onToggleFinished, totalTokens, totalCost,
  showFileAttention, showTranscript, showCostOverlay, showTimeline, isMuted,
  onTogglePanel, onToggleTimeline, onToggleMute,
}: TopBarProps) {
  const barRef = useRef<HTMLDivElement>(null)
  useTopChromeInset('top-bar', barRef)
  return (
    <div
      ref={barRef}
      className="absolute flex items-center gap-4 font-mono text-[10px] pointer-events-none"
      style={{ top: 'var(--af-top)', left: 'var(--af-left)', right: 'var(--af-right)', zIndex: Z.topBar }}
    >
      {/* Session tabs — scrollable, takes available space */}
      {sessions.length > 0 && (
        <div className="min-w-0 flex-shrink pointer-events-auto">
          <SessionTabs
            sessions={sessions}
            selectedSessionId={selectedSessionId}
            sessionsWithActivity={sessionsWithActivity}
            waitingSessionIds={waitingSessionIds}
            onSelectSession={onSelectSession}
            onCloseSession={onCloseSession}
          />
        </div>
      )}

      {/* Spacer pushes info to the right */}
      <div className="flex-1" />

      {/* Right-side info/controls */}
      <div className="flex items-center gap-3 flex-shrink-0 pointer-events-auto" style={{ color: COLORS.textMuted }}>
        <ConnectionIndicator status={connectionStatus} />
        <span>{agentCount} agents</span>
        <StatusSummary summary={statusSummary} onSelectAgent={onSelectAgent} />
        <Sep />
        <CostChip cost={totalCost} tokens={totalTokens} active={showCostOverlay} onToggle={() => onTogglePanel('cost')} />
        <CostLiveSummary cost={totalCost} tokens={totalTokens} />
        <Sep />

        {/* Mutually exclusive panel group */}
        <div role="group" aria-label="Panels" className="flex items-center gap-1 px-1 py-0.5 rounded" style={{
          background: COLORS.holoBg03,
          border: `1px solid ${COLORS.holoBorder06}`,
        }}>
          <ToggleButton active={showFileAttention} onClick={() => onTogglePanel('files')} title="Files (f)" style={{ background: showFileAttention ? undefined : 'transparent', border: 'none' }}>Files</ToggleButton>
          <ToggleButton active={showTranscript} onClick={() => onTogglePanel('transcript')} title="Chat (c)" style={{ background: showTranscript ? undefined : 'transparent', border: 'none' }}>Chat</ToggleButton>
        </div>

        <Sep />

        {/* Independent toggles */}
        <ToggleButton active={showTimeline} onClick={onToggleTimeline} title="Timeline (t)">Timeline</ToggleButton>
        <ToggleButton
          active={showFinished}
          onClick={onToggleFinished}
          label={finishedCount > 0 ? `Show finished agents (${finishedCount})` : 'Show finished agents'}
          title={finishedCount > 0 ? `Show finished agents (${finishedCount})` : 'Show finished agents'}
        >
          {finishedLabel('Finished', finishedCount)}
        </ToggleButton>
        <ToggleButton active={!isMuted} onClick={onToggleMute} label={isMuted ? 'Unmute' : 'Mute'} title={isMuted ? 'Unmute (m)' : 'Mute (m)'} style={{ border: `1px solid ${COLORS.toggleBorder}` }}>
          {isMuted ? <MutedIcon /> : <UnmutedIcon />}
        </ToggleButton>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event(OPEN_SHORTCUTS_EVENT))}
          aria-label="Keyboard shortcuts"
          aria-haspopup="dialog"
          title="Keyboard shortcuts (?)"
          className="af-hit af-min24 rounded px-1.5 py-0.5"
          style={{ background: COLORS.toggleInactive, border: `1px solid ${COLORS.toggleBorder}`, color: COLORS.textMuted }}
        >
          ?
        </button>
      </div>
    </div>
  )
}

// ─── Mobile Top Bar ─────────────────────────────────────────────────────────
// Collapses the right-side toggle group into a tap-to-open menu so the bar
// never overflows a narrow viewport. Session tabs stay inline/scrollable.

function MobileTopBar({
  sessions, selectedSessionId, sessionsWithActivity, waitingSessionIds,
  onSelectSession, onCloseSession,
  connectionStatus,
  agentCount, statusSummary, onSelectAgent, finishedCount, showFinished, onToggleFinished, totalTokens, totalCost,
  showFileAttention, showTranscript, showCostOverlay, showTimeline, isMuted,
  onTogglePanel, onToggleTimeline, onToggleMute,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const closeMenu = useCallback(() => setMenuOpen(false), [])
  const [menuEl, setMenuEl] = useState<HTMLDivElement | null>(null)
  const menuNav = useMenuNav(menuEl, menuOpen, closeMenu)
  const shortScreen = menuOpen && typeof window !== 'undefined' && window.innerHeight < 500
  const menuBottom = menuOpen ? getBottomInset() : 0
  useClickOutside(menuRef, closeMenu)
  useEscapeKey(closeMenu, menuOpen)
  // While the menu popover is open the message pill below it steps out of hit-testing (see .af-feed-pill in globals.css)
  useEffect(() => {
    const root = document.documentElement
    if (menuOpen) root.setAttribute('data-af-menu-open', '')
    else root.removeAttribute('data-af-menu-open')
    return () => root.removeAttribute('data-af-menu-open')
  }, [menuOpen])
  const barRef = useRef<HTMLDivElement>(null)
  useTopChromeInset('top-bar', barRef)

  return (
    <div
      ref={barRef}
      className="absolute flex items-center gap-2 font-mono text-[10px] pointer-events-none"
      style={{
        top: 'var(--af-top)',
        left: 'var(--af-left)',
        right: 'var(--af-right)',
        height: 'var(--af-top-bar-h)',
        zIndex: Z.topBar,
      }}
    >
      {sessions.length > 0 && (
        <div className="min-w-0 flex-1 pointer-events-auto">
          <SessionTabs
            sessions={sessions}
            selectedSessionId={selectedSessionId}
            sessionsWithActivity={sessionsWithActivity}
            waitingSessionIds={waitingSessionIds}
            onSelectSession={onSelectSession}
            onCloseSession={onCloseSession}
          />
        </div>
      )}

      <div ref={menuRef} className="relative flex-shrink-0 flex items-center gap-2 ml-auto pointer-events-auto">
        {/* Narrow phones: while the waiting pill is showing, the cost chip steps aside (cost stays in the menu) so the session tabs keep room */}
        <span className={statusSummary.waiting > 0 ? 'max-[420px]:hidden' : ''}>
          <CostChip compact cost={totalCost} tokens={totalTokens} active={showCostOverlay} onToggle={() => onTogglePanel('cost')} />
        </span>
        <CostLiveSummary cost={totalCost} tokens={totalTokens} />
        <OfflinePill status={connectionStatus} />
        <ConnectionDot status={connectionStatus} />
        {statusSummary.waiting > 0 && statusSummary.firstWaitingId && (
          <button
            type="button"
            onClick={() => onSelectAgent(statusSummary.firstWaitingId as string)}
            aria-label={`${statusSummary.waiting} ${statusSummary.waiting === 1 ? 'agent needs' : 'agents need'} permission. Select the first one`}
            title="Select the first agent that needs permission"
            className="flex-shrink-0 flex items-center justify-center rounded font-semibold whitespace-nowrap"
            style={{
              minWidth: 44,
              height: 44,
              padding: '0 8px',
              fontSize: 14,
              color: COLORS.waiting_permission,
              background: `${COLORS.waiting_permission}22`,
              border: `1px solid ${COLORS.waiting_permission}99`,
            }}
          >
            <span aria-hidden="true">⚠ {statusSummary.waiting}</span>
          </button>
        )}
        <span className="relative flex-shrink-0">
        <button
          type="button"
          onClick={() => setMenuOpen(o => !o)}
          className="flex items-center justify-center rounded"
          aria-label={statusSummary.waiting > 0 ? `Menu, ${statusSummary.waiting} waiting for permission` : 'Menu'}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          style={{
            width: 44,
            height: 44,
            background: menuOpen ? COLORS.toggleActive : COLORS.toggleInactive,
            border: `1px solid ${COLORS.toggleBorder}`,
            color: menuOpen ? COLORS.holoBright : COLORS.textMuted,
            fontSize: 18,
          }}
        >
          ☰
        </button>
        {statusSummary.waiting > 0 && (
          <span
            aria-hidden="true"
            className="absolute flex items-center justify-center rounded-full font-semibold pointer-events-none"
            style={{
              top: -5, right: -5, minWidth: 16, height: 16, padding: '0 4px', fontSize: 11, lineHeight: 1,
              color: '#1a0c04', background: COLORS.waiting_permission, border: '1px solid #0a0f1c',
            }}
          >
            {statusSummary.waiting}
          </span>
        )}
        </span>

        {menuOpen && (
          <div
            data-menu-popup
            className="absolute right-0 rounded gap-1 p-2 flex flex-col"
            style={{
              top: '100%',
              marginTop: 4,
              minWidth: shortScreen ? 340 : 200,
              // landscape phones: wider, and never run across the control bar
              maxWidth: 'calc(100vw - 16px)',
              // short (landscape) screens: scroll the menu instead of running off the bottom
              maxHeight: `calc(100vh - var(--af-sheet-top) - ${menuBottom}px - 8px)`,
              overflowY: 'auto',
              overscrollBehavior: 'contain',
              background: 'var(--af-menu-bg)',
              backdropFilter: 'blur(var(--af-blur))',
              WebkitBackdropFilter: 'blur(var(--af-blur))',
              border: `1px solid ${COLORS.holoBorder06}`,
              boxShadow: '0 4px 20px rgba(0,0,0,0.4)',
            }}
          >
            <div className="flex items-center justify-between gap-3 px-1 py-1" style={{ color: COLORS.textMuted }}>
              <ConnectionIndicator status={connectionStatus} />
              <span className="whitespace-nowrap">{agentCount} agents</span>
            </div>
            <div className="px-1 pb-1" style={{ color: COLORS.textMuted }}>
              <StatusSummary summary={statusSummary} onSelectAgent={(id) => { onSelectAgent(id); closeMenu() }} />
            </div>

            {/* Only the toggles are menu items; the status rows above stay outside the menu so the waiting link is reachable by Tab */}
            <div
              ref={setMenuEl}
              role="menu"
              aria-label="Panels"
              {...menuNav}
              className={`gap-1 ${shortScreen ? 'grid' : 'flex flex-col'}`}
              style={shortScreen ? { gridTemplateColumns: '1fr 1fr' } : undefined}
            >
            <MobileMenuToggle label="Files" active={showFileAttention} onClick={() => { onTogglePanel('files'); closeMenu() }} />
            <MobileMenuToggle label="Chat" active={showTranscript} onClick={() => { onTogglePanel('transcript'); closeMenu() }} />
            <MobileMenuToggle
              label="$Cost"
              active={showCostOverlay}
              onClick={() => { onTogglePanel('cost'); closeMenu() }}
              activeColor={{ bg: COLORS.costActiveBg, text: COLORS.complete }}
            />
            <MobileMenuToggle label="Timeline" active={showTimeline} onClick={() => { onToggleTimeline(); closeMenu() }} />
            <MobileMenuToggle label={finishedLabel('Show finished', finishedCount)} active={showFinished} onClick={() => { onToggleFinished(); closeMenu() }} />
            <MobileMenuToggle label={isMuted ? 'Unmute' : 'Mute'} active={!isMuted} onClick={() => { onToggleMute(); closeMenu() }} />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function MobileMenuToggle({ label, active, onClick, activeColor }: {
  label: string
  active: boolean
  onClick: () => void
  activeColor?: { bg: string; text: string }
}) {
  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={active}
      onClick={onClick}
      className="text-left px-3 min-h-11 flex items-center rounded transition-all"
      style={{
        background: active ? (activeColor?.bg ?? COLORS.toggleActive) : 'transparent',
        color: active ? (activeColor?.text ?? COLORS.holoBright) : COLORS.textMuted,
      }}
    >
      {label}
    </button>
  )
}
