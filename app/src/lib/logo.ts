/** The report prints a logo about 260 × 63 px large; three times that is sharp on paper and stays small to keep and sync. */
const MAX_W = 780
const MAX_H = 330

/** A picture file as a small PNG data URL (keeps transparency). Throws when it is not a picture the browser can read. */
export async function readLogo(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    // an SVG without its own size reports none
    const w = img.naturalWidth || MAX_W
    const h = img.naturalHeight || MAX_H
    const scale = Math.min(1, MAX_W / w, MAX_H / h)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(w * scale))
    canvas.height = Math.max(1, Math.round(h * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('No canvas')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(url)
  }
}
