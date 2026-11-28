"use client"

import { formatCostUsd } from '@/lib/cost-summary'
import { useSheetKeepOuts } from '@/hooks/use-sheet-keep-outs'
import { useState, useCallback, useMemo, useEffect, useLayoutEffect, useRef } from "react"
import { useAgentSimulation } from "@/hooks/use-agent-simulation"
import { ledgerBreakdown } from "./canvas/draw-cost"
import { formatTokens } from "@/lib/utils"
import { ledgerTotalTokens } from "@/hooks/simulation/usage-ledger"
import { useVSCodeBridge } from "@/hooks/use-vscode-bridge"
import { useSelectionState } from "@/hooks/use-selection-state"
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts"
import { AgentCanvas } from "./canvas"
import { ControlBar } from "./control-bar"
import { ViewControls } from "./view-controls"
import { useLayoutFreeze } from "@/hooks/use-layout-freeze"
import { createFreezeState } from "@/lib/layout-freeze"
import type { ViewCommand } from "@/lib/view-commands"
import { AgentDetailCard } from "./agent-detail-card"
import { GlassContextMenu } from "./glass-context-menu"
import { ToolDetailPopup } from "./tool-detail-popup"
import { DiscoveryDetailPopup } from "./discovery-detail-popup"
import { FileAttentionPanel } from "./file-attention-panel"
import { TimelinePanel } from "./timeline-panel"
import { AgentChatPanel } from "./chat-panel"
import { SessionTranscriptPanel } from "./session-transcript-panel"
import { OpenFileProvider } from "./tool-content-renderer"
import { stopPropagationHandlers } from "./shared-ui"
import { TimelineEvent, TIMING } from "@/lib/agent-types"
import { COLORS } from "@/lib/colors"

import { MOCK_DURATION } from "@/lib/mock-scenario"
import { MessageFeedPanel } from "./message-feed-panel"
import { TopBar } from "./top-bar"
import { useIsMobile } from "@/hooks/use-is-mobile"
import { useAudioEffects } from "@/hooks/use-audio-effects"
import type { ConversationMessage } from "@/hooks/simulation/types"
import { buildGhostView } from "@/hooks/simulation/ghost-view"
import { ALL_SESSIONS_ID } from "@/lib/all-sessions"
import { useEmptyOverlayVisible } from '@/hooks/use-empty-overlay'
import { useOfflineVisible } from "@/hooks/use-offline-visible"
import { summarizeAgentStates } from "@/lib/agent-status-summary"
import { waitingSessionIdsOf } from "@/lib/session-nav"
import { useAttentionBadge } from "@/hooks/use-attention-badge"
import { useFontsReady } from "@/hooks/use-fonts-ready"
import { createTimelineCache, mergeTimelineEvents, type TimelineCache } from "@/lib/timeline-merge"

/** Pseudo agent id: the top-bar waiting pill targets a session that is not simulated right now */
const OTHER_SESSION_PREFIX = "session:"

const SHOW_FINISHED_KEY = "agent-flow:show-finished"

/** Shared empty list so a hidden transcript panel keeps a stable prop. */
const EMPTY_CONVERSATION: ConversationMessage[] = []

export function AgentVisualizer() {
  const bridge = useVSCodeBridge()
  // Stable callbacks pulled out so hook deps are exact (bridge itself is a new object each render)
  const { getSessionEventCount, takeSwitchCursor, flushSessionEvents, removeSession, selectSession, bridgeOpenFile, rebuildAll, allRebuildToken } = bridge

  // Freeze-layout state is created here so the simulation loop can read it; the controller hook follows below
  const freezeStateRef = useRef(createFreezeState())

  const {
    frameRef,
    agents: liveAgents,
    hiddenAgents,
    usageLedger,
    edges: liveEdges,
    toolCalls,
    discoveries,
    fileAttention,
    timelineEntries,
    clock,
    isPlaying,
    speed,
    conversations,
    play,
    pause,
    restart: simRestart,
    setSpeed,
    seekToTime,
    updateAgentPosition,
    saveSnapshot,
    restoreSnapshot: simRestoreSnapshot,
    relabelMains,
  } = useAgentSimulation({
    useMockData: bridge.useMockData,
    externalEvents: bridge.pendingEvents,
    onExternalEventsConsumed: bridge.consumeEvents,
    sessionFilter: bridge.selectedSessionId,
    // Pass the ref that's updated synchronously in session-started handler,
    // so the animation frame never uses a stale filter value.
    sessionFilterRef: bridge.selectedSessionIdRef,
    disable1MContext: bridge.disable1MContext,
    layoutFreezeRef: freezeStateRef,
  })

  // "Show finished": finished (hidden, not yet expired) agents drawn as dimmed ghosts.
  // Purely a derived view for selection / detail card / chat; simulation state is untouched.
  const [showFinished, setShowFinished] = useState(false)
  useEffect(() => {
    try { if (localStorage.getItem(SHOW_FINISHED_KEY) === "on") setShowFinished(true) } catch { /* localStorage unavailable */ }
  }, [])
  const toggleShowFinished = useCallback(() => {
    setShowFinished(prev => {
      const next = !prev
      try { localStorage.setItem(SHOW_FINISHED_KEY, next ? "on" : "off") } catch { /* ignore */ }
      return next
    })
  }, [])
  const agents = useMemo(
    () => (showFinished ? buildGhostView(liveAgents, liveEdges, hiddenAgents).agents : liveAgents),
    [showFinished, liveAgents, liveEdges, hiddenAgents],
  )
  const finishedCount = useMemo(() => {
    let n = 0
    for (const id of hiddenAgents.keys()) if (!liveAgents.has(id)) n++
    return n
  }, [hiddenAgents, liveAgents])

  // liveAgents is already scoped to the selected session ("All" merges every session)
  const statusSummary = useMemo(() => summarizeAgentStates(liveAgents), [liveAgents])
  // Sessions with an agent waiting for permission (All view: by agent.sessionId; single view: the selected tab)
  useFontsReady()
  const waitingSessionIds = useMemo(() => {
    const ids = waitingSessionIdsOf(liveAgents, bridge.selectedSessionId, ALL_SESSIONS_ID)
    // Sessions that are not being simulated (other tabs in a single-session view) come from the raw event stream
    if (bridge.selectedSessionId !== ALL_SESSIONS_ID) {
      const listed = new Set(bridge.sessions.map(s => s.id))
      for (const id of bridge.waitingBySession.keys()) if (id !== bridge.selectedSessionId && listed.has(id)) ids.add(id)
    }
    return ids
  }, [liveAgents, bridge.selectedSessionId, bridge.waitingBySession, bridge.sessions])
  // Top-bar summary: simulated agents plus waits in other (unsimulated) sessions
  const topSummary = useMemo(() => {
    if (bridge.selectedSessionId === ALL_SESSIONS_ID) return statusSummary
    let other = 0
    let firstOther: string | null = null
    const listed = new Set(bridge.sessions.map(s => s.id))
    for (const [id, n] of bridge.waitingBySession) {
      if (id === bridge.selectedSessionId || !listed.has(id)) continue
      other += n
      if (!firstOther) firstOther = id
    }
    if (other === 0) return statusSummary
    return {
      ...statusSummary,
      waiting: statusSummary.waiting + other,
      firstWaitingId: statusSummary.firstWaitingId ?? (OTHER_SESSION_PREFIX + firstOther),
    }
  }, [statusSummary, bridge.selectedSessionId, bridge.waitingBySession, bridge.sessions])
  useAttentionBadge(topSummary.waiting)

  const selection = useSelectionState({ agents, toolCalls, discoveries })
  // Arrow-key selection on the canvas keeps focus on the canvas (the detail card must not take it);
  // a click/tap/Enter selection lets the card focus itself.
  const [cardAutoFocus, setCardAutoFocus] = useState(true)
  const { handleAgentClick } = selection
  const handleCanvasAgentClick = useCallback((id: string | null) => {
    setCardAutoFocus(true)
    handleAgentClick(id)
  }, [handleAgentClick])
  const handleCanvasAgentKeySelect = useCallback((id: string) => {
    setCardAutoFocus(false)
    handleAgentClick(id)
  }, [handleAgentClick])
  const { clearAllSelections, clearAgent, selectedAgentId: selectedAgentIdSel } = selection

  const [showStats, setShowStats] = useState(false)
  const [showHexGrid, setShowHexGrid] = useState(true)
  const [showCostOverlay, setShowCostOverlay] = useState(false)
  const [showTimeline, setShowTimeline] = useState(false)
  const [showFileAttention, setShowFileAttention] = useState(false)
  const [showTranscript, setShowTranscript] = useState(false)

  // Mutually exclusive panel toggling — opening one closes the others
  const toggleExclusivePanel = useCallback((panel: 'files' | 'transcript' | 'cost') => {
    setShowFileAttention(prev => panel === 'files' ? !prev : false)
    setShowTranscript(prev => panel === 'transcript' ? !prev : false)
    setShowCostOverlay(prev => panel === 'cost' ? !prev : false)
  }, [])
  const [zoomToFitTrigger, setZoomToFitTrigger] = useState(0)

  const [isReviewing, setIsReviewing] = useState(false)
  const { isMuted, seekingRef, handleToggleMute } = useAudioEffects(liveAgents, toolCalls, isReviewing)

  // Timeline cache: reset whenever the simulation restarts or a snapshot is restored,
  // so a previous session's events never linger. The epoch re-runs the memo below.
  const timelineCacheRef = useRef<TimelineCache>(createTimelineCache())
  const [timelineEpoch, setTimelineEpoch] = useState(0)
  const resetTimeline = useCallback(() => {
    timelineCacheRef.current = createTimelineCache()
    setTimelineEpoch(n => n + 1)
  }, [])
  const restart = useCallback((keepActive?: boolean) => {
    resetTimeline()
    simRestart(keepActive)
  }, [resetTimeline, simRestart])
  const restoreSnapshot = useCallback((snapshot: Parameters<typeof simRestoreSnapshot>[0]) => {
    resetTimeline()
    simRestoreSnapshot(snapshot)
  }, [resetTimeline, simRestoreSnapshot])

  // Auto-play on mount
  useEffect(() => {
    const timer = setTimeout(() => play(), TIMING.autoPlayDelayMs)
    return () => clearTimeout(timer)
  }, [play])

  // Per-session state cache: save/restore simulation state on tab switch
  // so sessions stay up to date and switching is instant.
  // useLayoutEffect ensures restart happens synchronously before any animation
  // frame can consume and discard events from pendingEventsRef.
  const sessionCacheRef = useRef<Map<string, { snapshot: ReturnType<typeof saveSnapshot>; eventCount: number }>>(new Map())
  const prevSelectedRef = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (bridge.selectedSessionId === null && prevSelectedRef.current !== null) {
      // Bridge reset (panel reopened / relay restarted): cached snapshots are stale
      sessionCacheRef.current.clear()
      prevSelectedRef.current = null
      return
    }
    if (bridge.selectedSessionId && bridge.selectedSessionId !== prevSelectedRef.current) {
      // Review/scrub state is per-component, not per-session: the incoming tab is restored live
      setIsReviewing(false)
      // Save outgoing session state (if any)
      // All is never cached: it is rebuilt from the per-session buffers on entry,
      // and leaving it must not touch any session's snapshot or cursor.
      if (prevSelectedRef.current !== null && prevSelectedRef.current !== ALL_SESSIONS_ID) {
        const outgoing = prevSelectedRef.current
        const snapshot = saveSnapshot()
        // Events in the buffer that were never folded are lost by restart()/
        // restore, so they must not count as seen: the bridge's cursor (taken
        // when the switch began, before it cleared pending) excludes bridge
        // pending and anything that arrived since; snapshot.pending is the
        // simulation's own unfolded backlog.
        const delivered = takeSwitchCursor(outgoing) ?? getSessionEventCount(outgoing)
        sessionCacheRef.current.set(outgoing, {
          snapshot,
          eventCount: Math.max(0, delivered - snapshot.pending),
        })
      }

      // Restore or cold-start the incoming session, then flush events.
      // Flushing happens HERE (after state swap) to prevent the animation
      // frame from processing events in the wrong simulation context.
      const cached = bridge.selectedSessionId === ALL_SESSIONS_ID ? undefined : sessionCacheRef.current.get(bridge.selectedSessionId)
      if (cached) {
        restoreSnapshot(cached.snapshot)
        flushSessionEvents(bridge.selectedSessionId, cached.eventCount)
      } else {
        restart()
        flushSessionEvents(bridge.selectedSessionId)
      }

      prevSelectedRef.current = bridge.selectedSessionId
    }
  }, [bridge.selectedSessionId, restart, flushSessionEvents, saveSnapshot, restoreSnapshot, getSessionEventCount, takeSwitchCursor])

  // All view: closing a tab (or any other reason to rebuild) replays every buffer into a fresh simulation.
  const prevRebuildTokenRef = useRef(allRebuildToken)
  useLayoutEffect(() => {
    if (prevRebuildTokenRef.current === allRebuildToken) return
    prevRebuildTokenRef.current = allRebuildToken
    if (bridge.selectedSessionId !== ALL_SESSIONS_ID) return
    restart()
    flushSessionEvents(ALL_SESSIONS_ID)
  }, [allRebuildToken, bridge.selectedSessionId, restart, flushSessionEvents])

  // All view: each session's main node shows the session's current tab label (follows renames).
  useEffect(() => {
    if (bridge.selectedSessionId !== ALL_SESSIONS_ID) return
    relabelMains(new Map(bridge.sessions.map(s => [s.id, s.label])))
  }, [bridge.selectedSessionId, bridge.sessions, relabelMains, liveAgents])

  // Timeline events — incremental: new messages tracked by id (conversations are capped),
  // inserted in order, and the list is capped at the most recent MAX_TIMELINE_EVENTS.
  const timelineEvents = useMemo((): TimelineEvent[] => {
    void timelineEpoch
    const cache = timelineCacheRef.current
    // Fresh array on change so downstream memo/props see the update (cap keeps this cheap)
    return mergeTimelineEvents(cache, conversations) ? cache.events.slice() : cache.events
  }, [conversations, timelineEpoch])

  // Review mode: when in live mode and user pauses to scrub through history

  const handlePlayPause = useCallback(() => {
    if (isPlaying) {
      pause()
      setIsReviewing(true)
    } else {
      play()
    }
  }, [isPlaying, play, pause])

  const handleEnterReview = useCallback(() => {
    pause()
    setIsReviewing(true)
  }, [pause])

  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const handleResumeLive = useCallback(() => {
    setIsReviewing(false)
    seekToTime(frameRef.current.maxTimeReached)
    setZoomToFitTrigger(n => n + 1)
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current)
    resumeTimerRef.current = setTimeout(() => { resumeTimerRef.current = null; play() }, TIMING.resumeLiveDelayMs)
  }, [seekToTime, frameRef, play])
  useEffect(() => () => { if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current) }, [])

  const handleRestart = useCallback(() => {
    setIsReviewing(false)
    restart(true)
  }, [restart])

  // Keyboard shortcuts
  const keyboardActions = useMemo(() => ({
    togglePlayPause: handlePlayPause,
    toggleFilePanel: () => toggleExclusivePanel('files'),
    toggleTranscript: () => toggleExclusivePanel('transcript'),
    toggleTimeline: () => { setShowTimeline(prev => !prev) },
    toggleHexGrid: () => { setShowHexGrid(prev => !prev) },
    toggleStats: () => { setShowStats(prev => !prev) },
    toggleCostOverlay: () => toggleExclusivePanel('cost'),
    zoomToFit: () => { setZoomToFitTrigger(n => n + 1) },
    clearSelection: () => { clearAllSelections() },
    deselectAgent: () => { clearAgent() },
    closeTranscript: () => { setShowTranscript(false) },
    toggleMute: handleToggleMute,
    setSpeed,
    selectedAgentId: selectedAgentIdSel,
  }), [handlePlayPause, clearAllSelections, clearAgent, selectedAgentIdSel, setSpeed, handleToggleMute, toggleExclusivePanel])

  useKeyboardShortcuts(keyboardActions)

  // Cumulative: includes sub-agents that have faded out or expired from the graph
  const totalTokens = useMemo(() => ledgerTotalTokens(usageLedger), [usageLedger])

  // Text alternative for the canvas-drawn graph and cost card (cost from the cumulative ledger)
  const totalCost = useMemo(() => ledgerBreakdown(usageLedger).totalCost, [usageLedger])
  const canvasAriaLabel = useMemo(() => {
    const n = liveAgents.size
    return `Agent graph: ${n} ${n === 1 ? 'agent' : 'agents'}, ${formatTokens(totalTokens)} tokens, about ${formatCostUsd(totalCost)}`
  }, [liveAgents, totalTokens, totalCost])

  const selectedAgent = selection.selectedAgentId ? agents.get(selection.selectedAgentId) : null
  // On phones, sheets (files / transcript / timeline / agent detail+chat) take over the bottom,
  // so the control bar steps out of the way instead of stacking under them.
  const isMobile = useIsMobile()
  const mobileSheetOpen = isMobile && (showFileAttention || showTranscript || showTimeline || !!selectedAgent)
  useSheetKeepOuts(isMobile)

  const freeze = useLayoutFreeze({
    stateRef: freezeStateRef, isMobile, agentCount: liveAgents.size, sessionKey: bridge.selectedSessionId,
  })
  // Phones show one sheet at a time so the graph stays visible: selecting an agent closes the
  // files / transcript / timeline sheets, and opening one of those deselects the agent.
  const { clearAgent: clearSelectedAgent } = selection
  useEffect(() => {
    if (!isMobile || !selectedAgentIdSel) return
    setShowFileAttention(false)
    setShowTranscript(false)
    setShowTimeline(false)
  }, [isMobile, selectedAgentIdSel])
  const panelSheetOpen = showFileAttention || showTranscript || showTimeline
  useEffect(() => {
    if (isMobile && panelSheetOpen) clearSelectedAgent()
  }, [isMobile, panelSheetOpen, clearSelectedAgent])

  const [viewCommand, setViewCommand] = useState<ViewCommand | null>(null)
  const sendViewCommand = useCallback((kind: ViewCommand['kind'], agentId?: string) => {
    setViewCommand(prev => ({ seq: (prev?.seq ?? 0) + 1, kind, agentId }))
  }, [])
  // Top-bar waiting jump: select the agent and centre the camera on it
  const jumpToAgent = useCallback((id: string) => {
    if (id.startsWith(OTHER_SESSION_PREFIX)) { bridge.selectSession(id.slice(OTHER_SESSION_PREFIX.length)); return }
    selection.handleAgentClick(id)
    sendViewCommand('focusAgent', id)
  }, [selection, sendViewCommand, bridge])
  const selectedConversation = selection.selectedAgentId ? (conversations.get(selection.selectedAgentId) || []) : []

  // Session runtime — drives the assistant label (CLAUDE vs CODEX) in transcript panels
  const sessionRuntime = useMemo(() => {
    for (const a of agents.values()) {
      if (a.runtime === 'codex') return 'codex' as const
    }
    return 'claude' as const
  }, [agents])

  // Session-wide conversation (all agents merged chronologically)
  // Only compute when the transcript panel is visible to avoid O(n log n) sort every frame
  const sessionConversation = useMemo(() => {
    if (!showTranscript) return EMPTY_CONVERSATION
    const all = Array.from(conversations.values()).flat()
    return all.sort((a, b) => a.timestamp - b.timestamp)
  }, [conversations, showTranscript])

  // Stable close handlers so the memoized panels don't re-render on every tick
  const closeFileAttention = useCallback(() => setShowFileAttention(false), [])
  const closeTranscript = useCallback(() => setShowTranscript(false), [])
  const closeTimeline = useCallback(() => setShowTimeline(false), [])

  // Context menu items
  const contextMenuItems = selection.contextMenu ? (
    selection.contextMenu.agentId ? [
      { label: '📊  Toggle Stats', onClick: () => setShowStats(prev => !prev) },
    ] : [
      { label: '🔍  Zoom to Fit', onClick: () => setZoomToFitTrigger(n => n + 1) },
      { label: '📊  Toggle Stats', onClick: () => setShowStats(prev => !prev) },
      { label: '⬡  Toggle Grid', onClick: () => setShowHexGrid(prev => !prev) },
      { label: '', onClick: () => {}, separator: true },
      { label: '⟲  Restart', onClick: restart },
    ]
  ) : []

  const handleCloseSession = useCallback((id: string) => {
    removeSession(id)
    sessionCacheRef.current.delete(id)
    if (bridge.selectedSessionId === ALL_SESSIONS_ID) {
      rebuildAll()
    } else if (bridge.selectedSessionId === id) {
      const remaining = bridge.sessions.filter(s => s.id !== id)
      if (remaining.length > 0) {
        selectSession(remaining[remaining.length - 1].id)
      }
    }
    // Deps list the specific fields/functions actually read above, not the
    // whole `bridge` object — useVSCodeBridge() returns a new object literal
    // every render, so depending on `bridge` itself recreated this callback
    // (and the TopBar prop it's passed to) on every render, defeating
    // TopBar's memo().
  }, [removeSession, bridge.selectedSessionId, bridge.sessions, selectSession, rebuildAll])

  // All view: jump from a node to its own session tab
  const isAllView = bridge.selectedSessionId === ALL_SESSIONS_ID
  const handleOpenAgentSession = useCallback((agentId: string) => {
    const sid = liveAgents.get(agentId)?.sessionId
    if (sid) selectSession(sid)
  }, [liveAgents, selectSession])

  const sessionLabels = useMemo(
    () => (isAllView ? new Map(bridge.sessions.map(s => [s.id, s.label])) : undefined),
    [isAllView, bridge.sessions],
  )

  const openFile = useCallback((filePath: string, line?: number) => {
    bridgeOpenFile(filePath, line)
  }, [bridgeOpenFile])

  const isEmpty = liveAgents.size === 0 && !bridge.useMockData
  const offlineVisible = useOfflineVisible(bridge.connectionStatus)
  // Grace period: a session switch / new-session start empties the sim for a few frames
  const emptyVisible = useEmptyOverlayVisible(isEmpty, bridge.selectedSessionId)

  return (
    <OpenFileProvider value={bridge.isVSCode ? openFile : null}>
    <div
      className="af-root relative overflow-hidden"
      style={{ background: COLORS.void }}
      data-right-panel={showTranscript ? 'transcript' : showFileAttention ? 'files' : undefined}
    >
      {/* Empty state when no demo and no live data */}
      {emptyVisible && (
        <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
          <div className="text-center" style={{ fontFamily: "'SF Mono', 'Fira Code', monospace" }}>
            {/* Cyan at 85% / 70% on #050510: 8.2:1 / 5.8:1 (WCAG AA needs 4.5:1) */}
            {offlineVisible ? (
              <div role="status" aria-live="polite">
                <div className="text-sm" style={{ color: '#66ccffd9' }}>Connection lost, reconnecting…</div>
              </div>
            ) : (
              <>
                <div className="text-sm" style={{ color: '#66ccffd9' }}>WAITING FOR AGENT SESSION</div>
                <div className="mt-2 text-xs" style={{ color: '#66ccffb3' }}>Start a Claude Code session to see activity</div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Canvas fills everything */}
      <AgentCanvas
        simulationRef={frameRef}
        selectedAgentId={selection.selectedAgentId}
        hoveredAgentId={selection.hoveredAgentId}
        showStats={showStats}
        showHexGrid={showHexGrid}
        zoomToFitTrigger={zoomToFitTrigger}
        pauseAutoFit={selection.contextMenu !== null}
        onAgentClick={handleCanvasAgentClick}
        onAgentKeySelect={handleCanvasAgentKeySelect}
        onAgentOpen={isAllView ? handleOpenAgentSession : undefined}
        onAgentHover={selection.setHoveredAgentId}
        onAgentDrag={updateAgentPosition}
        onContextMenu={selection.handleContextMenu}
        onToolCallClick={selection.handleToolCallClick}
        selectedToolCallId={selection.selectedToolCallId}
        onDiscoveryClick={selection.handleDiscoveryClick}
        selectedDiscoveryId={selection.selectedDiscoveryId}
        showCostOverlay={showCostOverlay}
        showFinished={showFinished}
        ariaLabel={canvasAriaLabel}
        viewCommand={viewCommand}
      />

      <ViewControls
        hidden={mobileSheetOpen}
        keepInLandscape={isMobile && !!selectedAgent && !showFileAttention && !showTranscript && !showTimeline}
        frozen={freeze.frozen}
        onZoomIn={() => sendViewCommand('zoomIn')}
        onZoomOut={() => sendViewCommand('zoomOut')}
        onFit={() => setZoomToFitTrigger(n => n + 1)}
        onFocusNext={() => sendViewCommand('focusNextRunning')}
        onToggleFreeze={freeze.toggle}
      />

      {/* Message feed panel (top-left). On phones the files/transcript sheets start at the
          same height (and the agent chat sheet can reach it), so the pill steps aside instead of sitting half-hidden under them. */}
      <div className={isMobile && (showFileAttention || showTranscript || showTimeline || !!selectedAgent) ? 'hidden' : 'contents'}>
        <MessageFeedPanel
          conversations={conversations}
          agents={agents}
          onAgentClick={selection.handleAgentClick}
          selectedAgentId={selection.selectedAgentId}
          sessionLabels={sessionLabels}
        />
      </div>

      {/* Agent detail card (floating, tethered to node) */}
      {selectedAgent && selection.selectedAgentWorldPos && (
        <div {...stopPropagationHandlers}>
          <AgentDetailCard
            agent={selectedAgent}
            autoFocus={cardAutoFocus}
            onClose={selection.clearAgent}
            onOpenSession={isAllView && selectedAgent.sessionId ? () => handleOpenAgentSession(selectedAgent.id) : undefined}
            conversation={isMobile ? selectedConversation : undefined}
            runtime={selectedAgent.runtime ?? sessionRuntime}
          />
        </div>
      )}

      {/* Tool call detail popup */}
      {selection.selectedToolData && selection.selectedToolScreenPos && (
        <div {...stopPropagationHandlers}>
          <ToolDetailPopup
            tool={selection.selectedToolData}
            position={selection.selectedToolScreenPos}
            onClose={selection.clearTool}
          />
        </div>
      )}

      {/* Discovery detail popup */}
      {selection.selectedDiscoveryData && selection.selectedDiscoveryScreenPos && (
        <div {...stopPropagationHandlers}>
          <DiscoveryDetailPopup
            discovery={selection.selectedDiscoveryData}
            position={selection.selectedDiscoveryScreenPos}
            onClose={selection.clearDiscovery}
          />
        </div>
      )}

      {/* Chat panel (bottom-right, shown when agent selected) */}
      {/* Phones show the conversation inside the agent sheet (one combined sheet) */}
      {!isMobile && (
        <AgentChatPanel
          visible={!!selectedAgent}
          agentName={selectedAgent?.name ?? ''}
          agentState={selectedAgent?.state ?? 'idle'}
          conversation={selectedConversation}
          runtime={selectedAgent?.runtime ?? sessionRuntime}
          onClose={selection.clearAgent}
        />
      )}

      {/* Context menu */}
      {selection.contextMenu && (
        <GlassContextMenu
          position={selection.contextMenu}
          items={contextMenuItems}
          onClose={() => selection.setContextMenu(null)}
        />
      )}

      {/* Floating control strip */}
      <ControlBar
        isPlaying={isPlaying}
        speed={speed}
        clock={clock}
        fixedDuration={bridge.useMockData && !isReviewing ? MOCK_DURATION : undefined}
        onPlayPause={handlePlayPause}
        onRestart={handleRestart}
        onSpeedChange={setSpeed}
        onSeek={(time) => {
          seekingRef.current = true
          pause()
          seekToTime(time)
          setZoomToFitTrigger(n => n + 1)
          if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current)
          resumeTimerRef.current = setTimeout(() => { resumeTimerRef.current = null; seekingRef.current = false }, TIMING.seekCompleteDelayMs)
        }}
        timelineEvents={timelineEvents}
        timelineEpoch={timelineEpoch}
        isReviewing={isReviewing}
        eventCount={timelineEvents.length}
        hidden={mobileSheetOpen}
        onEnterReview={handleEnterReview}
        onResumeLive={handleResumeLive}
      />

      {/* File attention panel (slide-in from right) */}
      <FileAttentionPanel
        visible={showFileAttention}
        fileAttention={fileAttention}
        onClose={closeFileAttention}
        onOpenFile={bridge.isVSCode ? openFile : undefined}
      />

      {/* Session transcript panel (slide-in from right) */}
      <SessionTranscriptPanel
        visible={showTranscript}
        conversation={sessionConversation}
        runtime={sessionRuntime}
        onClose={closeTranscript}
      />

      {/* Timeline panel (slide-in from bottom) */}
      <TimelinePanel
        visible={showTimeline}
        timelineEntries={timelineEntries}
        clock={clock}
        onClose={closeTimeline}
      />

      {/* Top bar: session tabs + info/controls */}
      <TopBar
        sessions={bridge.sessions}
        selectedSessionId={bridge.selectedSessionId}
        sessionsWithActivity={bridge.sessionsWithActivity}
        onSelectSession={bridge.selectSession}
        onCloseSession={handleCloseSession}
        isVSCode={bridge.isVSCode}
        connectionStatus={bridge.connectionStatus}
        agentCount={liveAgents.size}
        statusSummary={topSummary}
        onSelectAgent={jumpToAgent}
        waitingSessionIds={waitingSessionIds}
        finishedCount={finishedCount}
        showFinished={showFinished}
        onToggleFinished={toggleShowFinished}
        totalTokens={totalTokens}
        totalCost={totalCost}
        showFileAttention={showFileAttention}
        showTranscript={showTranscript}
        showCostOverlay={showCostOverlay}
        showTimeline={showTimeline}
        isMuted={isMuted}
        onTogglePanel={toggleExclusivePanel}
        onToggleTimeline={() => setShowTimeline(prev => !prev)}
        onToggleMute={handleToggleMute}
      />
    </div>
    </OpenFileProvider>
  )
}
