// ── The town's drawing (1.6): houses, lanterns, the merchant, the inn ───────
//
// Drawn over the night sky and the ground of the current biome (scene.ts draws those, and the
// hero, then calls `townLayer` with its own pixel tools): the same letter-grid sprites,
// shaded and outlined the same way, so the town looks like the rest of the game.
//
// Room is kept for townsfolk still to come (a blacksmith, an old mage): see NPC_SPOTS.

import type { Town } from './town'
import { townLine } from './town'
import { L } from './i18n'

type Ramp = readonly [string, string, string]
type Mats = Record<string, string | Ramp>

/** The pixel tools scene.ts lends the town, so it draws exactly as the rest of the scene. */
export type TownKit = {
  sprite: (key: string, rows: readonly string[], mats: Mats, p: number, o?: { flip?: boolean; outline?: boolean }) => string
  at: (x: number, y: number, inner: string) => string
  frame: (x: number, y: number, w: number, h: number, fill: string, edge: string) => string
  esc: (s: string) => string
  loop: (name: string, dur: number, at: number, timing?: string) => string
  W: number
  GROUND: number
  P: number
  /** The hero standing still, his shadow and his life bar, already in place. */
  hero: string
  /** How the scene names the hero, capitalised ("Le mage", "Claude"). */
  name: string
  /** The clock time loops resume from. */
  at0: number
}

const WOOD: Ramp = ['#c99258', '#8a5a2b', '#55351a']
const GOLD: Ramp = ['#ffe9a0', '#f2c14e', '#a8741f']
const LIT = '#ffd86a'

// ── Houses: timber frames under a roof, windows lit for the night ────────────

/** A house `w` cells wide: a roof of `roofH` rows over `wallH` rows of wall, a door at `door`, windows at `wins`. */
function houseRows(w: number, roofH: number, wallH: number, door: number, wins: readonly number[]): string[] {
  const rows: string[] = []
  const mid = (w + 2) / 2
  for (let i = 0; i < roofH; i++) {
    const half = 1 + ((i + 1) / roofH) * (mid - 1)
    let r = ''
    for (let x = 0; x < w + 2; x++) r += Math.abs(x + 0.5 - mid) <= half ? (i % 3 === 2 ? 'R' : 'r') : '.'
    rows.push(r)
  }
  for (let j = 0; j < wallH; j++) {
    let r = '.'
    for (let x = 0; x < w; x++) {
      const inDoor = x >= door && x < door + 4 && j >= wallH - 8
      const win = wins.find(wx => x >= wx && x < wx + 4 && j >= 3 && j < 7)
      if (inDoor) r += x === door + 3 && j === wallH - 4 ? 'k' : 'd'
      else if (win !== undefined) r += x === win + 1 || j === 4 ? 'b' : 'y'
      else if (x === 0 || x === w - 1 || j === 0 || j === 8 || j === wallH - 1) r += 'b'
      else r += 'p'
    }
    rows.push(r + '.')
  }
  return rows
}

const HOUSE_MATS: Mats = {
  r: ['#c0584a', '#8a3a32', '#55201c'],
  R: ['#9a4238', '#6e2c26', '#441816'],
  b: ['#7a5232', '#55351a', '#3a2412'],
  p: ['#eadfc4', '#cbbb96', '#8e7e60'],
  d: WOOD,
  k: '#ffd24a',
  y: LIT,
}
const HOUSE_BLUE: Mats = { ...HOUSE_MATS, r: ['#5a78b0', '#3a5488', '#24365a'], R: ['#4a6498', '#2e446e', '#1c2a46'] }

const HOUSE_A = houseRows(26, 11, 20, 4, [16])
const HOUSE_INN = houseRows(32, 13, 22, 14, [3, 24])

// ── The inn's sign: a hanging board with a mug ──────────────────────────────

const SIGN = ['bbbbbbbbbbbb', 'b..........b', '.b........b.', '.wwwwwwwwww.', '.wwwmmmwwww.', '.wwwmyymwww.', '.wwwmyymmww.', '.wwwmyymwmw.', '.wwwmmmmww..', '.wwwwwwwwww.']
const SIGN_MATS: Mats = { b: '#2b1d16', w: WOOD, m: '#d8dde8', y: '#ffd24a' }

// ── Lanterns on posts, glowing ───────────────────────────────────────────────

const LANTERN = ['..mmm..', '.mmmmm.', '.mLWLm.', '.mLLLm.', '.mLLLm.', '..mmm..', '...p...', ...Array<string>(22).fill('...p...'), '..ppp..']
const LANTERN_MATS: Mats = { m: ['#5a5a6e', '#3a3a4a', '#24242e'], L: '#ffd24a', W: '#fff4c0', p: WOOD }

// ── The merchant's stall and the merchant behind it ─────────────────────────

const AWNING = ['aaAAaaAAaaAAaaAAaaAAaaAAaa', 'aaAAaaAAaaAAaaAAaaAAaaAAaa', 'aaAAaaAAaaAAaaAAaaAAaaAAaa', '.a.A.a.A.a.A.a.A.a.A.a.A.a']
const AWNING_MATS: Mats = { a: ['#ff8a8a', '#d8404a', '#8a1f2a'], A: ['#fff6e0', '#e8dcc0', '#b0a080'] }
const POLE = Array<string>(26).fill('p')
const COUNTER = [
  '..r....g.g......r..yy.....',
  '.rrr..ggggg....rrr.yy.....',
  '.rRr..ggggg....rRr.yy.....',
  'cccccccccccccccccccccccccc',
  'cCCCCCCCCCCCCCCCCCCCCCCCCc',
  'cCccccccccccccccccccccccCc',
  'cCccccccccccccccccccccccCc',
  'cCccccccccccccccccccccccCc',
  'cCccccccccccccccccccccccCc',
  'cCCCCCCCCCCCCCCCCCCCCCCCCc',
]
const COUNTER_MATS: Mats = { c: WOOD, C: ['#a8763e', '#6e4622', '#44290f'], r: ['#ff8aa0', '#e0405e', '#9a1f3a'], R: '#ffd0da', g: GOLD, y: ['#9ad8ff', '#4fa8e0', '#2a6a9a'] }
const MERCHANT = [
  '....hhhhhh....',
  '...hhhhhhhh...',
  '.hhhhhhhhhhhh.',
  '....ffffff....',
  '...feffffef...',
  '...ffffffff...',
  '...fBBBBBBf...',
  '....BBBBBB....',
  '..ccccBBcccc..',
  '.ccccaaaacccc.',
  'cccccaaaaccccc',
  'cccccaaaaccccc',
  'cccccaaaaccccc',
]
const MERCHANT_MATS: Mats = { h: ['#7a5ac0', '#4e3488', '#2e1e56'], f: ['#ffe0c2', '#f1c9a5', '#c4906c'], e: '#1b1b2a', B: ['#c8a070', '#8a6a44', '#5a442a'], c: ['#4ab08a', '#2a7a5e', '#174a3a'], a: ['#f4ead2', '#d8c8a4', '#a09070'] }

/**
 * Where the townsfolk still to come will stand: the blacksmith by his forge on the right,
 * the old mage under the lantern on the left. Nothing is drawn there yet; a sprite added
 * to a spot only needs its rows and its materials, its feet on the ground.
 */
export const NPC_SPOTS = {
  forgeron: { x: 422, label: 'blacksmith' },
  vieuxMage: { x: 198, label: 'old mage' },
} as const

/** The town over the night sky and the ground: houses, lanterns, the stall, the hero, the banner. */
export function townLayer(t: Town, k: TownKit): string {
  const { sprite, at, frame, esc, loop, W, GROUND, P, at0 } = k
  const ground = (rows: readonly string[]) => GROUND - rows.length * P
  // the street at night: a little darker, then the lanterns light it
  let s = `<rect width="${W}" height="${GROUND - 2}" fill="#05030c" opacity=".22"/>`
  s += `<radialGradient id="lampglow"><stop offset="0" stop-color="#ffc85a" stop-opacity=".5"/><stop offset=".5" stop-color="#ff9a3a" stop-opacity=".14"/><stop offset="1" stop-color="#ff9a3a" stop-opacity="0"/></radialGradient>`
  // the houses at the back: a small one, then the inn, its mug sign hanging from its wall
  s += at(136, ground(HOUSE_A) - 2, sprite('town-house-a', HOUSE_A, HOUSE_BLUE, P))
  const inn = 336
  const innTop = ground(HOUSE_INN) - 2
  s += at(inn, innTop, sprite('town-inn', HOUSE_INN, HOUSE_MATS, P))
  s += at(inn - 24, innTop + 26, sprite('town-sign', SIGN, SIGN_MATS, P))
  // the inn's name on a board between its two windows
  const wall = innTop + 13 * P
  s += `<rect x="${inn + 14}" y="${wall + 18}" width="44" height="12" fill="#2b1d16"/><rect x="${inn + 15}" y="${wall + 19}" width="42" height="10" fill="#55351a"/>`
  s += `<text x="${inn + 36}" y="${wall + 27}" font-size="8" font-weight="700" text-anchor="middle" fill="#ffd27a">${esc(L('INN', 'AUBERGE'))}</text>`
  // the merchant's stall in the middle of the street
  const sx = 226
  s += at(sx, GROUND - 2 - 26 * P, sprite('town-pole', POLE, { p: WOOD }, P))
  s += at(sx + 50, GROUND - 2 - 26 * P, sprite('town-pole', POLE, { p: WOOD }, P))
  s += `<g style="transform-origin:${sx + 26}px ${GROUND - 40}px;${loop('breathe', 2.8, at0 + 400, 'ease-in-out')}">${at(sx + 12, GROUND - 2 - COUNTER.length * P - MERCHANT.length * P + 6, sprite('town-merchant', MERCHANT, MERCHANT_MATS, P))}</g>`
  s += at(sx, GROUND - 2 - 26 * P - 4, sprite('town-awning', AWNING, AWNING_MATS, P))
  s += at(sx, ground(COUNTER) - 2, sprite('town-counter', COUNTER, COUNTER_MATS, P))
  // lanterns: posts along the street, each with its pool of light
  for (const [i, x] of [114, 288, 462].entries()) {
    const top = ground(LANTERN) - 2
    s += `<ellipse cx="${x + 7}" cy="${top + 8}" rx="46" ry="40" fill="url(#lampglow)" style="${loop('ember', +(1.6 + i * 0.3).toFixed(2), at0 + i * 500, 'ease-in-out')}"/>`
    s += at(x, top, sprite('town-lantern', LANTERN, LANTERN_MATS, P))
  }
  // the hero, standing at the edge of town
  s += k.hero
  // the banner: the top pane only ever speaks of the hero, never to the player
  const cx = W / 2
  s += `<g>${frame(cx - 150, 14, 300, 50, '#0b0f24', '#ffc85a')}`
  s += `<text x="${cx}" y="36" font-size="17" font-weight="700" text-anchor="middle" fill="#ffd27a">${esc(L('TOWN', 'VILLE'))}</text>`
  s += `<text x="${cx}" y="54" font-size="11" text-anchor="middle" fill="#e8ecff">${esc(townLine(t, k.name))}</text></g>`
  return s
}

/** The scene in words, after the line the scene's alt text starts with. */
export function townAltLine(t: Town, name: string): string {
  return L(`${townLine(t, name)}: the adventure holds still until the answer.`, `${townLine(t, name)} : l’aventure est suspendue jusqu’à la réponse.`)
}
