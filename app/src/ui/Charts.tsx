/** Small hand-drawn SVG charts. Plain shapes print sharply and need no library. */

const W = 360
const H = 130
const PAD = { l: 38, r: 10, t: 14, b: 22 }

interface LineProps {
  /** One point per session. */
  points: { at: number; value: number }[]
  /** Text for an axis number, in the display unit. */
  format: (v: number) => string
  /** Text for a date under the axis. */
  formatDate: (ms: number) => string
  /** Spoken summary, since a picture has no text for a screen reader. */
  label: string
  /** Draw the line in from the left, its points appearing as it reaches them (the first view of a screen). */
  animate?: boolean
}

export function LineChart({ points, format, formatDate, label, animate = false }: LineProps) {
  if (points.length === 0) return null
  const values = points.map((p) => p.value)
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const t0 = points[0].at
  const t1 = points[points.length - 1].at
  const iw = W - PAD.l - PAD.r
  const ih = H - PAD.t - PAD.b
  const x = (at: number) => (t1 === t0 ? PAD.l + iw / 2 : PAD.l + ((at - t0) / (t1 - t0)) * iw)
  const y = (v: number) => (hi === lo ? PAD.t + ih / 2 : PAD.t + ih - ((v - lo) / (hi - lo)) * ih)
  const path = points.map((p, i) => (i === 0 ? 'M' : 'L') + x(p.at).toFixed(1) + ' ' + y(p.value).toFixed(1)).join(' ')
  return (
    <svg viewBox={'0 0 ' + W + ' ' + H} role="img" aria-label={label} className="block h-auto w-full">
      <line x1={PAD.l} x2={W - PAD.r} y1={PAD.t + ih} y2={PAD.t + ih} stroke="var(--border)" />
      <line x1={PAD.l} x2={W - PAD.r} y1={PAD.t} y2={PAD.t} stroke="var(--border)" strokeDasharray="3 3" />
      <text x={PAD.l - 6} y={PAD.t + 4} textAnchor="end" fontSize="10" fill="var(--text-muted)">
        {format(hi)}
      </text>
      {hi !== lo && (
        <text x={PAD.l - 6} y={PAD.t + ih + 3} textAnchor="end" fontSize="10" fill="var(--text-muted)">
          {format(lo)}
        </text>
      )}
      {points.length > 1 && (
        <path d={path} pathLength={1} className={animate ? 'chart-draw' : undefined} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      )}
      {points.map((p) => (
        <circle
          key={p.at + ':' + p.value}
          cx={x(p.at)}
          cy={y(p.value)}
          r="3.5"
          fill="var(--accent)"
          stroke="var(--surface)"
          strokeWidth="1.5"
          className={animate ? 'chart-dot' : undefined}
          // the line runs at an even pace from left to right (900 ms): a point shows up when it gets there
          style={animate ? { animationDelay: Math.round(((x(p.at) - PAD.l) / iw) * 900) + 'ms' } : undefined}
        />
      ))}
      <text x={PAD.l} y={H - 5} textAnchor="start" fontSize="10" fill="var(--text-muted)">
        {formatDate(t0)}
      </text>
      {t1 !== t0 && (
        <text x={W - PAD.r} y={H - 5} textAnchor="end" fontSize="10" fill="var(--text-muted)">
          {formatDate(t1)}
        </text>
      )}
    </svg>
  )
}

interface BarProps {
  bars: { label: string; value: number }[]
  format: (v: number) => string
  label: string
}

export function BarChart({ bars, format, label }: BarProps) {
  if (bars.length === 0) return null
  const hi = Math.max(...bars.map((b) => b.value), 1)
  const iw = W - PAD.l - PAD.r
  const ih = H - PAD.t - PAD.b
  const slot = iw / bars.length
  const bw = Math.min(28, slot * 0.7)
  // Print a date under every few bars only, so labels never collide
  const every = Math.ceil(bars.length / 8)
  return (
    <svg viewBox={'0 0 ' + W + ' ' + H} role="img" aria-label={label} className="block h-auto w-full">
      <line x1={PAD.l} x2={W - PAD.r} y1={PAD.t + ih} y2={PAD.t + ih} stroke="var(--border)" />
      <text x={PAD.l - 6} y={PAD.t + 4} textAnchor="end" fontSize="10" fill="var(--text-muted)">
        {format(hi)}
      </text>
      <text x={PAD.l - 6} y={PAD.t + ih + 3} textAnchor="end" fontSize="10" fill="var(--text-muted)">
        0
      </text>
      {bars.map((b, i) => {
        const h = (b.value / hi) * ih
        const cx = PAD.l + slot * i + slot / 2
        return (
          <g key={i}>
            {b.value > 0 && <rect x={cx - bw / 2} y={PAD.t + ih - h} width={bw} height={h} rx="2" fill="var(--accent)" />}
            {i % every === 0 && (
              <text x={cx} y={H - 5} textAnchor="middle" fontSize="9" fill="var(--text-muted)">
                {b.label}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}
