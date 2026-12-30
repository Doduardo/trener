import { isIOS } from './device'

// iOS 26 can leave the visible part of the page shifted after the keyboard closes (WebKit bug 297779): whatever is
// fixed to the bottom edge then hangs up the screen and no longer holds its place. The gap between where the phone pins
// things and where the visible page ends goes to --vv-shift, and `.pin-bottom` (tokens.css) moves by it.

/** The gap must last this long: Safari's own bars and the keyboard pass through odd sizes while they move. */
const SETTLE_MS = 200

/** How far below the pinned edge the visible bottom is. 0 when they agree, with the keyboard open, or zoomed in. */
export function pinShift(v: { offsetTop: number; height: number; scale: number }, pinnedBottom: number): number {
  if (Math.abs(v.scale - 1) > 0.01) return 0
  const gap = Math.round(v.offsetTop + v.height - pinnedBottom)
  return gap > 2 && gap < v.height * 0.6 ? gap : 0
}

export function startPinBars() {
  const vv = window.visualViewport
  if (!vv || !isIOS()) return
  const root = document.documentElement
  // shows where the phone really puts what is fixed to the bottom
  const probe = document.createElement('div')
  probe.setAttribute('aria-hidden', 'true')
  probe.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:0;visibility:hidden;pointer-events:none'
  document.body.appendChild(probe)
  const gap = () => pinShift(vv, probe.getBoundingClientRect().bottom)

  let set = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  const apply = (px: number) => {
    set = px
    if (px) root.style.setProperty('--vv-shift', px + 'px')
    else root.style.removeProperty('--vv-shift')
  }
  const check = () => {
    clearTimeout(timer)
    const now = gap()
    if (now === set) return
    if (now === 0) return apply(0)
    timer = setTimeout(() => apply(gap()), SETTLE_MS)
  }
  vv.addEventListener('resize', check)
  vv.addEventListener('scroll', check)
  window.addEventListener('scroll', check, { passive: true })
  document.addEventListener('visibilitychange', check)
  document.addEventListener('focusout', () => {
    // once the keyboard is away: scrolling to where the page already is can make iOS line it up by itself
    setTimeout(() => {
      if (gap() && !document.activeElement?.matches('input, textarea')) window.scrollTo(window.scrollX, window.scrollY)
      check()
    }, 400)
  })
}
