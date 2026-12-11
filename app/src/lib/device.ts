import { useEffect } from 'react'

let audio: AudioContext | null = null

/** Two short beeps. Works only while the app is open; the first tap of the session unlocks audio. */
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
