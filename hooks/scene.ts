import type { Cast, Foe, Fx, Hero, MapEvent, Quest } from '../types'
import { diffLabel, heroMax, restHeal, itemName, looks, rnd, shortTool, spellById, swarmName } from './game'
import { dec, L, pc } from './i18n'
import { BIOME_CSS, BIOME_FOE_ART, biomeBackdrop, fadeIn } from './biome-art'
import { biomeView, biomeWhere, themedName, trackOf } from './biomes'
import type { Town } from './town'
import { townAltLine, townLayer } from './town-art'

// ── Pixel sprites: drawn from letter grids, shaded and outlined automatically ──
//
// A material is either one fixed colour, or a ramp [light, base, shadow]: the
// light falls from the top left, so a pixel with nothing above or to its left
// is lit, one with nothing below or to its right is in shadow, and a pixel
// under another material is in that material's cast shadow.

type Ramp = readonly [string, string, string]
type Mat = string | Ramp
type Mats = Record<string, Mat>

const OUTLINE = '#120a18'
const cache = new Map<string, string>()

function grid(rows: readonly string[], flip: boolean): string[][] {
  const w = Math.max(...rows.map(r => r.length))
  return rows.map(r => {
    const a = r.padEnd(w, '.').split('')
    return flip ? a.reverse() : a
  })
}

/** Lays `top` over `base` at (dx, dy); '.' in `top` lets the base show through. */
function overlay(base: readonly string[], top: readonly string[], dx = 0, dy = 0): string[] {
  const out = base.map(r => r.split(''))
  top.forEach((r, y) => {
    while (out.length <= y + dy) out.push([])
    const row = out[y + dy]
    if (!row) return
    r.split('').forEach((c, x) => {
      if (c === '.') return
      while (row.length < x + dx) row.push('.')
      row[x + dx] = c
    })
  })
  return out.map(r => r.join(''))
}

function colours(rows: readonly string[], mats: Mats, flip: boolean, outline: boolean): (string | null)[][] {
  const g = grid(rows, flip)
  const h = g.length
  const w = g[0]?.length ?? 0
  const at = (x: number, y: number) => g[y]?.[x] ?? '.'
  const solid = (c: string) => c !== '.' && mats[c] !== undefined
  const pad = outline ? 1 : 0
  const out: (string | null)[][] = Array.from({ length: h + 2 * pad }, () => Array<string | null>(w + 2 * pad).fill(null))
  for (let y = -pad; y < h + pad; y++) {
    for (let x = -pad; x < w + pad; x++) {
      const c = at(x, y)
      const row = out[y + pad] as (string | null)[]
      if (!solid(c)) {
        if (outline && (solid(at(x - 1, y)) || solid(at(x + 1, y)) || solid(at(x, y - 1)) || solid(at(x, y + 1)))) row[x + pad] = OUTLINE
        continue
      }
      const m = mats[c] as Mat
      if (typeof m === 'string') {
        row[x + pad] = m
        continue
      }
      const up = at(x, y - 1)
      let col = m[1]
      if (!solid(at(x, y + 1)) || !solid(at(x + 1, y))) col = m[2]
      else if (!solid(up) || !solid(at(x - 1, y))) col = m[0]
      else if (up !== c && typeof mats[up] !== 'string') col = m[2]
      row[x + pad] = col
    }
  }
  return out
}

const n2 = (v: number) => +v.toFixed(2)

/** One path per colour: each run of same-coloured cells in a row is a small closed box. */
function rects(cells: (string | null)[][], p: number, ox: number, oy: number, white: boolean): string {
  const paths = new Map<string, string>()
  cells.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const c = row[x]
      if (!c) {
        x++
        continue
      }
      let w = 1
      while (x + w < row.length && row[x + w] === c) w++
      const k = white ? '#ffffff' : c
      paths.set(k, (paths.get(k) ?? '') + `M${n2(ox + x * p)} ${n2(oy + y * p)}h${n2(w * p)}v${p}h-${n2(w * p)}z`)
      x += w
    }
  })
  let s = ''
  for (const [c, d] of paths) s += `<path d="${d}" fill="${c}"/>`
  return s
}

type SpriteOpts = { flip?: boolean; outline?: boolean; white?: boolean }

/** A sprite drawn with its top-left grid cell at the origin (the outline sits one pixel outside). */
function sprite(key: string, rows: readonly string[], mats: Mats, p: number, o: SpriteOpts = {}): string {
  const id = `${key}|${p}|${o.flip ? 1 : 0}|${o.outline === false ? 0 : 1}|${o.white ? 1 : 0}`
  const hit = cache.get(id)
  if (hit !== undefined) return hit
  const outline = o.outline !== false
  const s = rects(colours(rows, mats, !!o.flip, outline), p, outline ? -p : 0, outline ? -p : 0, !!o.white)
  cache.set(id, s)
  return s
}

function at(x: number, y: number, inner: string): string {
  return `<g transform="translate(${+x.toFixed(2)} ${+y.toFixed(2)})">${inner}</g>`
}

export function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function cut(s: string, n: number): string {
  return s.length > n ? s.slice(0, n - 1) + '…' : s
}

// ── Timing: loops resume where they were, one-shots resume mid-play ─────────

/** An endless loop whose phase comes from the clock, so a redraw does not restart it. */
function loop(name: string, dur: number, at: number, timing = 'linear'): string {
  return `animation:${name} ${dur}s ${(-((at / 1000) % dur)).toFixed(3)}s ${timing} infinite`
}
/** A one-shot animation; `delay` already has the elapsed time taken off. */
function once(name: string, dur: number, delay: number, timing = 'ease-out'): string {
  return `animation:${name} ${Math.max(0.01, dur).toFixed(2)}s ${delay.toFixed(2)}s ${timing} both`
}

// ── Palettes ─────────────────────────────────────────────────────────────────

const SKIN: Ramp = ['#ffe0c2', '#f1c9a5', '#c4906c']
const BEARD: Ramp = ['#ffffff', '#d9dce8', '#9aa0b8']
const GOLD: Ramp = ['#ffe9a0', '#f2c14e', '#a8741f']
const WOOD: Ramp = ['#c99258', '#8a5a2b', '#55351a']
const BOOT: Ramp = ['#6e4c38', '#4a3226', '#2b1d16']
const GEM: Ramp = ['#d6ffff', '#4fd8ff', '#1f7fbf']
const ROBE_BLUE: Ramp = ['#6f9be0', '#3e62a0', '#263c66']
const SLEEVE_BLUE: Ramp = ['#5a84c8', '#33548c', '#1f3256']
const ROBE_PURPLE: Ramp = ['#9a72d8', '#5c3590', '#371e5c']
const SLEEVE_PURPLE: Ramp = ['#8460c4', '#4d2b7c', '#2c174a']
const ROBE_RED: Ramp = ['#e0707a', '#a3323f', '#661a26']
const SLEEVE_RED: Ramp = ['#cc5c66', '#8c2834', '#55141e']
const ROBE_TEAL: Ramp = ['#6fd6c0', '#2f9484', '#1a5a52']
const SLEEVE_TEAL: Ramp = ['#5cc2ac', '#277f71', '#164c45']

// ── The heroes (26 × 32 cells of 2 px) ───────────────────────────────────────
//
// A character is a bare body (no gear), two leg frames, a front hand drawn over
// what it holds, and anchors: the cells where each kind of equipment is pinned.
// Each equipment look is one small sprite of its own (ITEM_ART below) with a pin,
// the cell of the sprite that sits on the character's anchor. The same sprite
// goes on the sorcerer, on Claude, and in the inventory (itemIconSvg).

const P = 2

/** The sorcerer: hooded, white-bearded, in a robe the body piece colours. */
const SORCERER_BASE = [
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  '..........HHHHH',
  '........HHHHHHHHH',
  '.......HHHHHHHHHHH',
  '......HHHHHHHKKKKHH',
  '......HHHHHHKKKKKKH',
  '.....HHHHHHKKKKeKKK',
  '.....HHHHHHKKKKKKKKK',
  '.....HHHHHHHWKKKKKK',
  '.....HHHHHHWWWWWWWW',
  '......HHHHWWWWWWWWW',
  '......RRRRWWWWWWWWRR',
  '.....RRRRRRWWWWWWSSSS',
  '.....RRRRRRRWWWWSSSSShh',
  '....RRRRRRRRRWWRRRSSShh',
  '....RRRRRRRRRRRRRRRR',
  '....RRRRRRRRRyyyyyRR',
  '....RRRRRRRRRRRRRRRR',
  '...RRRRRRRRRRRRRRRRRR',
  '...RRRRRRRRRRRRRRRRRR',
  '..RRRRRRRRRRRRRRRRRRRR',
  '..tttttttttttttttttttt',
]

/**
 * Claude, the little orange creature of the Claude Code logo: a wide block with
 * two tall dark eyes, a stub arm on each side and four short legs. Its lower half
 * (R, belt r) is plain orange until a body piece dresses it in that piece's colour.
 */
const CLAUDE_BASE = [
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  '.......OOOOOOOOOOOOOOOOOOOO',
  '.......OOOOOOOOOOOOOOOOOOOO',
  '.......OOOOOOOOOOOOOOOOOOOO',
  '.......OOOOOOEEOOOOOEEOOOOO',
  '.......OOOOOOEEOOOOOEEOOOOO',
  '.......OOOOOOEEOOOOOEEOOOOO',
  '.......OOOOOOOOOOOOOOOOOOOO',
  '....OOOOOOOOOOOOOOOOOOOOOOO',
  '....OOOOOOOOOOOOOOOOOOOOOOO',
  '.......rrrrrrrrrrrrrrrrrrrr',
  '.......RRRRRRRRRRRRRRRRRRRR',
  '.......RRRRRRRRRRRRRRRRRRRR',
  '.......RRRRRRRRRRRRRRRRRRRR',
  '.......RRRRRRRRRRRRRRRRRRRR',
]

type AnchorId = 'head' | 'hood' | 'hand' | 'back' | 'neck'
type Pin = readonly [number, number]

type Character = {
  id: Hero
  /** How the scene's text names it. */
  name: string
  base: readonly string[]
  /** The two walking frames, laid from row `legsY`. */
  legs: readonly [readonly string[], readonly string[]]
  legsY: number
  /** The hand (or arm) drawn over the weapon it holds. */
  hand: readonly string[]
  anchors: Record<AnchorId, Pin>
  /** Anchors whose items go behind the body instead of over it. */
  behind?: readonly AnchorId[]
  /** Where an orb floats, in cells. */
  orb: Pin
  /** Where column 0 of the grid is drawn, in cells from the hero's spot (default 0). */
  ox?: number
  /** The body with no body piece worn. */
  undressed?: (rows: string[]) => string[]
  /** The body under a hat that hides the head (the sorcerer's hood becomes long grey hair). */
  bare?: (rows: string[]) => string[]
  /** The body's own colours; `robe` and `sleeve` are the body piece's, or none. */
  mats: (robe: Ramp | null, sleeve: Ramp | null) => Mats
}

const CLAUDE_ORANGE: Ramp = ['#f09a76', '#d97757', '#a24f33']

const CHARACTERS: Record<Hero, Character> = {
  sorcier: {
    id: 'sorcier',
    get name() {
      return L('the mage', 'le mage')
    },
    base: SORCERER_BASE,
    legs: [
      ['.....FFFF.......FFFF', '....FFFFF.......FFFFF'],
      ['.........FFF.FFF', '........FFFF.FFFF'],
    ],
    legsY: 30,
    hand: [...Array<string>(21).fill(''), '.....................hh', '.....................hh'],
    anchors: { head: [12, 9], hood: [12, 9], hand: [21, 21], back: [0, 18], neck: [12, 19] },
    orb: [-2, 8],
    bare: rows => rows.map((r, y) => (y < 12 ? '' : r.replace(/H/g, 'W'))),
    mats: (robe, sleeve) => ({
      H: robe ?? ROBE_BLUE,
      R: robe ?? ROBE_BLUE,
      S: sleeve ?? SLEEVE_BLUE,
      K: SKIN,
      h: SKIN,
      e: '#1b1b2a',
      W: BEARD,
      t: GOLD,
      F: BOOT,
    }),
  },
  claude: {
    id: 'claude',
    name: 'Claude',
    base: CLAUDE_BASE,
    legs: [
      ['........OO...OO....OO...OO', '........OO...OO....OO...OO', '........OO...OO....OO...OO'],
      ['..........OO..OO..OO..OO', '..........OO..OO..OO..OO', '..........OO..OO..OO..OO'],
    ],
    legsY: 29,
    hand: [...Array<string>(22).fill(''), '...........................OOO', '...........................OOO'],
    // four free columns on the left for the cape to flow out behind; drawn 4 cells left to stay in place
    ox: -4,
    // the hood hangs behind its head, pulled back like a cowl
    anchors: { head: [17, 15], hood: [16, 10], hand: [28, 23], back: [1, 15], neck: [17, 22] },
    behind: ['hood'],
    orb: [1, 11],
    // bare, its lower half is plain orange: one letter, so no seam is shaded across it
    undressed: rows => rows.map(r => r.replace(/[rR]/g, 'O')),
    mats: (robe, sleeve) => ({
      O: CLAUDE_ORANGE,
      E: '#1a1210',
      R: robe ?? CLAUDE_ORANGE,
      r: robe ? GOLD : CLAUDE_ORANGE,
      S: sleeve ?? CLAUDE_ORANGE,
    }),
  },
}

/** The x of the hero's grid in the scene. */
function heroX(ch: Character): number {
  return HX + (ch.ox ?? 0) * P
}

function characterOf(q: Pick<Quest, 'prog'>): Character {
  return CHARACTERS[q.prog.hero] ?? CHARACTERS.sorcier
}

/** The playable skins, in the order the chooser shows them, with the name it gives each. */
export const SKINS: readonly { id: Hero; label: string }[] = [
  {
    id: 'sorcier',
    get label() {
      return L('The sorcerer', 'Le sorcier')
    },
  },
  { id: 'claude', label: 'Claude' },
]

/** How the scene's text names the hero ("the mage" / "le mage", or "Claude"). */
export function heroName(hero: Hero): string {
  return (CHARACTERS[hero] ?? CHARACTERS.sorcier).name
}

// ── Equipment sprites ────────────────────────────────────────────────────────

/** Every equipment colour, one letter each, shared by all the item sprites. */
const ITEM_MATS: Mats = {
  w: WOOD,
  n: ['#6a5a7a', '#3e3050', '#241a30'],
  c: GEM,
  C: '#ffffff',
  l: ['#c8fff0', '#4fe0c0', '#1f9a84'],
  v: ['#efe4ff', '#b18cff', '#6a4cc0'],
  P: ['#8f72e6', '#5b3fa8', '#36226a'],
  Y: ['#fff6b8', '#ffe45c', '#d29a1c'],
  y: GOLD,
  g: '#ff3c5a',
  Q: ['#d0609e', '#8a2f8f', '#561a5c'],
  a: ['#e0ffff', '#7df9ff', '#2a9cc0'],
  U: ['#7a8ad8', '#4a5aa8', '#2c3870'],
  u: GOLD,
  B: ['#6aa0ff', '#3d7bd9', '#24509a'],
  p: '#f0f4ff',
}

const STAFF_HEAD = ['...cc', '..cCCc', '.wcCCcw', '.w.cc.w', '.ww..ww', '..wwww', '...ww']
const STAFF = STAFF_HEAD.concat(Array<string>(24).fill('...ww'))
/** What the hero holds with no weapon worn: a plain wooden wand. */
const STICK = ['.c', 'cCc', '.w', '.w', '.w', '.w', '.w', '.w']
const LAMBDA_WAND = ['.l', 'lCl', '.l', '.y', '.n', '.n', '.n', '.n', '.n']
const SCEPTRE = ['..v', '.vCv', 'vCCCv', '.vvv', '..v', '.yYy', '..y', '..y', '..y', '..y', '..y', '..y', '..y', '..y', '..y', '..y', '..y', '..y', '.yyy']
const HAT = [
  '....PP',
  '.....PPP',
  '......PPP',
  '.......PPPP',
  '........PPPP',
  '........PPPPP',
  '.......PPPPPPP',
  '.......PPPYPPPP',
  '......PPPYYYPPPP',
  '......PPPPYPPPPPP',
  '.....yyyyyyyyyyyyy',
  '....PPPPPPPPPPPPPPPPPP',
]
const CROWN = ['Y..Y..Y', 'YY.Y.YY', 'YgYYYgY', 'YYYYYYY']
const HOOD = [
  '.....UUUUU',
  '...UUUUUUUUU',
  '..UUUUUUUUUUU',
  '.UUUUUUu....uU',
  '.UUUUUu......U',
  'UUUUUu',
  'UUUUUu',
  'UUUUUUu',
  'UUUUUu',
  '.UUUu',
]
const CAPE = ['......QQ', '.....QQQ', '....QQQQ', '....QQQQ', '...QQQQ', '...QQQQ', '..QQQQQ', '..QQQQ', '.QQQQ', '.QQQQ', '..QQ', '...Q']
const ROBE = ['...RRRR', '..SRRRRS', '.SSRyRRSS', 'SS.RRRR.SS', '...RRRR', '..RRRRRR', '..RRyRRR', '.RRRRRRRR', '.RRRyRRRR', 'RRRRRRRRRR', 'yyyyyyyyyy']
const COAT = ['..QQ..QQ', '.QQRRRRQQ', '.SSRyRRSS', 'SS.RRRR.SS', '...RyRR', '..RRRRRR', '..RRyRRR', '.RRRRRRRR', '.RRRyRRRR', 'RRRRRRRRRR', 'RRRRRRRRRR']
const AMULET = ['y..y', 'yaay', '.aa.']
const ORB_BALL = ['..aaa', '.aCaaa', 'aCaaaaa', 'aaaaaaa', '.aaaaa', '..aaa']
const BOOK = ['BBBBBBBB', 'BppppppB', 'BpBBBBpB', 'BppppppB', 'BpBBBpB', 'BppppppB', 'BBBBBBBB']

/** One sprite pinned on a character: `pin` is the cell that sits on the anchor. */
type Layer = { rows: readonly string[]; anchor: AnchorId; pin: Pin; behind?: boolean }

type ItemArt = {
  /** The sprite alone, for the inventory. */
  icon: readonly string[]
  /** What it adds to the hero's grid. */
  layers: Layer[]
  /** A weapon: the cell spells leave from. */
  tip?: Pin
  /** A head piece that hides the head under it. */
  hidesHead?: boolean
  /** A body piece: the colour it dresses the hero in. */
  robe?: readonly [Ramp, Ramp]
  /** A bijou drawn around the hero instead of on it. */
  float?: 'orbit' | 'hover'
}

const STICK_ART: ItemArt = { icon: STICK, layers: [{ rows: STICK, anchor: 'hand', pin: [1, 5] }], tip: [1, 1] }

/** Each equipment look (BASES[].look in game.ts) drawn once. */
export const ITEM_ART: Record<string, ItemArt> = {
  baton: { icon: STAFF_HEAD.concat(Array<string>(8).fill('...ww')), layers: [{ rows: STAFF, anchor: 'hand', pin: [3, 21] }], tip: [4, 2] },
  baguette: { icon: LAMBDA_WAND, layers: [{ rows: LAMBDA_WAND, anchor: 'hand', pin: [1, 6] }], tip: [1, 1] },
  sceptre: { icon: SCEPTRE, layers: [{ rows: SCEPTRE, anchor: 'hand', pin: [2, 14] }], tip: [2, 2] },
  chapeau: { icon: HAT, layers: [{ rows: HAT, anchor: 'head', pin: [12, 9] }], hidesHead: true },
  couronne: { icon: CROWN, layers: [{ rows: CROWN, anchor: 'head', pin: [3, 4] }] },
  capuche: { icon: HOOD, layers: [{ rows: HOOD, anchor: 'hood', pin: [7, 0] }] },
  cape: { icon: CAPE, layers: [{ rows: CAPE, anchor: 'back', pin: [0, 0], behind: true }], robe: [ROBE_PURPLE, SLEEVE_PURPLE] },
  robe: { icon: ROBE, layers: [], robe: [ROBE_TEAL, SLEEVE_TEAL] },
  manteau: { icon: COAT, layers: [{ rows: CAPE, anchor: 'back', pin: [0, 0], behind: true }], robe: [ROBE_RED, SLEEVE_RED] },
  amulette: { icon: AMULET, layers: [{ rows: AMULET, anchor: 'neck', pin: [1, 0] }] },
  orbe: { icon: ORB_BALL, layers: [], float: 'hover' },
  grimoire: { icon: BOOK, layers: [], float: 'orbit' },
}

function artOf(gear: readonly string[]): ItemArt[] {
  return gear.map(id => ITEM_ART[id]).filter((x): x is ItemArt => x !== undefined)
}

function weaponOf(gear: readonly string[]): ItemArt {
  return artOf(gear).find(a => a.tip) ?? STICK_ART
}

function bodyPiece(gear: readonly string[]): ItemArt | undefined {
  return artOf(gear).find(a => a.robe)
}

/** Lays `top` under `base`: it shows only where the base is empty. */
function underlay(base: readonly string[], top: readonly string[], dx: number, dy: number): string[] {
  const under = overlay(Array<string>(base.length).fill(''), top, dx, dy)
  return base.map((r, y) => {
    const c = under[y] ?? ''
    const w = Math.max(r.length, c.length)
    let out = ''
    for (let x = 0; x < w; x++) out += r[x] && r[x] !== '.' ? r[x] : c[x] && c[x] !== '.' ? c[x] : '.'
    return out
  })
}

/** Builds a character's grid for this gear and leg frame (0 or 1). */
function heroRows(ch: Character, gear: readonly string[], frame: 0 | 1): string[] {
  const arts = artOf(gear)
  let rows = ch.base.slice()
  if (ch.bare && arts.some(a => a.hidesHead)) rows = ch.bare(rows)
  if (ch.undressed && !arts.some(a => a.robe)) rows = ch.undressed(rows)
  rows = overlay(rows, ch.legs[frame], 0, ch.legsY)
  const place = (l: Layer): [number, number] => {
    const [ax, ay] = ch.anchors[l.anchor]
    return [ax - l.pin[0], ay - l.pin[1]]
  }
  // the neck, then the head, then the weapon, then the hand that holds it
  const back = (l: Layer) => l.behind === true || (ch.behind ?? []).includes(l.anchor)
  const front = arts.flatMap(a => a.layers).filter(l => !back(l))
  const order: AnchorId[] = ['neck', 'hood', 'head']
  for (const id of order) for (const l of front.filter(x => x.anchor === id)) rows = overlay(rows, l.rows, ...place(l))
  for (const l of weaponOf(gear).layers) rows = overlay(rows, l.rows, ...place(l))
  rows = overlay(rows, ch.hand)
  for (const l of arts.flatMap(a => a.layers).filter(back)) {
    const [dx, dy] = place(l)
    rows = underlay(rows, l.rows, dx, dy)
  }
  return rows
}

function heroMats(ch: Character, gear: readonly string[]): Mats {
  const robe = bodyPiece(gear)?.robe
  return { ...ITEM_MATS, ...ch.mats(robe?.[0] ?? null, robe?.[1] ?? null) }
}

/** The cell, relative to the hero's grid, that spells leave from. */
function tipCell(ch: Character, gear: readonly string[]): { x: number; y: number } {
  const w = weaponOf(gear)
  const l = w.layers[0]
  const tip = w.tip ?? [0, 0]
  if (!l) return { x: 0, y: 0 }
  const [ax, ay] = ch.anchors[l.anchor]
  return { x: ax - l.pin[0] + tip[0] + 0.5, y: ay - l.pin[1] + tip[1] + 0.5 }
}

/** One frame of the hero as SVG paths, its grid's top-left at the origin. */
function heroSprite(ch: Character, gear: readonly string[], frame: 0 | 1, white = false): string {
  const key = gear.slice().sort().join(',')
  return sprite(`hero-${ch.id}-${frame}-${key}`, heroRows(ch, gear, frame), heroMats(ch, gear), P, { white })
}

/**
 * A standalone SVG of one equipment piece (a base id of game.ts, e.g. 'chapeau'),
 * drawn with the same sprite the hero wears, `cell` px per grid cell. Empty for an unknown id.
 */
export function itemIconSvg(base: string, cell = 3): string {
  const art = ITEM_ART[base]
  if (!art) return ''
  const robe = art.robe
  const mats: Mats = robe ? { ...ITEM_MATS, R: robe[0], S: robe[1] } : ITEM_MATS
  const w = Math.max(...art.icon.map(r => r.length)) + 2
  const h = art.icon.length + 2
  const paths = sprite(`icon-${base}`, art.icon, mats, cell)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w * cell} ${h * cell}" width="${w * cell}" height="${h * cell}" shape-rendering="crispEdges"><g transform="translate(${cell} ${cell})">${paths}</g></svg>`
}

/** A standalone SVG of a character wearing `gear` (look ids), standing, for portraits and previews. */
export function heroPortraitSvg(hero: Hero, gear: readonly string[], cell = 3): string {
  const ch = CHARACTERS[hero] ?? CHARACTERS.sorcier
  const rows = heroRows(ch, gear, 0)
  const w = Math.max(...rows.map(r => r.length)) + 2
  const h = rows.length + 2
  const paths = sprite(`portrait-${hero}-${gear.slice().sort().join(',')}`, rows, heroMats(ch, gear), cell)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w * cell} ${h * cell}" width="${w * cell}" height="${h * cell}" shape-rendering="crispEdges"><g transform="translate(${cell} ${cell})">${paths}</g></svg>`
}

// ── Monsters (2 px cells, facing left toward the hero) ──────────────────────

type FoeArt = { rows: string[]; mats: Mats; fly?: boolean; p?: number }
const FOES: Record<Foe, FoeArt> = {
  slime: {
    rows: [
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
    mats: { S: ['#8af0b4', '#3fbf7a', '#1f7a4a'], w: '#d8ffe8', e: '#0d1b14', E: '#ffffff', m: '#0f3a24' },
  },
  bat: {
    rows: [
      'w.....................w',
      'ww.........b...b.....ww',
      'www........bbbbb....www',
      'wwww......bbbbbbb..wwww',
      'wwwwww...bbebbbebwwwwww',
      'wwwwwwwwwbbbbbbbbwwwwww',
      '.wwwwwwwwbbfbbfbbwwwww',
      '..www.wwwwbbbbbwwww.ww',
      '.........w.bbb.w',
      '............b',
    ],
    mats: { w: ['#7a5cc0', '#4e3690', '#2e1f5c'], b: ['#b49ae8', '#8b6bd6', '#5a42a0'], e: '#ffdf6b', f: '#ffffff' },
    fly: true,
  },
  bug: {
    rows: [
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
      '......L.L..L.L..L.L',
      '.....L..L..L..L.L..L',
    ],
    mats: { a: '#f2c14e', H: ['#5a5470', '#3a3450', '#221d33'], S: ['#ff8a7a', '#e0525e', '#982a3a'], w: '#ffd6cf', l: '#6a1a26', e: '#fff6d5', m: '#f2c14e', L: '#2a2238' },
  },
  ghost: {
    rows: [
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
      'GG.GGGG..GGGG.GG',
      'G...GG....GG...G',
    ],
    mats: { G: ['#ffffff', '#cfe8ff', '#86a8d8'], e: '#2a3350', m: '#3a4670' },
    fly: true,
  },
  golem: {
    rows: [
      '......ggKKgg',
      '.....KKKKKKKK',
      '.....KKeeKKeeK',
      '.....KKKKKKKKK',
      '......KKmmmmK',
      '..ggKKKKKKKKKKKgg',
      '.KKKKKKKKKKKKKKKKK',
      'KKKK.KKKKKKKKKK.KKKK',
      'KKKK.KKKKvvKKKK.KKKK',
      'KKKK.KKKKvvKKKK.KKKK',
      'KKK..KKKKKKKKKK..KKK',
      'KKK..KKKKKKKKKK..KKK',
      'kkk..KKKK..KKKK..kkk',
      '.....KKKK..KKKK',
      '....KKKKK..KKKKK',
    ],
    mats: { K: ['#c8cede', '#9aa3b5', '#5f6880'], k: '#5f6880', g: ['#8ad06a', '#4f9a3a', '#2f6a24'], e: '#ff7a59', m: '#3a3f52', v: '#7df9ff' },
    p: 3,
  },
  // the monsters of the Code Flux, the jungle and the castle (biome-art.ts)
  ...BIOME_FOE_ART,
}

// ── Objects ─────────────────────────────────────────────────────────────────

const CHEST = [
  '..MMMMMMMMMMMM',
  '.MwwwwwwwwwwwwM',
  'MwwwwwwwwwwwwwwM',
  'MwwwwwwwwwwwwwwM',
  'MMMMMMMLLMMMMMMM',
  'MwwwwwwLLwwwwwwM',
  'MwwwwwwwwwwwwwwM',
  'MwwwwwwwwwwwwwwM',
  'MwwwwwwwwwwwwwwM',
  'MMMMMMMMMMMMMMMM',
]
const CHEST_MATS: Mats = { M: GOLD, w: WOOD, L: '#fff2b0' }
const SHRINE = [
  '.....YY',
  '....YYYY',
  '....YfYY',
  '.....YY',
  '...SSSSSSSS',
  '....SSSSSS',
  '....SsSSsS',
  '....SSSSSS',
  '....SSSSSS',
  '....SsSSsS',
  '....SSSSSS',
  '....SSSSSS',
  '...SSSSSSSS',
  '..SSSSSSSSSS',
]
const SHRINE_MATS: Mats = { Y: ['#fff3b0', '#ffc94a', '#e07a1c'], f: '#ffffff', S: ['#9aa2c0', '#6b7393', '#434a66'], s: '#2e3350' }
const CRYSTAL = ['....C', '...CCC', '..CcCCC', '.CccCCCC', 'CccCCCCCC', '.CcCCCCC', '..CCCCC', '...CCC', '....C']
const CRYSTAL_MATS: Mats = { C: ['#e9dcff', '#b18cff', '#6a4cc0'], c: '#ffffff' }
const COIN = ['..YYY', '.YyyYY', 'YyYYoYY', 'YyYYoYY', 'YYYYoYY', '.YYooY', '..YYY']
const COIN_MATS: Mats = { Y: GOLD, y: '#fff6c8', o: '#a8741f' }
const POTION = ['..cc', '..cc', '.gggg', 'rrrrrr', 'rRrrrr', 'rRrrrr', 'rrrrrr', '.rrrr']
const POTION_MATS: Mats = { c: WOOD, g: ['#ffffff', '#cfe8ff', '#8aa8c8'], r: ['#ff8aa0', '#e0405e', '#9a1f3a'], R: '#ffd0da' }

// spell projectiles
const ORB = ['..OO', '.OooO', 'OoWWoO', 'OoWWoO', '.OooO', '..OO']
const ORB_MATS: Mats = { O: '#2fb8e8', o: '#7df9ff', W: '#ffffff' }
const FIREBALL = ['......rr', '...rrrooy', '.rrooyyyWy', 'rrooyyWWWy', '.rrooyyyWy', '...rrrooy', '......rr']
const FIRE_MATS: Mats = { r: '#d8361e', o: '#ff8a2a', y: '#ffd24a', W: '#fff8d0' }
const SHARD = ['......ii', '..iiiiIIi', 'iiiiIIIIIW', '..iiiiIIi', '......ii']
const SHARD_MATS: Mats = { i: '#6fc4ff', I: '#cfefff', W: '#ffffff' }
const METEOR = ['......oo', '....ooyyo', '..ooyyWWyR', 'ooyyyWWWRR', '..ooyyRRRR', '....ooRRR', '.......R']
const METEOR_MATS: Mats = { o: '#ff8a2a', y: '#ffd24a', W: '#fff8d0', R: '#7a3a2a' }
const VOID = ['..VVVV', '.VvvvvV', 'VvkkkkvV', 'VvkkkkvV', 'VvkkkkvV', '.VvvvvV', '..VVVV']
const VOID_MATS: Mats = { V: '#b18cff', v: '#5b2a9a', k: '#05010d' }
const FLAME = ['....yy', '..yyyoo', '.yWWyoor', 'yWWWyoorr', '.yWWyoor', '..yyyoo', '....yy']

const DRAGON = [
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
const DRAGON_MATS: Mats = {
  W: ['#7a2a50', '#5b1d3a', '#3a1024'],
  w: ['#d86a6a', '#a8404a', '#6a2030'],
  D: ['#e85a5a', '#b8323f', '#7a1a28'],
  B: ['#ffd08a', '#f0a04b', '#b86a24'],
  H: ['#fff2e0', '#e0cdb0', '#a8906a'],
  E: '#ffe45c',
  T: '#fff2e0',
  m: '#4a0a14',
  C: '#2b1020',
  L: ['#c8404a', '#962630', '#5e1420'],
  b: '#c87a30',
}

// ── Scene constants ──────────────────────────────────────────────────────────

const W = 480
const H = 270
const GROUND = 214
/** Ground speed in px per second: one 48px tile every half second. */
const V = 96
const STEP = 0.25
const HX = 52
/** Top of the hero's grid; the feet end 2px into the grass. */
const HERO_Y = GROUND + 2 - 32 * P
const HCX = HX + 26

const CSS = `
text{font-family:ui-monospace,Menlo,monospace}
.fb{transform-box:fill-box;transform-origin:center}
@keyframes scroll48{to{transform:translateX(-48px)}}
@keyframes scroll240{to{transform:translateX(-240px)}}
@keyframes scroll480{to{transform:translateX(-480px)}}
@keyframes legA{0%,49.9%{opacity:1}50%,100%{opacity:0}}
@keyframes legB{0%,49.9%{opacity:0}50%,100%{opacity:1}}
@keyframes squash{0%{transform:scale(1.04,.95)}35%{transform:scale(1,1)}62%{transform:scale(.98,1.03)}100%{transform:scale(1.04,.95)}}
@keyframes shadow{0%,100%{transform:scaleX(1.1)}60%{transform:scaleX(.9)}}
@keyframes blink{0%,100%{opacity:.2}50%{opacity:1}}
@keyframes glow{0%,100%{opacity:.35}50%{opacity:1}}
@keyframes orbit{from{transform:rotate(0deg) translateX(30px) rotate(0deg)}to{transform:rotate(360deg) translateX(30px) rotate(-360deg)}}
@keyframes fly{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
@keyframes approach{from{transform:translateX(170px)}to{transform:translateX(0)}}
@keyframes drift{to{transform:translateX(-30px)}}
@keyframes slide{to{transform:translateX(var(--mx))}}
@keyframes fade{to{opacity:0}}
@keyframes win{0%{opacity:0}6%,94%{opacity:1}100%{opacity:0}}
@keyframes stay{0%{opacity:0}10%,100%{opacity:1}}
@keyframes reveal{from{transform:scaleX(1)}to{transform:scaleX(0)}}
@keyframes shot{0%{transform:translate(0,0) scale(.4);opacity:0}12%{opacity:1}85%{opacity:1}100%{transform:translate(var(--dx),var(--dy)) scale(1);opacity:0}}
@keyframes zap{0%,100%{opacity:0}10%,30%{opacity:1}20%{opacity:.3}}
@keyframes beam{0%{transform:scaleX(0);opacity:1}40%{transform:scaleX(1);opacity:1}100%{transform:scaleX(1);opacity:0}}
@keyframes ring{0%{transform:scale(.1);opacity:1}100%{transform:scale(2.4);opacity:0}}
@keyframes hit{0%,100%{filter:none;transform:translateX(0)}20%{filter:brightness(4);transform:translateX(5px)}50%{transform:translateX(-3px)}}
@keyframes die{0%{transform:scale(1);opacity:1;filter:none}15%{filter:brightness(5)}100%{transform:scale(1.8);opacity:0}}
@keyframes part{0%{opacity:1;transform:translate(0,0)}100%{opacity:0;transform:translate(var(--px),var(--py))}}
@keyframes num{0%{opacity:0;transform:translateY(0)}15%{opacity:1}100%{opacity:0;transform:translateY(-34px)}}
@keyframes loot{0%{opacity:0;transform:translate(0,0)}15%{opacity:1;transform:translate(0,-22px)}35%{transform:translate(0,0)}60%{opacity:1;transform:translate(0,0) scale(1)}100%{opacity:0;transform:translate(var(--lx),var(--ly)) scale(.4)}}
@keyframes pillar{0%{opacity:0;transform:scaleY(0)}30%{opacity:.9;transform:scaleY(1)}100%{opacity:0;transform:scaleY(1)}}
@keyframes zing{0%,100%{filter:none;transform:translateX(0)}25%{filter:brightness(0) invert(1);transform:translateX(4px)}60%{filter:brightness(0) invert(1);transform:translateX(-2px)}}
@keyframes flash{0%,100%{opacity:0}35%,65%{opacity:1}}
@keyframes fire{0%{opacity:0;transform:translateX(0) scale(.5)}15%{opacity:1}85%{opacity:1}100%{opacity:0;transform:translateX(-180px) scale(1.3)}}
@keyframes guard{0%{opacity:0;transform:scale(.7)}25%{opacity:.95;transform:scale(1.06)}70%{opacity:.85;transform:scale(1)}100%{opacity:0;transform:scale(1)}}
@keyframes rear{0%,100%{transform:translateX(0)}35%{transform:translateX(10px)}60%{transform:translateX(-8px)}}
@keyframes fall{0%{transform:translateY(0);opacity:1;filter:none}10%,30%,50%{filter:brightness(4)}20%,40%{filter:none}100%{transform:translateY(80px);opacity:0}}
@keyframes rain{from{transform:translateY(-30px)}to{transform:translateY(290px)}}
@keyframes pop{0%{transform:scale(0)}60%{transform:scale(1.06)}100%{transform:scale(1)}}
@keyframes spark{0%{opacity:0;transform:translate(0,0)}12%{opacity:1}100%{opacity:0;transform:translate(var(--sx),-52px)}}
@keyframes breathe{0%,100%{transform:scaleY(1)}50%{transform:scaleY(1.025)}}
@keyframes ember{0%,100%{opacity:.75}30%{opacity:1}60%{opacity:.85}}
`

// ── Biomes: the region changes every three prompts ──────────────────────────

type Tree = 'oak' | 'pine' | 'cactus' | 'snow'
type Biome = { name: string; far: Ramp; near: Ramp; cap: string; grass: Ramp; dirt: Ramp; tree: Tree; leaf: Ramp }
const BIOMES: Biome[] = [
  { name: 'Plaine', far: ['#3a4a86', '#2a3768', '#1f2a52'], near: ['#2c4a5e', '#213a4c', '#172a38'], cap: '#c8d4f0', grass: ['#7ad68a', '#3f9a56', '#24663a'], dirt: ['#5a4033', '#3b2a22', '#261a15'], tree: 'oak', leaf: ['#5ab86e', '#2f7f4a', '#1c5233'] },
  { name: 'Forêt', far: ['#31407a', '#232f5e', '#192246'], near: ['#1f3d38', '#16302c', '#0f2220'], cap: '#b8c6e4', grass: ['#5ab06e', '#2a7046', '#18462c'], dirt: ['#45321f', '#2a2018', '#1a140f'], tree: 'pine', leaf: ['#3a8a5a', '#1d5a38', '#103a24'] },
  { name: 'Désert', far: ['#7a5a8a', '#5a3f6e', '#3e2a52'], near: ['#a8704a', '#8a5638', '#5e3a26'], cap: '#e8c8b0', grass: ['#f4d488', '#d8ac58', '#a87c36'], dirt: ['#b0844a', '#8a6334', '#5e4222'], tree: 'cactus', leaf: ['#6ab05a', '#3d8a4a', '#25603a'] },
  { name: 'Toundra', far: ['#5a6aa0', '#3e4c80', '#2a3560'], near: ['#6a7aa8', '#4e5c8a', '#36426a'], cap: '#ffffff', grass: ['#ffffff', '#d4e0f2', '#9aaccc'], dirt: ['#8b97b5', '#6d7a98', '#4a5470'], tree: 'snow', leaf: ['#3a7a62', '#1d5a48', '#103a30'] },
]
const BOSS_BIOME: Biome = { name: 'Antre', far: ['#4a2a4a', '#2e1a34', '#201226'], near: ['#3a1a2a', '#26101e', '#180a14'], cap: '#ff6a2e', grass: ['#ff7a3a', '#a8321c', '#5a1a14'], dirt: ['#4a1a12', '#2a0e0b', '#180706'], tree: 'pine', leaf: ['#5a2020', '#3a1414', '#240a0a'] }

/** The biome's name as shown (its `name` is also a sprite key, so it stays as is). */
const BIOME_EN: Record<string, string> = { Plaine: 'Plains', Forêt: 'Forest', Désert: 'Desert', Toundra: 'Tundra', Antre: 'Lair' }
export function biomeName(q: Quest): string {
  const themed = themedName(trackOf(q.biome).id)
  if (themed) return themed
  const n = biomeOf(q).name
  return L(BIOME_EN[n] ?? n, n)
}
function biomeOf(q: Quest): Biome {
  return BIOMES[Math.floor(Math.max(0, q.run.prompt - 1) / 3) % BIOMES.length] ?? (BIOMES[0] as Biome)
}

const TREES: Record<Tree, string[]> = {
  oak: [
    '.....LLLLL',
    '...LLLLLLLLL',
    '..LLLLLlLLLLL',
    '.LLLLlLLLLLLLL',
    'LLLLLLLLLLlLLLL',
    'LLlLLLLLLLLLLLL',
    'LLLLLLLLlLLLLLL',
    '.LLLLLLLLLLLLL',
    '..LLLLLLLLLLL',
    '....LLLTTLLL',
    '.......TT',
    '.......TT',
    '.......TT',
    '......TTTT',
  ],
  pine: [
    '......L',
    '.....LLL',
    '....LLLLL',
    '.....LLL',
    '....LLLLL',
    '...LLLLLLL',
    '....LLLLL',
    '...LLLLLLL',
    '..LLLLLLLLL',
    '...LLLLLLL',
    '..LLLLLLLLL',
    '.LLLLLLLLLLL',
    'LLLLLLLLLLLLL',
    '......T',
    '......T',
  ],
  snow: [
    '......N',
    '.....NNN',
    '....NLLLN',
    '.....NNN',
    '....NNLNN',
    '...NLLLLLN',
    '....NNNNN',
    '...NNLLLNN',
    '..NLLLLLLLN',
    '...NNNNNNN',
    '..NNLLLLLNN',
    '.NLLLLLLLLLN',
    'LLLLLLLLLLLLL',
    '......T',
    '......T',
  ],
  cactus: [
    '....CC',
    '...CCCC',
    '...CCCC',
    '...CCCC.CC',
    'CC.CCCC.CC',
    'CC.CCCC.CC',
    'CC.CCCCCCC',
    'CCCCCCCCC',
    '.CCCCCC',
    '...CCCC',
    '...CCCC',
    '...CCCC',
    '...CCCC',
  ],
}
const ROCK = ['..RRRR', '.RRrRRR', 'RRRRRRRR', 'RRRRRRRR']
const BUSH = ['...LLL', '.LLLLLLL', 'LLLLLLLLLL', 'LLLLLLLLLL']

function treeSprite(b: Biome, kind: Tree): string {
  const mats: Mats = { L: b.leaf, l: b.leaf[2], T: WOOD, N: ['#ffffff', '#e4ecfa', '#a8b8d8'], C: b.leaf }
  return sprite(`tree-${b.name}-${kind}`, TREES[kind], mats, P)
}

// ── The world: sky, parallax layers and ground, all endlessly scrolling ─────

function defs(sky: readonly string[]): string {
  let d = '<defs>'
  // checker patterns that dither one sky band into the next
  sky.forEach((c, i) => {
    d += `<pattern id="dz${i}" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="2" height="2" fill="${c}"/><rect x="2" y="2" width="2" height="2" fill="${c}"/></pattern>`
  })
  d += `<radialGradient id="glowC"><stop offset="0" stop-color="#7df9ff" stop-opacity=".7"/><stop offset="1" stop-color="#7df9ff" stop-opacity="0"/></radialGradient>
<radialGradient id="glowF"><stop offset="0" stop-color="#ff9a3c" stop-opacity=".7"/><stop offset="1" stop-color="#ff3c2e" stop-opacity="0"/></radialGradient>
<radialGradient id="glowV"><stop offset="0" stop-color="#b18cff" stop-opacity=".7"/><stop offset="1" stop-color="#b18cff" stop-opacity="0"/></radialGradient>
<radialGradient id="aura"><stop offset="0" stop-color="#ffd76b" stop-opacity=".5"/><stop offset="1" stop-color="#ffd76b" stop-opacity="0"/></radialGradient>`
  return d + '</defs>'
}

const SKY_NIGHT = ['#0a0e2a', '#0e1436', '#131b44', '#192352', '#202c60', '#28366e', '#31417a']
const SKY_BOSS = ['#0e0614', '#160a1e', '#200e28', '#2c1230', '#3a1634', '#4a1a34', '#5c2034']

function skyBands(cols: readonly string[]): string {
  const top = 0
  const bottom = GROUND - 30
  const h = Math.ceil((bottom - top) / cols.length / 2) * 2
  let s = `<rect width="${W}" height="${H}" fill="${cols[cols.length - 1]}"/>`
  cols.forEach((c, i) => {
    s += `<rect y="${top + i * h}" width="${W}" height="${h}" fill="${c}"/>`
    if (i < cols.length - 1) s += `<rect y="${top + (i + 1) * h - 4}" width="${W}" height="4" fill="url(#dz${i + 1})"/>`
  })
  return s
}

const MOON_R = 11
function moon(x: number, y: number): string {
  const rows: string[] = []
  for (let j = -MOON_R - 3; j <= MOON_R + 3; j++) {
    let r = ''
    for (let i = -MOON_R - 3; i <= MOON_R + 3; i++) {
      const d = Math.hypot(i + 0.5, j + 0.5)
      if (d <= MOON_R) {
        const crater = Math.hypot(i + 4, j + 3) < 2.6 || Math.hypot(i - 4, j - 4) < 2 || Math.hypot(i - 2, j + 6) < 1.4
        r += crater ? 'c' : Math.hypot(i - 3, j - 3) > MOON_R - 1 ? 'm' : 'M'
      } else if (d <= MOON_R + 3 && (i + j) % 2 === 0) r += 'h'
      else r += '.'
    }
    rows.push(r)
  }
  return at(x, y, sprite('moon', rows, { M: '#f6f2d4', m: '#cfc79a', c: '#dcd4a8', h: '#ffffff18' }, P, { outline: false }))
}

const CLOUD = ['......CCCC', '...CCCCCCCCC..CCC', '.CCCCCCCCCCCCCCCCCC', 'CCCCCCCCCCCCCCCCCCCCC', '.ccccccccccccccccccc']

type Peak = readonly [number, number]
const FAR_PEAKS: Peak[] = [[24, 72], [84, 100], [150, 78], [204, 92]]
const NEAR_PEAKS: Peak[] = [[52, 44], [118, 56], [186, 40]]

/**
 * A stepped mountain range on a 240px tile (drawn three times to cover the scroll):
 * lit on the left of each peak, in shadow on the right, snow on the peaks above `capAt`.
 */
function range(peaks: readonly Peak[], slope: number, ramp: Ramp, cap: string | null, capAt: number, floor: number): string {
  const cw = 2
  const paths = new Map<string, string>()
  const put = (c: string, x: number, y: number, h: number) => {
    if (h > 0) paths.set(c, (paths.get(c) ?? '') + `M${x} ${y}h${cw}v${h}h-${cw}z`)
  }
  for (let i = 0; i < 240 / cw; i++) {
    const mid = i * cw + cw / 2
    let h = floor
    let lit = true
    let top = 0
    for (const [px, ph] of peaks) {
      for (const off of [-240, 0, 240]) {
        const v = ph - Math.abs(mid - (px + off)) * slope
        if (v > h) {
          h = v
          lit = mid < px + off
          top = ph
        }
      }
    }
    h = Math.round(h / 2) * 2
    for (let copy = 0; copy < 3; copy++) {
      const x = copy * 240 + i * cw
      const y = GROUND - h
      put(lit ? ramp[0] : ramp[1], x, y, h)
      put(ramp[2], x, GROUND - Math.min(h, 14), Math.min(h, 14))
      if (cap && top > capAt) {
        const snow = h - (top - 16) + (i % 2) * 2
        if (snow > 0) put(lit ? cap : ramp[0], x, y, Math.min(h, snow))
      }
    }
  }
  let s = ''
  for (const [c, d] of paths) s += `<path d="${d}" fill="${c}"/>`
  return s
}

function world(q: Quest, isBoss: boolean, still = false): string {
  const at0 = q.at
  // at the camp the hero sits: the land stops going by (only the clouds drift)
  const go = (name: string, dur: number) => (still ? '' : loop(name, dur, at0))
  const b = isBoss ? BOSS_BIOME : biomeOf(q)
  let s = skyBands(isBoss ? SKY_BOSS : SKY_NIGHT)
  // stars: single pixels, a few bigger crosses that twinkle
  for (let i = 0; i < 46; i++) {
    const x = Math.floor(rnd(i) * (W / 2)) * 2
    const y = 6 + Math.floor(rnd(i + 99) * 60) * 2
    const c = isBoss ? '#ff9a6a' : i % 5 === 0 ? '#ffe9a8' : '#e8ecff'
    const anim = loop('blink', +(1.5 + rnd(i + 7) * 2.5).toFixed(2), at0 + i * 700, 'ease-in-out')
    if (i % 9 === 0) s += `<g fill="${c}" style="${anim}"><rect x="${x}" y="${y - 2}" width="2" height="6"/><rect x="${x - 2}" y="${y}" width="6" height="2"/></g>`
    else s += `<rect x="${x}" y="${y}" width="2" height="2" fill="${c}" style="${anim}"/>`
  }
  if (!isBoss) s += moon(392, 30)

  // clouds: a 480px tile, very slow
  if (!isBoss) {
    const cl = sprite('cloud', CLOUD, { C: ['#4a5a96', '#3a4884', '#2e3a70'], c: '#2a3466' }, P, { outline: false })
    s += `<g opacity=".8" style="${loop('scroll480', W / (V * 0.06), at0)}">${[30, 250, 510, 730].map((x, i) => at(x, 56 + (i % 2) * 34, cl)).join('')}</g>`
  }

  // two mountain ranges, 240px tiles at 12 % and 25 % of the ground speed
  s += `<g style="${go('scroll240', 240 / (V * 0.12))}">${range(FAR_PEAKS, 1, b.far, b.cap, 80, 30)}</g>`
  s += `<g style="${go('scroll240', 240 / (V * 0.25))}">${range(NEAR_PEAKS, 0.7, b.near, null, 999, 16)}</g>`

  // mid layer: trees, bushes and rocks on a 480px tile, half the ground speed
  let mid = ''
  const spots = [20, 92, 160, 232, 312, 392]
  for (let copy = 0; copy < 2; copy++) {
    spots.forEach((x0, i) => {
      const x = x0 + copy * W
      const pick = rnd(i * 17 + 3)
      if (pick < 0.62) {
        const rows = TREES[b.tree]
        mid += at(x, GROUND - 2 - rows.length * P, treeSprite(b, b.tree))
      } else if (pick < 0.82) mid += at(x, GROUND - 2 - BUSH.length * P, sprite(`bush-${b.name}`, BUSH, { L: b.leaf }, P))
      else mid += at(x, GROUND - 2 - ROCK.length * P, sprite(`rock-${b.name}`, ROCK, { R: ['#8a90a8', '#5f6680', '#3e4458'], r: '#a8aec4' }, P))
    })
  }
  s += `<g opacity=".88" style="${go('scroll480', W / (V * 0.5))}">${mid}</g>`

  // ground: plain bands stay put, the details scroll on a 48px tile
  s += `<rect x="0" y="${GROUND}" width="${W}" height="${H - GROUND}" fill="${b.dirt[1]}"/>`
  s += `<rect x="0" y="${GROUND + 34}" width="${W}" height="${H - GROUND - 34}" fill="${b.dirt[2]}"/>`
  s += `<rect x="0" y="${GROUND}" width="${W}" height="6" fill="${b.grass[1]}"/><rect x="0" y="${GROUND}" width="${W}" height="2" fill="${b.grass[0]}"/>`
  const det = new Map<string, string>()
  const box = (x: number, y: number, w: number, h: number, c: string) => det.set(c, (det.get(c) ?? '') + `M${x} ${y}h${w}v${h}h-${w}z`)
  for (let x = 0; x < W + 48; x += 48) {
    // grass blades above the line, a ragged dark edge below it
    for (const [dx, h] of [[2, 4], [6, 2], [14, 6], [18, 2], [26, 4], [34, 2], [38, 6], [44, 2]] as const) box(x + dx, GROUND - h, 2, h, b.grass[h > 4 ? 0 : 1])
    for (let i = 0; i < 48; i += 4) box(x + i, GROUND + 6, 2, 2 + ((i * 7) % 3) * 2, b.grass[2])
    // stones and specks in the dirt
    box(x + 8, GROUND + 16, 8, 4, b.dirt[2])
    box(x + 8, GROUND + 16, 6, 2, b.dirt[0])
    box(x + 30, GROUND + 26, 6, 4, b.dirt[2])
    box(x + 30, GROUND + 26, 4, 2, b.dirt[0])
    box(x + 22, GROUND + 12, 2, 2, b.dirt[0])
    box(x + 42, GROUND + 20, 2, 2, b.dirt[0])
    box(x + 4, GROUND + 34, 12, 2, b.dirt[1])
    box(x + 26, GROUND + 44, 10, 2, b.dirt[1])
    box(x + 16, GROUND + 50, 2, 2, b.dirt[0])
  }
  s += `<g style="${go('scroll48', 48 / V)}">${[...det].map(([c, d]) => `<path d="${d}" fill="${c}"/>`).join('')}</g>`
  return s
}

// ── Biomes that follow Claude (biomes.ts, biome-art.ts): the world, or a themed one ──

/** The scene's pixel tools, lent to biome-art.ts. */
const KIT = { sprite, at, loop }

/** The road's backdrop: the biome the track is in, the one it left fading out under it. */
function backdrop(q: Quest, isBoss: boolean, still: boolean): string {
  const v = biomeView(q.biome, q.at, isBoss)
  const layer = (id: typeof v.id, boss: boolean) => (id === 'default' ? world(q, boss, still) : biomeBackdrop(KIT, id, { at: q.at, still, boss }))
  const now = layer(v.id, isBoss)
  return `<style>${BIOME_CSS}</style>` + (v.from ? layer(v.from, false) + fadeIn(now, v.el) : now)
}

// ── The hero: always walking, feet on the grass, a squash at every step ─────

function hero(q: Quest, flashes: number[]): string {
  const at0 = q.at
  const gear = looks(q.prog)
  const ch = characterOf(q)
  let s = ''
  if (gear.includes('orbe')) s += `<circle cx="${HCX}" cy="${HERO_Y + 40}" r="42" fill="url(#aura)" style="${loop('glow', 1.6, at0, 'ease-in-out')}"/>`
  // a stepped shadow under the feet
  s += `<g fill="#000" opacity=".35" style="transform-box:fill-box;transform-origin:center;${loop('shadow', STEP, at0)}"><rect x="${HCX - 16}" y="${GROUND}" width="32" height="2"/><rect x="${HCX - 12}" y="${GROUND + 2}" width="24" height="2"/></g>`
  const frameA = at(heroX(ch), HERO_Y, heroSprite(ch, gear, 0))
  const frameB = at(heroX(ch), HERO_Y, heroSprite(ch, gear, 1))
  s += `<g style="transform-origin:${HCX}px ${GROUND + 2}px;${loop('squash', STEP, at0)}"><g style="${loop('legA', STEP, at0)}">${frameA}</g><g style="${loop('legB', STEP, at0)}">${frameB}</g></g>`
  if (gear.includes('grimoire')) {
    s += `<g transform="translate(${HCX} ${HERO_Y + 40})"><g style="${loop('orbit', 3, at0)}">${at(-8, -7, sprite('book', BOOK, ITEM_MATS, P))}</g></g>`
  }
  if (gear.includes('orbe')) {
    // the orb of the fixed point hovers by the hero's shoulder
    s += `<g style="${loop('fly', 1.4, at0 + 300, 'ease-in-out')}">${at(heroX(ch) + ch.orb[0] * P, HERO_Y + ch.orb[1] * P, sprite('orb-ball', ORB_BALL, ITEM_MATS, P))}</g>`
  }
  // a small life bar over the hero's head
  const max = heroMax(q.prog)
  // just over the top of the sprite: where the sorcerer's hood ends, or lower for a shorter hero
  const top = heroRows(ch, gear, 0).findIndex(r => /[^.]/.test(r))
  const barY = HERO_Y - 12 + Math.max(0, top - 9) * P
  s += `<rect x="${HX + 6}" y="${barY}" width="40" height="6" fill="${OUTLINE}"/><rect x="${HX + 8}" y="${barY + 2}" width="36" height="2" fill="#3a0e18"/>`
  s += `<rect x="${HX + 8}" y="${barY + 2}" width="${Math.round((18 * Math.max(0, q.heroHp)) / max) * 2}" height="2" fill="${q.heroHp < max * 0.3 ? '#ff5a3c' : '#ff4a6a'}"/>`
  const tip = staffTip(q)
  for (const d of flashes) {
    s += `<g style="opacity:0;${once('flash', 0.3, d)}"><circle cx="${tip.x}" cy="${tip.y}" r="12" fill="url(#glowC)"/>${at(tip.x - 6, tip.y - 6, sprite('orb', ORB, ORB_MATS, P, { outline: false }))}</g>`
  }
  return s
}

/** Where spells leave from: the tip of what the hero holds. */
function staffTip(q: Quest): { x: number; y: number } {
  const c = tipCell(characterOf(q), looks(q.prog))
  const ch = characterOf(q)
  return { x: heroX(ch) + c.x * P, y: HERO_Y + c.y * P }
}

// ── Spell effects: one per kind, from the staff to a target ──────────────────

function spellFx(fx: Fx, o: { x: number; y: number }, t: { x: number; y: number }, d: number, seed: number): string {
  const dx = Math.round(t.x - o.x)
  const dy = Math.round(t.y - o.y)
  const shot = (inner: string, delay: number, ox = o.x, oy = o.y, ddx = dx, ddy = dy) =>
    `<g transform="translate(${ox} ${oy})"><g style="opacity:0;--dx:${ddx}px;--dy:${ddy}px;${once('shot', 0.4, delay, 'ease-in')}">${inner}</g></g>`
  switch (fx) {
    case 'orb':
      return shot(`<circle r="12" fill="url(#glowC)"/>${at(-6, -6, sprite('orb', ORB, ORB_MATS, P, { outline: false }))}`, d)
    case 'fire':
      return [0.1, 0.05, 0].map((lag, i) => shot(`<circle r="${8 + i * 3}" fill="url(#glowF)"/>${at(-12, -7, sprite('fireball', FIREBALL, FIRE_MATS, P, { outline: false }))}`, d + lag)).join('')
    case 'ice':
      return [0, 0.07, 0.14]
        .map((lag, i) => shot(at(-10, -5, sprite('shard', SHARD, SHARD_MATS, P, { outline: false })), d + lag, o.x, o.y + (i - 1) * 8, dx, dy - (i - 1) * 8))
        .join('')
    case 'bolt': {
      let pts = `${t.x},32`
      for (let y = 52, i = 0; y < t.y; y += 20, i++) pts += ` ${Math.round((t.x + (i % 2 ? 10 : -10) + rnd(seed + i) * 6) / 2) * 2},${y}`
      pts += ` ${t.x},${t.y}`
      const z = once('zap', 0.6, d + 0.25, 'linear')
      return `<polyline points="${pts}" fill="none" stroke="#c8a8ff" stroke-width="8" stroke-linejoin="miter" style="opacity:0;${z}"/><polyline points="${pts}" fill="none" stroke="#fff59d" stroke-width="4" stroke-linejoin="miter" style="opacity:0;${z}"/><polyline points="${pts}" fill="none" stroke="#ffffff" stroke-width="2" style="opacity:0;${z}"/>`
    }
    case 'beam': {
      const len = Math.max(10, Math.round(Math.hypot(dx, dy) / 2) * 2)
      const g = `<rect x="0" y="-6" width="${len}" height="12" fill="#2fb8e8"/><rect x="0" y="-4" width="${len}" height="8" fill="#7df9ff"/><rect x="0" y="-2" width="${len}" height="4" fill="#ffffff"/>`
      return `<g transform="translate(${o.x} ${o.y}) rotate(${((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(1)})"><g style="opacity:0;transform-origin:0 0;${once('beam', 0.6, d + 0.1, 'ease-out')}">${g}</g></g>`
    }
    case 'meteor':
      return [0, 0.08, 0.16]
        .map((lag, i) => {
          const sx = t.x + 70 + i * 26
          const sy = 30
          return shot(`<circle r="12" fill="url(#glowF)"/>${at(-10, -7, sprite('meteor', METEOR, METEOR_MATS, P, { outline: false }))}`, d + lag, sx, sy, t.x - sx + (i - 1) * 10, t.y - sy)
        })
        .join('')
    case 'void':
      return (
        shot(`<circle r="14" fill="url(#glowV)"/>${at(-8, -7, sprite('void', VOID, VOID_MATS, P, { outline: false }))}`, d) +
        `<g transform="translate(${t.x} ${t.y})"><circle r="16" fill="none" stroke="#b18cff" stroke-width="4" stroke-dasharray="4 4" style="opacity:0;${once('ring', 0.6, d + 0.4)}"/><circle r="10" fill="url(#glowV)" style="opacity:0;${once('ring', 0.5, d + 0.45)}"/></g>`
      )
  }
}

// ── Pixel frames for the banners ─────────────────────────────────────────────

/** A box with stepped (pixel) corners. */
function frame(x: number, y: number, w: number, h: number, fill: string, edge: string, fillOpacity = 0.94): string {
  const c = 2
  const path = (o: number) =>
    `M${x + 2 * c + o} ${y + o}H${x + w - 2 * c - o}V${y + c + o}H${x + w - c - o}V${y + 2 * c + o}H${x + w - o}V${y + h - 2 * c - o}H${x + w - c - o}V${y + h - c - o}H${x + w - 2 * c - o}V${y + h - o}H${x + 2 * c + o}V${y + h - c - o}H${x + c + o}V${y + h - 2 * c - o}H${x + o}V${y + 2 * c + o}H${x + c + o}V${y + c + o}H${x + 2 * c + o}Z`
  return `<path d="${path(0)}" fill="${edge}"/><path d="${path(2)}" fill="${fill}" fill-opacity="${fillOpacity}"/>`
}

// ── The spell banner: what the hero casts, as a line of code ────────────────

function banner(label: string, code: string, style: string): string {
  const w = 452
  let s = `<g transform="translate(14 6)" style="${style}">${frame(0, 0, w, 44, '#0b0f24', '#3a8fb0')}`
  s += `<rect x="4" y="4" width="${w - 8}" height="2" fill="#7df9ff" opacity=".25"/>`
  s += `<text x="10" y="17" font-size="11" fill="#7df9ff">${esc(label)}</text>`
  s += `<text x="10" y="36" font-size="15" font-weight="700" fill="#e6fbff">${esc(cut(code, 50))}</text>`
  return s + `</g>`
}

/** A banner whose code line types itself in: a cover slides off it. `dur` 0 keeps it up. */
function typedBanner(label: string, code: string, d: number, dur: number): string {
  const show = dur > 0 ? once('win', dur, d, 'linear') : once('stay', 0.3, d, 'linear')
  const b = banner(label, code, `opacity:0;${show}`)
  const cover = `<rect x="22" y="25" width="440" height="20" fill="#0b0f24" style="transform-box:fill-box;transform-origin:right;${once('reveal', 0.7, d + 0.1, 'steps(14)')}"/>`
  return `<g>${b}<g style="opacity:0;${show}">${cover}</g></g>`
}

function castLabel(c: Cast, prefix = L('SPELL', 'SORT')): string {
  const sp = spellById(c.spell)
  return `${prefix} · ${sp.name} · ${L(`${pc(c.chance)} chance`, `${pc(c.chance)} de chance`)}`
}

// ── Map events ───────────────────────────────────────────────────────────────

const T0 = 1.3
const GAP = 0.6
const FLY = 0.4

export function eventSeconds(ev: Pick<MapEvent, 'kind' | 'casts' | 'speed'>): number {
  const n = ev.kind === 'shrine' || ev.kind === 'thought' ? 1 : Math.max(1, ev.casts.length)
  return (T0 + n * GAP + 1.1) * ev.speed
}

function foeSize(foe: Foe): { w: number; h: number } {
  const f = FOES[foe]
  const p = f.p ?? P
  return { w: Math.max(...f.rows.map(x => x.length)) * p, h: f.rows.length * p }
}

function numberAt(x: number, y: number, text: string, color: string, d: number): string {
  return `<text x="${x}" y="${y}" font-size="18" font-weight="700" text-anchor="middle" fill="${color}" stroke="${OUTLINE}" stroke-width="3" paint-order="stroke" style="opacity:0;${once('num', 0.9, d)}">${esc(text)}</text>`
}

function tag(x: number, y: number, text: string, style = ''): string {
  return `<text x="${x}" y="${y}" font-size="12" font-weight="700" text-anchor="middle" fill="#dfe6ff" stroke="${OUTLINE}" stroke-width="3" paint-order="stroke" style="${style}">${esc(text)}</text>`
}

function event(q: Quest, ev: MapEvent): string {
  const sp = ev.speed
  const el = Math.max(0, (q.at - ev.at) / 1000)
  const t = (sec: number) => sec * sp - el
  const dur = eventSeconds(ev)
  const n = ev.casts.length
  let s = ''
  const flashes: number[] = []
  const o = staffTip(q)

  if (ev.kind === 'foe') {
    const f = FOES[ev.foe]
    const { w: fw, h: fh } = foeSize(ev.foe)
    // a swarm: several small monsters in a row, sharing one monster's HP
    const foes = ev.foes.length > 0 ? ev.foes : [{ max: ev.foeHp, dies: ev.killed ? n - 1 : -1 }]
    const m = foes.length
    const gap = f.fly ? 6 : 8
    const total = m * fw + (m - 1) * gap
    const x0 = Math.max(150, Math.min(300, 466 - total))
    const pos = foes.map((_, k) => ({ x: x0 + k * (fw + gap), y: f.fly ? 100 + (k % 2) * 28 : GROUND + 2 - fh }))
    const hitSec = (i: number) => T0 + i * GAP + FLY
    // the whole swarm comes in, then drifts slowly toward the hero
    const drift = (sec: number) => -30 * Math.min(1, Math.max(0, (sec * sp - 1.2 * sp) / (dur - 1.2 * sp)))
    const targetsOf = (c: Cast) => c.targets ?? [0]
    const centre = (k: number, sec: number) => {
      const p0 = pos[k] ?? { x: x0, y: GROUND - fh }
      return { x: p0.x + fw / 2 + drift(sec), y: p0.y + fh / 2 }
    }

    let group = ''
    foes.forEach((fo, k) => {
      const p0 = pos[k] ?? { x: x0, y: GROUND - fh }
      const life = fo.dies >= 0 ? once('die', 0.5 * sp, t(hitSec(fo.dies))) : once('fade', 0.4 * sp, dur - 0.5 * sp - el)
      // each hit that does not finish it: a white flash and a jolt (one animation per hit, no fill)
      const zings = ev.casts
        .map((c, i) => (targetsOf(c).includes(k) && fo.dies !== i ? `zing .28s ${t(hitSec(i)).toFixed(2)}s linear` : ''))
        .filter(x => x !== '')
      const body = at(p0.x, p0.y, sprite(`foe-${ev.foe}`, f.rows, f.mats, f.p ?? P))
      let g = `<g class="fb" style="${life}"><g class="fb"${zings.length ? ` style="animation:${zings.join(',')}"` : ''}>${body}</g></g>`
      if (f.fly) g = `<g style="${loop('fly', 0.8, q.at + k * 230, 'ease-in-out')}">${g}</g>`
      group += g
    })
    const top = Math.min(...pos.map(p0 => p0.y))
    group += tag(x0 + total / 2, top - 10, cut(shortTool(ev.label), 18) + (m > 1 ? ` ×${m}` : ''), once('fade', 0.3, t(hitSec(n - 1))))
    s += `<g style="${once('approach', 1.2 * sp, -el, 'cubic-bezier(.2,.7,.3,1)')}"><g style="${once('drift', dur - 1.2 * sp, 1.2 * sp - el, 'linear')}">${group}</g></g>`

    ev.casts.forEach((c, i) => {
      const d = t(T0 + i * GAP)
      flashes.push(d)
      const tg = targetsOf(c)
      const hits = c.hits ?? tg.map(() => c.damage)
      const fx = spellById(c.spell).fx
      // one projectile per monster hit (three at most), a damage number on each
      tg.slice(0, 3).forEach((k, j) => {
        s += spellFx(fx, o, centre(k, hitSec(i)), d + j * 0.06, q.nonce + i * 7 + j)
      })
      tg.forEach((k, j) => {
        const p0 = pos[k] ?? { x: x0, y: GROUND - fh }
        s += numberAt(centre(k, hitSec(i)).x, p0.y - 4 - (j % 2) * 10, `-${hits[j] ?? c.damage}`, '#ffdf6b', t(hitSec(i) + j * 0.04))
      })
      // the survivors strike back
      const hurt = c.hurt ?? 0
      if (hurt > 0) {
        s += `<g style="opacity:0;${once('flash', 0.3, t(hitSec(i) + 0.15), 'linear')}">${at(heroX(characterOf(q)), HERO_Y, heroSprite(characterOf(q), looks(q.prog), 0, true))}</g>`
        s += numberAt(HCX, HERO_Y - 16, `-${hurt}`, '#ff6a6a', t(hitSec(i) + 0.15))
      }
      s += typedBanner(castLabel(c) + (tg.length > 1 ? ` · ${tg.length} cibles` : ''), spellById(c.spell).code, t(T0 + i * GAP - 0.35), i === n - 1 ? 1.5 * sp : GAP * sp)
    })

    // each monster that falls bursts and drops its coin
    const ramp = Object.values(f.mats).find(mt => typeof mt !== 'string')
    const col = ramp && typeof ramp !== 'string' ? ramp[1] : '#ffffff'
    foes.forEach((fo, k) => {
      if (fo.dies < 0) return
      const sec = hitSec(fo.dies)
      const c0 = centre(k, sec)
      const parts = m > 2 ? 6 : 10
      for (let i = 0; i < parts; i++) {
        const a = (i / parts) * Math.PI * 2
        const ppx = Math.round(Math.cos(a) * (20 + rnd(q.nonce + i + k * 9) * 18))
        const ppy = Math.round(Math.sin(a) * (16 + rnd(q.nonce + i + k * 9 + 50) * 14))
        s += `<rect x="${Math.round(c0.x / 2) * 2 - 2}" y="${Math.round(c0.y / 2) * 2 - 2}" width="4" height="4" fill="${i % 3 ? col : '#ffffff'}" style="opacity:0;--px:${ppx}px;--py:${ppy}px;${once('part', 0.6 * sp, t(sec))}"/>`
      }
      if (ev.gold > 0) s += `<g style="opacity:0;--lx:${140 - c0.x}px;--ly:${10 - c0.y}px;${once('loot', 1, t(sec + 0.15 + k * 0.05))}">${at(c0.x - 7, c0.y - 8, sprite('coin', COIN, COIN_MATS, P))}</g>`
    })
    if (!ev.killed) {
      const left = foes.filter(fo => fo.dies < 0).length
      s += `<text x="${x0 + total / 2 - 30}" y="${top - 18}" font-size="11" text-anchor="middle" fill="#dfe6ff" stroke="${OUTLINE}" stroke-width="3" paint-order="stroke" style="opacity:0;${once('num', 1, t(hitSec(n - 1) + 0.2))}">${left > 1 ? L('they flee!', 's’enfuient !') : L('it flees!', 's’enfuit !')}</text>`
    }
  } else if (ev.kind === 'chest') {
    const mx = -Math.round(V * dur)
    const cy = GROUND + 2 - CHEST.length * P
    const xAt = (sec: number) => 500 + 16 - V * sec * sp
    let g = at(500, cy, sprite('chest', CHEST, CHEST_MATS, P))
    g += `<rect x="500" y="${cy - 8}" width="32" height="6" fill="#ffd76b" style="opacity:0;${once('flash', 0.6 * sp, t(T0 + FLY))}"/>`
    g += tag(516, cy - 12, cut(shortTool(ev.label), 18))
    s += `<g style="--mx:${mx}px;${once('slide', dur, -el, 'linear')}"><g style="${once('fade', 0.3, dur - 0.35 - el)}">${g}</g></g>`
    const c = ev.casts[0]
    if (c) {
      flashes.push(t(T0))
      s += spellFx(spellById(c.spell).fx, o, { x: xAt(T0 + FLY), y: cy + 10 }, t(T0), q.nonce)
      s += typedBanner(castLabel(c, L('CHEST', 'COFFRE')), `chest.unlock(${spellById(c.spell).code.split(' ')[0] ?? 'spell'})`, t(T0 - 0.35), 1.6 * sp)
    }
    const lx = xAt(T0 + FLY + 0.1)
    s += `<g style="opacity:0;--lx:${140 - lx}px;--ly:${10 - cy}px;${once('loot', 1, t(T0 + FLY + 0.1))}">${at(lx - 7, cy - 6, sprite('coin', COIN, COIN_MATS, P))}</g>`
    if (ev.potion) s += `<g style="opacity:0;--lx:${196 - lx}px;--ly:${8 - cy}px;${once('loot', 1.1, t(T0 + FLY + 0.3))}">${at(lx + 6, cy - 12, sprite('potion', POTION, POTION_MATS, P))}</g>`
  } else if (ev.kind === 'shrine') {
    const mx = -Math.round(V * dur)
    const sy = GROUND + 2 - SHRINE.length * P
    let g = at(500, sy, sprite('shrine', SHRINE, SHRINE_MATS, P))
    g += `<rect x="508" y="40" width="8" height="${sy - 40}" fill="#ffd76b" style="opacity:0;transform-box:fill-box;transform-origin:center bottom;${once('pillar', 1.3 * sp, t(T0))}"/>`
    s += `<g style="--mx:${mx}px;${once('slide', dur, -el, 'linear')}"><g style="${once('fade', 0.3, dur - 0.35 - el)}">${g}</g></g>`
    s += typedBanner(L(`PLAN STEP · shrine: +${-ev.hurt} HP`, `ÉTAPE DU PLAN · sanctuaire : +${-ev.hurt} PV`), ev.label, t(T0 - 0.6), 2 * sp)
    s += numberAt(HCX, HERO_Y - 16, '+15', '#7de0a0', t(T0 + 0.5))
  } else {
    // thought: a crystal floats in and bursts into the hero
    const cx = 330
    let g = `<g style="${loop('fly', 1.2, q.at, 'ease-in-out')}">${at(cx, 112, sprite('crystal', CRYSTAL, CRYSTAL_MATS, P))}</g>`
    g = `<g class="fb" style="${once('die', 0.5 * sp, t(T0))}">${g}</g>`
    s += `<g style="${once('approach', 1.2 * sp, -el, 'cubic-bezier(.2,.7,.3,1)')}">${g}</g>`
    for (let i = 0; i < 8; i++) {
      s += `<rect x="${cx + 6 + (i % 3) * 2}" y="${120 + (i % 4) * 2}" width="4" height="4" fill="${i % 2 ? '#d9c8ff' : '#ffffff'}" style="opacity:0;--px:${HCX - cx - 6}px;--py:${HERO_Y + 36 - 120 + (i % 5) * 4}px;${once('part', 0.7 * sp, t(T0 + 0.1 + i * 0.04), 'ease-in')}"/>`
    }
    s += typedBanner(L(`THINKING · thought crystal: +${-ev.hurt} HP, +${ev.xp} XP`, `RÉFLEXION · cristal de pensée : +${-ev.hurt} PV, +${ev.xp} XP`), `think(deeply=True)  # ${characterOf(q).name} ${L('meditates', 'médite')}`, t(T0 - 0.6), 2 * sp)
    s += numberAt(HCX, HERO_Y - 16, '+6', '#c8b4ff', t(T0 + 0.6))
  }
  return hero(q, flashes) + s
}

// ── The End-Turn Wyrm ─────────────────────────────────────────────────

const DP = 3
const DX = 300
const DY = GROUND + 2 - DRAGON.length * DP

function dragonSvg(style: string): string {
  return `<g class="fb" style="${style}">${at(DX, DY, sprite('dragon', DRAGON, DRAGON_MATS, DP))}</g>`
}

const DRAGON_TARGET = { x: DX + 66, y: DY + 62 }
const DRAGON_MOUTH = { x: DX - 6, y: DY + 42 }

function dragonBar(b: NonNullable<Quest['boss']>): string {
  const hp = Math.max(0, Math.min(1, b.hp / b.max))
  const bx = DX + 4
  const by = DY - 16
  let s = `<text x="${bx + 164}" y="${by - 5}" font-size="12" font-weight="700" text-anchor="end" fill="#ffb3a0" stroke="${OUTLINE}" stroke-width="3" paint-order="stroke">${L(`DRAGON OF THE ANSWER · ${Math.round(b.hp)} HP`, `DRAGON DE LA RÉPONSE · ${Math.round(b.hp)} PV`)}</text>`
  s += `<rect x="${bx}" y="${by}" width="164" height="10" fill="${OUTLINE}"/><rect x="${bx + 2}" y="${by + 2}" width="160" height="6" fill="#3a0e0b"/>`
  s += `<rect x="${bx + 2}" y="${by + 2}" width="${Math.round(80 * hp) * 2}" height="6" fill="#ff3c2e"/><rect x="${bx + 2}" y="${by + 2}" width="${Math.round(80 * hp) * 2}" height="2" fill="#ff8a6a"/>`
  return s
}

/** The hero's spell at the dragon, `d` seconds in: the projectile, then the dragon's damage number. */
function spellAtDragon(q: Quest, c: Cast, d: number): string {
  // the projectile stops on the dragon: it fades there, so nothing hangs in the air once it falls
  return `<g style="${once('fade', 0.2, d + 0.9, 'linear')}">${spellFx(spellById(c.spell).fx, staffTip(q), DRAGON_TARGET, d, q.nonce)}</g>` + numberAt(DRAGON_TARGET.x, DY - 4, `-${c.damage}`, '#ffdf6b', d + FLY)
}

/**
 * The duel, one move per state write (each write redraws, so each move plays
 * from its start): the entrance, the hero's spell, or the breath on the shield.
 */
function boss(q: Quest): string {
  const b = q.boss
  if (!b) return hero(q, [])
  const elIntro = Math.max(0, (q.at - b.at) / 1000)
  const flinch = b.move === 'hero' ? once('hit', 0.4, FLY) : b.move === 'dragon' ? once('rear', 0.5, 0, 'ease-in-out') : ''
  let s = `<g style="${once('approach', 1.2, -elIntro, 'cubic-bezier(.2,.7,.3,1)')}"><g style="${loop('fly', 1.8, q.at, 'ease-in-out')}">${dragonSvg(flinch)}</g></g>`
  const flashes: number[] = []
  if (b.move === 'hero') {
    flashes.push(0)
    s += spellAtDragon(q, b.cast, 0)
    s += typedBanner(castLabel(b.cast, `${L('SPELL', 'SORT')} ${b.casts}`), spellById(b.cast.spell).code, -0.2, 0)
  } else if (b.move === 'dragon') {
    // the breath crosses the screen, the shield rises as it lands
    s += `<g transform="translate(${DRAGON_MOUTH.x} ${DRAGON_MOUTH.y})"><g style="opacity:0;${once('fire', 0.6, 0.2, 'ease-in')}"><circle r="18" fill="url(#glowF)"/>${at(-9, -7, sprite('flame', FLAME, FIRE_MATS, P, { flip: true, outline: false }))}${at(6, -5, sprite('flame', FLAME, FIRE_MATS, P, { flip: true, outline: false }))}</g></g>`
    s += `<circle cx="${HCX + 4}" cy="${GROUND - 30}" r="40" fill="none" stroke="#7df9ff" stroke-width="4" stroke-dasharray="6 2" style="opacity:0;transform-box:fill-box;transform-origin:center;${once('guard', 0.8, 0.55)}"/>`
    if (b.breath > 0) {
      s += `<g style="opacity:0;${once('flash', 0.3, 0.75, 'linear')}">${at(heroX(characterOf(q)), HERO_Y, heroSprite(characterOf(q), looks(q.prog), 0, true))}</g>`
      s += numberAt(HCX, HERO_Y - 16, `-${b.breath}`, '#ff6a6a', 0.75)
    } else s += numberAt(HCX + 4, HERO_Y - 16, L('BLOCKED', 'BLOQUÉ'), '#7df9ff', 0.75)
    s += typedBanner(L('THE DRAGON BREATHES FIRE · the shield goes up', 'LE DRAGON CRACHE DU FEU · le bouclier se lève'), b.breath > 0 ? `hero.hp -= ${b.breath}  # ${L('scorched', 'roussi')}` : 'try: breath() except Fire: shield.block()', -0.2, 0)
  } else {
    s += typedBanner(L('THE DRAGON OF THE ANSWER APPEARS', 'LE DRAGON DE LA RÉPONSE APPARAÎT'), `dragon = Dragon(hp=${b.max})`, 0.3 - elIntro, 0)
  }
  s += dragonBar(b)
  return hero(q, flashes) + s
}

// ── End of a prompt: in the lair, the final blow, the fall, then the panel ──

function lootScreen(q: Quest): string {
  const l = q.loot
  if (!l) return hero(q, [])
  const el = Math.max(0, (q.at - l.at) / 1000)
  const b = q.boss
  const flashes: number[] = []
  let s = ''
  let pop = 0.4
  let rain = 0.2
  if (b && b.move === 'fall') {
    // the same lair as the duel: one last spell, the dragon flinches and falls, then the panel
    flashes.push(0.1 - el)
    s += spellAtDragon(q, b.cast, 0.1 - el)
    s += `<g style="${once('fall', 2, 0.9 - el, 'ease-in')}"><g style="${loop('fly', 1.8, q.at, 'ease-in-out')}">${dragonSvg(once('hit', 0.4, 0.1 + FLY - el))}</g></g>`
    s += typedBanner(castLabel(b.cast, L('FINAL BLOW', 'COUP DE GRÂCE')), spellById(b.cast.spell).code, -0.2 - el, 1.7)
    pop = 1.9
    rain = 1.3
  } else if (b) {
    // a retreat: the dragon stays, the hero goes
    s += `<g style="${loop('fly', 1.8, q.at, 'ease-in-out')}">${dragonSvg('')}</g>`
  } else if (l.win) {
    s += dragonSvg(once('fall', 2.2, -el, 'ease-in'))
  }
  if (l.win) {
    for (let i = 0; i < 18; i++) {
      const x = 150 + Math.floor(rnd(i + l.prompt) * 155) * 2
      s += `<g style="${once('rain', 1.4 + rnd(i + 11), rain + rnd(i + 5) * 1.6 - el, 'linear')}">${at(x, 0, sprite('coin', COIN, COIN_MATS, P))}</g>`
    }
  }
  const title = l.win ? L('VICTORY!', 'VICTOIRE !') : L('RETREAT', 'RETRAITE')
  const sub = l.win
    ? L(`+${l.gold} gold · +${l.xp} XP${l.items.length ? ' · gear!' : ''}`, `+${l.gold} or · +${l.xp} XP${l.items.length ? ' · équipement !' : ''}`)
    : L(`partial loot · +${l.gold} gold`, `butin partiel · +${l.gold} or`)
  const cx = W / 2 + 50
  s += `<g style="transform-origin:${cx}px 96px;${once('pop', 0.5, pop - el)}">${frame(cx - 140, 64, 280, 64, '#0b0f24', l.win ? '#ffd76b' : '#8f9ad0')}`
  s += `<text x="${cx}" y="95" font-size="24" font-weight="700" text-anchor="middle" fill="${l.win ? '#ffd76b' : '#c8d2ff'}">${title}</text>`
  s += `<text x="${cx}" y="117" font-size="13" text-anchor="middle" fill="#e8ecff">${esc(sub)}</text></g>`
  return hero(q, flashes) + s
}

// ── The camp: after the loot, the hero sits by a fire until the next prompt ──

const CAMP_FLAME = [
  '....y.....',
  '...yy..y..',
  '...yoy.yy.',
  '..yooy.yoy',
  '..yoooyyoy',
  '.yooWoooy.',
  '.yoWWWooy.',
  'yooWWWWooy',
  'yoWWWWWWoy',
  '.yoWWWWoy.',
]
const FLAME_MATS: Mats = { y: '#ff8a2a', o: '#ffd24a', W: '#fff4c0' }
const CAMP_LOGS = ['.LLLL....LLLL.', 'LLLLLLLLLLLLLL', '..LLLLLLLLLL..']
const CAMP_STONES = ['SS.SS....SS.SS']
const SEAT_LOG = ['.LLLLLLLLLLLLLLLLLLLLLLLLL.', 'LLLLLLLLLLLLLLLLLLLLLLLLLLL', '.LLLLLLLLLLLLLLLLLLLLLLLLL.']
const LOG_MATS: Mats = { L: WOOD }
const STONE_MATS: Mats = { S: ['#a8aec4', '#6f7690', '#454b60'] }
/** Cells cut off the bottom of the hero (his legs): what is left sits on the log. */
const SIT_CELLS = 5
/** How far above the ground the seat is: the log's top. */
const SEAT = 7

function camp(q: Quest, paused = false): string {
  const at0 = q.at
  const ch = characterOf(q)
  const gear = looks(q.prog)
  const fx = HCX + 82
  // night falls on the camp; the fire lights it back up
  let s = `<rect width="${W}" height="${H}" fill="#05030c" opacity=".38"/>`
  s += `<radialGradient id="campglow"><stop offset="0" stop-color="#ffb04a" stop-opacity=".55"/><stop offset=".45" stop-color="#ff7a2a" stop-opacity=".18"/><stop offset="1" stop-color="#ff7a2a" stop-opacity="0"/></radialGradient>`
  s += `<ellipse cx="${fx}" cy="${GROUND - 14}" rx="120" ry="80" fill="url(#campglow)" style="${loop('ember', 1.3, at0, 'ease-in-out')}"/>`
  // the hero, sitting on a log and breathing slowly, facing the fire
  const sink = SIT_CELLS * P - SEAT
  const x = heroX(ch)
  s += `<g fill="#000" opacity=".35"><rect x="${HCX - 26}" y="${GROUND}" width="52" height="2"/></g>`
  s += at(HCX - 27, GROUND - 6, sprite('seat-log', SEAT_LOG, LOG_MATS, P))
  s += `<clipPath id="sit"><rect x="-8" y="-8" width="80" height="${(32 - SIT_CELLS) * P + 8}"/></clipPath>`
  s += `<g style="transform-origin:${HCX}px ${GROUND - SEAT}px;${loop('breathe', 3.2, at0, 'ease-in-out')}">${at(x, HERO_Y + sink, `<g clip-path="url(#sit)">${heroSprite(ch, gear, 0)}</g>`)}</g>`
  // the fire: stones, logs, two flame frames that flicker, sparks going up
  s += at(fx - 14, GROUND - 2, sprite('camp-stones', CAMP_STONES, STONE_MATS, P))
  s += at(fx - 14, GROUND - 6, sprite('camp-logs', CAMP_LOGS, LOG_MATS, P))
  const fy = GROUND - 6 - CAMP_FLAME.length * P
  s += `<g style="${loop('legA', 0.42, at0)}">${at(fx - 10, fy, sprite('camp-flame', CAMP_FLAME, FLAME_MATS, P))}</g>`
  s += `<g style="${loop('legB', 0.42, at0)}">${at(fx - 10, fy, sprite('camp-flame', CAMP_FLAME, FLAME_MATS, P, { flip: true }))}</g>`
  for (let i = 0; i < 7; i++) {
    const sx = Math.round((rnd(i + 401) - 0.5) * 24)
    const dx = Math.floor((rnd(i + 409) - 0.5) * 8) * 2
    s += `<rect x="${fx + dx}" y="${fy + 2}" width="2" height="2" fill="${i % 3 === 0 ? '#fff4c0' : '#ffd24a'}" style="opacity:0;--sx:${sx}px;${loop('spark', +(1.4 + rnd(i + 417) * 1.2).toFixed(2), at0 + i * 380, 'ease-out')}"/>`
  }
  // the small life bar over the head, lowered with him
  const max = heroMax(q.prog)
  const top = heroRows(ch, gear, 0).findIndex(r => /[^.]/.test(r))
  const barY = HERO_Y - 12 + Math.max(0, top - 9) * P + sink
  s += `<rect x="${HX + 6}" y="${barY}" width="40" height="6" fill="${OUTLINE}"/><rect x="${HX + 8}" y="${barY + 2}" width="36" height="2" fill="#3a0e18"/>`
  s += `<rect x="${HX + 8}" y="${barY + 2}" width="${Math.round((18 * Math.max(0, q.heroHp)) / max) * 2}" height="2" fill="${q.heroHp < max * 0.3 ? '#ff5a3c' : '#ff4a6a'}"/>`
  // what the rest gives at the next prompt
  const rest = restHeal(q)
  const cx = W / 2 + 70
  // the top pane only ever speaks of the hero, never to the player
  const name = cap(characterOf(q).name)
  const sub = paused
    ? L(`${name} is AFK by the fire`, `${name} se repose au coin du feu`)
    : rest > 0
      ? L(`${name} regens +${rest} HP`, `${name} récupère +${rest} PV`)
      : L(`${name} is at full HP`, `${name} est en pleine forme`)
  // drawn still: the pane redraws while the player shops or equips, a fade-in would blink each time
  s += `<g>${frame(cx - 130, 40, 260, 54, '#0b0f24', '#ffb04a')}`
  s += `<text x="${cx}" y="64" font-size="18" font-weight="700" text-anchor="middle" fill="#ffd27a">${paused ? L('ADVENTURE PAUSED', 'AVENTURE EN PAUSE') : L('CAMPFIRE', 'FEU DE CAMP')}</text>`
  s += `<text x="${cx}" y="83" font-size="12" text-anchor="middle" fill="#e8ecff">${esc(sub)}</text></g>`
  return s
}

// ── Walking between events ───────────────────────────────────────────────────

function walk(q: Quest): string {
  let s = hero(q, [])
  if (q.run.prompt === 0) {
    s += `<text x="${W / 2 + 60}" y="100" font-size="18" font-weight="700" text-anchor="middle" fill="#e8ecff" stroke="${OUTLINE}" stroke-width="4" paint-order="stroke">${esc(L(`${cap(characterOf(q).name)} sets out on an adventure`, `${cap(characterOf(q).name)} part à l'aventure`))}</text>`
    s += `<text x="${W / 2 + 60}" y="124" font-size="13" text-anchor="middle" fill="#c8d2ff" stroke="${OUTLINE}" stroke-width="3" paint-order="stroke">${L('scouting for the first mob', 'à l’affût du premier monstre')}</text>`
  }
  return s
}

/** `paused`: the adventure is paused in the settings, the hero waits by the fire between fights. */
export function sceneSvg(q: Quest, paused = false): string {
  // the duel and its end share the dragon's lair: the sky never changes in between
  const isBoss = q.boss !== null && (q.phase === 'boss' || q.phase === 'loot')
  const resting = q.phase === 'camp' || (paused && q.phase === 'walk')
  let body = backdrop(q, isBoss, resting)
  switch (resting ? 'camp' : q.phase) {
    case 'event':
      body += q.ev ? event(q, q.ev) : walk(q)
      break
    case 'boss':
      body += boss(q)
      break
    case 'loot':
      body += lootScreen(q)
      break
    case 'camp':
      body += camp(q, paused)
      break
    default:
      body += walk(q)
  }
  // drawn at twice its size: the surface shrinks it to the pane's width, never past it
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * 2}" height="${H * 2}" overflow="hidden" shape-rendering="crispEdges"><style>${CSS}</style>${defs(isBoss ? SKY_BOSS : SKY_NIGHT)}<clipPath id="frame"><rect width="${W}" height="${H}"/></clipPath><g clip-path="url(#frame)">${body}</g></svg>`
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

// ── The town (1.6): Claude waits on the player, the hero stops in town (drawn in town-art.ts) ──

/** The town scene: the biome's night, the town over it, the hero standing at its edge. */
export function townSvg(q: Quest, t: Town): string {
  const ch = characterOf(q)
  const gear = looks(q.prog)
  const at0 = q.at
  // the hero stands still, breathing, his life bar over his head
  let me = `<g fill="#000" opacity=".35"><rect x="${HCX - 16}" y="${GROUND}" width="32" height="2"/><rect x="${HCX - 12}" y="${GROUND + 2}" width="24" height="2"/></g>`
  me += `<g style="transform-origin:${HCX}px ${GROUND}px;${loop('breathe', 3.2, at0, 'ease-in-out')}">${at(heroX(ch), HERO_Y, heroSprite(ch, gear, 0))}</g>`
  const max = heroMax(q.prog)
  const top = heroRows(ch, gear, 0).findIndex(r => /[^.]/.test(r))
  const barY = HERO_Y - 12 + Math.max(0, top - 9) * P
  me += `<rect x="${HX + 6}" y="${barY}" width="40" height="6" fill="${OUTLINE}"/><rect x="${HX + 8}" y="${barY + 2}" width="36" height="2" fill="#3a0e18"/>`
  me += `<rect x="${HX + 8}" y="${barY + 2}" width="${Math.round((18 * Math.max(0, q.heroHp)) / max) * 2}" height="2" fill="${q.heroHp < max * 0.3 ? '#ff5a3c' : '#ff4a6a'}"/>`
  const body = world({ ...q, phase: 'walk' }, false, true) + townLayer(t, { sprite, at, frame, esc, loop, W, GROUND, P, hero: me, name: cap(ch.name), at0 })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * 2}" height="${H * 2}" overflow="hidden" shape-rendering="crispEdges"><style>${CSS}</style>${defs(SKY_NIGHT)}<clipPath id="frame"><rect width="${W}" height="${H}"/></clipPath><g clip-path="url(#frame)">${body}</g></svg>`
}

/** The town scene in words. */
export function townAlt(q: Quest, t: Town): string {
  const p = q.prog
  const gold = p.gold + q.run.gold
  return L(
    `Level ${p.level}, ${gold} gold, ${p.potions} potions, ${p.bag.length} items. In town. ${townAltLine(t, cap(characterOf(q).name))}`,
    `Niveau ${p.level}, ${gold} or, ${p.potions} potions, ${p.bag.length} objets. En ville. ${townAltLine(t, cap(characterOf(q).name))}`,
  )
}

export function sceneAlt(q: Quest, paused = false): string {
  const p = q.prog
  const who = cap(characterOf(q).name)
  const gold = p.gold + q.run.gold
  const head = L(
    `Level ${p.level}, ${gold} gold, ${p.potions} potions, ${p.bag.length} items. Difficulty ×${dec(q.diff.mult)} (${diffLabel(q.diff)}).`,
    `Niveau ${p.level}, ${gold} or, ${p.potions} potions, ${p.bag.length} objets. Difficulté ×${dec(q.diff.mult)} (${diffLabel(q.diff)}).`,
  )
  switch (q.phase) {
    case 'event': {
      const ev = q.ev
      if (!ev) return head
      if (ev.kind === 'foe') {
        const c = ev.casts[ev.casts.length - 1]
        const sp = c ? spellById(c.spell).name : ''
        return L(
          `${head} ${who} fights ${swarmName(ev)} (${shortTool(ev.label)}): ${sp}, ${ev.killed ? 'all defeated' : `${ev.kills} defeated, the rest flee`}.`,
          `${head} ${who} affronte ${swarmName(ev)} (${shortTool(ev.label)}) : ${sp}, ${ev.killed ? 'tous vaincus' : `${ev.kills} vaincus, les autres s’enfuient`}.`,
        )
      }
      if (ev.kind === 'chest') return L(`${head} ${who} opens a chest (${shortTool(ev.label)}).`, `${head} ${who} ouvre un coffre (${shortTool(ev.label)}).`)
      if (ev.kind === 'shrine') return L(`${head} Shrine, plan step: ${ev.label}.`, `${head} Sanctuaire, étape du plan : ${ev.label}.`)
      return L(`${head} ${who} meditates before a thought crystal.`, `${head} ${who} médite devant un cristal de pensée.`)
    }
    case 'boss': {
      const b = q.boss
      if (!b) return head
      const move =
        b.move === 'hero'
          ? L(`${characterOf(q).name} casts ${spellById(b.cast.spell).name} (−${b.cast.damage} HP)`, `${characterOf(q).name} lance ${spellById(b.cast.spell).name} (−${b.cast.damage} PV)`)
          : b.move === 'dragon'
            ? b.breath > 0
              ? L(`the wyrm breathes fire, ${characterOf(q).name} loses ${b.breath} HP`, `le wyrm crache du feu, ${characterOf(q).name} perd ${b.breath} PV`)
              : L('the wyrm breathes fire, the shield blocks', 'le wyrm crache du feu, le bouclier bloque')
            : L('the wyrm arrives', 'le wyrm arrive')
      return L(`${head} Duel with the End-Turn Wyrm, ${Math.round(b.hp)} HP left: ${move}.`, `${head} Duel contre le wyrm de fin de tour, ${Math.round(b.hp)} PV restants : ${move}.`)
    }
    case 'loot': {
      const l = q.loot
      if (!l) return head
      const items = l.items.map(itemName).join(', ')
      return L(
        `${head} ${l.win ? 'Loot' : 'Retreat'} of prompt #${l.prompt}: +${l.gold} gold, +${l.xp} XP${items ? `, ${items}` : ''}.`,
        `${head} ${l.win ? 'Butin' : 'Retraite'} du prompt #${l.prompt} : +${l.gold} or, +${l.xp} XP${items ? `, ${items}` : ''}.`,
      )
    }
    case 'camp': {
      if (paused) return L(`${head} The adventure is paused: ${characterOf(q).name} waits by the campfire.`, `${head} L’aventure est en pause : ${characterOf(q).name} attend au feu de camp.`)
      const rest = restHeal(q)
      return L(
        `${head} ${who} rests by a campfire${rest > 0 ? `: +${rest} HP at the next prompt` : ', HP full'}.`,
        `${head} ${who} se repose au feu de camp${rest > 0 ? ` : +${rest} PV au prochain prompt` : ', PV au max'}.`,
      )
    }
    default:
      if (paused) return L(`${head} The adventure is paused: ${characterOf(q).name} waits by the campfire.`, `${head} L’aventure est en pause : ${characterOf(q).name} attend au feu de camp.`)
      return L(`${head} ${who} walks on${biomeWhere(trackOf(q.biome).id)}.`, `${head} ${who} marche${biomeWhere(trackOf(q.biome).id)}.`)
  }
}

/** A gauge for the screen below: a thin frame of the colour, filled up to `frac`. Wide markup, stretched to the slot. */
export function gaugeSvg(frac: number, color: string): string {
  const W = 4000
  const H = 12
  const f = Math.max(0, Math.min(1, frac))
  const fill = Math.round((W - 6) * f)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">` +
    `<rect x="1" y="1" width="${W - 2}" height="${H - 2}" fill="none" stroke="${color}" stroke-width="1.5" vector-effect="non-scaling-stroke"/>` +
    (fill > 0 ? `<rect x="3" y="3" width="${fill}" height="${H - 6}" fill="${color}"/>` : '') +
    `</svg>`
}
