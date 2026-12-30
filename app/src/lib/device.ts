import { useEffect } from 'react'

let audio: AudioContext | null = null

/**
 * Unlock sound for the rest beep. iOS keeps an AudioContext silent unless it was created or
 * resumed inside a tap, and the beep itself comes from a timer, so call this from a tap handler.
 */
export function primeAudio() {
  try {
    audio ??= new AudioContext()
    if (audio.state !== 'running') void audio.resume()
  } catch {
    // no audio available: the visual timer is still there
  }
}

/** Two short beeps. Works only while the app is open and after primeAudio ran in a tap. */
export function playBeep() {
  try {
    audio ??= new AudioContext()
    void audio.resume()
    for (const offset of [0, 0.25]) {
      const osc = audio.createOscillator()
      const gain = audio.createGain()
      osc.frequency.value = 880
      gain.gain.value = 0.15
      osc.connect(gain).connect(audio.destination)
      osc.start(audio.currentTime + offset)
      osc.stop(audio.currentTime + offset + 0.15)
    }
  } catch {
    // no audio available: the visual timer is still there
  }
}

export function vibrate() {
  // Not available on iOS Safari. Harmless elsewhere.
  navigator.vibrate?.([200, 100, 200])
}

/** A barely felt tap, for a count coming to its end. Not available on iOS Safari. */
export function tap() {
  navigator.vibrate?.(15)
}

/** One short buzz, for a small good moment (a new record). Not available on iOS Safari. */
export function buzz() {
  navigator.vibrate?.(60)
}

/** Keep the screen on while `enabled`. The browser drops the lock when the page is hidden, so ask again on return. */
export function useWakeLock(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let cancelled = false
    const request = async () => {
      try {
        const next = await navigator.wakeLock.request('screen')
        if (cancelled) void next.release()
        else lock = next
      } catch {
        // refused (low battery, unsupported): not critical
      }
    }
    void request()
    const onVisible = () => {
      if (document.visibilityState === 'visible') void request()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      void lock?.release()
    }
  }, [enabled])
}

/** An iPhone or an iPad (which calls itself a Mac). */
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
