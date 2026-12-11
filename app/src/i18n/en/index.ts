import clients from './clients'
import core from './core'
import plans from './plans'
import routines from './routines'
import system from './system'
import workout from './workout'

/** One file of English text: Slovak sentence → English, and Slovak "one" form → [singular, plural]. */
export interface Part {
  strings: Record<string, string>
  plurals: Record<string, [string, string]>
}

function merge(parts: Part[]): Part {
  const out: Part = { strings: {}, plurals: {} }
  for (const p of parts) {
    for (const [k, v] of Object.entries(p.strings)) {
      if (k in out.strings && out.strings[k] !== v) throw new Error('Two English texts for: ' + k)
      out.strings[k] = v
    }
    for (const [k, v] of Object.entries(p.plurals)) out.plurals[k] = v
  }
  return out
}

const all = merge([core, clients, plans, routines, workout, system])
export const EN = all.strings
export const EN_PLURALS = all.plurals
