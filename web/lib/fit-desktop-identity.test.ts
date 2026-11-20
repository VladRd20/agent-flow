import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Agent, ToolCallNode } from './agent-types'
import { computeFitTransform, createFitCache, isCompactFitViewport, type FitInput } from './compute-fit-transform'
import { controlsFitInsets, unionRect } from './view-controls-insets'

/** Fixtures: an All view grid and a single session with sub-agents and a tool card. */
const agent = (id: string, x: number, y: number, isMain: boolean, sessionId?: string, parentId: string | null = null): Agent => ({
  id, name: id, state: 'idle', parentId, tokensUsed: 0, tokensMax: 1, contextBreakdown: {} as Agent['contextBreakdown'],
  toolCalls: 0, timeAlive: 0, x, y, vx: 0, vy: 0, pinned: false, isMain, spawnTime: 0, opacity: 1, scale: 1, messageBubbles: [], sessionId,
})

function fitFixtures(): (FitInput & { label: string })[] {
  const all = new Map<string, Agent>()
  for (let i = 0; i < 9; i++) all.set(`m${i}`, agent(`m${i}`, (i % 3 - 1) * 1600, (Math.floor(i / 3) - 1) * 1200, true, `s${i}`))
  all.set('sub', agent('sub', 300, 200, false, 's0', 'm0'))
  const single = new Map<string, Agent>([['m', agent('m', 0, 0, true)], ['a', agent('a', 260, 120, false, undefined, 'm')], ['b', agent('b', -240, 180, false, undefined, 'm')]])
  const tools = new Map<string, ToolCallNode>([['t', { id: 't', agentId: 'a', x: 420, y: 60, opacity: 1 } as ToolCallNode]])
  const base = { discoveries: [], selectedAgentId: null, simTime: 0 }
  return [
    { label: 'all-1280', agents: all, toolCalls: new Map(), dimensions: { width: 1280, height: 800 }, bottomInset: 96, topInset: 60, ...base },
    { label: 'all-1280-cost', agents: all, toolCalls: new Map(), dimensions: { width: 1280, height: 800 }, bottomInset: 96, topInset: 60, rightInset: 260, ...base },
    { label: 'single-1280', agents: single, toolCalls: tools, dimensions: { width: 1280, height: 800 }, bottomInset: 96, topInset: 60, ...base },
    { label: 'single-1920', agents: single, toolCalls: tools, dimensions: { width: 1920, height: 1080 }, bottomInset: 96, topInset: 60, ...base },
    // Short desktop windows (fine pointer): still the desktop rules
    { label: 'all-1280x480', agents: all, toolCalls: new Map(), dimensions: { width: 1280, height: 480 }, bottomInset: 96, topInset: 60, coarsePointer: false, ...base },
    { label: 'single-1280x480', agents: single, toolCalls: tools, dimensions: { width: 1280, height: 480 }, bottomInset: 96, topInset: 60, coarsePointer: false, ...base },
    { label: 'all-1600x450', agents: all, toolCalls: new Map(), dimensions: { width: 1600, height: 450 }, bottomInset: 96, topInset: 60, coarsePointer: false, ...base },
    { label: 'single-1600x450', agents: single, toolCalls: tools, dimensions: { width: 1600, height: 450 }, bottomInset: 96, topInset: 60, coarsePointer: false, ...base },
  ]
}

// Captured from the pre-ui-pass computeFitTransform (7be1149) with the same inputs: desktop fitting must not move.
const BEFORE: Record<string, { x: number; y: number; scale: number }> = {
  'all-1280': { x: 640, y: 365.99999999999994, scale: 0.21903999999999996 },
  'all-1280-cost': { x: 482, y: 365.99999999999994, scale: 0.21903999999999996 },
  'single-1280': { x: 487.66861499364677, y: 248.50673443456157, scale: 1.3662007623888184 },
  'single-1920': { x: 792.75, y: 376.99999999999994, scale: 1.5 },
  'all-1280x480': { x: 640, y: 206, scale: 0.10384000000000002 },
  'single-1280x480': { x: 533.5830882352941, y: 123.92058823529412, scale: 0.9544117647058824 },
  'all-1600x450': { x: 800, y: 191, scale: 0.09304000000000001 },
  'single-1600x450': { x: 704.6511029411764, y: 117.45735294117647, scale: 0.8551470588235295 },
}

test('desktop fit output is identical to before the phone fit changes', () => {
  for (const f of fitFixtures()) {
    assert.deepEqual(computeFitTransform(f, createFitCache()), BEFORE[f.label], f.label)
  }
})

test('compact viewport detection matches the overlay: narrow, or a coarse pointer', () => {
  assert.equal(isCompactFitViewport({ width: 1280, height: 800 }, false), false)
  assert.equal(isCompactFitViewport({ width: 1280, height: 480 }, false), false, 'short desktop window stays desktop')
  assert.equal(isCompactFitViewport({ width: 375, height: 667 }, false), true)
  assert.equal(isCompactFitViewport({ width: 844, height: 390 }, true), true, 'landscape phone')
})

test('phone fit keeps the outermost nodes a name-plate half-width inside the usable band', () => {
  // Two-column grid, as main-anchors picks for a portrait aspect
  const agents = new Map<string, Agent>()
  for (let i = 0; i < 4; i++) agents.set(`m${i}`, agent(`m${i}`, (i % 2 - 0.5) * 1500, (Math.floor(i / 2) - 0.5) * 1100, true, `s${i}`))
  const all = { agents, toolCalls: new Map(), discoveries: [], selectedAgentId: null, simTime: 0, bottomInset: 96, topInset: 60 }
  const left = 76 // view-control column right edge + 8
  const t = computeFitTransform({ ...all, dimensions: { width: 375, height: 667 }, leftInset: left }, createFitCache())!
  assert.ok(t)
  // Leftmost node centre on screen
  const xs = [...all.agents.values()].map(a => t.x + a.x * t.scale)
  assert.ok(Math.min(...xs) - left >= 58, `left plate clear of the controls (${Math.min(...xs)})`)
  assert.ok(375 - Math.max(...xs) >= 58, 'right plate on screen')
})

test('view-control insets: desktop none, phone column reserves its side, row reserves the strip above', () => {
  assert.deepEqual(controlsFitInsets({ x: 16, y: 300, w: 36, h: 200 }, 1280, 800, false), { left: 0, right: 0, bottom: 0 })
  assert.deepEqual(controlsFitInsets({ x: 16, y: 200, w: 44, h: 236 }, 375, 667, true), { left: 68, right: 0, bottom: 0 })
  assert.deepEqual(controlsFitInsets({ x: 784, y: 74, w: 44, h: 236 }, 844, 390, true), { left: 0, right: 68, bottom: 0 })
  assert.deepEqual(controlsFitInsets({ x: 16, y: 257, w: 236, h: 44 }, 844, 390, true), { left: 0, right: 0, bottom: 157 })
})

test('unionRect spans visible rects and ignores empty ones', () => {
  const r = (left: number, top: number, w: number, h: number) => ({ left, top, right: left + w, bottom: top + h, width: w, height: h })
  assert.deepEqual(unionRect([r(10, 10, 44, 44), r(10, 58, 44, 44), r(0, 0, 0, 0)]), { x: 10, y: 10, w: 44, h: 92 })
  assert.equal(unionRect([r(0, 0, 0, 0)]), null)
})
