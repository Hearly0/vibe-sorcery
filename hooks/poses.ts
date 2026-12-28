// ── Tools for drawing the monsters' poses: rows of letters, laid on one another ──

export type Rows = readonly string[]

/** Lays `top` over `base` at (dx, dy), with a line of `z` where they touch. */
export function over(base: Rows, top: Rows, dx: number, dy: number, line = 'z'): string[] {
  const h = Math.max(base.length, top.length + dy)
  const w = Math.max(...base.map(r => r.length), ...top.map(r => r.length + dx))
  const g = Array.from({ length: h }, (_, y) => (base[y] ?? '').padEnd(w, '.').split(''))
  const cells: [number, number, string][] = []
  top.forEach((r, y) => [...r].forEach((c, x) => c !== '.' && cells.push([x + dx, y + dy, c])))
  for (const [x, y] of cells)
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const row = g[y + b]
      if (row && row[x + a] !== undefined && row[x + a] !== '.') row[x + a] = line
    }
  for (const [x, y, c] of cells) (g[y] as string[])[x] = c
  return g.map(r => r.join(''))
}
export const swap = (rows: Rows, map: Record<string, string>): string[] => rows.map(r => r.replace(/./g, c => map[c] ?? c))
export const right = (rows: Rows, n: number): string[] => rows.map(r => (r ? '.'.repeat(n) + r : ''))
export const down = (rows: Rows, n: number): string[] => [...Array.from({ length: n }, () => ''), ...rows]
/** Some rows changed, the others kept. */
export const edit = (rows: Rows, by: Record<number, string>): string[] => rows.map((r, y) => by[y] ?? r)
/** Empty rows. */
export const gap = (n: number): string[] => Array.from({ length: n }, () => '')
export const mirror = (rows: Rows): string[] => {
  const w = Math.max(...rows.map(r => r.length))
  return rows.map(r => r.padEnd(w, '.').split('').reverse().join(''))
}
