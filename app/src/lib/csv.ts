/** Parse CSV text into rows of cells. Handles quotes, doubled quotes, commas or semicolons, a BOM and CRLF. */
export function parseCsv(text: string): string[][] {
  const t = text.replace(/^﻿/, '')
  // The first line decides the separator: whichever of , or ; shows up more often outside quotes
  const firstLine = t.split(/\r?\n/, 1)[0] ?? ''
  let commas = 0
  let semis = 0
  let inQuotes = false
  for (const c of firstLine) {
    if (c === '"') inQuotes = !inQuotes
    else if (!inQuotes && c === ',') commas++
    else if (!inQuotes && c === ';') semis++
  }
  const sep = semis > commas ? ';' : ','

  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!
    if (quoted) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          field += '"'
          i++
        } else quoted = false
      } else field += c
    } else if (c === '"') quoted = true
    else if (c === sep) {
      row.push(field)
      field = ''
    } else if (c === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else if (c !== '\r') field += c
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.length > 1 || (r[0] ?? '') !== '')
}
