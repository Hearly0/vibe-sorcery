import type { FoeActs } from './foe-acts'
import { down, edit, gap, over, right } from './poses'
import type { Rows } from './poses'

// ── The Portal Imp: out of its portal, fork first ────────────────────────────

type Mats = Record<string, string | [string, string, string]>

const IL = 8
const PX = IL + 15
const inside = (x: number, y: number, k = 1): number => Math.hypot((x + 0.5 - 7) / (6.9 * k), (y + 0.5 - 11.5) / (11.4 * k))
/** The portal at `k` of its size, its swirl `turn` steps on. */
const portal = (k: number, turn = 0): string[] =>
  Array.from({ length: 23 }, (_, y) =>
    '.'.repeat(PX) +
    Array.from({ length: 14 }, (_, x) => {
      const d = inside(x, y, k)
      return d > 1 ? '.' : d > 0.8 ? 'O' : d > 0.62 ? 'o' : (Math.round(x * 1.2 + y * 0.7) + turn) % 6 === 0 ? 'x' : 'o'
    }).join(''),
  )

const IMP = ['....h........h.', '....hh......hh.', '.....hhIIIIhh..', '.....IIIIIIII..', '....IIIIIIIIII.', '....IyyIIIyyII.', '....IyeIIIyeII.', '....IIIIIIIIII.', '....ITmTmTmTII.', '.....ImmmmmII..', '......IIIIII...', '......IBBBIII..', '...IIIIBBBIIII.', '...IIIIBBBII.II', '....IIIIIII..II', '......II..II...', '......II..II...', '.....iii.iii...']
const HURT = edit(IMP, { 5: '....IeIIIIIeII.', 6: '....IIeIIIeIII.', 7: '....IeIIIIIeII.', 8: '....ImmmmmmmII.', 9: '.....ImmmmmII..' })
/** The fork held upright, at arm's length: clear of the horns. */
const FORK = ['k..k..k', 'k..k..k', 'k..k..k', 'k..k..k', 'kk.k.kk', '.kkkkk.', ...Array.from({ length: 18 }, () => '...k')]
const FIST = ['.III', 'IIII', '.III']
const standing = (turn: number, imp: Rows, low = 0): string[] => {
  const body = over(portal(1, turn), low ? imp.filter((_, y) => y !== 15) : imp, IL + 4, 5 + low)
  return over(over(down(body, 1), FORK, IL, 0), FIST, IL + 2, 17 + low)
}

/** The fork lowered, the run. */
const LEVEL = ['kkkkkk', '.....kk', 'kkkkkkkkkkkkkkkkkkkk', '.....kk', 'kkkkkk']
const RUN = edit(IMP, { 5: '....eeIIIIeeII.', 6: '....IyeIIIyeII.', 11: '......IBBBIII..', 12: '......IBBBIIIII', 13: '......IBBBII.II', 14: '.....IIIIIII...', 15: '...III....III..', 16: '..iii.......II.', 17: '.............ii' })
const CHARGE = over(over(right(RUN, IL + 4), LEVEL, 0, 11), ['III', 'IIII', 'III'], IL + 5, 12)

const LYING = ['k', 'k....', 'kkk', 'k.kkkkkkkkkkkkkkkk', 'kkk']
const fallen = (rows: Rows): string[] => over(rows, LYING, 1, 18)
/** Pulled back in: only what shows through the ring. */
const swallowed = portal(1, 2).map((r, y) =>
  [...r].map((c, x) => {
    const i = HURT[y - 3]?.[x - PX + 1]
    return inside(x - PX, y) < 0.8 && i !== undefined && i !== '.' ? i : c
  }).join(''),
)

export const IMP_ROWS = standing(0, IMP).map(r => r.slice(IL))

export const IMP_MATS: Mats = {
  I: ['#ff9a7a', '#e0483a', '#8a1a2a'],
  O: ['#e0b0ff', '#a05ae8', '#5a2aa0'],
  o: '#24083e',
  x: '#9a5ae0',
  h: '#f6e6c8',
  y: '#ffdf6b',
  e: '#3a0a10',
  T: '#ffffff',
  m: '#3a0a10',
  B: '#ffb08a',
  k: '#f2c14e',
  i: '#6a1424',
  z: '#2a0814',
}

export const IMP_ACTS: FoeActs = {
  enter: [portal(0.35), portal(0.7, 2), portal(1, 4), over(portal(1), IMP, IL + 9, 5)],
  move: [
    [standing(0, IMP), 34, 0],
    [standing(2, IMP, 1), 33, 0],
    [standing(4, IMP), 33, 0],
  ],
  beat: 1,
  hurt: standing(0, HURT),
  strike: [CHARGE],
  reach: 'charge',
  stays: portal(1),
  die: [standing(0, HURT), fallen(over(portal(1, 2), HURT, IL + 10, 3)), fallen(swallowed), fallen(portal(0.7, 2)), fallen(portal(0.35)), fallen(gap(23))],
  dieAt: [0, 0.12, 0.28, 0.44, 0.56, 0.66],
  left: IL,
}
