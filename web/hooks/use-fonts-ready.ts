import { useEffect } from 'react'
import { clearTextMeasureCache } from '@/components/agent-visualizer/canvas/render-cache'
import { clearTruncateCache } from '@/components/agent-visualizer/canvas/draw-misc'
import { wakeFrames } from '@/lib/frame-driver'

/** Canvas text is measured with cached widths; once Geist / Geist Mono have loaded, drop the (fallback-font) widths and redraw. */
export function useFontsReady(): void {
  useEffect(() => {
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined
    if (!fonts) return
    let alive = true
    const refresh = () => { if (alive) { clearTextMeasureCache(); clearTruncateCache(); wakeFrames() } }
    Promise.all([fonts.load('11px "Geist Mono"'), fonts.load('11px "Geist"'), fonts.ready]).then(refresh, refresh)
    fonts.addEventListener?.('loadingdone', refresh)
    return () => { alive = false; fonts.removeEventListener?.('loadingdone', refresh) }
  }, [])
}
