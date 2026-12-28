import type { Mats } from './biome-art'
import type { FoeActs } from './foe-acts'
import { down, edit, gap, over, right, swap } from './poses'
import type { Rows } from './poses'

// ── The biome monsters that act (v1.7): the glitch, the pop-up, the gargoyle, the knight ──
//
// Same rules as foe-acts.ts: every pose is drawn on its own, never turned nor
// stretched by calculation; facing left, all poses of a monster end on the same row.

// ── The glitch: a crack in the scenery, eyes behind it ───────────────────────

/** The torn edge of the opening, first and last cell of each row. */
const TEAR = [[47, 48], [45, 50], [41, 52], [38, 57], [33, 58], [30, 62], [26, 63], [24, 67], [20, 68], [19, 70], [15, 71], [14, 74], [12, 73], [9, 76], [10, 77], [6, 77], [7, 79], [3, 80], [4, 80], [1, 82], [0, 83], [0, 83], [2, 82], [1, 83], [4, 80], [6, 81], [5, 77], [9, 76], [10, 76], [12, 72], [11, 71], [16, 68], [17, 66], [21, 66], [22, 61], [27, 60], [28, 55], [33, 54], [34, 49], [38, 47], [39, 43], [41, 42]] as const
/** The line it opens from: the steps up and down, column after column. */
const LINE = [...'0110112343221000112333210011222110012334432111223321001122344321100112233221100122332100'].slice(0, 84).map(c => 19 + Number(c))
const TIPS = [[-1, 20], [-2, 21], [-3, 21], [-4, 20], [-5, 19], [-6, 20], [84, 19], [85, 20], [86, 21], [87, 21], [88, 20], [89, 21]] as const
const EYE = {
  giant: [
    '.........WWWWWW.........',
    '......WWWWiiiiWWWW......',
    '....WWWWiiissiiiWWWW....',
    '..WWWWWiiiissiiiiWWWWW..',
    '.WWWWWWiiissssiiiWWWWWW.',
    'WWWWWWWiiissssiiiWWWWWWW',
    'WWWWWWWiiissssiiiWWWWWWW',
    '.WWWWWWiiissssiiiWWWWWW.',
    '..WWWWWiiiissiiiiWWWWW..',
    '....wwWWiiissiiiWWww....',
    '......wwwwiiiiwwww......',
    '.........wwwwww.........',
  ],
  big: ['....WWWW....', '..WWiiiiWW..', '.WWWissiWWW.', 'WWWWissiWWWW', '.WWWissiWWW.', '..wwiiiiww..', '....wwww....'],
  mid: ['..WWW..', '.WisiW.', 'WWisiWW', '.WisiW.', '..www..'],
  small: ['.WWW.', 'WisiW', '.www.'],
  dot: ['WsW'],
} as const
const EYES: readonly { x: number; y: number; of: keyof typeof EYE; iris: string }[] = [
  { x: 30, y: 14, of: 'giant', iris: 'j' },
  { x: 36, y: 4, of: 'big', iris: 'i' },
  { x: 15, y: 14, of: 'big', iris: 'v' },
  { x: 57, y: 12, of: 'big', iris: 'i' },
  { x: 16, y: 24, of: 'big', iris: 'i' },
  { x: 56, y: 22, of: 'big', iris: 'v' },
  { x: 35, y: 29, of: 'big', iris: 'v' },
  { x: 27, y: 7, of: 'mid', iris: 'j' },
  { x: 50, y: 6, of: 'mid', iris: 'v' },
  { x: 7, y: 19, of: 'mid', iris: 'i' },
  { x: 71, y: 18, of: 'mid', iris: 'j' },
  { x: 49, y: 29, of: 'mid', iris: 'i' },
  { x: 27, y: 29, of: 'mid', iris: 'j' },
  { x: 60, y: 8, of: 'small', iris: 'j' },
  { x: 21, y: 9, of: 'small', iris: 'i' },
  { x: 70, y: 25, of: 'small', iris: 'i' },
  { x: 60, y: 30, of: 'small', iris: 'j' },
  { x: 9, y: 15, of: 'small', iris: 'j' },
  { x: 71, y: 14, of: 'small', iris: 'v' },
  { x: 39, y: 36, of: 'small', iris: 'i' },
  { x: 2, y: 20, of: 'dot', iris: 'i' },
  { x: 79, y: 21, of: 'dot', iris: 'i' },
]
const CW = 97
const CH = 44

/**
 * The crack, `open` from 0 (a line) to 1. Each eye: -1 not there, 0 shut, 0.5 half
 * shut, 1 open; `look` moves the pupils (left: toward the hero); `slip` breaks the
 * picture, two slices sliding apart; `iris` gives them all one colour.
 */
function crack(open: number, eye: (k: number) => number, look = 0, slip = 0, iris = ''): string[] {
  const g = Array.from({ length: CH }, () => Array<string>(CW).fill('.'))
  const get = (x: number, y: number) => g[y + 1]?.[x + 7]
  const set = (x: number, y: number, c: string) => {
    if (get(x, y) !== undefined) (g[y + 1] as string[])[x + 7] = c
  }
  const span = LINE.map((mid, x) => {
    const ys = TEAR.flatMap(([a, b], y) => (x >= a && x <= b ? [y] : []))
    return [Math.round(mid + (Math.min(...ys) - mid) * open), Math.round(mid + (Math.max(...ys) - mid) * open)] as const
  })
  const inside = (x: number, y: number) => {
    const c = span[x]
    return c !== undefined && y >= c[0] && y <= c[1]
  }
  for (let x = 0; x < 84; x++)
    for (let y = 0; y < 42; y++)
      if (inside(x, y)) set(x, y, inside(x - 1, y) && inside(x + 1, y) && inside(x, y - 1) && inside(x, y + 1) ? 'd' : 'R')
  for (const [x, y] of TIPS) set(x, y, 'R')
  EYES.forEach((o, k) => {
    const e = eye(k)
    if (e < 0) return
    const art: Rows = EYE[o.of]
    const w = (art[0] as string).length
    const mid = art.length >> 1
    const put = (x: number, y: number, c: string) => get(o.x + x, o.y + y) === 'd' && set(o.x + x, o.y + y, c)
    if (e === 0) {
      for (let x = 0; x < w; x++) put(x, mid + (x > 0 && x < w - 1 && art.length > 1 ? 1 : 0), 'l')
      return
    }
    const far = o.of === 'giant' ? 6 : o.of === 'big' ? 3 : 1
    const dx = Math.max(-far, Math.min(far, look))
    art.forEach((r, y) => {
      if (e < 1 && Math.abs(y - mid) > (o.of === 'giant' ? 2 : o.of === 'big' ? 1 : 0)) return
      const line: string[] = [...r].map(c => (c === '.' || c === 'w' ? c : 'W'))
      ;[...r].forEach((c, x) => {
        if ((c === 'i' || c === 's') && line[x + dx] !== undefined && line[x + dx] !== '.') line[x + dx] = c === 'i' ? iris || o.iris : 's'
      })
      line.forEach((c, x) => c !== '.' && put(x, y, c))
    })
  })
  if (slip)
    for (const [a, b, d] of [[9, 12, -slip], [20, 22, slip], [31, 33, -slip]] as const)
      for (let y = a; y <= b; y++) {
        const n = Array<string>(CW).fill('.')
        g[y]?.forEach((c, x) => c !== '.' && x + d >= 0 && x + d < CW && (n[x + d] = c))
        const i = n.findIndex(c => c !== '.')
        const j = CW - 1 - [...n].reverse().findIndex(c => c !== '.')
        if (i >= 0) {
          n[i] = n[i + 1] = 'c'
          n[j] = n[j - 1] = 'r'
        }
        g[y] = n
      }
  return g.map(r => r.join('').replace(/\.+$/, ''))
}
const all = (n: number) => () => n
const CRACK_LINE = crack(0, all(-1))
const CRACK_HALF = crack(0.55, all(-1), 0, 3)
const CRACK_SHUT = crack(1, all(0))
export const GLITCH = crack(1, all(1))
/** Struck: the picture breaks, the eyes squint. */
const CRACK_BROKEN = crack(1, all(0.5), 3, 3)
const GLITCH_STARE = crack(1, all(1), -6)
/** A second crack, a small one, opening on the hero. */
const RIFT_HALF = ['', '', '', '', '....RRRRRR', '.RRRddddddRRRR', 'RdddddddddddddRR', '.RRRddddddddRR', '....RRRRRRRR', '', '', '', '']
const RIFT_EYE = [
  '........R',
  '......RRdRR',
  '....RRdddddRR',
  '..RRdWWWWWWddRR',
  '.RddWWjjjjWWddR',
  'RddWWWjssjWWWddR',
  'RddWWWjssjWWWddRR',
  '.RdWWWjssjWWWdR',
  '..RdWWjjjjWWdR',
  '...RddwwwwddRR',
  '....RRddddRR',
  '......RRdR',
  '........R',
]

type Point = readonly [number, number]
/** An arm of the thing behind: a curve through four points, thick at the root, thin at the tip, suckers under it. */
function arm(g: string[][], [a, b, c, d]: readonly [Point, Point, Point, Point], root: number): void {
  const N = 60
  const on = (k: 0 | 1, u: number) => (1 - u) ** 3 * a[k] + 3 * (1 - u) ** 2 * u * b[k] + 3 * (1 - u) * u * u * c[k] + u ** 3 * d[k]
  const paint = (x: number, y: number, ch: string) => {
    const row = g[Math.round(y)]
    if (row && row[Math.round(x)] !== undefined) row[Math.round(x)] = ch
  }
  for (let n = 0; n <= N; n++) {
    const u = n / N
    const r = root * (1 - u) + 0.45 * u
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (Math.hypot(x, y) <= r) paint(on(0, u) + x, on(1, u) + y, 'V')
  }
  for (let n = 8; n < N - 6; n += 8) paint(on(0, n / N), on(1, n / N), 'n')
}
/** The eye on the hero with its arms out: first they burst out, then they close on him. */
function grab(arms: readonly (readonly [Point, Point, Point, Point])[]): string[] {
  const g = Array.from({ length: 38 }, () => Array<string>(46).fill('.'))
  for (const p of arms) arm(g, p, 2)
  return over(g.map(r => r.join('')), RIFT_EYE, 14, 13, 'z')
}
const ARMS_OUT = grab([
  [[18, 16], [12, 12], [8, 10], [3, 5]],
  [[27, 16], [33, 12], [38, 11], [42, 4]],
  [[17, 20], [11, 21], [6, 20], [1, 23]],
  [[28, 20], [34, 21], [39, 19], [44, 22]],
  [[19, 23], [15, 28], [11, 31], [6, 35]],
  [[26, 23], [30, 28], [35, 31], [40, 35]],
])
const ARMS_CLOSE = grab([
  [[18, 16], [4, 14], [6, 0], [17, 3]],
  [[27, 16], [42, 14], [40, 0], [28, 5]],
  [[17, 20], [2, 18], [0, 30], [12, 29]],
  [[28, 20], [44, 18], [46, 31], [33, 28]],
  [[19, 23], [8, 26], [8, 38], [21, 34]],
  [[26, 23], [38, 27], [38, 39], [25, 35]],
])

// ── The pop-up: an ad that wants your click ──────────────────────────────────

const BACK_WINDOW = ['qqqqqqqqqqqqqqqqqqqq', 'qqqqqqqqqqqqqqqqXXXq', ...Array.from({ length: 10 }, () => 'QQQQQQQQQQQQQQQQQQQQ')]
const CURSOR = ['W', 'WW', 'WWW', 'WWWW', 'WWWWW', 'WWW', 'W.WW', '..WW']
const FACE = {
  angry: ['BaeeaaaaaaeeaaaaaaaB', 'BaaeeaaaaeeaaaaaaaaB', 'BaaEeaaaaEeaaaaaaaaB', 'BaaEeaaaaEeaaaaaaaaB'],
  wide: ['BaeeeeaaeeeeaaaaaaaB', 'BaeEEeaaeEEeaaaaaaaB', 'BaeEEeaaeEEeaaaaaaaB', 'BaeeeeaaeeeeaaaaaaaB'],
  hurt: ['BaeaaeaaeaaeaaaaaaaB', 'BaaeeaaaaeeaaaaaaaaB', 'BaaeeaaaaeeaaaaaaaaB', 'BaeaaeaaeaaeaaaaaaaB'],
}
const MOUTH = {
  grin: ['BamTmTmTmTmTmaaaaaaB', 'BammmmmmmmmmmaaaaaaB', 'BaamTmTmTmTmaaaaaaaB'],
  open: ['BmTmTmTmTmTmTmaaaaaB', 'BmmmmmmmmmmmmmaaaaaB', 'BmTmTmTmTmTmTmaaaaaB'],
  oh: ['BaaaaammmmaaaaaaaaaB', 'BaaaaammmmaaaaaaaaaB', 'BaaaaammmmaaaaaaaaaB'],
}
/** The window; `lit`: its cross pressed; `button`: up or pressed; the cursor at (cx, cy). */
function popup(face: Rows, mouth: Rows, button: 'up' | 'down', cx: number, cy: number, lit = false): string[] {
  const x = lit ? 'WWWW' : 'XXXX'
  const go = button === 'up' ? ['BaaaGGGGGGGGGGGaaaaB', 'BaaaGWWWGWGWWWGaaaaB', 'BaaaGGGGGGGGGGGaaaaB'] : ['BaaaaaaaaaaaaaaaaaaB', 'BaaaKKKKKKKKKKKaaaaB', 'BaaaKWWWKWKWWWKaaaaB']
  const ad = ['tttttttttttttttttttt', `tWWWWWttttttWWt${x}t`, `ttttttttttttttt${x}t`, 'BaaaaaaaaaaaaaaaaaaB', ...face, 'BaaaaaaaaaaaaaaaaaaB', ...mouth, 'BaaaaaaaaaaaaaaaaaaB', ...go, 'BBBBBBBBBBBBBBBBBBBB']
  return over(over([...right(BACK_WINDOW, 4), ...Array.from({ length: 14 }, () => '')], ad, 0, 4), CURSOR, cx, cy)
}
export const POPUP = popup(FACE.angry, MOUTH.grin, 'up', 13, 17)
const POPUP_PRESS = popup(FACE.angry, MOUTH.grin, 'down', 12, 18)
const POPUP_HURT = popup(FACE.hurt, MOUTH.oh, 'up', 16, 15)
const POPUP_YELL = popup(FACE.wide, MOUTH.open, 'up', 15, 17)
const POPUP_AIM = popup(FACE.wide, MOUTH.oh, 'up', 17, 7)
const POPUP_CLICK = popup(FACE.hurt, MOUTH.oh, 'up', 16, 6, true)
const POPUP_FOLD = [...Array.from({ length: 9 }, () => ''), 'tttttttttttttttttttt', 'tWWWWWttttttWWtWWWWt', 'tttttttttttttttWWWWt', 'BaaaaaaaaaaaaaaaaaaB', 'BaaaaaaaaaaaaaaaaaaB', 'BBBBBBBBBBBBBBBBBBBB', ...Array.from({ length: 11 }, () => '')]
const POPUP_THIN = [...Array.from({ length: 12 }, () => ''), '..WWWWWWWWWWWWWWWW', ...Array.from({ length: 13 }, () => '')]
const POPUP_DOT = [...Array.from({ length: 11 }, () => ''), '.........WW', '.........WW', ...Array.from({ length: 13 }, () => '')]
/** The windows it opens over the hero, one more each time. */
const spam = (bar: string, page: string, mark: string): string[] => [bar.repeat(10) + 'XX', ...['', '', '', '', ''].map((_, i) => page.repeat(5) + (i === 3 ? page : mark) + mark.replace(/./, i === 3 ? page : mark) + page.repeat(5)), page.repeat(12)]
const SPAM_1 = over(Array.from({ length: 22 }, () => ''), spam('t', 'a', 'e'), 2, 11)
const SPAM_2 = over(SPAM_1, spam('q', 'W', 'X'), 8, 5)
const SPAM_3 = over(SPAM_2, spam('G', 'Q', 'e'), 0, 0)

// ── The gargoyle: a statue that wakes, and goes back to stone ────────────────

export const GARGOYLE: string[] = [
  '.h.......h',
  'hh.......hh.......W',
  'hh.......hh......WW',
  'hhh.....hhh.....WWW',
  '.hhhKKKhhhh....WWWW',
  '...KKKKKKKK...WWWWW',
  '..KKKKKKKKKK.WWWWWW',
  '..KeeKKKeeKKWWwWWWW',
  '..KKeKKKeKKKWWwWWWW',
  '.KKKKKKKKKKKWWwWWwW',
  '.KTmTmTmTKKKKWWwWwW',
  '..KmmmmmKKKKKKWWWwW',
  '...KKKKKKKKKKKKWW.W',
  '..KKKBBBBKKKKKKKW',
  '.KKKKBBBBKKKKKKKK',
  '.KKzKBBBBKzKKKKKK',
  '.KKzKKBBKKzKKKKKKt',
  'ccc.KKKKKKzKKKKK.t',
  '....KKK.KKKKKKK.tt',
  '...cccc..cccccttt',
  '.PPPPPPPPPPPPPPPPP',
  '..PPPPPPPPPPPPPPP',
]
/** Breathing in: the wing opens a little, the tail flicks. */
const GARGOYLE_B = edit(GARGOYLE, {
  0: '.h.......h.........W',
  1: 'hh.......hh.......WW',
  2: 'hh.......hh......WWW',
  3: 'hhh.....hhh.....WWWW',
  4: '.hhhKKKhhhh....WWWWW',
  5: '...KKKKKKKK...WWWWWW',
  7: '..KzzKKKzzKKWWwWWWW',
  8: '..KKKKKKKKKKWWwWWWW',
  15: '.KKzKBBBBKzKKKKKK.tt',
  16: '.KKzKKBBKKzKKKKKK..t',
  17: 'ccc.KKKKKKzKKKKK..tt',
  18: '....KKK.KKKKKKK..tt',
})
const GARGOYLE_HURT = edit(GARGOYLE, {
  0: '...h.......h',
  1: '..hh.......hh.....W',
  2: '..hh.......hh....WW',
  3: '..hhh.....hhh...WWW',
  4: '...hhhKKKhhhh..WWWW',
  5: '.....KKKKKKKK.WWWWW',
  6: '....KKKKKKKKKKWWWWW',
  7: '....KmKKKKmKKKwWWWW',
  8: '....KKmKKmKKKKwWWWW',
  9: '...KKmKKKKmKKKwWWwW',
  10: '...KKKmmmmKKKKKwWwW',
  11: '....KmKKKKmKKKKWWwW',
})
/** In the air, wings wide, claws first. */
const GARGOYLE_POUNCE = [
  '................W......W',
  '.h.......h.....WW....WWW',
  'hh.......hh...WWW..WWWWW',
  'hhh.....hhh.WWWWWWWWWWW',
  '.hhhKKKhhhhWWWwWWWwWWW',
  '...KKKKKKKKWWwWWWwWWWW',
  '..KKKKKKKKKKwWWWwWWWW',
  '..KeeKKKeeKKWWWwWWWWW',
  '..KKeKKKeKKKWWwWWWWW',
  '.KKKKKKKKKKKKWWWWWW',
  '.KTmTmTmTmKKKWWWW',
  '.KmmmmmmmmKKKKWW',
  '.KmTmTmTmKKKKKKK',
  '..KKKKKKKKKKKKKKK',
  'ccKKKBBBBKKKKKKKKK....t',
  'c.KKKBBBBKKKKKKKKKK..tt',
  'ccKKzKBBKKKKKKKKKKKttt',
  'c...KKKKKK.KKKKKK',
  'cc...KKK....KKKKK',
  '....ccc.....cccc',
  '',
  '',
]
const TO_STONE = { K: 'P', B: 'P', W: 'U', w: 'x', z: 'x', h: 'P', t: 'P', c: 'U', T: 'P', m: 'x' }
const STATUE = edit(swap(GARGOYLE, TO_STONE), { 7: '..PxxPPPxxPPUUxUUUU', 8: '..PPPPPPPPPPUUxUUUU' })
const STATUE_CRACKED = edit(STATUE, {
  5: '...PPPPxPPP...UUUUU',
  6: '..PPPPPxPPPP.UUUxUU',
  7: '..PxxPxPxxPPUUxxUUU',
  8: '..PPPPxPPPPPUUxUUUU',
  12: '...PPPPxPPPPPPPUU.U',
  13: '..PPPPPPxPPPPPPPU',
  14: '.PPPPPPxPPPPPPPPP',
  15: '.PPxPPxPPPxPPxPPP',
  16: '.PPxPPPxPPxPxPPPPP',
})
const PLINTH = ['.QQQQQQQQQQQQQQQQQ', '..QQQQQQQQQQQQQQQ']
/** The head slides off, the wing drops behind. */
const STATUE_SPLIT = [
  ...Array.from({ length: 8 }, () => ''),
  '...........P',
  '.........PPxP....U',
  '........PPPPPP..UU',
  '.......PPxPPPPP',
  '.......PPPxPPPPP',
  'P.....P.PPPxPPPP',
  'PP...PP.PPPPxPPPP',
  '.PPPPP..PPPPPxPPP.UU',
  'PPPPPPP.PPPPPPPPPUUUU',
  'PxxPxxP.PPPPPPPP.UUxUU',
  'PPPxPPP.PPPPPPPPUUUUUU',
  '.PxPPxP.UUUU.UUUU',
  ...PLINTH,
]
const STATUE_HEAP = [...Array.from({ length: 15 }, () => ''), '......PPP', '....PPPPPP...UU', '..PPPxPPPPP.UUUU', '.PPxxPPPPxPPPUUUUU', 'PPPPPPPPxxPPPPUxUUUU', ...PLINTH]
const STATUE_DUST = [...Array.from({ length: 16 }, () => ''), '...ddd....ddd', '..ddddd..ddddd..dd', '.ddddddddddddddddddd', 'dddddddddddddddddddd', ...PLINTH]

// ── The knight: an empty armour that never got its update ────────────────────

export const KNIGHT_BODY: string[] = [
  '.............pp',
  '...........pppp',
  '.........AAAAAppp',
  '.......AAAAAAAA.pp',
  '.......AAAAAAAAA.pp',
  '.......kkkkkkkAA..p',
  '.......kvvkvvkAA',
  '.......kkkkkkkAA',
  '.......AkAkAkAAA',
  '.......AkAkAkAAA',
  '........AAAAAAA',
  '.....AAAzzzzzzAAAA',
  '....AAAAAAAAAAAAAAAC',
  '....AAAAArrAAAAzAAACC',
  '....AAAzAAAAAAAzAAACCC',
  '.....AAzAAAAArrzAAACCC',
  '.....AAzAAAAAAAzArACCC',
  '..AAAA.zzzzzzzzzAAACCC',
  '..AAA..bbbbybbb.AAACCC',
  '.......AAAAAAAA.AA.CCC',
  '.......AAAzzAAA...CCCC',
  '.......ArA..AAA..CCCCC',
  '.......AAA..AAA..CC.CC',
  '......AAAA..AArA..C..C',
  '.....AAAAA.AAAAA',
]
const SWORD = ['S', 'SS', '.S', 'SS', 'SS', 'SSS', 'SS', 'SSS', 'SSS', 'SSS', 'SSS', 'SSS', 'SSS', 'SSS', 'SSS']
const ARMED = (body: Rows, dy = 0): string[] => over(over(body, SWORD, 0, 1 + dy), ['ggggg', '.H', '.H', '.H', '.g'], 0, 16 + dy)
const KL = 16
const KNIGHT_A = ARMED(KNIGHT_BODY)
export const KNIGHT = KNIGHT_A
const KNIGHT_B = ARMED(
  edit(KNIGHT_BODY, {
    20: '.......AAAzzAAA..CCCCC',
    21: '......ArA...AAA..CCCC.C',
    22: '.....AAA....AAA...CC.CC',
    23: '....AAAA.....AAA..C..C',
    24: '....AAA......AAAA',
  }),
)
const KNIGHT_HURT = ARMED(
  edit(KNIGHT_BODY, {
    0: '................pp',
    1: '..............pppp',
    2: '...........AAAAA.pp',
    3: '.........AAAAAAAA.pp',
    4: '.........AAAAAAAAA.p',
    5: '.........kkkkkkkAA',
    6: '.........kkvkkvkAA',
    7: '.........kvkkvkkAA',
    8: '.........AkAkAkAAA',
    9: '........AAkAkAkAA',
    10: '........AAAAAAAA',
  }),
  1,
).slice(0, 25)
const NO_LEFT_ARM = { 11: '.......AzzzzzzAAAA', 12: '......AAAAAAAAAAAAAC', 13: '......AAArrAAAAzAAACC', 14: '.......zAAAAAAAzAAACCC', 15: '.......zAAAAArrzAAACCC', 16: '.......zAAAAAAAzArACCC', 17: '.......zzzzzzzzzAAACCC', 18: '.......bbbbybbb.AAACCC' }
/** The sword high over the helmet, then flat out in front. */
const KNIGHT_RAISE = over(
  right(down(edit(KNIGHT_BODY, NO_LEFT_ARM), 8), KL),
  ['...S', '..SS', '...SS', '..SSS', '...SSS', '...SSS', '....SSS', '....SSS', '....SSS', '....SSS', '..ggggggg', '.....HH', '....AAAA', '....AAAA', '....AAA', '....AAA', '....AAAA', '.....AAA', '.....AAAA', '......AAAA', '......AAAAA'],
  KL - 4,
  0,
)
const KNIGHT_SLASH = over(right(edit(KNIGHT_BODY, NO_LEFT_ARM), KL), ['..............g', '..SSSSSSSSSSSSg....AAAA', 'SSSS.SSSSSSSSSgHHAAAAAA', '..SSSSSSSSSSSSgHHAAAAA', '..............g'], 0, 11)
const HELMET = ['...AAAAA', '.AAAAAAAA', '.AAAAAAAAA', '.kkkkkkkAA', '.kkkkkkkAA', '.AkAkAkAA', '..AAAAAA']
const DROPPED = ['............g', 'SSSSSSSSSSSSgHHH', '............g']
/** Nobody inside: the helmet rolls off, the plates follow. */
const KNIGHT_HEADLESS = over(over(right([...Array.from({ length: 10 }, () => ''), '........zzzzzz', ...edit(KNIGHT_BODY, {}).slice(11)], KL), HELMET, 11, 17), DROPPED, 0, 22)
const KNIGHT_LEGS = over(over(
  over(over([...Array.from({ length: 19 }, () => ''), ...right(edit(KNIGHT_BODY, {}).slice(19), KL).map(r => r.replace(/C/g, '.'))], ['....CCCC', '..CCCCCCC', 'CCCCCCCCCC'], 31, 22), ['..AAAAAA', '.AAAArAAA', 'AArAAAAAAA', 'AAAAAAAAAA'], 27, 21),
  DROPPED,
  0,
  22,
), HELMET, 10, 18)
const KNIGHT_HEAP = over(
  over([...Array.from({ length: 19 }, () => ''), ...right(['......CCCC', '....CCCCCC..AAA', '..CCCCCCAAAAAAAA', '.CCCCAAAAArAAAAAAA', 'CCAAAAAAAAAAAArAAAA', 'AAAArAAAAAAAAAAAAAAA'], KL + 2)], DROPPED, 0, 22),
  HELMET,
  12,
  18,
)

export const BIOME_ACT_MATS: Record<'glitch' | 'popup' | 'gargoyle' | 'knight', Mats> = {
  glitch: { V: ['#c05ae8', '#7a2aa8', '#431468'], n: '#ffb0f0', z: '#120a18', R: ['#ff9af0', '#d94ad0', '#8a2088'], d: '#160828', W: '#ffffff', w: '#dcaaf4', i: '#3a5aff', j: '#ff3c6a', v: '#a040ff', s: '#0a0414', l: '#9a52d0', c: '#4ff0ff', r: '#ff3c5a' },
  popup: { t: ['#7ab0ff', '#3a6ae8', '#2448a8'], q: '#8a5ad8', Q: '#c8b4f0', X: '#ff3c5a', W: '#ffffff', B: ['#ffffff', '#c8d2ff', '#7a86c0'], a: '#ffe45c', e: '#1a0a14', E: '#ff2a4a', m: '#1a0a14', T: '#ffffff', G: '#22b85a', K: '#167a3c', z: '#120a18' },
  gargoyle: { K: ['#f4ead0', '#bda98a', '#7a6850'], W: ['#a8927a', '#7c6a58', '#4c4038'], w: '#4c4038', h: ['#ffffff', '#e0d8c0', '#a89a80'], e: '#ff5a2a', m: '#2a1414', T: '#ffffff', B: '#dccaa4', c: '#3a2e2a', t: ['#bda98a', '#8c7860', '#5c4c3c'], P: ['#a6a2c0', '#6c6890', '#45425f'], z: '#4c4038' },
  knight: { A: ['#dfe6f2', '#93a0b8', '#525e78'], r: '#c8662a', v: '#ff7a3a', k: '#161222', z: '#2a3044', p: ['#ff8aa0', '#d03a5a', '#8a1a3a'], S: ['#ffffff', '#c4ccd8', '#8a94a6'], g: '#c89a3a', H: '#6a4428', b: '#6a4428', y: '#f2c14e', C: ['#b03a5a', '#7a2040', '#4a1228'] },
}

export const BIOME_ACTS: Record<'glitch' | 'popup' | 'gargoyle' | 'knight', FoeActs> = {
  glitch: {
    // the line, the tear, the dark; the small eyes, then the big one, last
    enter: [CRACK_LINE, CRACK_HALF, CRACK_SHUT, crack(1, k => (k > 6 ? 1 : 0)), crack(1, k => (k > 0 ? 1 : 0))],
    move: [
      [GLITCH_STARE, 42, 0],
      [crack(1, k => (k > 0 && k % 3 === 0 ? 0 : 1), -6), 5, 0],
      [GLITCH, 24, 1],
      [crack(1, k => (k % 3 === 1 ? 0 : 1), -6, 3), 5, 1],
      [GLITCH_STARE, 24, 1],
    ],
    beat: 2.4,
    hurt: CRACK_BROKEN,
    strike: [crack(1, all(1), -6, 0, 'j')],
    reach: { opens: [over(gap(38), RIFT_HALF, 14, 13), over(gap(38), RIFT_EYE, 14, 13), ARMS_OUT, ARMS_CLOSE], holds: 0.75 },
    die: [CRACK_BROKEN, crack(1, k => (k > 0 && k < 9 ? 0 : 1)), crack(1, k => (k > 0 ? 0 : 1)), CRACK_SHUT, CRACK_HALF, CRACK_LINE],
    dieAt: [0, 0.12, 0.26, 0.44, 0.56, 0.68],
    looms: true,
    left: 0,
  },
  popup: {
    enter: [POPUP_DOT, POPUP_THIN, POPUP_FOLD],
    move: [
      [POPUP, 40, 0],
      [POPUP_PRESS, 12, 0],
      [POPUP, 48, 1],
    ],
    beat: 1.1,
    hurt: POPUP_HURT,
    strike: [POPUP_YELL],
    reach: { opens: [SPAM_1, SPAM_2, SPAM_3] },
    die: [POPUP_AIM, POPUP_CLICK, POPUP_FOLD, POPUP_THIN, POPUP_DOT],
    dieAt: [0, 0.2, 0.36, 0.46, 0.56],
    left: 0,
  },
  gargoyle: {
    enter: [STATUE, STATUE, STATUE_CRACKED],
    move: [
      [GARGOYLE, 55, 0],
      [GARGOYLE_B, 45, 0],
    ],
    beat: 1.4,
    hurt: GARGOYLE_HURT,
    strike: [GARGOYLE_POUNCE],
    reach: 'leap',
    die: [GARGOYLE_HURT, STATUE, STATUE_CRACKED, STATUE_SPLIT, STATUE_HEAP, STATUE_DUST],
    dieAt: [0, 0.14, 0.32, 0.46, 0.6, 0.78],
    left: 0,
    mats: { x: '#1c1a2c', U: ['#8a86a8', '#565278', '#36334e'], Q: ['#a6a2c0', '#6c6890', '#45425f'], d: ['#c8c4dc', '#9a96b4', '#74708e'] },
  },
  knight: {
    move: [
      [right(KNIGHT_A, KL), 50, 0],
      [right(KNIGHT_B, KL), 50, 0],
    ],
    beat: 0.9,
    hurt: right(KNIGHT_HURT, KL),
    strike: [KNIGHT_RAISE, KNIGHT_SLASH],
    reach: 'charge',
    die: [right(KNIGHT_HURT, KL), KNIGHT_HEADLESS, KNIGHT_LEGS, KNIGHT_HEAP],
    dieAt: [0, 0.14, 0.34, 0.54],
    left: KL,
  },
}
