import { t } from '../i18n'
export type Point = { label: string; value: number; pr?: boolean }

/**
 * Plain SVG so it stays sharp when printed into a report PDF.
 * No hover-only information: every value is also in the table under "Zobraziť tabuľku".
 */
export function LineChart({ points, unit, summary }: { points: Point[]; unit: string; summary: string }) {
  const W = 320
  const H = 150
  const pad = { l: 36, r: 12, t: 12, b: 22 }
  if (points.length === 0) {
    return <p className="rounded-md bg-surface-2 p-4 text-sm text-muted">{t('V tomto období nie sú žiadne dáta.')}</p>
  }
  const values = points.map((p) => p.value)
  let lo = Math.min(...values)
  let hi = Math.max(...values)
  if (lo === hi) {
    lo -= 1
    hi += 1
  }
  const x = (i: number) => (points.length === 1 ? (W + pad.l - pad.r) / 2 : pad.l + (i * (W - pad.l - pad.r)) / (points.length - 1))
  const y = (v: number) => pad.t + ((hi - v) * (H - pad.t - pad.b)) / (hi - lo)
  const path = points.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.value).toFixed(1)).join(' ')

  return (
    <figure className="report-page">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} className="w-full">
        {[lo, (lo + hi) / 2, hi].map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="var(--border)" strokeWidth="1" strokeDasharray="3 4" />
            <text x={pad.l - 6} y={y(v) + 4} textAnchor="end" fontSize="10" fill="var(--text-muted)" className="tnum">
              {Math.round(v * 10) / 10}
            </text>
          </g>
        ))}
        {points.length > 1 && (
          <path d={path + ' L' + x(points.length - 1).toFixed(1) + ' ' + y(lo).toFixed(1) + ' L' + x(0).toFixed(1) + ' ' + y(lo).toFixed(1) + ' Z'} fill="var(--accent-line)" fillOpacity="0.1" />
        )}
        {points.length > 1 && <path d={path} fill="none" stroke="var(--accent-line)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={x(i)} cy={y(p.value)} r={p.pr ? 5 : 3.5} fill={p.pr ? 'var(--pr)' : 'var(--accent-line)'} stroke="var(--surface)" strokeWidth="1.5" />
          </g>
        ))}
        <text x={pad.l} y={H - 6} fontSize="10" fill="var(--text-muted)">{points[0].label}</text>
        {points.length > 1 && (
          <text x={W - pad.r} y={H - 6} fontSize="10" textAnchor="end" fill="var(--text-muted)">
            {points[points.length - 1].label}
          </text>
        )}
      </svg>
      <details className="no-print mt-1 text-sm">
        <summary className="min-h-11 cursor-pointer py-2 text-accent-text">{t('Zobraziť tabuľku')}</summary>
        <table className="tnum w-full text-left">
          <tbody>
            {points.map((p, i) => (
              <tr key={i} className="border-t border-border">
                <th scope="row" className="py-1 font-normal text-muted">{p.label}</th>
                <td className="py-1">{p.value} {unit}{p.pr ? ' (PR)' : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
