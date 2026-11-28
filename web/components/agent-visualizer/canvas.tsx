'use client'

import { setViewAspect } from '@/lib/view-aspect'
import { useRef, useEffect, useState, useCallback, useId } from 'react'
import { getBottomInset, getTopInset, getRightInset, getKeepOuts } from '@/lib/layout-insets'
import { Particle, Edge, DepthParticle } from '@/lib/agent-types'
import type { SimulationState } from '@/hooks/simulation/types'
import { createGhostViewMemo } from '@/hooks/simulation/ghost-view'
import { getStateColor } from '@/lib/colors'
import { ANIM_SPEED, PERF_OVERLAY, PERF_OVERLAY_ENABLED, FOCUS_DIM_ALPHA, HOVER_DIM_ALPHA, BLOOM_INTENSITY } from '@/lib/canvas-constants'
import { BloomRenderer } from './bloom-renderer'
import { createDepthParticles, updateDepthParticles, drawBackground } from './background-layer'
import {
  type VisualEffect,
  drawTetherLine,
  drawEffects,
  drawAgents, beginOverlayFrame,
  drawMessageBubblesWorld,
  drawEdges, getActiveEdgeIds,
  drawParticles, buildEdgeMap,
  drawToolCalls,
  drawDiscoveries, drawDiscoveryConnections,
  drawCostLabels, drawCostSummaryPanel, clearCostCardInset,
  detectStateChanges as detectStateChangesPure,
  computeFocusSet,
  computeDegreeMap,
  EasedValueMap,
} from './canvas/index'
import { useCanvasCamera } from '@/hooks/use-canvas-camera'
import { useCanvasInteraction } from '@/hooks/use-canvas-interaction'
import { frameDriver, wakeFrames, cappedDpr, PERF_STATS_ENABLED, type FrameMode } from '@/lib/frame-driver'
import { prefersReducedMotion, subscribeReducedMotion } from '@/lib/reduced-motion'
import { nextRunningAgentId, ZOOM_STEP, type ViewCommand } from '@/lib/view-commands'
import { DIM_EASE_RATE, NODE_SIZE_EASE_RATE, REDUCED_MOTION_EASE_MULTIPLIER } from '@/lib/canvas-constants'
import { navigableAgentIds, stepAgentId, canvasKeyAction, describeState, worldToClient } from '@/lib/canvas-keyboard-nav'

interface CanvasProps {
  /** Ref to simulation state — read every frame without React re-renders */
  simulationRef: React.RefObject<SimulationState>
  selectedAgentId: string | null
  hoveredAgentId: string | null
  showStats: boolean
  showHexGrid: boolean
  zoomToFitTrigger?: number
  pauseAutoFit?: boolean
  onAgentClick: (agentId: string | null) => void
  /** Arrow-key selection on the focused canvas (the detail card should not steal focus). Falls back to onAgentClick. */
  onAgentKeySelect?: (agentId: string) => void
  /** Double-click on a node (All view: open that node's session) */
  onAgentOpen?: (agentId: string) => void
  onAgentHover: (agentId: string | null) => void
  onAgentDrag: (agentId: string, x: number, y: number) => void
  onContextMenu: (e: React.MouseEvent, type: 'agent' | 'edge' | 'canvas', id?: string) => void
  onToolCallClick?: (toolCallId: string | null) => void
  selectedToolCallId?: string | null
  onDiscoveryClick?: (discoveryId: string | null) => void
  selectedDiscoveryId?: string | null
  showCostOverlay?: boolean
  /** Also draw finished (hidden, not yet expired) agents as dimmed ghosts */
  showFinished?: boolean
  /** Text alternative for the graph canvas (agent count, cost) */
  ariaLabel?: string
  /** One-shot camera command from the on-screen view controls */
  viewCommand?: ViewCommand | null
}

export function AgentCanvas({
  simulationRef,
  selectedAgentId, hoveredAgentId, showStats, showHexGrid, zoomToFitTrigger, pauseAutoFit,
  onAgentClick, onAgentKeySelect, onAgentOpen, onAgentHover, onAgentDrag, onContextMenu, onToolCallClick, selectedToolCallId, onDiscoveryClick, selectedDiscoveryId, showCostOverlay, showFinished, ariaLabel, viewCommand,
}: CanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mainCanvasRef = useRef<HTMLCanvasElement>(null)
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 })
  const timeRef = useRef(0)
  const simTimeRef = useRef(0)
  const bloomRef = useRef<BloomRenderer | null>(null)
  const depthParticlesRef = useRef<DepthParticle[]>([])
  const lastFrameTimeRef = useRef(0)
  const dprRef = useRef(1)
  /** Change tracking so an unchanged scene is not redrawn (frame-driver idling) */
  const lastSeenRef = useRef<Record<string, unknown>>({})
  /** Keep drawing (cheap tail) until this timestamp: covers eased hover/focus/label transitions */
  const settleUntilRef = useRef(0)

  // Effects system
  const effectsRef = useRef<VisualEffect[]>([])
  const prevAgentStatesRef = useRef<Map<string, string>>(new Map())
  const prevToolStatesRef = useRef<Map<string, string>>(new Map())

  // Rate-limited error logging for the draw loop (avoid flooding console)
  const lastDrawErrorRef = useRef(0)

  // Performance overlay state
  const perfRef = useRef({
    frames: 0,
    lastFpsUpdate: 0,
    fps: 0,
    frameTimeMs: 0,
    frameTimes: [] as number[],
    p95: 0,
  })

  // Caches for per-frame lookups — avoid rebuilding Set/Map every ~16ms
  const edgeLookupCacheRef = useRef<{
    particles: Particle[]
    edges: Edge[]
    activeEdgeIds: Set<string>
    edgeMap: Map<string, Edge>
  }>({ particles: [], edges: [], activeEdgeIds: new Set(), edgeMap: new Map() })

  // Edge *topology* signature (just the id set, joined), separate from the
  // edges array's object identity. animateEdges() (simulation/animate.ts)
  // returns a brand-new array + new edge objects via .map() every frame
  // that ANY edge is still fading in (opacity < 1) — common in an active
  // multi-agent session, since new parent-child/tool edges spawn in fading
  // continuously. The focus-set/degree-map caches below only care about
  // which edges exist (from/to pairs), never their opacity, so keying
  // invalidation on array reference was recomputing both from scratch
  // every single frame during any fade, not "only when edges actually
  // change" as the old comments claimed. The id-join itself still costs
  // O(edges), but it's far cheaper than rebuilding a Map/traversing the
  // graph, and it's skipped entirely via the reference fast-path below
  // once a fade settles and animateEdges starts returning the same array
  // again.
  const edgeTopologyKeyRef = useRef<{ edges: Edge[]; key: string }>({ edges: [], key: '' })
  const getEdgesTopologyKey = (edges: Edge[]): string => {
    const cache = edgeTopologyKeyRef.current
    if (cache.edges === edges) return cache.key
    const key = edges.map(e => e.id).join(',')
    edgeTopologyKeyRef.current = { edges, key }
    return key
  }

  // Click-to-focus set cache — invalidates on the active focus id (selection
  // takes priority over hover) or a real edge-topology change, not just a
  // new array identity.
  const focusSetCacheRef = useRef<{
    focusId: string | null
    edgesKey: string
    focusSet: Set<string> | null
  }>({ focusId: null, edgesKey: '', focusSet: null })

  // Degree-map cache (connected-edge count per agent, for Obsidian-style node
  // sizing) — invalidates only when the edge topology actually changes.
  const degreeMapCacheRef = useRef<{ edgesKey: string; degreeMap: Map<string, number> }>({
    edgesKey: '', degreeMap: new Map(),
  })

  // Eased focus/hover-dim and degree-based size-multiplier state, per
  // agent/edge/tool-call id. Previously these were applied as an instant
  // multiply straight to the target the frame focus/degree changed; now
  // each id approaches its target at DIM_EASE_RATE / NODE_SIZE_EASE_RATE
  // per second, read from the live on-screen value every frame (so a second
  // click/hover mid-transition retargets instead of snapping).
  const ghostViewRef = useRef(createGhostViewMemo())
  const dimEaseMapRef = useRef(new EasedValueMap())
  const sizeEaseMapRef = useRef(new EasedValueMap())
  const reducedMotionRef = useRef(prefersReducedMotion())

  // ─── Stable refs for animation loop & event handlers ────────────────────
  // Simulation data (agents, particles, etc.) is synced from simulationRef
  // at the top of each draw frame, so it's always fresh even without re-renders.
  const sim = simulationRef.current
  const makeDrawProps = (prev?: { isDragging: boolean }) => ({
    agents: sim.agents, toolCalls: sim.toolCalls,
    particles: sim.particles, edges: sim.edges, discoveries: sim.discoveries,
    selectedAgentId, hoveredAgentId, showStats, showHexGrid,
    showCostOverlay, selectedToolCallId, selectedDiscoveryId, showFinished: !!showFinished,
    liveAgents: sim.agents,
    simTime: sim.currentTime, pauseAutoFit, dimensions,
    onAgentDrag, onAgentClick, onAgentOpen, onAgentHover, onContextMenu,
    onToolCallClick, onDiscoveryClick,
    isDragging: prev?.isDragging ?? false,
  })
  const drawPropsRef = useRef(makeDrawProps())
  drawPropsRef.current = makeDrawProps(drawPropsRef.current)

  // ─── Camera ─────────────────────────────────────────────────────────────
  const {
    transformRef, userHasNavigatedRef, panVelocityRef,
    screenToCanvas, doZoomToFit, zoomBy, focusAgent, updateCamera,
  } = useCanvasCamera({
    mainCanvasRef, drawPropsRef, simTimeRef, dimensions,
    agentCount: sim.agents.size, zoomToFitTrigger, selectedAgentId,
  })

  // ─── Interaction ────────────────────────────────────────────────────────
  const {
    isDragging, handlers, updateDragLerp,
  } = useCanvasInteraction({
    drawPropsRef, transformRef, userHasNavigatedRef, panVelocityRef,
    simTimeRef, screenToCanvas, doZoomToFit, mainCanvasRef,
  })

  // View-control buttons (zoom in/out, focus next running agent)
  const lastFocusedRef = useRef<string | null>(null)
  useEffect(() => {
    if (!viewCommand) return
    if (viewCommand.kind === 'zoomIn') zoomBy(ZOOM_STEP)
    else if (viewCommand.kind === 'zoomOut') zoomBy(1 / ZOOM_STEP)
    else if (viewCommand.kind === 'focusAgent') {
      // A selection change re-engages auto-fit; pan on the next frame, after it ran
      const id = viewCommand.agentId
      if (id) requestAnimationFrame(() => { lastFocusedRef.current = id; focusAgent(id); wakeFrames() })
    } else {
      const id = nextRunningAgentId(drawPropsRef.current.liveAgents, lastFocusedRef.current)
      if (id) { lastFocusedRef.current = id; focusAgent(id) }
    }
    wakeFrames()
  }, [viewCommand, zoomBy, focusAgent])

  // ─── Keyboard access ────────────────────────────────────────────────────
  // Arrow keys walk the agents (map order) selecting + panning to each; Enter opens/focuses the
  // detail card; Shift+F10 / ContextMenu opens the agent menu at the node. Escape stays global.
  const [announcement, setAnnouncement] = useState('')
  const keyHelpId = useId()
  // The focused container keeps a static name; the live summary (tokens/cost change several times a
  // second) is a debounced description, so screen readers aren't flooded while arrow-keying agents.
  const summaryId = useId()
  const [summary, setSummary] = useState(ariaLabel ?? '')
  const summaryPendingSince = useRef<number | null>(null)
  useEffect(() => {
    // 3 s quiet debounce, but never staler than 10 s while figures keep streaming.
    const now = Date.now()
    if (summaryPendingSince.current === null) summaryPendingSince.current = now
    const wait = Math.max(0, Math.min(3000, summaryPendingSince.current + 10_000 - now))
    const t = setTimeout(() => { summaryPendingSince.current = null; setSummary(ariaLabel ?? '') }, wait)
    return () => clearTimeout(t)
  }, [ariaLabel])
  const lastMenuKeyRef = useRef(0)
  const announce = useCallback((id: string) => {
    const a = drawPropsRef.current.liveAgents.get(id)
    if (a) setAnnouncement(`Selected ${a.name}, ${describeState(a.state)}`)
  }, [])
  const openMenuForSelection = useCallback(() => {
    const p = drawPropsRef.current
    const canvas = mainCanvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const agent = p.selectedAgentId ? p.agents.get(p.selectedAgentId) : undefined
    const pos = agent
      ? worldToClient(agent, transformRef.current, rect)
      : { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
    lastMenuKeyRef.current = performance.now()
    const synthetic = { clientX: pos.x, clientY: pos.y, preventDefault() {}, stopPropagation() {} } as unknown as React.MouseEvent
    p.onContextMenu(synthetic, agent ? 'agent' : 'canvas', agent?.id)
  }, [transformRef])
  // A selection change re-engages auto-fit (camera effect), so pan on the next frame, after it ran
  const panAfterSelect = useCallback((id: string) => {
    requestAnimationFrame(() => { focusAgent(id); wakeFrames() })
  }, [focusAgent])
  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return
    const action = canvasKeyAction(e)
    if (!action) return
    const p = drawPropsRef.current
    e.preventDefault()
    if (action === 'menu') { openMenuForSelection(); return }
    if (action === 'open') {
      const id = p.selectedAgentId ?? stepAgentId(navigableAgentIds(p.liveAgents), null, 1)
      if (!id) return
      if (id !== p.selectedAgentId) { p.onAgentClick(id); panAfterSelect(id); announce(id) }
      // Card already open: move focus into it (it mounts with focus itself on a fresh selection)
      requestAnimationFrame(() => {
        const card = document.querySelector<HTMLElement>('.glass-card[role="dialog"]')
        const target = card?.querySelector<HTMLElement>('button, [href], input, [tabindex]:not([tabindex="-1"])') ?? card
        if (target && !target.contains(document.activeElement)) target.focus({ preventScroll: true })
      })
      wakeFrames()
      return
    }
    const id = stepAgentId(navigableAgentIds(p.liveAgents), p.selectedAgentId ?? lastFocusedRef.current, action === 'next' ? 1 : -1)
    if (!id) return
    lastFocusedRef.current = id
    if (onAgentKeySelect) onAgentKeySelect(id)
    else p.onAgentClick(id)
    panAfterSelect(id)
    announce(id)
    wakeFrames()
  }, [panAfterSelect, announce, openMenuForSelection, onAgentKeySelect])
  // The ContextMenu key also fires a `contextmenu` event on the focused container: route it to the
  // agent menu (once) instead of the browser's own menu. Pointer right-clicks land on the canvas.
  const handleContainerContextMenu = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return
    e.preventDefault()
    if (performance.now() - lastMenuKeyRef.current > 500) openMenuForSelection()
  }, [openMenuForSelection])

  // Keep drawPropsRef in sync with interaction state
  drawPropsRef.current.isDragging = isDragging

  // ─── Setup ──────────────────────────────────────────────────────────────

  useEffect(() => {
    bloomRef.current = new BloomRenderer(BLOOM_INTENSITY)
    depthParticlesRef.current = createDepthParticles(dimensions.width, dimensions.height)
    return () => { bloomRef.current = null }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- particles created once, resized by draw loop
  }, [])

  // Prop-driven visual changes (selection from other panels, toggles, fit) must wake an idle frame driver.
  useEffect(() => { wakeFrames() }, [
    selectedAgentId, hoveredAgentId, showStats, showHexGrid, zoomToFitTrigger, pauseAutoFit,
    selectedToolCallId, selectedDiscoveryId, showCostOverlay, showFinished,
  ])

  // Keep reducedMotionRef current if the OS setting changes mid-session —
  // the draw loop reads the ref directly so no re-render is needed.
  useEffect(() => {
    return subscribeReducedMotion(() => {
      reducedMotionRef.current = prefersReducedMotion()
    })
  }, [])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    dprRef.current = cappedDpr()
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = entry.contentRect.width
        const h = entry.contentRect.height
        dprRef.current = cappedDpr()
        setDimensions({ width: w, height: h })
        setViewAspect(w, h)
        bloomRef.current?.resize(w * dprRef.current, h * dprRef.current)
      }
      wakeFrames()
    })
    observer.observe(container)

    // Re-read dpr when the display scale changes (zoom, moving between monitors)
    let mq: MediaQueryList | null = null
    const onDprChange = () => {
      dprRef.current = cappedDpr()
      const r = container.getBoundingClientRect()
      bloomRef.current?.resize(r.width * dprRef.current, r.height * dprRef.current)
      bindDprQuery()
      settleUntilRef.current = performance.now() + 700
      wakeFrames()
    }
    const bindDprQuery = () => {
      mq?.removeEventListener('change', onDprChange)
      mq = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`)
      mq.addEventListener('change', onDprChange)
    }
    bindDprQuery()

    // Input wakes the idle frame driver and keeps it drawing through inertia/easing.
    const onInput = () => { settleUntilRef.current = performance.now() + 1200; wakeFrames() }
    const inputEvents = ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'touchstart', 'touchmove', 'keydown'] as const
    for (const ev of inputEvents) container.addEventListener(ev, onInput, { passive: true })
    const onVisible = () => { if (!document.hidden) { settleUntilRef.current = performance.now() + 700; wakeFrames() } }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      observer.disconnect()
      mq?.removeEventListener('change', onDprChange)
      for (const ev of inputEvents) container.removeEventListener(ev, onInput)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  // ─── Detect state changes → spawn effects ──────────────────────────────

  const detectStateChanges = useCallback(() => {
    // Live agents only: ghosts appearing/disappearing must not trigger spawn/complete effects
    const { liveAgents: agents, toolCalls } = drawPropsRef.current
    const { effects, newAgentStates, newToolStates } = detectStateChangesPure(
      agents, toolCalls,
      prevAgentStatesRef.current, prevToolStatesRef.current,
    )
    effectsRef.current.push(...effects)
    prevAgentStatesRef.current = newAgentStates
    prevToolStatesRef.current = newToolStates
  }, [])

  // ─── Main draw loop ────────────────────────────────────────────────────

  // Stable ref so the rAF loop always calls the latest draw without
  // re-subscribing when the callback identity changes.
  const drawRef = useRef<(timestamp: number, resumed?: boolean) => FrameMode>(() => 'idle')

  const draw = useCallback((timestamp: number, resumed = false): FrameMode => {
    const canvas = mainCanvasRef.current
    if (!canvas) return 'idle'
    const ctx = canvas.getContext('2d')
    if (!ctx) return 'idle'
    const drawT0 = PERF_STATS_ENABLED ? performance.now() : 0

    try {
      // Sync simulation data from ref — always fresh, independent of React renders
      {
        const s = simulationRef.current
        const p = drawPropsRef.current
        p.liveAgents = s.agents
        p.toolCalls = s.toolCalls
        p.particles = s.particles
        if (p.showFinished && s.hiddenAgents.size > 0) {
          const view = ghostViewRef.current(s.agents, s.edges, s.hiddenAgents)
          p.agents = view.agents
          p.edges = view.edges
        } else {
          p.agents = s.agents
          p.edges = s.edges
        }
        p.discoveries = s.discoveries
        p.simTime = s.currentTime
      }

      const {
        agents, toolCalls, particles, edges, discoveries,
        selectedAgentId, hoveredAgentId, showStats, showHexGrid,
        showCostOverlay, selectedToolCallId, selectedDiscoveryId,
        simTime, pauseAutoFit, dimensions, onAgentDrag,
        isDragging,
      } = drawPropsRef.current
      const transform = transformRef.current

      if (resumed) lastFrameTimeRef.current = 0
      const deltaTime = lastFrameTimeRef.current
        ? Math.min((timestamp - lastFrameTimeRef.current) / 1000, ANIM_SPEED.maxDeltaTime)
        : ANIM_SPEED.defaultDeltaTime
      lastFrameTimeRef.current = timestamp
      if (simTime != null) simTimeRef.current = simTime

      const dpr = dprRef.current
      const w = dimensions.width
      const h = dimensions.height

      // Camera physics (inertia + auto-fit)
      updateCamera(isDragging, pauseAutoFit, deltaTime)

      // Floaty agent drag
      updateDragLerp(agents, onAgentDrag)

      // Skip the whole draw when nothing visible changed
      const tf = transformRef.current
      const seen = lastSeenRef.current
      const sizeChanged = canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)
      const changed = sizeChanged || resumed
        || seen.agents !== agents || seen.toolCalls !== toolCalls || seen.particles !== particles
        || seen.edges !== edges || seen.discoveries !== discoveries || seen.tf !== tf
        || seen.sel !== selectedAgentId || seen.hover !== hoveredAgentId
        || seen.selTool !== selectedToolCallId || seen.selDisc !== selectedDiscoveryId
        || seen.stats !== showStats || seen.hex !== showHexGrid || seen.cost !== showCostOverlay
      if (changed) {
        seen.agents = agents; seen.toolCalls = toolCalls; seen.particles = particles
        seen.edges = edges; seen.discoveries = discoveries; seen.tf = tf
        seen.sel = selectedAgentId; seen.hover = hoveredAgentId
        seen.selTool = selectedToolCallId; seen.selDisc = selectedDiscoveryId
        seen.stats = showStats; seen.hex = showHexGrid; seen.cost = showCostOverlay
        settleUntilRef.current = timestamp + 700
      }
      // Subtle ambient animation (pulsing active agents, bubble/tool timers). Freeze is layout-only
      // (force ticks stop in the simulation), so this keeps running while frozen.
      let ambient = toolCalls.size > 0 || discoveries.length > 0
      if (!ambient) {
        for (const a of agents.values()) {
          if (a.state === 'thinking' || a.state === 'tool_calling' || a.state === 'waiting_permission' || a.messageBubbles.length > 0) { ambient = true; break }
        }
      }
      const busyFull = (!reducedMotionRef.current && (particles.length > 0 || effectsRef.current.length > 0)) || timestamp < settleUntilRef.current
      if (!changed && !ambient && !busyFull) return 'idle'
      timeRef.current += deltaTime

      if (sizeChanged) {
        canvas.width = Math.round(w * dpr)
        canvas.height = Math.round(h * dpr)
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      // Detect state changes → visual effects
      detectStateChanges()

      // Update effects (mutate in place to avoid GC pressure)
      {
        const effects = effectsRef.current
        let writeIdx = 0
        for (let i = 0; i < effects.length; i++) {
          effects[i].age += deltaTime
          if (effects[i].age < effects[i].duration) {
            if (writeIdx !== i) effects[writeIdx] = effects[i]
            writeIdx++
          }
        }
        effects.length = writeIdx
      }

      ctx.clearRect(0, 0, w, h)
      // Reduced motion: the background starfield holds still
      if (!reducedMotionRef.current) updateDepthParticles(depthParticlesRef.current, deltaTime, w, h)

      let activeAgentPos: { x: number; y: number; color: string } | undefined
      for (const [, agent] of agents) {
        if (agent.state === 'thinking' || agent.state === 'tool_calling' || agent.state === 'waiting_permission') {
          activeAgentPos = { x: agent.x, y: agent.y, color: getStateColor(agent.state) }
          break
        }
      }

      drawBackground(ctx, w, h, depthParticlesRef.current, transform, showHexGrid, timeRef.current, activeAgentPos)

      ctx.save()
      ctx.translate(transform.x, transform.y)
      ctx.scale(transform.scale, transform.scale)

      // Pre-compute shared lookup structures — cached across frames when inputs are unchanged
      const elCache = edgeLookupCacheRef.current
      let activeEdgeIds: Set<string>
      let edgeMap: Map<string, Edge>
      if (elCache.particles === particles && elCache.edges === edges) {
        activeEdgeIds = elCache.activeEdgeIds
        edgeMap = elCache.edgeMap
      } else {
        activeEdgeIds = getActiveEdgeIds(particles)
        edgeMap = buildEdgeMap(edges)
        edgeLookupCacheRef.current = { particles, edges, activeEdgeIds, edgeMap }
      }

      // Click-to-focus set — recomputed only when the active focus id or the
      // edge *topology* changes, not on every fade-driven array identity
      // change (see edgeTopologyKeyRef above). Selection wins over hover;
      // hovering gets the same local-graph set but a lighter dim
      // (HOVER_DIM_ALPHA) so it reads as a preview rather than the firmer
      // click state. A selected tool-call node focuses its local graph too
      // (computeFocusSet works off any id in the edge graph, agent or
      // tool-call) — selecting a tool call used to leave the whole canvas
      // undimmed, the only selection type that didn't trigger focus.
      const focusId = selectedAgentId ?? selectedToolCallId ?? hoveredAgentId
      const edgesKey = getEdgesTopologyKey(edges)
      const fsCache = focusSetCacheRef.current
      let focusSet: Set<string> | null
      if (fsCache.focusId === focusId && fsCache.edgesKey === edgesKey) {
        focusSet = fsCache.focusSet
      } else {
        focusSet = computeFocusSet(focusId, edges)
        focusSetCacheRef.current = { focusId, edgesKey, focusSet }
      }
      const dimAlpha = selectedAgentId ? FOCUS_DIM_ALPHA : HOVER_DIM_ALPHA

      // Degree map (connected-edge count per agent) for node sizing —
      // recomputed only when the edge topology actually changes.
      const dmCache = degreeMapCacheRef.current
      const degreeMap = dmCache.edgesKey === edgesKey ? dmCache.degreeMap : (() => {
        const computed = computeDegreeMap(edges)
        degreeMapCacheRef.current = { edgesKey, degreeMap: computed }
        return computed
      })()

      // Shared per-id easing for focus/hover dim + degree-based size — see
      // eased-value-map.ts. Rate collapses under prefers-reduced-motion to a
      // brief, gentle cross-fade (never a hard snap, never a bouncy spring).
      const reducedMotionMult = reducedMotionRef.current ? REDUCED_MOTION_EASE_MULTIPLIER : 1
      const dimEaseRate = DIM_EASE_RATE * reducedMotionMult
      const sizeEaseRate = NODE_SIZE_EASE_RATE * reducedMotionMult
      const dimEase = { dimMap: dimEaseMapRef.current, rate: dimEaseRate, deltaTime }
      const agentEase = { dimMap: dimEaseMapRef.current, sizeMap: sizeEaseMapRef.current, rate: dimEaseRate, sizeRate: sizeEaseRate, deltaTime }

      // Screen-space label/bubble/tool-card layout (priority declutter) for this frame
      beginOverlayFrame({
        ctx, agents, toolCalls, transform, viewport: { width: w, height: h }, dpr, deltaTime, bottomInset: getBottomInset(),
        topInset: getTopInset(), rightInset: getRightInset(), keepOut: getKeepOuts(),
        simTime: simTimeRef.current, selectedAgentId, hoveredAgentId, selectedToolCallId,
        focusSet, degreeMap, sizeMap: sizeEaseMapRef.current,
      })

      drawDiscoveryConnections(ctx, discoveries, agents)
      drawEdges(ctx, edges, agents, toolCalls, activeEdgeIds, timeRef.current, focusSet, selectedAgentId ?? hoveredAgentId, dimAlpha, dimEase)
      drawToolCalls(ctx, toolCalls, timeRef.current, selectedToolCallId, focusSet, dimAlpha, dimEase)
      drawDiscoveries(ctx, discoveries, agents, selectedDiscoveryId, transform.scale)
      // Bubbles first: node name plates are drawn over them, never the other way round
      drawMessageBubblesWorld(ctx, agents, simTimeRef.current)
      drawAgents(ctx, agents, selectedAgentId, hoveredAgentId, showStats, timeRef.current, focusSet, degreeMap, transform.scale, dimAlpha, agentEase)

      // Drop ids that weren't drawn this frame (agent/edge/tool removed) so
      // the eased-value maps don't grow unbounded over a long session.
      dimEaseMapRef.current.sweep()
      sizeEaseMapRef.current.sweep()
      if (showCostOverlay) drawCostLabels(ctx, agents, toolCalls)
      // Reduced motion: no travelling edge particles and no burst/ripple effects (edges still show activity)
      if (!reducedMotionRef.current) {
        drawParticles(ctx, particles, edgeMap, agents, toolCalls, timeRef.current)
        drawEffects(ctx, effectsRef.current)
      }

      if (selectedAgentId) {
        const agent = agents.get(selectedAgentId)
        if (agent) drawTetherLine(ctx, agent, transform, h)
      }

      ctx.restore()

      if (showCostOverlay) drawCostSummaryPanel(ctx, simulationRef.current.usageLedger, agents)
      else clearCostCardInset()
      if (bloomRef.current) bloomRef.current.apply(canvas, ctx)
      if (PERF_STATS_ENABLED) frameDriver.recordTaskMs('draw', performance.now() - drawT0)

      // ─── Performance overlay (enabled via ?perf or ?stress) ──────────
      if (PERF_OVERLAY_ENABLED) {
        const perf = perfRef.current
        const frameEnd = performance.now()
        const frameMs = frameEnd - (timestamp || frameEnd)
        perf.frameTimes.push(frameMs)
        if (perf.frameTimes.length > PERF_OVERLAY.maxFrameSamples) perf.frameTimes.shift()
        perf.frames++
        perf.frameTimeMs = frameMs
        if (frameEnd - perf.lastFpsUpdate >= PERF_OVERLAY.updateIntervalMs) {
          perf.fps = perf.frames
          perf.frames = 0
          perf.lastFpsUpdate = frameEnd
          const sorted = [...perf.frameTimes].sort((a, b) => a - b)
          perf.p95 = sorted[Math.floor(sorted.length * 0.95)] || 0
        }
        const po = PERF_OVERLAY
        const textX = po.x + po.padding
        let textY = po.y + po.lineHeight + 2
        ctx.save()
        ctx.fillStyle = po.bgColor
        ctx.fillRect(po.x, po.y, po.width, po.height)
        ctx.font = po.font
        ctx.fillStyle = perf.fps < po.fpsWarning ? po.fpsWarningColor : perf.fps < po.fpsCaution ? po.fpsCautionColor : po.fpsGoodColor
        ctx.fillText(`FPS: ${perf.fps}`, textX, textY); textY += po.lineHeight
        ctx.fillStyle = po.textColor
        ctx.fillText(`Frame: ${frameMs.toFixed(1)}ms  P95: ${perf.p95.toFixed(1)}ms`, textX, textY); textY += po.lineHeight
        ctx.fillText(`Agents: ${agents.size}`, textX, textY); textY += po.lineHeight
        ctx.fillText(`Tool calls: ${toolCalls.size}`, textX, textY); textY += po.lineHeight
        ctx.fillText(`Particles: ${particles.length}`, textX, textY); textY += po.lineHeight
        ctx.fillText(`Edges: ${edges.length}`, textX, textY); textY += po.lineHeight
        ctx.fillText(`Discoveries: ${discoveries.length}`, textX, textY)
        ctx.restore()
      }

      return busyFull || changed ? 'full' : 'slow'
    } catch (err) {
      // Log at most once every 5s to avoid flooding the console
      const now = Date.now()
      if (now - lastDrawErrorRef.current > 5000) {
        lastDrawErrorRef.current = now
        console.warn('[AgentCanvas] draw error:', err)
      }
      return 'slow'
    }
  }, [detectStateChanges, updateCamera, updateDragLerp, transformRef, simulationRef])

  drawRef.current = draw

  useEffect(() => {
    // Shared driver owns rAF, the 120fps cap, hidden-tab stop and idling.
    return frameDriver.register({
      name: 'draw', order: 1,
      tick: (ts, resumed) => drawRef.current(ts, resumed),
    })
  }, [])

  return (
    <div
      ref={containerRef}
      className="af-canvas-focus relative w-full h-full overflow-hidden"
      style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
      tabIndex={0}
      // No role="application": it would hide the canvas summary from browse mode. A labelled group;
      // the debounced summary and the key help are its description.
      role="group"
      aria-roledescription="agent graph"
      aria-label="Agent graph"
      aria-describedby={`${summaryId} ${keyHelpId}`}
      onKeyDown={handleKeyDown}
      onContextMenu={handleContainerContextMenu}
    >
      <canvas
        ref={mainCanvasRef}
        aria-hidden="true"
        style={{ width: dimensions.width, height: dimensions.height, touchAction: 'none' }}
        {...handlers}
        className="w-full h-full"
      />
      <div id={summaryId} className="sr-only">{summary}</div>
      <div id={keyHelpId} className="sr-only">Arrow keys select agents, Enter opens details, Shift+F10 opens the agent menu.</div>
      <div className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</div>
    </div>
  )
}
