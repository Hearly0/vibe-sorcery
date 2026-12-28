import type { FoeActs } from './foe-acts'
import { edit, gap, over, right, swap } from './poses'
import type { Rows } from './poses'

// ── The Summoned Familiar: a small spirit carrying a light ───────────────────

type Mats = Record<string, string | [string, string, string]>

const FL = 3
/** Turned toward the hero: the face on the left, the tail behind. */
const BODY = [
  '..F.......F',
  '..FF.....FF',
  '..FFFFFFFFFF',
  '.FFFFFFFFFFFF',
  '.FWeFFFWeFFFF',
  '.FeeFFFeeFFFF',
  'FFeeFFFeeFFFF',
  'FFFFmmFFFFFFF',
  '.FFFFFFFFFFF',
  '...FFFFFFFFFF',
  '...FFFFFFFFFFF',
  '...FFFFFFFFFF',
  '....FFFFFFFF',
  '.....FFFFF',
]
const TAIL_UP = ['.FF', '..FF', '..FF', '.FFF', 'FFF', 'FF']
const TAIL_OUT = ['....F', '...FF', '.FFFF', 'FFFF', 'FF']
const TAIL_LOW = ['FF', 'FFFF', '.FFFF', '...FF', '....F']
const LIGHT = ['.oo.', 'oWoo', 'oooo', '.oo.']
const GLOW = ['..l..', '.ooo.', 'loWol', '.ooo.', '..l..']
const PAWS = ['FF', 'FF']

const tailed = (body: Rows, tail: Rows, y: number): string[] => {
  const g = right(body, FL).map(r => r.padEnd(FL + 18, '.').split(''))
  tail.forEach((r, i) => [...r].forEach((c, x) => {
    const row = g[y + i]
    if (c !== '.' && row && row[FL + 13 + x] === '.') row[FL + 13 + x] = c
  }))
  return g.map(r => r.join('').replace(/\.+$/, ''))
}
const holding = (body: Rows, light: Rows, x: number, y: number): string[] => over(over(body, light, x, y), PAWS, FL + 1, 10)

const BLINK = edit(BODY, { 4: '.FFFFFFFFFFFF', 5: '.FFFFFFFFFFFF', 6: 'FFeeFFFeeFFFF' })
const A = holding(tailed(BODY, TAIL_UP, 5), LIGHT, 0, 9)
const B = holding(tailed(BODY, TAIL_OUT, 6), GLOW, 0, 8)
const C = holding(tailed(BLINK, TAIL_OUT, 6), LIGHT, 0, 9)
const HURT = over(
  tailed(edit(BODY, { 4: '.FeFFFFFeFFFF', 5: '.FFeFFFeFFFFF', 6: 'FFeFFFFFeFFFF', 7: 'FFFmmmFFFFFFF', 8: '.FFFmFFFFFFF' }), TAIL_LOW, 9),
  swap(LIGHT, { o: 'u', W: 'u' }),
  0,
  10,
)
/** The light swells over its head, then leaves its paws. */
const ORB = ['..ll..', '.oooo.', 'loWWol', 'looool', '.oooo.', '..ll..']
const RAISE = over(over([...gap(6), ...tailed(BODY, TAIL_LOW, 9)], ORB, FL + 3, 0), ['FF.....FF'], FL + 2, 5)
const THROWN = over(tailed(edit(BODY, { 7: 'FFFmmmFFFFFFF', 8: '.FFmmmFFFFFF' }), TAIL_UP, 5), ['FFFF', 'FFFF'], FL - 2, 10)

const SPARK = [...right(['.l.', 'lWl', '.l.'], FL + 5), ...gap(6)]
const BLOOM = [...right(['...ll...', '..llll..', '.llWWll.', 'llWWWWll', 'llWWWWll', '.llWWll.', '..llll..', '...ll...'], FL + 2), ...gap(3)]
/** Made of light, before it has a face. */
const SHAPE = swap(tailed(BODY, TAIL_UP, 5), { F: 'L', W: 'L', e: 'L', m: 'L' })
const WISP = [...right(['.......L', '.....LL', '....LLLL', '...LLLLLL', '...LLL.LLL', '....LLLLL', '.....LL.L', '......L'], FL), ...gap(3)]
const TRAIL = [...right(['......l', '.....l', '......L', '.....LL', '......L'], FL), ...gap(4)]

/** Every pose in one grid, so that turning them over keeps them in line; it faces the monsters, on the right. */
const GRID = FL + 19
const turned = (rows: Rows): string[] => rows.map(r => r.padEnd(GRID, '.').split('').reverse().join('').replace(/\.+$/, ''))

export const FAMILIAR_ROWS = turned(A)

export const FAMILIAR_MATS: Mats = {
  F: ['#e4fbff', '#7ad4f6', '#3a78c0'],
  L: '#c8f4ff',
  e: '#0d1430',
  W: '#ffffff',
  m: '#0d1430',
  o: '#e8845c',
  l: '#ffc09a',
  u: '#8a5a50',
  z: '#24508a',
}

const IDLE = turned(A)
const HOVER = turned(B)
const LIT = turned(RAISE)
const MADE = turned(SHAPE)
const STAR = turned(SPARK)
const FLARE = turned(BLOOM)

/** How a familiar comes, floats, throws its light and leaves, its work done. */
export const FAMILIAR_ACTS: FoeActs = {
  enter: [STAR, FLARE, MADE],
  move: [
    [IDLE, 36, 0],
    [HOVER, 24, 1],
    [HOVER, 24, 2],
    [turned(C), 6, 1],
    [IDLE, 10, 1],
  ],
  beat: 1.3,
  hurt: turned(HURT),
  strike: [LIT, turned(THROWN)],
  reach: turned(right(ORB, FL + 3)),
  die: [LIT, MADE, FLARE, STAR],
  dieAt: [0, 0.5, 0.66, 0.8],
  goes: 'up',
  left: 0,
}
/** Its work cut short: the light goes out, and the spirit goes back to smoke. */
export const FAMILIAR_LOST: Pick<FoeActs, 'die' | 'dieAt'> = { die: [FAMILIAR_ACTS.hurt, turned(WISP), turned(TRAIL)], dieAt: [0, 0.45, 0.62] }
/** Its size on the grid. */
export const FAMILIAR_W = GRID
