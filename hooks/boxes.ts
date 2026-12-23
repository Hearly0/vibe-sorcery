// ── Pixel boxes → one short path ─────────────────────────────────────────────
//
// Everything in the scene is made of small boxes, one path per colour. The pane refuses an Svg over 131072
// characters, and two biomes crossfading under a swarm went past it: this writes the same surface in far fewer.

export type PixelBox = { x: number; y: number; w: number; h: number }

const n2 = (v: number) => +v.toFixed(2)
/** Two numbers side by side: a minus sign is separator enough. */
const pair = (a: number, b: number) => `${a}${b < 0 ? '' : ' '}${b}`

/**
 * The `d` of one colour's boxes, for a fill. Boxes standing side by side on the same line become one outline
 * (a skyline: up, along each top, down), each outline is placed from the end of the last, and the fill closes
 * them. The painted surface is exactly the boxes'.
 */
export function boxPath(boxes: readonly PixelBox[]): string {
  const list = boxes
    .map(b => ({ x: n2(b.x), w: n2(b.w), h: n2(b.h), foot: n2(b.y + b.h) }))
    .filter(b => b.w > 0 && b.h > 0)
    .sort((a, b) => a.foot - b.foot || a.x - b.x)
  let d = ''
  let px = 0
  let py = 0
  for (let i = 0; i < list.length; ) {
    const first = list[i]!
    d += d === '' ? `M${pair(first.x, first.foot)}` : `m${pair(n2(first.x - px), n2(first.foot - py))}`
    let top = 0
    let end = first.x
    let run = 0
    while (i < list.length && list[i]!.foot === first.foot && list[i]!.x === end) {
      const b = list[i]!
      if (b.h !== top) {
        if (run > 0) d += `h${n2(run)}`
        run = 0
        d += `v${n2(top - b.h)}`
        top = b.h
      }
      run += b.w
      end = n2(end + b.w)
      i++
    }
    d += `h${n2(run)}v${top}`
    px = end
    py = first.foot
  }
  return d
}

/** Boxes grouped by colour, then one path each. */
export function boxes(): { put: (x: number, y: number, w: number, h: number, c: string) => void; svg: () => string } {
  const m = new Map<string, PixelBox[]>()
  return {
    put: (x, y, w, h, c) => {
      if (w <= 0 || h <= 0) return
      const list = m.get(c)
      if (list) list.push({ x, y, w, h })
      else m.set(c, [{ x, y, w, h }])
    },
    svg: () => [...m].map(([c, list]) => `<path d="${boxPath(list)}" fill="${c}"/>`).join(''),
  }
}
