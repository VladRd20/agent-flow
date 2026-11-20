import { useEffect, useRef } from "react"
import { shouldIgnoreShortcut } from "@/lib/keyboard-guard"
import { escapeStack } from "@/lib/escape-layers"

/** Event the shortcuts sheet listens for (the `?` key and the top-bar button both fire it). */
export const OPEN_SHORTCUTS_EVENT = 'af-open-shortcuts'

/** Single source of truth for the bindings listed in the shortcuts sheet. */
export const SHORTCUTS: ReadonlyArray<{ keys: readonly string[]; label: string }> = [
  { keys: ['Space'], label: 'Play / pause' },
  { keys: ['1', '2', '3', '4'], label: 'Speed 0.5x / 1x / 2x / 4x' },
  { keys: ['f'], label: 'Files panel' },
  { keys: ['c'], label: 'Chat panel' },
  { keys: ['t'], label: 'Timeline' },
  { keys: ['$'], label: 'Cost breakdown' },
  { keys: ['g'], label: 'Hex grid' },
  { keys: ['s'], label: 'Stats' },
  { keys: ['m'], label: 'Mute / unmute' },
  { keys: ['F'], label: 'Zoom to fit' },
  { keys: ['Delete', 'Backspace'], label: 'Deselect agent' },
  { keys: ['Esc'], label: 'Close / clear selection' },
  { keys: ['?'], label: 'This list' },
]

export function useKeyboardShortcuts(actions: {
  togglePlayPause: () => void
  toggleFilePanel: () => void
  toggleTranscript: () => void
  toggleTimeline: () => void
  toggleHexGrid: () => void
  toggleStats: () => void
  toggleCostOverlay: () => void
  zoomToFit: () => void
  clearSelection: () => void
  deselectAgent: () => void
  closeTranscript: () => void
  toggleMute: () => void
  setSpeed: (speed: number) => void
  selectedAgentId: string | null
}): void {
  const actionsRef = useRef(actions)
  actionsRef.current = actions

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const t = e.target instanceof HTMLElement ? e.target : null
      if (shouldIgnoreShortcut({
        key: e.key,
        ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey,
        tagName: t?.tagName ?? null,
        isContentEditable: t?.isContentEditable ?? false,
      })) return
      const a = actionsRef.current

      switch (e.key) {
        case ' ':
          e.preventDefault()
          a.togglePlayPause()
          break
        case '?':
          window.dispatchEvent(new Event(OPEN_SHORTCUTS_EVENT))
          break
        case 'f':
          a.toggleFilePanel()
          break
        case 'F':
          a.zoomToFit()
          break
        case 't':
        case 'T':
          a.toggleTimeline()
          break
        case 'Delete':
        case 'Backspace':
          if (a.selectedAgentId) {
            a.deselectAgent()
          }
          break
        case 'Escape':
          if (escapeStack.wasHandled(e)) break // a higher layer (search, sheet, menu) took this press
          a.clearSelection()
          a.closeTranscript()
          break
        case 'c':
        case 'C':
          a.toggleTranscript()
          break
        case 'g':
        case 'G':
          a.toggleHexGrid()
          break
        case 's':
        case 'S':
          a.toggleStats()
          break
        case '$':
          a.toggleCostOverlay()
          break
        case 'm':
        case 'M':
          a.toggleMute()
          break
        case '1': a.setSpeed(0.5); break
        case '2': a.setSpeed(1); break
        case '3': a.setSpeed(2); break
        case '4': a.setSpeed(4); break
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])
}
