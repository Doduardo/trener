/**
 * Moving between screens: the old screen goes while the new one comes, at the same time.
 *
 * React swaps the screen at once, so just before the swap a copy of the old screen is taken (a "ghost": not
 * clickable, hidden from screen readers) and laid over or under the new one, where it plays its way out.
 *
 * - A tab switch: both slide a little in the order of the tabs in the bar (a tab to the right comes from the right)
 *   and cross-fade.
 * - Going deeper on a phone: the new screen slides in from the right over the old one, which moves a third of the way
 *   left and dims. Going back undoes it exactly. On a wide screen both move a little and fade instead.
 */

export type PageMove = 'tab-right' | 'tab-left' | 'cover' | 'uncover' | 'push' | 'back'

const EASE = 'cubic-bezier(.2, .85, .25, 1)'
export const PAGE_MS: Record<PageMove, number> = { 'tab-right': 320, 'tab-left': 320, cover: 380, uncover: 340, push: 300, back: 260 }

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
/** A phone or a tablet: the cover slide. A wide screen with the side panel moves both a little instead. */
export const narrow = () => !matchMedia('(min-width: 1024px)').matches

let current: HTMLElement | null = null

/** A copy of the screen as it is now, to play out after the swap. Null when nothing should move. */
export function takeGhost(screen: HTMLElement | null, move: PageMove | null): { el: HTMLElement; move: PageMove; left: number; top: number } | null {
  if (!screen || !move || reduced()) return null
  const box = screen.getBoundingClientRect()
  const copy = screen.cloneNode(true) as HTMLElement
  // what was typed into fields is not part of a copy
  const from = screen.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea')
  copy.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea').forEach((f, i) => {
    if (from[i]) f.value = from[i].value
  })
  copy.removeAttribute('class')
  copy.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id'))
  Object.assign(copy.style, { position: 'absolute', top: box.top + 'px', left: box.left + 'px', width: box.width + 'px', margin: '0' })

  const ghost = document.createElement('div')
  ghost.className = 'page-ghost'
  ghost.setAttribute('aria-hidden', 'true')
  ghost.inert = true
  const over = move === 'uncover'
  Object.assign(ghost.style, { position: 'fixed', inset: '0', pointerEvents: 'none', overflow: 'hidden', zIndex: over ? '5' : '0' })
  const panel = document.createElement('div')
  panel.className = 'page-ghost-panel'
  // the cover moves whole screens: the panel is the full width of the content area, with the page colour
  const solid = move === 'cover' || move === 'uncover'
  Object.assign(panel.style, { position: 'absolute', inset: '0', background: solid ? 'var(--bg)' : 'transparent' })
  panel.appendChild(copy)
  if (move === 'uncover') {
    // going back: the screen below is dimmed and lights up as the old one slides off it
    const shade = document.createElement('div')
    shade.className = 'page-shade'
    Object.assign(shade.style, { position: 'absolute', inset: '0', background: '#000' })
    ghost.appendChild(shade)
  }
  ghost.appendChild(panel)
  if (move === 'cover') {
    const shade = document.createElement('div')
    shade.className = 'page-shade'
    Object.assign(shade.style, { position: 'absolute', inset: '0', background: '#000', opacity: '0' })
    panel.appendChild(shade)
  }
  return { el: ghost, move, left: box.left, top: box.top }
}

/** Lay the ghost in the page and play it out; a ghost still playing from a quick earlier move goes at once. */
export function playGhost(g: { el: HTMLElement; move: PageMove }) {
  current?.remove()
  current = g.el
  document.body.appendChild(g.el)
  const ms = PAGE_MS[g.move]
  const opts: KeyframeAnimationOptions = { duration: ms, easing: EASE, fill: 'forwards' }
  const panel = g.el.querySelector<HTMLElement>('.page-ghost-panel')!
  const shade = g.el.querySelector<HTMLElement>('.page-shade')
  const away = 'calc(100vw - var(--side-w))'
  let run: Animation
  switch (g.move) {
    case 'tab-right':
    case 'tab-left': {
      const dir = g.move === 'tab-right' ? 1 : -1
      run = panel.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${-dir * 48}px)` }], opts)
      break
    }
    case 'cover':
      run = panel.animate([{ transform: 'none' }, { transform: `translateX(calc(${away} * -0.3))` }], opts)
      shade?.animate([{ opacity: 0 }, { opacity: 0.35 }], opts)
      break
    case 'uncover':
      run = panel.animate([{ transform: 'none', boxShadow: '-12px 0 24px rgb(0 0 0 / 0.35)' }, { transform: `translateX(${away})`, boxShadow: '-12px 0 24px rgb(0 0 0 / 0)' }], opts)
      shade?.animate([{ opacity: 0.35 }, { opacity: 0 }], opts)
      break
    case 'push':
      run = panel.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(-40px)' }], { ...opts, duration: ms * 0.8 })
      break
    case 'back':
      run = panel.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(40px)' }], { ...opts, duration: ms * 0.8 })
      break
  }
  const el = g.el
  void run.finished.finally(() => {
    el.remove()
    if (current === el) current = null
  })
}
