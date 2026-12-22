// Our own icons for the main parts of the app, on Lucide's 24-unit grid so they sit next to its small tool icons:
// a temple, a dumbbell, a scroll and helmets, cut with straight ends like letters in stone.
import { createLucideIcon } from 'lucide-react'

type Node = Parameters<typeof createLucideIcon>[1]
const paths = (...ds: string[]): Node => ds.map((d, i) => ['path', { d, key: String(i) }])

/** Overview: a temple front. */
export const Temple = createLucideIcon('temple', paths('M3 9.5 12 3.5l9 6Z', 'M5.8 9.5V18', 'M9.9 12.5V18', 'M14.1 12.5V18', 'M18.2 9.5V18', 'M4.5 18h15', 'M3 21h18'))

/** Training: a dumbbell of plain discs. */
export const Halter = createLucideIcon('halter', paths('M8.5 12h7', 'M5 5.5h3.5v13H5Z', 'M15.5 5.5H19v13h-3.5Z', 'M2 9.5v5', 'M22 9.5v5'))

/** History: a scroll with writing. */
export const Scroll = createLucideIcon('chronicle', paths('M4 3h16v3.5H4Z', 'M4 17.5h16V21H4Z', 'M6 6.5v11', 'M18 6.5v11', 'M9.5 10.3h5', 'M9.5 13.7h5'))

/** One person: a Spartan helmet from the side, its crest running down into a tail. */
export const Helmet = createLucideIcon('helmet', paths('M7.5 20.5 L7.5 13 C7.5 9 10.3 6.8 13.8 6.8 C17.5 6.8 20.5 9 20.5 13 L20.5 17.5M20.5 12.5 L13.5 12.5 C13.5 14.5 14.5 15.5 16.5 16 L16.5 21.8 L12 19.5 L7.5 20.5', 'M17.8 7.5 L19 4.3 C15.8 1.5 10.8 1.2 7 3.8 C3.3 6.4 2.7 11 2.7 14.5 C2.7 17.5 2.3 19.5 1.3 21.5 C4.5 20.8 7 19 7.5 17'))

/** Several people: the helmet with another behind it. Two need more width than one, so the drawing runs a little over
 *  both sides of its square (.lucide-helmets in tokens.css lets it show). */
export const Helmets = createLucideIcon(
  'helmets',
  paths('M2.5 20.6 L2.5 13.9 C2.5 10.3 5.1 8.3 8.2 8.3 C11.6 8.3 14.3 10.3 14.3 13.9 L14.3 17.9M14.3 13.4 L8 13.4 C8 15.3 8.9 16.2 10.6 16.6 L10.6 21.8 L6.6 19.8 L2.5 20.6', 'M11.8 8.9 L12.9 6.1 C10 3.6 5.5 3.3 2.1 5.6 C-1.2 8 -1.8 12.1 -1.8 15.3 C-1.8 17.9 -2.1 19.8 -3 21.6 C-0.2 20.9 2.1 19.3 2.5 17.5', 'M15.9 2.4 C18.8 1.4 21.9 1.9 24.4 4.1 L23.3 7', 'M18.6 6.4 C22.8 5.9 25.8 8.3 25.8 11.9 L25.8 15.9M25.8 11.4 L19.4 11.4 C19.4 13.3 20.4 14.2 22.1 14.6 L22.1 19.8 L19.5 18.5'),
)
