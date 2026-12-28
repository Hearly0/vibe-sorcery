import type { FoeActs } from './foe-acts'
import { down, edit, gap, mirror, over, right, swap } from './poses'
import type { Rows } from './poses'

// ── The Merge Conflict: two goblins pulling on the same file ─────────────────

type Mats = Record<string, string | [string, string, string]>

/** The calm one, sure his version is right. */
const GREEN = ['...GGGGG...', '..GGGGGGG..', 'GGGGGGGGGGG', '.GeeeGeeeG.', '..GGGGGGG..', '..GeGGGeG..', '...GeeeG...', '..VVVVVVV..', '.VVVVVVVVV', '.VVVVVVVGGG', '.VVVVVVV...', '..VVVVVVV..', '..JJJJJJJ..', '..JJ...JJ..', '..JJ...JJ..', '.WWW...WWW.']
/** The angry one, sure of his. */
const RED = ['...RRRRR...', '..RRRRRRR..', 'RRbRRRRRbRR', '.RRbbRbbRR.', '..eERReER..', '..RRRRRRR..', '..mTmTmTR..', '..TmTmTmR..', 'UUUUUUUUUU.', 'RRRUUUUUUU.', '...UUUUUUU.', '..UUUUUUU..', '..QQQQQQQ..', '.QQ...QQ...', 'QQ.....QQ..', 'WWW...WWW..']
const FILE = ['ppppppp...', 'pppppppp..', 'pggpyppppp', 'ppppyprrrp', 'pgggpypppp', 'ppppyprrrp', 'pggpyppppp', 'ppppyprrpp', 'pgggpypppp', 'pppppppppp']
const FILE_L = ['pppp', 'ppppp', 'pggp', 'pppp', 'pgggp', 'pppp', 'pggp', 'pppp', 'pgggp', 'pppp']
const FILE_R = ['..ppp', '.pppp', '.ppppp', '.prrrp', '..pppp', '.prrrp', '.ppppp', '.prrpp', '..pppp', '.ppppp']

const GX = 4
/** The feet stay, the rest leans by `n` cells. */
const lean = (rows: Rows, n: number): string[] => rows.map((r, y) => (y < 13 ? '.'.repeat(n) + r : `.${r}`))
const tug = (n: number, green: Rows = GREEN, red: Rows = RED): string[] =>
  over(over(right(down(FILE, 4), GX + 9 + n), lean(green, n), GX - 1, 0), lean(red, n), GX + 18, 0)

const WINCE_G = edit(GREEN, { 3: '.GeGGGGGeG.', 4: '..GeGGGeG..', 5: '..eGGGGGe..', 6: '...eeeee...' })
const WINCE_R = edit(RED, { 3: '.RbRRRRRbRR', 4: '..RbRRRbR..', 5: '..bRRRRRb..', 6: '..mmmmmmR..', 7: '..mmmmmmR..' })

/** For once they agree: the file in a ball, over the green one's head, then on the hero. */
const BALL = ['.pppp', 'ppgpppp', 'pppprpp', 'pyppppp', '.ppyppp', '..ppp']
const SURE_G = edit(GREEN, { 3: '.GeeGGGeeG.', 4: '.GeeGGGeeG.', 5: '..GeeeeeG..', 6: '..GGeeeGG..' })
const NO_ARM_G = edit(SURE_G, { 8: '..VVVVVVV', 9: '..VVVVVVV', 10: '..VVVVVVV' })
const POINT_R = edit(RED, { 8: 'RRRUUUUUUU.', 9: 'RRRUUUUUUU.' })
const RAISE = over(
  over(over(right(gap(22), 0), NO_ARM_G, GX, 6), ['GG.......GG', 'GG.......GG', 'GG.......GG', '.GG.....GG.', '.VV.....VV.', '.VV.....VV.', '.VV.....VV.', '.VVV...VVV.'], GX, 6),
  BALL,
  GX + 2,
  0,
)
const RAISE_BOTH = over(RAISE, POINT_R, GX + 14, 6)
const THROWN = over(over(right(NO_ARM_G, GX), ['GGGVVVV', 'GGGVVVV'], GX - 4, 8), POINT_R, GX + 14, 0)

/** The file gives: each keeps his half and goes over backwards. */
const RIP = over(
  over(
    over(over(right(gap(16), 0), FILE_L, GX + 7, 4), WINCE_G, GX - 2, 0),
    FILE_R,
    GX + 18,
    4,
  ),
  WINCE_R,
  GX + 22,
  0,
)
const SIT = ['...GGGGG', '..GGGGGGG', 'GGGGGGGGGGG', '.GeGGGGGeG', '.GeGGGGGeG', '..GGGGGGG', '..GGeeeGG', '...GeeeG', '..VVVVVVV', '.VVVVVVVVV', '.VVVVVVVGGG', '.VVVVVVJJJJJWW', '..JJJJJJJJJJWWW', '..JJJJJJJJJJWWW']
const LIE = ['..GGGG', '.GeGGGG.VVVV', '.GeGGGGVVVVVVJJJ.WW', 'GGGGeGGVVVVVVJJJJWW', '.GeGeGGVVVVVVJJJJWW', '.GeGGGGGGGVVVJJJ', '..GGGG']
const asRed = (rows: Rows): string[] => swap(mirror(rows), { G: 'R', V: 'U', J: 'Q', e: 'b' })
const W = 40
const place = (rows: Rows): string[] => over(rows, asRed(rows), W - Math.max(...rows.map(r => r.length)), 0)
const SAT = over(over(place(SIT), FILE_L.slice(0, 7), 11, 1), FILE_R.slice(3), 24, 1)
const LAIN = over(over(place(['', '', ...LIE]), ['pppp', 'ppggp', 'pppp'], 8, 1), ['.pppp', 'prrpp', '.pppp'], 27, 1)

export const GOBLINS = tug(0).map(r => r.slice(GX - 1))

export const GOBLIN_MATS: Mats = {
  G: ['#c4f8b8', '#7ad67a', '#3f9a56'],
  R: ['#ffb0a0', '#f07068', '#b03a48'],
  V: ['#5ac878', '#2f9a50', '#1c6634'],
  U: ['#e0505a', '#b02a3a', '#701824'],
  J: ['#3a7a52', '#245a3a', '#163c26'],
  Q: ['#7a2a38', '#561c28', '#38101a'],
  W: ['#ffffff', '#d0d4e4', '#8a90a8'],
  p: ['#ffffff', '#e8ecf8', '#a8b0cc'],
  g: '#3fc060',
  r: '#e0505a',
  y: '#120a18',
  z: '#120a18',
  e: '#0d1b14',
  b: '#2a0408',
  E: '#ffffff',
  m: '#2a0408',
  T: '#ffffff',
}

export const GOBLIN_ACTS: FoeActs = {
  // one pulls, the other pulls harder
  move: [
    [tug(1), 22, 0],
    [tug(0), 28, 0],
    [tug(1), 16, 0],
    [tug(2), 34, 0],
  ],
  beat: 1.2,
  hurt: tug(1, WINCE_G, WINCE_R),
  strike: [RAISE_BOTH, THROWN],
  reach: [...right(BALL, GX + 2), ...gap(4)],
  die: [tug(1, WINCE_G, WINCE_R), RIP, SAT, LAIN],
  dieAt: [0, 0.12, 0.32, 0.54],
  left: GX - 1,
}
