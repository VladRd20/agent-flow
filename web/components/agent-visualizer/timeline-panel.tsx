'use client'

import { memo, useRef, useEffect, useMemo, useCallback } from 'react'
import { TimelineEntry, Z } from '@/lib/agent-types'
import { COLORS } from '@/lib/colors'
import { STATE_LABEL } from '@/lib/state-labels'
import { formatTimelineModels } from '@/lib/timeline-models'
import { pickMarkerInterval, formatMarker } from '@/lib/timeline-markers'
import { PanelHeader, SlidingPanel } from './shared-ui'
import { useIsMobile } from '@/hooks/use-is-mobile'
import { cappedDpr } from '@/lib/frame-driver'
import { useSimClock, type SimClock } from '@/lib/sim-clock'

interface TimelinePanelProps {
  visible: boolean
  timelineEntries: Map<string, TimelineEntry>
  /** Idle-aware sim clock; only subscribed to while the panel is visible */
  clock: SimClock
  onClose: () => void
}

// ─── Layout constants ────────────────────────────────────────────────────────

interface TimelineMetrics {
  row: number
  header: number
  label: number
  font: string
  modelFont: string
  /** Minimum screen px between time-axis labels. */
  markerGap: number
}

const DESKTOP_METRICS: TimelineMetrics = { row: 22, header: 20, label: 90, font: '9px monospace', modelFont: '8px monospace', markerGap: 40 }
// Phones: larger type (canvas text is exempt from the CSS font floor), taller rows to fit it
const MOBILE_METRICS: TimelineMetrics = { row: 28, header: 22, label: 96, font: '11px monospace', modelFont: '9.5px monospace', markerGap: 48 }


// ─── Legend (static DOM — no perf cost) ─────────────────────────────────────

const LEGEND_ITEMS = [
  { color: COLORS.idle, label: STATE_LABEL.idle },
  { color: COLORS.thinking, label: STATE_LABEL.thinking },
  { color: COLORS.tool, label: STATE_LABEL.tool_calling },
  { color: COLORS.waiting_permission, label: STATE_LABEL.waiting_permission },
  { color: COLORS.error, label: STATE_LABEL.error },
  { color: COLORS.complete, label: STATE_LABEL.complete },
]

// ─── Canvas-based timeline rendering ────────────────────────────────────────

/** Truncate text with '..' so it fits in maxWidth at the current font. */
function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let end = text.length
  while (end > 1 && ctx.measureText(text.slice(0, end) + '..').width > maxWidth) end--
  return text.slice(0, end) + '..'
}

/** Hover text for a row: the full agent name and every model it used. */
function rowTooltip(entry: TimelineEntry): string {
  const models = formatTimelineModels(entry.models)
  return models ? `${entry.agentName}\n${models}` : entry.agentName
}

function drawTimeline(
  ctx: CanvasRenderingContext2D,
  entries: TimelineEntry[],
  currentTime: number,
  width: number,
  height: number,
  dpr: number,
  m: TimelineMetrics,
) {
  const ROW_HEIGHT = m.row, HEADER_HEIGHT = m.header, LABEL_WIDTH = m.label
  const FONT = m.font, MODEL_FONT = m.modelFont
  ctx.clearRect(0, 0, width * dpr, height * dpr)
  ctx.save()
  ctx.scale(dpr, dpr)

  if (entries.length === 0) {
    ctx.font = FONT
    ctx.fillStyle = COLORS.textMuted
    ctx.textAlign = 'center'
    ctx.fillText('No timeline data', width / 2, height / 2)
    ctx.restore()
    return
  }

  // Compute time range
  let minTime = entries[0].startTime
  let maxTime = currentTime
  for (const e of entries) {
    if (e.startTime < minTime) minTime = e.startTime
    const end = e.endTime ?? currentTime
    if (end > maxTime) maxTime = end
  }
  const timeSpan = Math.max(maxTime - minTime, 1)
  const barWidth = width - LABEL_WIDTH

  // Time markers
  const markerInterval = pickMarkerInterval(timeSpan, barWidth, m.markerGap)
  const markers: number[] = []
  for (let t = Math.ceil(minTime / markerInterval) * markerInterval; t <= maxTime; t += markerInterval) {
    markers.push(t)
  }

  ctx.font = FONT

  // ── Header row: time labels ──
  ctx.textAlign = 'center'
  ctx.fillStyle = COLORS.textMuted
  for (const t of markers) {
    const x = LABEL_WIDTH + ((t - minTime) / timeSpan) * barWidth
    ctx.fillText(formatMarker(t), x, HEADER_HEIGHT - 5)
  }

  // ── Agent rows ──
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]
    const y = HEADER_HEIGHT + i * ROW_HEIGHT

    // Agent label, with its models underneath when known
    ctx.textAlign = 'right'
    ctx.fillStyle = COLORS.textDim
    const name = fitText(ctx, entry.agentName, LABEL_WIDTH - 8)
    const models = formatTimelineModels(entry.models)
    if (models) {
      ctx.textBaseline = 'alphabetic'
      ctx.fillText(name, LABEL_WIDTH - 6, y + ROW_HEIGHT / 2 - 1)
      ctx.font = MODEL_FONT
      ctx.fillStyle = COLORS.textMuted
      ctx.textBaseline = 'top'
      ctx.fillText(fitText(ctx, models, LABEL_WIDTH - 8), LABEL_WIDTH - 6, y + ROW_HEIGHT / 2 + 1)
      ctx.textBaseline = 'alphabetic'
      ctx.font = FONT
    } else {
      ctx.textBaseline = 'middle'
      ctx.fillText(name, LABEL_WIDTH - 6, y + ROW_HEIGHT / 2)
      ctx.textBaseline = 'alphabetic'
    }

    // Background track
    const trackY = y + 4
    const trackH = ROW_HEIGHT - 8
    ctx.fillStyle = COLORS.holoBg03
    ctx.fillRect(LABEL_WIDTH, trackY, barWidth, trackH)

    // Vertical marker lines
    ctx.fillStyle = COLORS.panelSeparator
    for (const t of markers) {
      const x = LABEL_WIDTH + ((t - minTime) / timeSpan) * barWidth
      ctx.fillRect(x, trackY, 1, trackH)
    }

    // Blocks
    for (const block of entry.blocks) {
      const blockStart = ((block.startTime - minTime) / timeSpan) * barWidth
      const blockEndTime = block.endTime ?? currentTime
      const blockEnd = ((blockEndTime - minTime) / timeSpan) * barWidth
      const blockW = Math.max(blockEnd - blockStart, 1)
      const x = LABEL_WIDTH + blockStart

      // Block fill
      ctx.globalAlpha = 0.3
      ctx.fillStyle = block.color
      ctx.fillRect(x, trackY + 1, blockW, trackH - 2)

      // Block border
      ctx.globalAlpha = 0.2
      ctx.strokeStyle = block.color
      ctx.lineWidth = 1
      ctx.strokeRect(x, trackY + 1, blockW, trackH - 2)

      ctx.globalAlpha = 1

      // Label inside block if wide enough
      if (blockW > 40) {
        ctx.save()
        ctx.beginPath()
        ctx.rect(x, trackY, blockW, trackH)
        ctx.clip()
        ctx.fillStyle = block.color
        ctx.globalAlpha = 0.8
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(block.label, x + 4, trackY + trackH / 2)
        ctx.restore()
      }
    }

    // Playhead
    const playheadX = LABEL_WIDTH + ((currentTime - minTime) / timeSpan) * barWidth
    ctx.fillStyle = COLORS.holoHot
    ctx.globalAlpha = 0.5
    ctx.fillRect(playheadX, trackY, 1, trackH)
    ctx.globalAlpha = 1
  }

  ctx.restore()
}

// ─── Component ──────────────────────────────────────────────────────────────

function TimelinePanelImpl({ visible, timelineEntries, clock, onClose }: TimelinePanelProps) {
  const { currentTime } = useSimClock(clock, visible)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isMobile = useIsMobile()
  const metrics = isMobile ? MOBILE_METRICS : DESKTOP_METRICS
  const { row: ROW_HEIGHT, header: HEADER_HEIGHT, label: LABEL_WIDTH } = metrics

  const sortedEntries = useMemo(() => {
    if (!visible) return []
    return Array.from(timelineEntries.values()).sort((a, b) => a.startTime - b.startTime)
  }, [visible, timelineEntries])

  const canvasHeight = HEADER_HEIGHT + sortedEntries.length * ROW_HEIGHT

  // Labels are truncated to fit; show the full name and models on hover
  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const row = Math.floor((e.nativeEvent.offsetY - HEADER_HEIGHT) / ROW_HEIGHT)
    const entry = row >= 0 ? sortedEntries[row] : undefined
    const title = entry ? rowTooltip(entry) : ''
    if (e.currentTarget.title !== title) e.currentTarget.title = title
  }, [sortedEntries, ROW_HEIGHT, HEADER_HEIGHT])

  useEffect(() => {
    if (!visible) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // Use the scroll container's clientWidth (excludes scrollbar) for a snug fit
    const scrollContainer = canvas.parentElement
    const width = scrollContainer?.clientWidth ?? canvas.clientWidth
    const dpr = cappedDpr()
    // Assigning width/height reallocates and clears the bitmap: only do it when the size changed
    const pxW = Math.round(width * dpr)
    const pxH = Math.round(canvasHeight * dpr)
    if (canvas.width !== pxW) canvas.width = pxW
    if (canvas.height !== pxH) canvas.height = pxH
    const cssW = `${width}px`
    const cssH = `${canvasHeight}px`
    if (canvas.style.width !== cssW) canvas.style.width = cssW
    if (canvas.style.height !== cssH) canvas.style.height = cssH

    drawTimeline(ctx, sortedEntries, currentTime, width, canvasHeight, dpr, metrics)
    // redraw on every prop change (component only re-renders on data/time updates)
  }, [visible, sortedEntries, currentTime, canvasHeight, metrics])

  if (!visible) return null

  return (
    <SlidingPanel
      visible={visible}
      // Symmetric 48px extra gutter keeps the panel clear of the bottom-left view-controls column (36px wide) on narrow desktops
      position={{ bottom: 'var(--af-above-bar)', left: 'calc(var(--af-edge-left) + 48px)', right: 'calc(var(--af-edge-right) + 48px)' }}
      axis="Y"
      zIndex={Z.sidePanel}
      mobileZIndex={Z.sheet}
      label="Execution timeline"
      onDismiss={onClose}
      className="mx-auto"
      style={{ maxWidth: 700 }}
      // Mobile: full-width bottom sheet with more vertical room
      mobilePosition={{ bottom: 0, left: 0, right: 0 }}
      mobileWidth="100%"
      mobileStyle={{ maxWidth: '100%' }}
    >
      <div className={`glass-card relative ${isMobile ? 'af-sheet' : ''}`} style={isMobile ? { borderRadius: '12px 12px 0 0' } : { background: 'rgba(8, 12, 24, 0.96)' }}>
        <PanelHeader onClose={onClose}>
          <span className="text-[length:var(--af-fs-title)] font-mono tracking-wider" style={{ color: COLORS.textPrimary }}>
            EXECUTION TIMELINE
          </span>
        </PanelHeader>

        <div className={`overflow-auto ${isMobile ? 'af-mh-timeline' : ''}`} style={{ maxHeight: isMobile ? undefined : 300 }}>
          <canvas ref={canvasRef} style={{ display: 'block' }} onMouseMove={handleMouseMove} />
        </div>

        {/* Legend (static DOM) */}
        <div className="flex items-center gap-3 px-3 py-1.5" style={{ borderTop: `1px solid ${COLORS.holoBorder06}` }}>
          {/* Desktop aligns the legend with the bar column; phones need the full width */}
          {!isMobile && <div style={{ width: LABEL_WIDTH, flexShrink: 0 }} />}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {LEGEND_ITEMS.map(item => (
              <div key={item.label} className="flex items-center gap-1 whitespace-nowrap">
                <div className="w-2 h-2 rounded-sm" style={{ background: item.color + '70' }} />
                <span className="text-[length:var(--af-fs-meta)] font-mono" style={{ color: COLORS.textMuted }}>{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </SlidingPanel>
  )
}

export const TimelinePanel = memo(TimelinePanelImpl)
