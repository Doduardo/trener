import type { Unit } from '../data/core'
import { toDisplay } from '../data/core'
import type { ExerciseProgress, Report } from '../data/report'
import { fmtDayMonth, fmtSetTime, fmtVolume, plural } from '../lib/format'
import { t } from '../i18n'
import { exName, muscleLabel } from '../i18n/exercises'
import { WORD, WORD_RED } from './wordmark'
import { bodySvg, FULL, partLoad, type BodyPart, type Shape } from './muscleMap'

export interface WeekImageInput {
  client: string
  /** calendar day number of the Monday */
  monday: number
  done: number
  goal: number
  streak: number
  report: Report
  muscles: Record<string, number>
  unit: Unit
}

const W = 1080
const H = 1350
const PAD = 84

/** The colours of the app as the screen shows them now, resolved to something a canvas can paint. */
function colours() {
  const probe = document.createElement('span')
  document.body.appendChild(probe)
  const read = (v: string) => {
    probe.style.color = `var(${v})`
    return getComputedStyle(probe).color
  }
  const c = { bg: read('--bg'), surface: read('--surface'), text: read('--text'), muted: read('--text-muted'), border: read('--border'), accent: read('--accent-line'), pr: read('--pr-text'), marble: read('--marble'), line: read('--marble-line'), hair: read('--marble-hair'), cloth: read('--marble-cloth') }
  probe.remove()
  return c
}

const heading = (px: number) => `600 ${px}px 'Cinzel Variable', Cinzel, serif`
const body = (px: number, weight = 500) => `${weight} ${px}px 'Inter Variable', Inter, system-ui, sans-serif`

/** Text cut with an ellipsis to fit `max` pixels. */
function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text
  let s = text
  while (s.length > 1 && ctx.measureText(s + '…').width > max) s = s.slice(0, -1)
  return s + '…'
}

function headline(e: ExerciseProgress, unit: Unit): string {
  if (e.metric === 'weight' && e.bestWeightKg != null) return toDisplay(e.bestWeightKg, unit) + ' ' + unit
  if (e.metric === 'duration' && e.bestDurationS != null) return fmtSetTime(e.bestDurationS)
  if (e.bestReps != null) return e.bestReps + ' ' + plural(e.bestReps, 'opakovanie', 'opakovania', 'opakovaní')
  return ''
}

function loadImage(svg: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  })
}

/** A picture of the week to send to the client: workouts against the goal, records and the muscles worked. PNG. */
export async function weekImage(input: WeekImageInput): Promise<Blob> {
  await Promise.all([document.fonts.load(heading(64)), document.fonts.load(body(32))]).catch(() => {})
  const c = colours()
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = c.bg
  ctx.fillRect(0, 0, W, H)
  ctx.textBaseline = 'alphabetic'

  // header: the brand mark, the week
  ctx.fillStyle = c.accent
  ctx.fillRect(PAD, 172, 80, 4)
  ctx.fillStyle = c.text
  ctx.save()
  ctx.translate(PAD, 150)
  ctx.scale(0.41, 0.41)
  for (const d of WORD) ctx.fill(new Path2D(d))
  ctx.fillStyle = c.accent
  ctx.fill(new Path2D(WORD_RED))
  ctx.restore()
  ctx.fillStyle = c.muted
  ctx.font = body(26, 600)
  ctx.textAlign = 'right'
  ctx.fillText((t('Týždeň') + ' ' + fmtDayMonth(input.monday) + ' – ' + fmtDayMonth(input.monday + 6)).toUpperCase(), W - PAD, 150)
  ctx.textAlign = 'left'

  ctx.fillStyle = c.text
  ctx.font = heading(72)
  ctx.fillText(fit(ctx, input.client, W - 2 * PAD), PAD, 264)

  // workouts against the goal
  ctx.font = heading(170)
  ctx.fillStyle = c.text
  const doneText = String(input.done)
  ctx.fillText(doneText, PAD, 470)
  const dw = ctx.measureText(doneText).width
  ctx.font = heading(96)
  ctx.fillStyle = c.muted
  ctx.fillText('/ ' + input.goal, PAD + dw + 16, 470)
  ctx.font = body(34)
  ctx.fillText(input.done >= input.goal ? t('Cieľ týždňa splnený') : t('tréningov zo cieľa'), PAD, 524)
  if (input.streak > 0) {
    ctx.font = body(34, 600)
    ctx.fillStyle = c.muted
    ctx.textAlign = 'right'
    ctx.fillText(input.streak + ' ' + plural(input.streak, 'týždeň', 'týždne', 'týždňov') + ' ' + t('po sebe'), W - PAD, 524)
    ctx.textAlign = 'left'
  }
  const slots = Math.max(input.goal, input.done)
  const gap = 12
  const sw = (W - 2 * PAD - gap * (slots - 1)) / slots
  for (let i = 0; i < slots; i++) {
    ctx.fillStyle = i < input.done ? c.accent : c.surface
    ctx.fillRect(PAD + i * (sw + gap), 560, sw, 14)
  }

  // the week in numbers
  const a = input.report.attendance
  const stats: [string, string][] = [[t('Série'), String(a.totalSets)]]
  if (a.volumeKg > 0) stats.push([t('Objem'), fmtVolume(a.volumeKg, input.unit)])
  stats.forEach(([label, value], i) => {
    const x = PAD + i * 300
    ctx.font = body(26, 600)
    ctx.fillStyle = c.muted
    ctx.fillText(label.toUpperCase(), x, 652)
    ctx.font = heading(54)
    ctx.fillStyle = c.text
    ctx.fillText(value, x, 716)
  })

  // records, then the muscles
  const records = input.report.exercises.filter((e) => e.records > 0).slice(0, 3)
  let y = 800
  if (records.length > 0) {
    ctx.font = body(26, 600)
    ctx.fillStyle = c.pr
    ctx.fillText(t('Nové rekordy').toUpperCase(), PAD, y)
    y += 56
    for (const e of records) {
      const value = headline(e, input.unit)
      ctx.font = body(34, 600)
      ctx.fillStyle = c.pr
      ctx.textAlign = 'right'
      ctx.fillText(value, W - PAD, y)
      const vw = ctx.measureText(value).width
      ctx.textAlign = 'left'
      ctx.fillStyle = c.text
      ctx.fillText(fit(ctx, exName(e.exercise.name), W - 2 * PAD - vw - 32), PAD, y)
      y += 58
    }
    y += 24
  }

  const rows = Object.entries(input.muscles).sort((p, q) => q[1] - p[1])
  if (rows.length > 0 && y < H - 300) {
    ctx.font = body(26, 600)
    ctx.fillStyle = c.muted
    ctx.fillText(t('Svaly za posledných 7 dní').toUpperCase(), PAD, y)
    const load = partLoad(input.muscles)
    const paint = (side: Map<BodyPart, number>) => ({ part, tone }: Shape) => {
      if (!part) return c[tone ?? 'marble']
      const n = side.get(part) ?? 0
      if (n <= 0) return c.marble
      const share = Math.round(35 + 65 * Math.min(1, n / FULL))
      return `color-mix(in srgb, ${c.accent} ${share}%, ${c.marble})`
    }
    const fh = Math.min(300, H - 90 - (y + 24))
    const fw = (fh * 52) / 72
    const [front, back] = await Promise.all([
      loadImage(bodySvg(false, paint(load.front), { w: fw * 2, h: fh * 2 })),
      loadImage(bodySvg(true, paint(load.back), { w: fw * 2, h: fh * 2 })),
    ])
    ctx.drawImage(front, PAD, y + 24, fw, fh)
    ctx.drawImage(back, PAD + fw + 16, y + 24, fw, fh)
    let ly = y + 80
    const lx = PAD + 2 * fw + 64
    for (const [m, n] of rows.slice(0, 5)) {
      ctx.font = body(32)
      ctx.fillStyle = c.text
      ctx.fillText(fit(ctx, muscleLabel(m), W - PAD - lx - 160), lx, ly)
      ctx.fillStyle = c.muted
      ctx.textAlign = 'right'
      ctx.fillText(n + ' ' + plural(n, 'séria', 'série', 'sérií'), W - PAD, ly)
      ctx.textAlign = 'left'
      ly += 52
    }
  }

  ctx.font = body(24)
  ctx.fillStyle = c.muted
  ctx.fillText(t('Tréningový denník SOKRATES'), PAD, H - 56)

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no image'))), 'image/png'))
}
