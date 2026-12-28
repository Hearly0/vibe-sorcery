// ── The End-Turn Wyrm's body, pose by pose, on its own pixel grid ──
//
// Standing still, it is the drawing below as it is. For the other poses nothing is ever rotated (turning pixels
// loses some and smears the teeth): the head is one of two drawings, tilted by sliding whole columns; the neck is
// drawn anew from the shoulders to the head; the wing and the legs are raised, beaten down or folded row by row.
// One outline goes around the whole. scene.ts plays the poses one after another.

export const DRAGON = [
  '...............HH',
  '.............HH......HH...........wwww',
  '............HH....HHHHH..........Wwwwwww',
  '...........HH...HHHH............WwwwwwWWwww',
  '..........HH...HHH.............WWwWwWwWWWWwww',
  '..........HH..HHH.............WWWwWwWWwWWWWWWwww',
  '.........HHDDHHH.............WWWwwWwWWwwWWWWWWWwww',
  '.......DDHHDDHHDD............WWWwWWwWWWwWWWWWWWWWWwww',
  '...DDDDDDDDDDDDDDD...........WWWwWWwWWWWwWWWWWWWWWWWwww',
  '..DDDDDDDDEEDDDDDD...........WWwwWWwwWWWwwWWWWWWWWWWWWWw',
  '..DmDDDDDDDDDDDDDD..........WWWwWWWWwWWWWwWWWWWW.WWWWW',
  '..DDDDDDDDDDDDDDDD..........WWWwWWWWwWWWWWwWWWW....WW',
  '..DDDDDDDDDDDDDDDD..........WWwwWWWWwWWWWWwwWWW',
  '..TmTmTmTmmmDDDDDD..........WWwWWWWWwWWW..WwWW',
  '..mmmmmmmmmmDDDDDDHH........WWwWWWWWwWWW...WwW',
  '...mmTmTmTmmDDDDDDHH........WwwWWWWWwWW.....Ww',
  '....DDDDDDDDbDDDDDDD........WwWWWWWWwW',
  '.....DDDDDDDbDDDDDDDHH......HwW.HWWWwW',
  '............bDDDDDDDHHD.H..HHw.HH...Hw',
  '............bBDDDDDDDDDHHDDDDDDDDD.HH.................H',
  '.............BBDDDDDDDDDDDDDDDDDDDDD..................HH',
  '.............BBbDDDDDDDDDDDDDDDDDDDDDD.HH............HHH',
  '..............BbBDDDDDDDDDDDDDDDDDDDDDDHH............HHH',
  '...............bBBDDDDDDDDDDDDDDDDDDDDDD.............HHH',
  '................BBbDDDDDDDDDDDDDDDDDDDDD...HH.......HHHHH',
  '.................BbBBDDDDDDDDDDDDDDDDDDDD..HH........HHHH',
  '..................bBBbBDDDDDDDDDDDDDDDDDDL...........DHH',
  '...................BBbBBDDDDDBbDDDDDDDDDDLL..........DDD',
  '...................BBbBBDDDbBBbBBDDDDDDDDLLD........DDD',
  '....................BbBBbBBbBBbBBbDDDDDDLLLDDD.....DDDD',
  '....................BLLLLLBbBBbBBbBDDDDDLLLDDDDDDDDDDD',
  '.....................LLLLLBbBBbBBbBDDDDLLLLDDDDDDDDDDD',
  '.....................LLLLLBbBBbBBbDDDDLLLLLDDDDDDDDDD',
  '.....................LLLLLBbBBbBBDDDLLLLLLDDDDDDDDDD',
  '.....................LLLLLBbBBbDDD.LLLLLL.DDDDDDDD',
  '.....................LLLLL..........LLLLL',
  '.....................LLLLL..........LLLLL',
  '...................LLLLLLL........LLLLLLLL',
  '...................LLLLLLL........LLLLLLLL',
  '...................C.C.C..........C.C.C.C',
]

/** The head alone, mouth shut: the drawing's own. */
const HEAD_SHUT = [
  '...............HH',
  '.............HH......HH',
  '............HH....HHHHH',
  '...........HH...HHHH',
  '..........HH...HHH',
  '..........HH..HHH',
  '.........HHDDHHH',
  '.......DDHHDDHHDD',
  '...DDDDDDDDDDDDDDD',
  '..DDDDDDDDEEDDDDDD',
  '..DmDDDDDDDDDDDDDD',
  '..DDDDDDDDDDDDDDDD',
  '..DDDDDDDDDDDDDDDD',
  '..TmTmTmTmmmDDDDDD',
  '..mmmmmmmmmmDDDDDD',
  '...mmTmTmTmmDDDDDD',
  '....DDDDDDDDDDDDDD',
  '.....DDDDDDDDDDDD',
]
/** The head, jaws open: same skull, the jaw swung down on its hinge, small teeth, a tongue. */
const HEAD_OPEN = [
  ...HEAD_SHUT.slice(0, 13),
  '..TmTmTmTmmDDDDDDD',
  '......mmmmmmDDDDDD',
  '.....mmmmmmmDDDDDD',
  '....mmmrrmmmDDDDDD',
  '...TmmrrrrmDDDDDD',
  '..DDTmTrrmDDDDDD',
  '..DDDDDTmDDDDDD',
  '...DDDDDDDDDDD',
  '.....DDDDDDD',
]

/** What a pose changes from the wyrm standing still, in cells of the drawing. */
export type Pose = {
  /** Where the neck meets the head; without it, the drawing's own neck and head. */
  head?: { x: number; y: number }
  /** Rows the snout goes up (negative: down) for one column: the head's tilt. */
  tilt?: number
  open?: boolean
  shut?: boolean
  /** The head turned away, looking behind. */
  away?: boolean
  /** The wing's height: 1 raised, 0 flat, negative beating down. */
  wing?: number
  /** No spines on the neck: lying down, they would touch the horns. */
  bare?: boolean
  /** The body lowered on its bent legs. */
  low?: number
}

/** Empty cells around the drawing, for what a pose sticks out. */
export const MARGIN = 16

const COLS = Math.max(...DRAGON.map(r => r.length))
const FEET = DRAGON.length
const cell = (x: number, y: number) => DRAGON[y]?.[x] ?? '.'

type Part = 'front' | 'wing' | 'legs' | 'body'
function partAt(x: number, y: number): Part {
  if (y <= 18 && x >= 26) return 'wing'
  if (y <= 18 || (y <= 23 && x <= 21)) return 'front'
  if (y >= 34 && x < 45) return 'legs'
  return 'body'
}

/** The spot of the head's drawing that sits on the end of the neck. */
const NAPE = { x: 14, y: 14 }
/** Columns between the nape and the foot of the horns. */
const HORNS = 2
const SHOULDER = { x: 22, y: 25 }
const WING_ROOT = 18

/** The wyrm in a pose, as a grid of the drawing's own letters, MARGIN cells wider on the sides and the top. */
export function wyrmPose(p: Pose = {}): string[] {
  const w = COLS + 2 * MARGIN
  const h = FEET + MARGIN
  const out: string[][] = Array.from({ length: h }, () => Array<string>(w).fill('.'))
  const put = (x: number, y: number, c: string) => {
    const row = out[Math.round(y) + MARGIN]
    if (row && c !== '.' && x + MARGIN >= 0 && x + MARGIN < w) row[Math.round(x) + MARGIN] = c
  }
  const low = p.low ?? 0
  const wing = p.wing ?? 1
  const copy = (part: Part, from: (x: number, y: number) => number) => {
    for (let y = -MARGIN; y < FEET; y++) {
      for (let x = 0; x < COLS; x++) {
        const sy = Math.round(from(x, y))
        if (partAt(x, sy) === part) put(x, y, cell(x, sy))
      }
    }
  }
  const drawWing = () => copy('wing', (_, y) => WING_ROOT + (y - low - WING_ROOT) / wing)
  const legs = FEET - 34
  // the legs fold under the body: their rows are squeezed, the feet stay where they are
  copy('legs', (_, y) => FEET - 1 - ((FEET - 1 - y) * legs) / Math.max(1, legs - low))
  if (wing > 0) drawWing()
  copy('body', (_, y) => y - low)
  if (p.head) {
    // the belly and the front leg stay in front of the neck
    neck(p.head, { x: SHOULDER.x, y: SHOULDER.y + low }, (x, y, c) => {
      const under = partAt(x, y - low) === 'body' ? cell(x, y - low) : '.'
      if (p.bare && c === 'H') return
      if (under === '.' || (y - low < 27 && !(x >= 22 && c !== 'D'))) put(x, y, c)
    })
    head(p, p.head, put)
  } else copy('front', (_, y) => y - low)
  if (wing < 0) drawWing()
  return out.map(r => r.join(''))
}

/** The neck, one thick curve from the shoulders to the head: scales, the pale throat in front, spines behind. */
function neck(to: { x: number; y: number }, from: { x: number; y: number }, put: (x: number, y: number, c: string) => void): void {
  const bend = { x: to.x + 0.2 * (from.x - to.x), y: to.y + 0.7 * (from.y - to.y) }
  const N = 80
  const line: { x: number; y: number; nx: number; ny: number; r: number; run: number }[] = []
  let run = 0
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const x = (1 - t) ** 2 * from.x + 2 * t * (1 - t) * bend.x + t * t * to.x
    const y = (1 - t) ** 2 * from.y + 2 * t * (1 - t) * bend.y + t * t * to.y
    const dx = 2 * (1 - t) * (bend.x - from.x) + 2 * t * (to.x - bend.x)
    const dy = 2 * (1 - t) * (bend.y - from.y) + 2 * t * (to.y - bend.y)
    const len = Math.hypot(dx, dy) || 1
    const last = line[i - 1]
    if (last) run += Math.hypot(x - last.x, y - last.y)
    line.push({ x, y, nx: dy / len, ny: -dx / len, r: 5.6 - 1.7 * t, run })
  }
  for (let y = -MARGIN; y < FEET; y++) {
    for (let x = -MARGIN; x < COLS; x++) {
      let best = line[0] as (typeof line)[number]
      let d = Infinity
      for (const q of line) {
        const e = Math.hypot(x - q.x, y - q.y)
        if (e < d) {
          d = e
          best = q
        }
      }
      const side = (x - best.x) * best.nx + (y - best.y) * best.ny
      if (d <= best.r) put(x, y, side > best.r - 2.6 ? (Math.floor(best.run) % 3 === 0 ? 'b' : 'B') : 'D')
      else if (side < 0 && d <= best.r + 1.7 && best.run > 4 && best.run < run - 8 && Math.floor(best.run) % 5 < 2) put(x, y, 'H')
    }
  }
}

/** The head at the end of the neck, tilted by sliding its columns up or down. */
function head(p: Pose, to: { x: number; y: number }, put: (x: number, y: number, c: string) => void): void {
  const rows = p.open ? HEAD_OPEN : HEAD_SHUT
  const tilt = p.tilt ?? 0
  const each = (paint: (x: number, y: number, c: string) => void) =>
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        let c = row[x] as string
        if (c === '.') continue
        const ahead = NAPE.x - x
        // the horns move as one piece; in a tilted shut mouth, one row of teeth only: two would run into each other
        const slide = Math.round((c === 'H' ? HORNS : ahead) * tilt)
        if (tilt !== 0 && !p.open && c === 'T' && y > 13) c = 'm'
        // a shut eye: one line, a little longer than the open eye
        if (p.shut && (c === 'E' || (y === 9 && x === 9))) c = 'm'
        paint(to.x + (p.away ? ahead : -ahead), to.y + (y - NAPE.y) - slide, c)
      }
    })
  // turned over its own shoulder, the head keeps a dark edge, or it would melt into the neck and the wing
  if (p.away) {
    each((x, y) => {
      if (x < to.x + 1) return
      for (const [dx, dy] of [[1, 0], [0, 1], [0, -1]] as const) put(x + dx, y + dy, 'k')
    })
  }
  each(put)
}

/** The poses the scene plays. */
export const POSES = {
  stand: {},
  flyUp: { wing: 1.1, head: { x: 11, y: 16 } },
  flyMid: { wing: 0.35, head: { x: 11, y: 15 } },
  flyDown: { wing: -0.75, head: { x: 11, y: 14 } },
  land: { low: 4, wing: 0.6, head: { x: 12, y: 21 }, tilt: -0.25 },
  roar: { head: { x: 15, y: 13 }, open: true, tilt: 0.3 },
  breath: { head: { x: 9, y: 17 }, open: true },
  hurt: { head: { x: 16, y: 14 }, tilt: 0.35, shut: true },
  away: { head: { x: 14, y: 11 }, away: true, shut: true, tilt: -0.1 },
  stagger: { low: 3, wing: 0.6, head: { x: 10, y: 21 }, tilt: -0.25, shut: true },
  drop: { low: 5, wing: 0.3, head: { x: 8, y: 28 }, tilt: -0.25, shut: true },
  down: { low: 5, wing: -0.4, head: { x: 7, y: 36 }, shut: true, bare: true },
} satisfies Record<string, Pose>
export type PoseName = keyof typeof POSES

const drawn = new Map<PoseName, string[]>()
/** A named pose's grid, worked out once. */
export function poseRows(name: PoseName): string[] {
  let rows = drawn.get(name)
  if (!rows) drawn.set(name, (rows = wyrmPose(POSES[name])))
  return rows
}
