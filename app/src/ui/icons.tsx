// Our own icons for the main parts of the app, on Lucide's 24-unit grid so they sit next to its small tool icons:
// a temple, a dumbbell, a scroll and busts, cut with straight ends like letters in stone.
import { createLucideIcon } from 'lucide-react'

type Node = Parameters<typeof createLucideIcon>[1]
const paths = (...ds: string[]): Node => ds.map((d, i) => ['path', { d, key: String(i) }])

/** Overview: a temple front. */
export const Temple = createLucideIcon('temple', paths('M3 9.5 12 3.5l9 6Z', 'M5.8 9.5V18', 'M9.9 12.5V18', 'M14.1 12.5V18', 'M18.2 9.5V18', 'M4.5 18h15', 'M3 21h18'))

/** Training: a dumbbell of plain discs. */
export const Halter = createLucideIcon('halter', paths('M8.5 12h7', 'M5 5.5h3.5v13H5Z', 'M15.5 5.5H19v13h-3.5Z', 'M2 9.5v5', 'M22 9.5v5'))

/** History: a scroll with writing. */
export const Scroll = createLucideIcon('chronicle', paths('M4 3h16v3.5H4Z', 'M4 17.5h16V21H4Z', 'M6 6.5v11', 'M18 6.5v11', 'M9.5 10.3h5', 'M9.5 13.7h5'))

/** One person: a bust on a plinth. */
export const Bust = createLucideIcon('bust', paths('M8.8 6.2a3.2 3.2 0 0 1 6.4 0v2a3.2 3.2 0 0 1-6.4 0Z', 'M10.5 11v1.8L4.5 15 6 18.5h12l1.5-3.5-6-2.2V11', 'M8.5 21.5h7'))

/** Several people: a bust and another behind it. */
export const Busts = createLucideIcon(
  'busts',
  paths('M6 6.5a2.9 2.9 0 0 1 5.8 0v1.7a2.9 2.9 0 0 1-5.8 0Z', 'M7.5 10.9v1.7L2.2 14.8l1.3 3.7h10.8l1.3-3.7-5.3-2.2v-1.7', 'M6 21.5h5.8', 'M15.2 3.8a2.9 2.9 0 0 1 2.8 2.9v1.5a2.9 2.9 0 0 1-1.5 2.5v1.8l5.3 2.3-1.3 3.7h-2.2'),
)
