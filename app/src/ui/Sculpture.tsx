import type { ReactNode } from 'react'
import atlas from '../assets/sculptures/atlas.webp'
import davidPortrait from '../assets/sculptures/david-portrait.webp'
import david from '../assets/sculptures/david.webp'
import discobolus from '../assets/sculptures/discobolus-full.webp'
import herculesPortrait from '../assets/sculptures/hercules-portrait.webp'
import hercules from '../assets/sculptures/hercules-full.webp'
import laocoonUpper from '../assets/sculptures/laocoon-upper.webp'
import laocoon from '../assets/sculptures/laocoon-full.webp'
import legs from '../assets/sculptures/legs.webp'
import torso from '../assets/sculptures/torso.webp'
import type { Theme } from '../lib/sculpture'

/** The cut of each sculpture that suits a wide, low panel: which picture, its size in it and where it stands. */
const CUT: Record<Theme, { src: string; w: number; h: number; place: string }> = {
  push: { src: laocoonUpper, w: 1020, h: 900, place: 'h-[116%] top-2 -right-12' },
  pull: { src: herculesPortrait, w: 931, h: 720, place: 'h-[92%] bottom-0 -right-10' },
  legs: { src: legs, w: 1009, h: 800, place: 'h-[106%] -bottom-px -right-10' },
  full: { src: david, w: 495, h: 1000, place: 'h-[190%] top-3 right-4' },
  strength: { src: atlas, w: 678, h: 1000, place: 'h-[150%] top-0 right-0' },
  core: { src: torso, w: 995, h: 696, place: 'h-[112%] -top-1 -right-14' },
  recovery: { src: davidPortrait, w: 566, h: 720, place: 'h-[96%] bottom-0 right-2' },
}

/** A dark panel with the sculpture of the workout's kind standing at its right, words at its left. Dark in both themes.
 *  `foot` is what the figure stands on: the panel's action, clear of the picture. */
export function SculpturePanel({ theme, className = '', children, foot, veil }: { theme: Theme; className?: string; children: ReactNode; foot?: ReactNode; /** A long name grows the panel and the figure with it, under the words: darken the figure there. */ veil?: boolean }) {
  const c = CUT[theme]
  return (
    <div className="obsidian overflow-hidden rounded-lg border border-border">
      <div className={['relative isolate overflow-hidden', className].join(' ')}>
        <img src={c.src} width={c.w} height={c.h} alt="" decoding="async" className={['sculpture sculpture-beside gallery-in -z-10 w-auto', c.place].join(' ')} data-sculpture={theme} />
        {veil && <span aria-hidden className="sculpture-veil absolute inset-0 -z-10" />}
        {children}
      </div>
      {foot && <div className="border-t border-border p-3">{foot}</div>}
    </div>
  )
}

/** Only the figure, as the head of a card. Drawn when it comes into view, so a phone's plain list never loads it. */
export function SculptureCrop({ theme, className = '' }: { theme: Theme; className?: string }) {
  const c = CUT[theme]
  return (
    <span aria-hidden className={['obsidian relative isolate overflow-hidden border-b border-border', className].join(' ')}>
      <img src={c.src} width={c.w} height={c.h} alt="" loading="lazy" decoding="async" className={['sculpture sculpture-beside -z-10 w-auto', c.place].join(' ')} />
    </span>
  )
}

const FIGURES = [
  { src: david, w: 495, h: 1000 },
  { src: laocoon, w: 702, h: 1000 },
  { src: atlas, w: 678, h: 1000 },
  { src: hercules, w: 662, h: 1000 },
  { src: discobolus, w: 807, h: 1000 },
]

/** The five figures of the collection side by side on one ledge. Atlas's sphere runs off the top, so set it flush with a panel's upper edge. */
export function GalleryRow({ className = '' }: { className?: string }) {
  return (
    <div aria-hidden className={['flex items-end justify-center border-b border-border', className].join(' ')}>
      {FIGURES.map((f) => (
        <img key={f.src} src={f.src} width={f.w} height={f.h} alt="" className="h-auto min-w-0" style={{ flex: `${f.w} 1 0` }} />
      ))}
    </div>
  )
}

export { davidPortrait, herculesPortrait }
