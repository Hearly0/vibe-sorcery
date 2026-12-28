import { BIOME_ACTS } from './biome-acts'
import { GOBLIN_ACTS } from './goblin-acts'
import { IMP_ACTS } from './imp-acts'

// ── What the monsters do: move, take a blow, strike back, die ────────────────
//
// Each pose is a drawing of its own (nothing is turned or stretched), on one shared grid: same width, feet on
// the last row. scene.ts plays them; a monster with no entry here keeps its single drawing.

type Rows = readonly string[]
type Ramp = [string, string, string]

export type FoeActs = {
  /** How it comes in, one drawing after another, before the first spell. */
  enter?: readonly Rows[]
  /** The loop it moves with: [drawing, share of the loop, cells off the ground]. */
  move: readonly (readonly [Rows, number, number])[]
  /** Seconds the loop takes. */
  beat: number
  hurt: Rows
  /** Striking back, one drawing after another. */
  strike: readonly Rows[]
  /** How it reaches the hero: a leap, a dive from the air, a charge on the ground, a stone thrown from its place, or something that opens right on him. */
  reach: 'leap' | 'dive' | 'charge' | Rows | { opens: readonly Rows[]; /** Seconds the last one stays. */ holds?: number }
  /** Its death, one drawing after another; the last one stays a moment, then fades. */
  die: readonly Rows[]
  /** When each drawing of the death shows, in seconds; without it, one every 0.13 s. */
  dieAt?: readonly number[]
  /** Dying in the air: it drops to the ground, or its soul rises. */
  goes?: 'down' | 'up'
  /** What stays where it was while it charges (a portal). */
  stays?: Rows
  /** The scenery darkens around it, and it does not walk in: it opens there. */
  looms?: true
  /** Empty cells the grid has on the left of the standing drawing. */
  left: number
  /** Colours its poses need on top of the monster's own. */
  mats?: Record<string, string | Ramp>
}

/** Centres a drawing's rows in a grid `w` cells wide, by `x` cells from the left. */
const put = (rows: readonly string[], x: number): string[] => rows.map(r => '.'.repeat(x) + r)

const SLIME_STAND = put(
  [
    '.......SSSS',
    '.....SSSSSSSS',
    '....SSSSSSSSSS',
    '...SSwwSSSSSSSS',
    '..SSwwSSSSSSSSSS',
    '..SSwSSSSSSSSSSS',
    '.SSSSSSSSSSSSSSSS',
    '.SSSeeSSSSeeSSSSS',
    '.SSSeESSSSeESSSSS',
    'SSSSSSSSSSSSSSSSSS',
    'SSSSSSmmmmSSSSSSSS',
    'SSSSSSSSSSSSSSSSSS',
    '.SSSSSSSSSSSSSSSS',
    '..SS.SSSSS.SSSSS',
  ],
  4,
)
/** Gathered low before the hop. */
const SLIME_SQUAT = put(
  [
    '.......SSSSSS',
    '....SSSSSSSSSSSS',
    '..SSSwwSSSSSSSSSSS',
    '.SSSwwSSSSSSSSSSSSS',
    '.SSSSeeSSSSSeeSSSSSS',
    'SSSSSeESSSSSeESSSSSSS',
    'SSSSSSSSSSSSSSSSSSSSSS',
    'SSSSSSSmmmmSSSSSSSSSSS',
    'SSSSSSSSSSSSSSSSSSSSSS',
    '.SSSSSSSSSSSSSSSSSSSS',
  ],
  2,
)
/** Drawn out at the top of the hop, its drops trailing. */
const SLIME_HOP = put(
  [
    '.....SSSS',
    '...SSSSSSSS',
    '..SSSwwSSSSS',
    '..SSwwSSSSSS',
    '.SSSwSSSSSSSS',
    '.SSSSSSSSSSSS',
    '.SSeeSSSeeSSS',
    'SSSeESSSeESSSS',
    'SSSSSSSSSSSSSS',
    'SSSSSmmmSSSSSS',
    'SSSSSmmmSSSSSS',
    'SSSSSSSSSSSSSS',
    '.SSSSSSSSSSSS',
    '.SSSSSSSSSSSS',
    '..SSS.SSS.SS',
    '...S...S',
  ],
  6,
)
/** Struck: pushed back, eyes screwed shut, a drop flying off. */
const SLIME_HURT = put(
  [
    '.................S',
    '..........SSSS',
    '.......SSSSSSSSS..S',
    '.....SSSSSSSSSSSS',
    '....SSwwSSSSSSSSSS',
    '...SSwwSSSSSSSSSSS',
    '...SSeSSeSSeSSeSSSS',
    '..SSSSeeSSSSeeSSSSS',
    '..SSSeSSeSSeSSeSSSS',
    '.SSSSSSSSSSSSSSSSSS',
    '.SSSSSSSmmmSSSSSSSS',
    'SSSSSSSSmmmSSSSSSS',
    'SSSSSSSSSSSSSSSSSS',
    '.SSSSSSSSSSSSSSS',
  ],
  5,
)
/** Striking back: thrown forward, mouth wide open. */
const SLIME_BITE = put(
  [
    '......SSSSS',
    '...SSSSSSSSSS',
    '..SSwwSSSSSSSSS',
    '.SSwwSSSSSSSSSSS',
    '.SSeSSSSSeSSSSSSS',
    'SSSeeSSSeeSSSSSSSS',
    'SSSeESSSeESSSSSSSSS',
    'SSSSSSSSSSSSSSSSSSS',
    'SmmmmmmmmSSSSSSSSSSS',
    'SmmmmmmmmmSSSSSSSSSS',
    'SmmmmmmmmSSSSSSSSSSS',
    'SSmmmmmmSSSSSSSSSSSS',
    '.SSSSSSSSSSSSSSSSSS',
    '...SSSSSSSS.SSSSS',
  ],
  1,
)
/** Dying: it sags, melts, and leaves a puddle with its last bubble. */
const SLIME_SAG = put(
  [
    '........SSSSS',
    '.....SSSSSSSSSS',
    '...SSwwSSSSSSSSSS',
    '..SSwSSSSSSSSSSSSS',
    '.SSSeSeSSSSeSeSSSSSS',
    '.SSSSeSSSSSSeSSSSSSS',
    'SSSSeSeSSSSeSeSSSSSSSS',
    'SSSSSSSSmmmSSSSSSSSSSS',
    'SSSSSSSmSSSmSSSSSSSSSS',
    '.SSSSSSSSSSSSSSSSSSSS',
  ],
  2,
)
const SLIME_MELT = put(
  [
    '.........SSSSSS',
    '.....SSSSSSSSSSSSSS',
    '..SSSeSeSSSSSeSeSSSSSS',
    '.SSSSSeSSSSSSSeSSSSSSSSS',
    'SSSSSeSeSSSSSeSeSSSSSSSSSS',
    '.SSSSSSSSSSSSSSSSSSSSSSSS',
  ],
  0,
)
const SLIME_PUDDLE = put(['............SS', '...........SwSS', '....SSSSSSSSSSSSSSSS', '.SSwwSSSSSSSSSSSSSSSSSSS', '..SSSSSSSSSSSSSSSSSSSS'], 0)

/** Lays drawings on one grid, each at its (x, y), the later ones over the earlier. */
function lay(...parts: readonly (readonly [Rows, number, number])[]): string[] {
  const g: string[][] = []
  for (const [rows, x, y] of parts) {
    rows.forEach((r, dy) => {
      const row = (g[y + dy] ??= [])
      for (let k = 0; k < r.length; k++) if (r[k] !== '.') row[x + k] = r[k] as string
    })
  }
  return Array.from(g, r => Array.from(r ?? [], c => c ?? '.').join(''))
}

const mirror = (rows: Rows): string[] => {
  const w = Math.max(...rows.map(r => r.length))
  return rows.map(r => r.padEnd(w, '.').split('').reverse().join(''))
}

// ── The bat: beats its wings, dives with its fangs out, drops to the ground ──

const BAT_BODY = ['..b...b.', '..bbbbb.', '.bbbbbbb', 'bebbbebb', 'bbbbbbbb', 'bbfbbfbb', '.bbbbb..', '..bbb...', '...b....']
const BAT_DAZED = ['..b...b.', '.bbbbbbb', 'cbbbbbbc', 'bcbbbbcb', 'cbbbbbbc', 'bbbmmbbb', '.bbmmb..', '..bbb...', '...b....']
const BAT_FANGS = ['...b...b', '..bbbbbb', '.bbbbbbb', 'bebbebbb', 'bbbbbbbb', 'fmmmfbbb', 'mmmmmbbb', 'fmmmfbb.', '.bbbbb..']
const WING_UP = ['..w......', '.www.....', '.wwww....', '.wwwww...', '..wwwwww.', '..wwwwwww', '...wwwwww', '....w.www', '.......w.']
const WING_FLAT = ['w........', 'ww.......', 'www......', 'wwww.....', 'wwwwww...', 'wwwwwwwww', '.wwwwwwww', '..www.www']
const WING_DOWN = ['.....wwww', '...wwwwww', '..wwwwwww', '.wwwwwwww', '.wwwww.ww', 'wwwww....', 'www.w....', 'ww.......', 'w........']
const bat = (body: Rows, l: Rows, ly: number, r: Rows, ry: number): string[] => lay([l, 0, ly], [mirror(r), 17, ry], [body, 9, 5], [['.'], 0, 16])
const BAT_UP = bat(BAT_BODY, WING_UP, 4, WING_UP, 4)
const BAT_FLAT = bat(BAT_BODY, WING_FLAT, 4, WING_FLAT, 4)
const BAT_DOWN = bat(BAT_BODY, WING_DOWN, 8, WING_DOWN, 8)
/** Struck: thrown off balance, one wing up, one down. */
const BAT_HURT = bat(BAT_DAZED, WING_UP, 4, WING_DOWN, 8)
const BAT_DIVE = bat(BAT_FANGS, WING_UP, 3, WING_UP, 3)
/** Falling: the wings drag above it. */
const BAT_FALL = bat(BAT_DAZED, WING_UP, 2, WING_UP, 2)
/** Flat on the ground, wings spread. */
const BAT_FLOOR = [
  '........b......b',
  '.......bbbbbbbbbb',
  '......bcbcbbbbcbcb',
  '.www..bbcbbbbbbcbb..www',
  'wwwwwwbcbcbbbbcbcbwwwwww',
  'wwwwwwbbbbbmmbbbbbwwwwww',
  '.ww.wwbbbbbbbbbbbbww.ww',
].map(r => `.${r}`)

// ── The ghost: drifts, swoops down with a scream, comes apart as a soul ──────

const GHOST_HEAD = [
  '.....GGGGGG',
  '...GGGGGGGGGG',
  '..GGGGGGGGGGGG',
  '.GGGGGGGGGGGGGG',
  '.GGeeGGGeeGGGGG',
  'GGGeeGGGeeGGGGGG',
  'GGGGGGGGGGGGGGGG',
  'GGGGGmmmGGGGGGGG',
  'GGGGmmmmmGGGGGGG',
  'GGGGGmmmGGGGGGGG',
  'GGGGGGGGGGGGGGGG',
  'GGGGGGGGGGGGGGGG',
  'GGGGGGGGGGGGGGGG',
  'GGGGGGGGGGGGGGGG',
]
/** The hem of its sheet, waving. */
const ghost = (a: string, b: string): string[] => put([...GHOST_HEAD, a, b], 2)
const GHOST_A = ghost('GG.GGGG..GGGG.GG', 'G...GG....GG...G')
const GHOST_B = ghost('GGGG..GGGG..GGGG', '.GG....GG....GG')
const GHOST_C = ghost('G..GGGG..GGGG..G', '....GG....GG')
const GHOST_HURT = put(
  [
    '.......GGGGGG',
    '....GGGGGGGGGG',
    '...GGGGGGGGGGGG',
    '..GGGGGGGGGGGGGG',
    '..GcGcGGGcGcGGGG',
    '..GGcGGGGGcGGGGG',
    '.GGcGcGGGcGcGGGGG',
    '.GGGGGGGGGGGGGGGG',
    '.GGGGGmmmmGGGGGGG',
    '.GGGGmGGGGmGGGGGG',
    'GGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGG',
    'GGG.GGGG..GGGG',
    '.G...GG....GG',
  ],
  3,
)
const GHOST_BOO = [
  '......GGGGGG',
  '....GGGGGGGGGG',
  '...GGGGGGGGGGGG',
  '...GeGGGGeGGGGGG',
  'GG.GeeGGeeGGGGGG.GG',
  'GGGGeeGGeeGGGGGGGGG',
  '.GGGGGGGGGGGGGGGGG',
  '...GGmmmmmGGGGGGG',
  '...GmmmmmmmGGGGGG',
  '...GmmmmmmmGGGGGG',
  '...GmmmmmmmGGGGGG',
  '...GGmmmmmGGGGGGGG',
  '...GGGGGGGGGGGGGGG',
  '....GGGGGGGGGGGGGGG',
  '......GGGGGGGGGGGGG',
  '.........GGGG..GGGG',
  '...........G....GG',
]
const GHOST_SHRINK = put(['....GGGGG', '..GGGGGGGGG', '.GGcGGGGGcGG', '.GGGcGGGcGGG', '.GGcGGGGGcGG', '.GGGGGGGGGGG', 'GGGGGmmmGGGGG', '.GGGGGGGGGGG', '..GG.GGG.GG', '..G...G...G', '', '', ''], 4)
const GHOST_WISP = put(['...G', '..GG', '..GGG', '.GGGGG', 'GGeGeGG', 'GGGGGGG', '.GGGGG', '..GGG', '', '', '', '', ''], 7)
const GHOST_SPARKS = put(['....GG', '....GG', '', 'GG......GG', 'GG......GG', '', '....GG', '....GG', '', '', '', '', ''], 6)

// ── The bug: scuttles, charges with its jaws open, ends on its back ──────────

const BUG_BODY = [
  '..a',
  '...a',
  '....a.......SSS',
  '...HHH...SSSSSSSS',
  '..HHHHH.SSwwSSSSSSS',
  '.HeHHHHSSwSSSlSSSSSS',
  '.HHHHHHSSSSSSlSSSSSSS',
  'HHHHHHHSSSSSSlSSSSSSS',
  '.mmHHHHSSSSSSlSSSSSSS',
  '..HHHHHSSSSSSlSSSSSS',
  '.....SSSSSSSSlSSSSSS',
  '......SSSSSSSSSSSSS',
]
const BUG_A = put([...BUG_BODY, '......L.L..L.L..L.L', '.....L..L..L..L.L..L'], 2)
const BUG_B = put(['', '.aa', '...a........SSS', ...BUG_BODY.slice(3), '.......L..LL...LL', '.......L..L.L..L.L'], 2)
/** Struck: its head drawn into the shell, the feelers bent back. */
const BUG_HURT = put(
  [
    '......aa',
    '.....a......SSSS',
    '....HHH..SSSSSSSSS',
    '..HHHHHHSSwwSSSSSSSS',
    '.HeHeHHSSwSSSSlSSSSSS',
    '.HHeHHHSSSSSSSlSSSSSSS',
    '.HeHeHHSSSSSSSlSSSSSSS',
    '.HHHHHHSSSSSSSlSSSSSSS',
    '..HHmmHSSSSSSSlSSSSSS',
    '...HHHSSSSSSSSlSSSSSS',
    '......SSSSSSSSSSSSSS',
    '.....L.L..L..L..L..L',
    '....L..L..L..L..L..L',
  ],
  3,
)
const BUG_CHARGE = put(
  [
    '.....a..a....SSS',
    '......aa..SSSSSSSS',
    '....HHHHHSSwwSSSSSSS',
    '...HeHHHHSwSSSlSSSSSS',
    '.mmHeeHHHSSSSSlSSSSSSS',
    'mm.HHHHHHSSSSSlSSSSSSS',
    'm..HHHHHHSSSSSlSSSSSSS',
    'mm.HHHHHHSSSSSlSSSSSS',
    '.mmHHHHHSSSSSSlSSSSSS',
    '....HHH.SSSSSSSSSSSS',
    '......L..L...L..L..L',
    '....LL.LL..LL.LL..LL',
  ],
  0,
)
const BUG_BACK = ['......nnnnnnnnnnnnn', '..HHHHSSSSSSSSSSSSSS', '.HeHeHSSSSSSSSSSSSSSS', '.HHeHHSSSSSSSSSSSSSSS', '.HeHeHSSSSSSSSSSSSSSS', '..HHHHSSwwSSSSSSSSSS', '...a..SSSSSwSSSSSSS', '.aa......SSSSSSSSS']
const BUG_KICK_A = put(['......L....L....L', '.......L....L....L', '.......L....L....L', ...BUG_BACK], 2)
const BUG_KICK_B = put(['........L....L....L', '.......L....L....L', '.......L....L....L', ...BUG_BACK], 2)
/** Still: the legs folded over the belly. */
const BUG_STILL = put(['.......LL...LL...LL', '.......L....L....L', ...BUG_BACK], 2)

// ── The golem: stomps, throws a stone, comes apart piece by piece ────────────

const GOLEM_HEAD = ['.ggKKgg', 'KKKKKKKK', 'KKeeKKeeK', 'KKKKKKKKK', '.KKmmmmK']
const GOLEM_DAZED = ['.ggKKgg', 'KmKKKKKmK', 'KKmKKKmKK', 'KmKKKKKmK', '.KKKmmKK']
const GOLEM_TORSO = ['.ggKKKKKKKKKgg', 'KKKKKKKKKKKKKKK', '..KKKKKKKKKK', '..KKKKvvKKKK', '..KKKKvvKKKK', '..KKKKKKKKKK', '..KKKKKKKKKK']
/** The same torso cracked, its heart out. */
const GOLEM_CRACKED = ['.ggKKKKmKKKKgg', 'KKKKKKmmKKKKKKK', '..KKKKKmKKKK', '..KKKmmmKKKK', '..KKmKmmKKKK', '..KKKKKKmKKK', '..KKKKKKKmKK']
const GOLEM_ARM = ['KKK', 'KKKK', 'KKKK', 'KKKK', 'KKK', 'KKK', 'kkk']
const GOLEM_LEGS = ['.KKKK..KKKK', '.KKKK..KKKK', 'KKKKK..KKKKK']
const GOLEM_LEFT_UP = ['.KKKK..KKKK', 'KKKKK..KKKK', '.......KKKKK']
const GOLEM_RIGHT_UP = ['.KKKK..KKKK', '.KKKK..KKKKK', 'KKKKK']
const arm = mirror(GOLEM_ARM)
const golem = (head: Rows, hx: number, hy: number, torso: Rows, legs: Rows, la: number, ra: number): string[] =>
  lay([legs, 7, 14], [GOLEM_ARM, 3, 8 + la], [arm, 19, 8 + ra], [torso, 6, 7], [head, 8 + hx, 2 + hy])
const GOLEM_STAND = golem(GOLEM_HEAD, 0, 0, GOLEM_TORSO, GOLEM_LEGS, 0, 0)
const GOLEM_STEP_L = golem(GOLEM_HEAD, -1, 0, GOLEM_TORSO, GOLEM_LEFT_UP, -1, 1)
const GOLEM_STEP_R = golem(GOLEM_HEAD, 0, 0, GOLEM_TORSO, GOLEM_RIGHT_UP, 1, -1)
const GOLEM_HURT = golem(GOLEM_DAZED, 1, 0, GOLEM_TORSO, GOLEM_LEGS, 1, -1)
const GOLEM_STONE = ['...sssss', '.sssssssss', 'sssssssssss', 'sssssssssss', 'sssssssssss', '..sssssss']
const armUp = [...GOLEM_ARM].reverse()
/** Both arms over its head, a stone held in them; then thrown. */
const GOLEM_RAISE = lay([GOLEM_LEGS, 7, 20], [armUp, 4, 9], [mirror(armUp), 18, 9], [GOLEM_TORSO, 6, 13], [GOLEM_HEAD, 8, 8], [GOLEM_STONE, 7, 1], [['KKK', 'KKK'], 4, 6], [['KKK', 'KKK'], 18, 6])
const GOLEM_THROW = lay([GOLEM_LEGS, 7, 14], [arm, 19, 8], [GOLEM_TORSO, 6, 7], [['kkKKKKKK', 'kkKKKKKK', 'kkKKKKKK'], 0, 8], [GOLEM_HEAD, 7, 2])
const GOLEM_BREAK = golem(GOLEM_DAZED, 0, 0, GOLEM_CRACKED, GOLEM_LEGS, 0, 0)
/** The head rolls off, then the arms drop, then it is a heap, then dust. */
const GOLEM_HEADLESS = lay([GOLEM_LEGS, 7, 14], [GOLEM_ARM, 3, 9], [arm, 19, 9], [GOLEM_CRACKED, 6, 7], [GOLEM_DAZED, 0, 12])
const GOLEM_ARMLESS = lay([GOLEM_LEGS, 7, 14], [GOLEM_CRACKED, 6, 7], [['.KKKKKK', 'kKKKKKKK', 'kKKKKKKK'], 18, 14], [GOLEM_DAZED, 0, 12])
const GOLEM_HEAP = lay(
  [['...KKKKK', '.KKKKmKKKK', 'KKKKmmKKKKK', 'KKKKKmKKKKK', 'KKKKKKKKKKK'], 8, 12],
  [['.KKKK', 'KKKKKK', 'KKKKKK'], 18, 14],
  [GOLEM_DAZED, 0, 12],
)
const GOLEM_DUST = lay(
  [['...ddd.....ddd', '..ddddd...ddddd...dd', '.ddddddd.ddddddd.dddd', 'ddddddddddddddddddddddd', '.ddddddddddddddddddddd'], 1, 12],
  [['.KK', 'KKK'], 5, 15],
  [['KKK', 'KKKK'], 14, 15],
  [['KK'], 21, 16],
)

export const FOE_ACTS: Partial<Record<string, FoeActs>> = {
  ...BIOME_ACTS,
  conflict: GOBLIN_ACTS,
  imp: IMP_ACTS,
  bat: {
    move: [
      [BAT_UP, 25, 0],
      [BAT_FLAT, 20, 1],
      [BAT_DOWN, 30, 2],
      [BAT_FLAT, 25, 1],
    ],
    beat: 0.42,
    hurt: BAT_HURT,
    strike: [BAT_DIVE],
    reach: 'dive',
    die: [BAT_HURT, BAT_FALL, BAT_FLOOR],
    dieAt: [0, 0.12, 0.42],
    goes: 'down',
    left: 0,
    mats: { c: '#1a1036', m: '#1a1036' },
  },
  ghost: {
    move: [
      [GHOST_A, 25, 0],
      [GHOST_B, 25, 1],
      [GHOST_C, 25, 2],
      [GHOST_B, 25, 1],
    ],
    beat: 1.1,
    hurt: GHOST_HURT,
    strike: [GHOST_BOO],
    reach: 'dive',
    die: [GHOST_HURT, GHOST_SHRINK, GHOST_WISP, GHOST_SPARKS],
    dieAt: [0, 0.18, 0.4, 0.78],
    goes: 'up',
    left: 2,
    mats: { c: '#2a3350' },
  },
  bug: {
    move: [
      [BUG_A, 50, 0],
      [BUG_B, 50, 0],
    ],
    beat: 0.24,
    hurt: BUG_HURT,
    strike: [BUG_CHARGE],
    reach: 'charge',
    die: [BUG_HURT, BUG_KICK_A, BUG_KICK_B, BUG_KICK_A, BUG_KICK_B, BUG_STILL],
    dieAt: [0, 0.14, 0.26, 0.38, 0.5, 0.62],
    left: 2,
    mats: { n: ['#a07a8a', '#6e4c5e', '#46303e'], L: '#6a5a94' },
  },
  golem: {
    move: [
      [GOLEM_STAND, 25, 0],
      [GOLEM_STEP_L, 25, 0],
      [GOLEM_STAND, 25, 0],
      [GOLEM_STEP_R, 25, 0],
    ],
    beat: 1.2,
    hurt: GOLEM_HURT,
    strike: [GOLEM_RAISE, GOLEM_THROW],
    reach: GOLEM_STONE,
    die: [GOLEM_BREAK, GOLEM_HEADLESS, GOLEM_ARMLESS, GOLEM_HEAP, GOLEM_DUST],
    dieAt: [0, 0.18, 0.36, 0.54, 0.76],
    left: 3,
    mats: { s: ['#d8a878', '#9a7048', '#62452c'], d: ['#b8bcc8', '#8a90a0', '#6a7080'] },
  },
  slime: {
    move: [
      [SLIME_STAND, 30, 0],
      [SLIME_SQUAT, 20, 0],
      [SLIME_HOP, 15, 5],
      [SLIME_HOP, 15, 8],
      [SLIME_STAND, 8, 4],
      [SLIME_SQUAT, 12, 0],
    ],
    beat: 0.85,
    hurt: SLIME_HURT,
    strike: [SLIME_BITE],
    reach: 'leap',
    die: [SLIME_HURT, SLIME_SAG, SLIME_MELT, SLIME_PUDDLE],
    left: 4,
  },
}
