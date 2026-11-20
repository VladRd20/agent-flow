/** Hue-preserving "dimming" for text: blend a #rrggbb colour toward the panel background
 *  instead of using alpha, raising the blend until WCAG contrast reaches `minContrast`. */

const PANEL_BG: [number, number, number] = [8, 12, 24]

function parseHex(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]
}

function luminance([r, g, b]: [number, number, number]): number {
  const f = (v: number) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

export function contrastOnPanel(hex: string): number {
  const a = luminance(parseHex(hex))
  const b = luminance(PANEL_BG)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

const toHex = (c: number[]) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('')

/** `strength` = share of the original colour kept (1 = unchanged). Returns a solid #rrggbb. */
export function dimToward(hex: string, strength: number, minContrast = 4.5): string {
  const src = parseHex(hex)
  for (let t = Math.min(1, strength); t <= 1.0001; t += 0.05) {
    const out = toHex(src.map((v, i) => Math.round(v * t + PANEL_BG[i]! * (1 - t))))
    if (contrastOnPanel(out) >= minContrast) return out
  }
  return toHex(src)
}
