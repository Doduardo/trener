import { decimalMark } from '../i18n'
/** Share a file with the phone's own share sheet (save to Files, Drive, mail...). Where that is not possible it returns false. */
export function canShareFile(file: File): boolean {
  try {
    return typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })
  } catch {
    return false
  }
}

/** 'shared' when the person picked a place, 'cancelled' when they closed the sheet. Throws on a real failure. */
export async function shareFile(file: File): Promise<'shared' | 'cancelled'> {
  try {
    await navigator.share({ files: [file], title: file.name })
    return 'shared'
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'
    throw e
  }
}

/** Save through the browser's download. */
export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Give the browser a moment to start the download before the address goes away
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function fmtBytes(n: number): string {
  if (n < 1024) return n + ' B'
  if (n < 1024 * 1024) return Math.round(n / 1024) + ' kB'
  return (n / 1024 / 1024).toFixed(1).replace('.', decimalMark()) + ' MB'
}
