import atlas from '../assets/sculptures/niche-atlas.webp'
import david from '../assets/sculptures/niche-david.webp'
import discobolus from '../assets/sculptures/niche-discobolus.webp'
import hercules from '../assets/sculptures/niche-hercules.webp'
import laocoon from '../assets/sculptures/niche-laocoon.webp'

const FIGURE = { atlas, david, discobolus, hercules, laocoon }

/** A marble statue in a small arched niche, for empty screens. Dark in both themes, as the cut-outs need a dark ground. */
export function Niche({ figure }: { figure: keyof typeof FIGURE }) {
  const tall = figure === 'atlas' // the picture ends in the middle of the globe, so the arch has to cut it
  return (
    <span className={['flex h-52 w-40 items-end justify-center overflow-hidden rounded-t-full border border-border bg-niche', tall ? '' : 'px-3 pt-8'].join(' ')}>
      <img src={FIGURE[figure]} alt="" decoding="async" className={tall ? 'h-[114%] w-auto max-w-none' : 'max-h-full max-w-full'} />
    </span>
  )
}
