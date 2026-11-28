/** Background-tab attention cue: title prefix + favicon dot while agents wait for permission. */

export function attentionTitle(base: string, waiting: number): string {
  return waiting > 0 ? `(${waiting}) Needs permission \u00b7 ${base}` : base
}

let baseTitle: string | null = null
let baseIconHref: string | null = null
let baseIconType: string | null = null
let iconCreated = false
let dotIconHref: string | null = null

function iconLink(): HTMLLinkElement {
  let link = document.querySelector<HTMLLinkElement>('link[rel~="icon"]')
  if (!link) {
    link = document.createElement('link')
    link.rel = 'icon'
    document.head.appendChild(link)
    iconCreated = true
  }
  return link
}

/** PNG type only for the generated PNG; the untouched SVG fallback keeps its own type. */
function setIconHref(link: HTMLLinkElement, href: string): void {
  if (href.startsWith('data:image/png')) link.type = 'image/png'
  else if (baseIconType) link.type = baseIconType
  else link.removeAttribute('type')
  link.href = href
}

/** Draws the original favicon (when loadable) plus an orange dot into a 64px data URI. */
function buildDotIcon(orig: string | null, color: string): Promise<string> {
  return new Promise((resolve) => {
    const draw = (img: HTMLImageElement | null) => {
      const c = document.createElement('canvas')
      c.width = c.height = 64
      const g = c.getContext('2d')
      if (!g) { resolve(orig ?? ''); return }
      if (img) g.drawImage(img, 0, 0, 64, 64)
      else { g.fillStyle = '#0a0a1a'; g.fillRect(0, 0, 64, 64) }
      g.beginPath(); g.arc(46, 18, 16, 0, Math.PI * 2)
      g.fillStyle = '#0a0a1a'; g.fill()
      g.beginPath(); g.arc(46, 18, 12, 0, Math.PI * 2)
      g.fillStyle = color; g.fill()
      try { resolve(c.toDataURL('image/png')) } catch { resolve(orig ?? '') }
    }
    if (!orig) { draw(null); return }
    const img = new Image()
    img.onload = () => draw(img)
    img.onerror = () => draw(null)
    img.src = orig
  })
}

/** Apply (waiting > 0) or restore (0) the title prefix and favicon dot. Safe to call every change. */
export function applyAttentionBadge(waiting: number, color: string): void {
  if (typeof document === 'undefined') return
  const link = iconLink()
  if (baseTitle === null) baseTitle = document.title
  if (baseIconHref === null) { baseIconHref = link.getAttribute('href') ?? ''; baseIconType = link.getAttribute('type') }
  if (waiting > 0) {
    document.title = attentionTitle(baseTitle, waiting)
    if (dotIconHref) { setIconHref(link, dotIconHref); return }
    void buildDotIcon(baseIconHref || null, color).then((href) => {
      dotIconHref = href
      if (waitingNow > 0 && href) { const l = iconLink(); setIconHref(l, href) }
    })
  } else {
    document.title = baseTitle
    if (baseIconHref) {
      if (baseIconType) link.type = baseIconType; else link.removeAttribute('type')
      link.href = baseIconHref
    }
    else if (iconCreated) link.remove()
  }
}
let waitingNow = 0
export function setAttentionWaiting(waiting: number, color: string): void {
  waitingNow = waiting
  applyAttentionBadge(waiting, color)
}
