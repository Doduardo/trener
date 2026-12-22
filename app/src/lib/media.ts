import { useSyncExternalStore } from 'react'

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (changed) => {
      const m = matchMedia(query)
      m.addEventListener('change', changed)
      return () => m.removeEventListener('change', changed)
    },
    () => matchMedia(query).matches,
    () => false,
  )
}

/** The desktop layout: the side column instead of the tab bar, tables instead of stacked rows. Same width as `lg:`. */
export const useDesktop = () => useMedia('(min-width: 1024px)')

/** Wide enough for the context panel beside the screen. Same width as `xl:`. */
/** The history table has room for every column beside the panel. */
export const useRoomForAllColumns = () => useMedia('(min-width: 1536px)')
export const useRoomForAside = () => useMedia('(min-width: 1280px)')
