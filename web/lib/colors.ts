/**
 * Holographic color palette and role color definitions.
 *
 * Extracted from agent-types.ts to keep that file focused on type definitions.
 * All colors are re-exported from agent-types.ts for backward compatibility.
 */

import type { AgentState, ContextBreakdown } from './agent-types'
import { MODEL_FAMILY_NAME } from './canvas-constants'

// Holographic Color Palette
export const COLORS = {
  // Background
  void: '#050510',
  hexGrid: '#0d0d1f',

  // Primary Hologram
  holoBase: '#66ccff',
  holoBright: '#aaeeff',
  holoHot: '#ffffff',

  // Agent States
  idle: '#6a86a6', // cooler grey-blue, distinct from thinking (design p1 A1; every state pair deltaE >= 15)
  thinking: '#66ccff',
  tool_calling: '#ffbb44',
  complete: '#66ffaa',
  error: '#ff5566',
  paused: '#b0aac0',
  waiting_permission: '#ff7a3d', // unique orange, distinct from tool amber #ffbb44

  // Edge/Particle Colors
  dispatch: '#cc88ff',
  return: '#66ffaa',
  tool: '#ffbb44',
  message: '#66ccff',

  // Context breakdown colors
  contextSystem: '#5e5f85',     // gray-blue — fixed overhead
  contextUser: '#66ccff',       // blue — user input
  contextToolResults: '#ffbb44', // amber — expensive!
  contextReasoning: '#cc88ff',  // purple — agent thinking
  contextSubagent: '#66ffaa',   // green — child agent results

  // UI Chrome
  nodeInterior: 'rgba(10, 15, 40, 0.5)',
  textPrimary: '#aaeeff',
  textDim: '#7fd6ffd9',
  textMuted: '#66ccffb8',

  // Glass card
  glassBg: 'rgba(10, 15, 30, 0.7)',
  glassBorder: 'rgba(100, 200, 255, 0.15)',
  glassHighlight: 'rgba(100, 200, 255, 0.08)',

  // Holo background/border opacities (avoids scattered rgba literals)
  holoBg03: 'rgba(100, 200, 255, 0.03)',
  holoBg05: 'rgba(100, 200, 255, 0.05)',
  holoBg10: 'rgba(100, 200, 255, 0.1)',
  holoBorder06: 'rgba(100, 200, 255, 0.06)',
  holoBorder08: 'rgba(100, 200, 255, 0.08)',
  holoBorder10: 'rgba(100, 200, 255, 0.1)',
  holoBorder12: 'rgba(100, 200, 255, 0.12)',

  // Panel chrome
  panelBg: 'rgba(8, 12, 24, 0.85)',
  panelSeparator: 'rgba(100, 200, 255, 0.04)',

  // Toggle button states
  toggleActive: 'rgba(100, 200, 255, 0.15)',
  toggleInactive: 'rgba(100, 200, 255, 0.05)',
  toggleBorder: 'rgba(100, 200, 255, 0.1)',

  // Live indicator
  liveDot: '#ff4444',
  liveText: '#ff6666',
  // ui-pass: chrome
  liveBadgeDot: '#66ffaa',
  liveBadgeText: '#4fd99a',
  liveResumeBg: 'rgba(255, 68, 68, 0.15)',
  liveResumeBorder: 'rgba(255, 68, 68, 0.35)',

  // File-attention heat: hottest files are bright warm-white, never error red
  heatHot: '#fff0b3',

  // Discovery type colors
  discoveryFile: '#66ccff',
  discoveryPattern: '#cc88ff',
  discoveryFinding: '#66ffaa',
  discoveryCode: '#ffbb44',

  // Session tab states
  tabSelectedBg: 'rgba(100, 200, 255, 0.15)',
  tabInactiveBg: 'rgba(100, 200, 255, 0.03)',
  tabSelectedBorder: 'rgba(100, 200, 255, 0.3)',
  tabInactiveBorder: 'rgba(100, 200, 255, 0.08)',
  tabClose: '#ff6688',

  // Role colors (message bubbles)
  roleAssistantBg: 'rgba(80, 160, 220, 0.12)',
  roleAssistantBgSelected: 'rgba(80, 160, 220, 0.2)',
  roleAssistantText: '#a0d4f0',
  roleThinkingBg: 'rgba(140, 100, 200, 0.12)',
  roleThinkingBgSelected: 'rgba(140, 100, 200, 0.2)',
  roleThinkingText: '#c0a0e0',
  roleUserBg: 'rgba(200, 160, 80, 0.12)',
  roleUserBgSelected: 'rgba(200, 160, 80, 0.2)',
  roleUserText: '#e0c888',

  // Result/success
  resultBg: 'rgba(102, 255, 170, 0.05)',
  resultBorder: 'rgba(102, 255, 170, 0.1)',

  // Unread indicator
  unreadDot: '#ff6666',

  // Play button
  playBtnBg: 'rgba(102, 204, 255, 0.12)',
  playBtnActiveBg: 'rgba(102, 204, 255, 0.2)',
  playBtnBorder: 'rgba(102, 204, 255, 0.4)',
  playBtnGlow: '0 0 12px rgba(102, 204, 255, 0.15)',

  // Scrubber
  scrubberFill: 'linear-gradient(90deg, rgba(102,204,255,0.3), rgba(102,204,255,0.6))',
  scrubberHeadGlow: '0 0 10px rgba(102, 204, 255, 0.6), 0 0 20px rgba(102, 204, 255, 0.2)',
  reviewBtnBorder: 'rgba(102, 204, 255, 0.25)',

  // Cost overlay
  costActiveBg: 'rgba(102, 255, 170, 0.15)',

  // Canvas drawing — bubble base colors (partial rgba, alpha appended at draw time)
  bubbleThinkingBase: 'rgba(140, 100, 200,',
  bubbleUserBase: 'rgba(200, 160, 80,',
  bubbleAssistantBase: 'rgba(80, 160, 220,',

  // Canvas drawing — tool card backgrounds (partial rgba, alpha appended at draw time)
  toolCardErrorBase: 'rgba(40, 10, 15,',
  toolCardSelectedBase: 'rgba(100, 200, 255,',
  toolCardBase: 'rgba(10, 15, 30,',

  // Canvas drawing — agent/tool card backgrounds
  cardBgDark: 'rgba(5, 5, 16, 0.8)',
  /** Opaque-ish plate behind canvas labels / bubbles / tool cards (legibility over edges) */
  labelPlate: 'rgba(8, 12, 26, 0.9)',
  labelPlateBorder: 'rgba(100, 200, 255, 0.22)',
  cardBg: 'rgba(10, 15, 30, 0.6)',
  cardBgSelected: 'rgba(10, 15, 30, 0.8)',
  cardBgError: 'rgba(40, 10, 15, 0.8)',
  cardBgSelectedHolo: 'rgba(100, 200, 255, 0.15)',
  cardBgFaintOverlay: 'rgba(0, 0, 0, 0.01)',

  // Active tool indicator (detail card)
  toolIndicatorBg: 'rgba(255, 187, 68, 0.1)',
  toolIndicatorBorder: 'rgba(255, 187, 68, 0.2)',
  toolIndicatorText: '#ffbb44',

  // Canvas drawing — cost labels
  costText: '#66ffaa',
  costTextDim: '#3b9068',
  costPillBg: 'rgba(10, 20, 40, 0.75)',
  costPillStroke: 'rgba(102, 255, 170, 0.3)',

  // Canvas drawing — cost panel bar fills
  barFillMain: 'rgba(102, 204, 255, 0.15)',
  barFillSub: 'rgba(204, 136, 255, 0.15)',

  // ─── Transcript / message feed colors ───────────────────────────────────────
  // Text tones are solid hex tuned for >= 4.5:1 on the panel bg rgb(8,12,24) (decorative glyphs >= 3:1).
  // Don't dim text with alpha suffixes; the composited contrast drops below WCAG AA.

  // User messages
  userMsgBg: 'rgba(255, 187, 68, 0.06)',
  userMsgBorder: 'rgba(255, 187, 68, 0.12)',
  userLabel: '#ac8035',
  userText: '#ffcc66',

  // Assistant messages
  assistantLabel: '#4990b7',
  assistantText: '#aaeeff',

  // Thinking messages
  thinkingBgExpanded: 'rgba(180, 140, 255, 0.06)',
  thinkingBgCollapsed: 'rgba(180, 140, 255, 0.03)',
  thinkingBorder: 'rgba(180, 140, 255, 0.08)',
  thinkingLabel: '#8972be',
  thinkingArrow: '#6a5996',
  thinkingPreview: '#bb99ff',
  thinkingPreviewDim: '#8972be', // collapsed preview: solid, replaces opacity-50 (4.8:1)
  thinkingTextExpanded: '#957bcd',
  thinkingBorderLeft: 'rgba(180, 140, 255, 0.15)',

  // Tool call messages
  toolCallBg: 'rgba(255, 187, 68, 0.05)',
  toolCallBorder: 'rgba(255, 187, 68, 0.1)',

  // Tool result messages
  bashResultBg: 'rgba(0,0,0,0.25)',
  toolResultBg: 'rgba(102, 255, 170, 0.04)',
  bashResultBorder: 'rgba(255, 187, 68, 0.1)',
  toolResultBorder: 'rgba(102, 255, 170, 0.08)',
  bashResultText: '#668f9e',
  toolResultText: '#3f996d',
  textFaint: '#5b808f',

  // Search highlight
  searchHighlightBg: 'rgba(255,187,68,0.3)',

  // ─── Diff / code block colors ───────────────────────────────────────────────

  codeBlockBg: 'rgba(0,0,0,0.3)',
  diffRemoved: '#ff6666',
  diffRemovedBg: 'rgba(255,80,80,0.08)',
  diffAdded: '#66ff88',
  diffAddedBg: 'rgba(80,255,120,0.08)',

  // ─── Tool content colors ────────────────────────────────────────────────────

  filePathActive: '#66ccff',
  filePathInactive: '#4990b7',
  todoCompleted: '#66ffaa',
  todoCompletedText: '#66ffaa90',
  todoPending: '#4282a6',
  contentDim: '#aaeeff90',
  searchIcon: '#356887',

  // ─── Panel header / chrome text ─────────────────────────────────────────────

  panelLabel: '#4990b7',
  panelLabelDim: '#4282a6',
  // ui-pass: panels (solid, >=4.5:1 on rgb(8,12,24); replace text-colour alpha suffixes)
  panelReadsText: '#4a92ba', // holoBase blended 70% toward panel bg (5.68:1)
  panelEditsText: '#b58737', // tool amber blended 70% toward panel bg (6.03:1)
  toolResultOk: '#409e70', // complete green blended 60% toward panel bg (5.89:1)
  toolArgsText: '#6994a3', // textPrimary blended 60% toward panel bg (5.92:1)
  scrollBtnText: '#66ccff',
  scrollbarThumb: 'rgba(100,200,255,0.15)',

  // ─── Node group colors (Obsidian-style category/model-family coloring) ─────
  // Primary node identity color, layered under the (secondary) state signal —
  // see getAgentGroupColor(). Category colors are the fallback used before a
  // model is known (e.g. the brief window between agent_spawn and
  // model_detected); once a model is known its family color takes over.
  categoryOrchestrator: '#aaeeff',
  categorySubagent: '#7799cc',
  familyFable: '#ff9f6b',
  familyMythos: '#ff6ba3',
  familyOpus: '#cc88ff',
  familySonnet: '#66ccff',
  familyHaiku: '#5be8b0',
  familyGpt: '#8fe066',
} as const

// ─── Role Colors (message feed & bubbles) ───────────────────────────────────

export const ROLE_COLORS: Record<string, { bg: string; bgSelected: string; text: string; label: string }> = {
  assistant: { bg: COLORS.roleAssistantBg, bgSelected: COLORS.roleAssistantBgSelected, text: COLORS.roleAssistantText, label: 'CLAUDE' },
  thinking:  { bg: COLORS.roleThinkingBg,  bgSelected: COLORS.roleThinkingBgSelected,  text: COLORS.roleThinkingText,  label: 'THINKING' },
  user:      { bg: COLORS.roleUserBg,       bgSelected: COLORS.roleUserBgSelected,       text: COLORS.roleUserText,       label: 'USER' },
} as const

// ─── Color Helper Functions ──────────────────────────────────────────────────

export function getStateColor(state: AgentState): string {
  switch (state) {
    case 'idle': return COLORS.idle
    case 'thinking': return COLORS.thinking
    case 'tool_calling': return COLORS.tool_calling
    case 'complete': return COLORS.complete
    case 'error': return COLORS.error
    case 'paused': return COLORS.paused
    case 'waiting_permission': return COLORS.waiting_permission
  }
}

export function getDiscoveryTypeColor(type: string): string {
  switch (type) {
    case 'file': return COLORS.discoveryFile
    case 'pattern': return COLORS.discoveryPattern
    case 'finding': return COLORS.discoveryFinding
    default: return COLORS.discoveryCode
  }
}

/** Safely combine a partial rgba base (e.g. 'rgba(10, 15, 30,') with an alpha value */
export function withAlpha(rgbaBase: string, alpha: number): string {
  return `${rgbaBase} ${alpha})`
}

/** Model family name (e.g. 'sonnet', 'gpt') for an agent's model ID, or null
 *  when unknown/unset. Reuses the single pattern table in canvas-constants.ts
 *  so this can never drift from the context-window/cost family detection. */
export function getModelFamily(model?: string): string | null {
  if (!model) return null
  const lower = model.toLowerCase()
  const match = MODEL_FAMILY_NAME.find(f => f.pattern.test(lower))
  return match ? match.name : null
}

const FAMILY_COLOR: Record<string, string> = {
  fable: COLORS.familyFable,
  mythos: COLORS.familyMythos,
  opus: COLORS.familyOpus,
  sonnet: COLORS.familySonnet,
  haiku: COLORS.familyHaiku,
  gpt: COLORS.familyGpt,
}

/** Obsidian-style node "group" color: primary identity color for a node,
 *  independent of its live run-state. Model family wins when known (richer
 *  grouping — e.g. distinguishing an Opus orchestrator from a Haiku one);
 *  falls back to the broad orchestrator/subagent category otherwise. State
 *  (running/error/etc.) is a separate, secondary visual signal layered on
 *  top by the caller — see draw-agents.ts. */
export function getAgentGroupColor(agent: { isMain: boolean; model?: string }): string {
  const family = getModelFamily(agent.model)
  if (family && FAMILY_COLOR[family]) return FAMILY_COLOR[family]
  return agent.isMain ? COLORS.categoryOrchestrator : COLORS.categorySubagent
}

/** Build the context-breakdown color segments for a given breakdown. */
export function contextSegments(bd: ContextBreakdown) {
  return [
    { value: bd.systemPrompt, color: COLORS.contextSystem },
    { value: bd.userMessages, color: COLORS.contextUser },
    { value: bd.toolResults, color: COLORS.contextToolResults },
    { value: bd.reasoning, color: COLORS.contextReasoning },
    { value: bd.subagentResults, color: COLORS.contextSubagent },
  ]
}
