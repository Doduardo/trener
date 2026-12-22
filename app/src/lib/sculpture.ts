/** A name too long for a panel's title size. */
export const isLongName = (name: string) => name.length > 28

/** The kind of a workout, for choosing the sculpture that stands beside it. */
export type Theme = 'push' | 'pull' | 'legs' | 'full' | 'strength' | 'core' | 'recovery'

const GROUP: Record<string, Theme> = {
  Prsia: 'push',
  Ramená: 'push',
  Triceps: 'push',
  Chrbát: 'pull',
  Biceps: 'pull',
  Predlaktie: 'pull',
  'Štvorhlavý sval': 'legs',
  'Zadné stehná': 'legs',
  'Sedacie svaly': 'legs',
  Lýtka: 'legs',
  Brucho: 'core',
}

// what a coach writes in a workout's name, in Slovak or English, without diacritics
const WORDS: [Theme, RegExp][] = [
  ['recovery', /regener|recovery|mobilit|stretch|strecing|joga|yoga|oddych/],
  ['full', /full ?body|cele telo|celotel/],
  ['legs', /\bleg|\bnohy|\bnoh\b|lower|drep|zadok|glute/],
  ['push', /push|tlak|\bprs|hrudnik|chest|ramen|shoulder/],
  ['pull', /pull|\btah|chrbat|\bback\b|biceps/],
  ['core', /\bcore\b|brucho|\babs\b|stred tela/],
  ['strength', /\bsil[ao]|strength|power|5 ?x ?5/],
]

/** From the workout's name when it says what it is, else from the muscles its exercises work; a mix is the full body. */
export function workoutTheme(name: string, muscles: string[] = []): Theme {
  const plain = name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const said = WORDS.find(([, re]) => re.test(plain))
  if (said) return said[0]
  const count = new Map<Theme, number>()
  for (const m of muscles) {
    const g = GROUP[m]
    if (g) count.set(g, (count.get(g) ?? 0) + 1)
  }
  const top = [...count].sort((a, b) => b[1] - a[1])[0]
  return top && top[1] / muscles.length >= 0.6 ? top[0] : 'full'
}
