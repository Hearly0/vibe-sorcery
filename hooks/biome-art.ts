import type { BiomeFoe, BiomeId } from '../types'
import { FADE_S } from './biomes'

// ── The art of the three themed biomes and of their monsters ─────────────────
//
// Pure data and string building, no import of scene.ts (scene.ts imports this
// file): the scene hands its pixel tools in a Kit. Same grid as the scene:
// 480 × 270, ground line at 214, 2 px cells, letters shaded and outlined by the
// scene's `sprite`, layers scrolling at the scene's speeds (scroll48/240/480).

export type Ramp = readonly [string, string, string]
export type Mats = Record<string, string | Ramp>
/** A monster's sprite, as scene.ts's FOES holds them (facing left, toward the hero). */
export type FoeArt = { rows: string[]; mats: Mats; fly?: boolean; p?: number }

/** The scene's pixel tools. */
export type Kit = {
  sprite: (key: string, rows: readonly string[], mats: Mats, p: number, o?: { flip?: boolean; outline?: boolean }) => string
  at: (x: number, y: number, inner: string) => string
  loop: (name: string, dur: number, at: number, timing?: string) => string
}

const W = 480
const H = 270
const GROUND = 214
/** Ground speed in px per second (as scene.ts). */
const V = 96
const P = 2

/** The scene's seeded random (the same formula), so a redraw never re-rolls. */
function rnd(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280
  return x - Math.floor(x)
}

// ── Monsters ─────────────────────────────────────────────────────────────────

/** The Infinite Loop: a ring of a snake biting its tail, drawn from a circle. */
function loopRows(): string[] {
  const rows: string[] = []
  const cx = 11
  const cy = 9.5
  for (let y = 0; y < 19; y++) {
    let r = ''
    for (let x = 0; x < 23; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy)
      if (d <= 9.4 && d >= 5.2) r += d <= 6.4 ? 'b' : (x + y) % 4 === 0 ? 's' : 'S'
      else r += '.'
    }
    rows.push(r)
  }
  // the head on the left, jaws shut on the tail's tip
  const head = ['..SSSS', '.SSSSSS', 'SSeESSS', 'SSSSSSS', 'TmTmSSS', 'mmmmSSS', 'SSSSSSS', '.SSSSS']
  head.forEach((h, j) => {
    const y = 6 + j
    const row = (rows[y] ?? '').split('')
    h.split('').forEach((c, i) => {
      if (c !== '.') row[i] = c
    })
    rows[y] = row.join('')
  })
  return rows
}

export const BIOME_FOE_ART: Record<BiomeFoe, FoeArt> = {
  // ── the Code Flux ──
  glitch: {
    rows: [
      '....MMMMMMMM',
      '...MMMMMMMMMMc',
      '..MwwMMMMMMMMc',
      '.....MwMMMMMMMMM',
      '..MMeeEMMMeeEMMc',
      '..MMeeeMMMeeeMM',
      'rMMMMMMMMMMMM',
      '..MMMmmmmmmMMMc',
      '...MMMMMMMMMMMM',
      '..MMMMMMMMMMMr',
      '....M.MM.MM',
      '.....c..r',
    ],
    mats: { M: ['#ff9af0', '#d94ad0', '#8a2088'], w: '#ffe0fa', c: '#4ff0ff', r: '#ff3c5a', e: '#0d0618', E: '#ffffff', m: '#0d0618' },
    fly: true,
  },
  conflict: {
    rows: [
      '...GGGGGG',
      '..GGwGGGGGG',
      '.GeEGGeEGGGGG',
      '.GeeGGeeGGGGGG',
      'GGGGGGGGGGGGGGG',
      'GGmmmmGGGGGGGGGG',
      '-=-=-=-=-=-=-=-=-=-',
      'RRRRRRRRRRRRRRRRRRRR',
      'RReERReERRRRRRRRRRRR',
      'RReeRReeRRRRRRRRRRRR',
      'RRRmmmmRRRRRRRRRRRR',
      '.RRRRRRRRRRRRRRRRRR',
      '..RRR.RRRRR.RRRR.RR',
    ],
    mats: { G: ['#a6f5a8', '#3fc060', '#1f7a3a'], R: ['#ff9a8a', '#e0505a', '#902838'], '=': '#f0f4ff', '-': '#5a6090', w: '#e0ffe0', e: '#0d1b14', E: '#ffffff', m: '#0d1b14' },
  },
  infloop: {
    rows: loopRows(),
    mats: { S: ['#a8b8ff', '#5a6ae0', '#2e3890'], s: '#7df9ff', b: ['#ffe9a0', '#f2c14e', '#a8741f'], e: '#0d0618', E: '#ffdf6b', T: '#ffffff', m: '#3a0a20' },
  },
  // ── the jungle ──
  popup: {
    rows: [
      '...tttttttttttttXX',
      'v..BwwwwwwwwwwwwwB..v',
      'vv.BweEwwwweEwwwwB.vv',
      'vvvBweewwwweewwwwBvvv',
      'vvvBwwwwwwwwwwwwwBvvv',
      '.vvBwmTmTmTmwwwwwBvv',
      '..vBwwmmmmmwwwwwwBv',
      '...BwwwwwwwwwwwwwB',
      '...BBBBBBBBBBBBBBB',
    ],
    mats: { t: ['#8ab0ff', '#4a78e0', '#2a4a9a'], X: '#ff3c5a', B: ['#c8d2ff', '#8f9ad0', '#5a6290'], w: '#f0f4ff', e: '#120a18', E: '#ff3c5a', m: '#120a18', T: '#ffffff', v: ['#b49ae8', '#8b6bd6', '#5a42a0'] },
    fly: true,
  },
  vine: {
    rows: [
      '......HHHHHHHH',
      '....HHHHsHHHHHHH',
      '...HHeEHHHHHsHHHH',
      '..HHHeeHHHHHHHHHHH',
      '.TTHHHHHHsHHHHHHHH',
      '..T.T.TmmmmHHHHHHH',
      '.......mmmmmHHsHHH',
      '..T.T.TmmmmHHHHHHH',
      '.TTHHHHHHHHHHHHHHH',
      '..HHHHHHHHHHHsHHH',
      '....HHHHHHHHHHHH',
      '.......HHHHHHH',
      '..........SS',
      '...LLL....SS',
      '..LLLLL...SS..LLL',
      '.LLLLLLL.SS.LLLLL',
      '.....LLLLSSLLLLLLL',
      '.........SS',
      '........SSSS',
    ],
    mats: { H: ['#f080d0', '#b03a90', '#6a1a5a'], s: '#ffd6f0', T: '#fff6e0', m: '#3a0a20', e: '#120a18', E: '#ffdf6b', S: ['#8ad06a', '#4f9a3a', '#2f6a24'], L: ['#7ad68a', '#3f9a56', '#24663a'] },
  },
  crawler: {
    rows: [
      '.........BBBBBBB',
      '.......BBBBBBBBBBB',
      '......BBBgBBBBgBBBB',
      '...HHHHBBBBBBBBBBBBB',
      '..HHHHHHBBBBgBBBBBBB',
      '.HeHeHHHBBBBBBBBBBBB',
      '.HHHHHHHHBBBBBBBBBB',
      '..HEHEHHH.BBBBBBBB',
      '...HmHmH.LL.LL.LL.LL',
      '..LL...LL..L..L..L.LL',
      '.LL...LL..L....L..L..L',
      'LL...LL..L......L..L..L',
    ],
    mats: { B: ['#9a7ae0', '#5a3a9a', '#341e5e'], g: '#8af0b4', H: ['#7a6aaa', '#3e3070', '#241a46'], e: '#ff3c5a', E: '#ffdf6b', m: '#ffffff', L: '#9a8ac8' },
  },
  // ── the castle ──
  gargoyle: {
    rows: [
      'W.......h...h.......W',
      'WW......hKKKh......WW',
      'WWW....KKKKKKK....WWW',
      'WWWW..KKeKKKeKK..WWWW',
      'WWWWWWKKKKKKKKKWWWWWW',
      '.WWWWWKKmTmTmKKWWWWW',
      '..WWWWWKKKKKKKWWWWW',
      '...WW.KKKKKKKKK.WW',
      '......KKKKKKKKK',
      '.....KKK.KKK.KKK',
      '.....cc..c.c..cc',
    ],
    mats: { K: ['#c8ccdc', '#7a8098', '#4a4e66'], W: ['#8a8ea8', '#5a5e78', '#363a50'], h: '#e8e2cc', e: '#ff7a59', m: '#1a1a28', T: '#e8e2cc', c: '#2a2a38' },
    fly: true,
  },
  knight: {
    rows: [
      '..........ppp',
      '.........pp.pp',
      '.......AAAAA..p',
      '......AAAAAAA',
      '......AvvvvAA',
      '......AAAAAAA',
      '.......AAAAA',
      '....AAAAAAAAAAA',
      'S..AAAArAAAAAAAA',
      'S.gAAAAAAAAAAAAA',
      'SggAAAAAAyAAAAAA',
      'S..AAAAAAAAArAAA',
      'S...AAAAAAAAAAA',
      'S....AAAAAAAAA',
      '.....AAAA.AAAA',
      '.....AAAA.AAAA',
      '....AAAAA.AAAAA',
    ],
    mats: { A: ['#d8dce8', '#9aa0b8', '#5a6078'], r: '#b8642a', v: '#7df9ff', p: ['#ff8aa0', '#d03a5a', '#8a1a3a'], S: ['#ffffff', '#c8d2ff', '#8f9ad0'], g: '#f2c14e', y: '#f2c14e' },
    p: 3,
  },
}

/** The letters left as holes in a monster's journal icon: eyes, mouths, teeth, the conflict's seam, the knight's visor. */
const HOLES = 'eEmT='

/** One-colour icons for the journal and the encyclopedia, cut from the sprites themselves. */
export const BIOME_FOE_ICONS: Record<BiomeFoe, { tile: number; color: string; rows: string[] }> = Object.fromEntries(
  (Object.keys(BIOME_FOE_ART) as BiomeFoe[]).map(f => {
    const a = BIOME_FOE_ART[f]
    const main = Object.values(a.mats).find(m => typeof m !== 'string')
    const color = main && typeof main !== 'string' ? main[1] : '#ffffff'
    const w = Math.max(...a.rows.map(r => r.length))
    const holes = HOLES + (f === 'knight' ? 'v' : '')
    const rows = a.rows.map(r => r.padEnd(w, '.').replace(/./g, c => (c === '.' || holes.includes(c) ? '.' : '#')))
    return [f, { tile: 0, color, rows }]
  }),
) as Record<BiomeFoe, { tile: number; color: string; rows: string[] }>

// ── Drawing helpers ──────────────────────────────────────────────────────────

/** Boxes grouped by colour: one path each. */
function boxes(): { put: (x: number, y: number, w: number, h: number, c: string) => void; svg: () => string } {
  const m = new Map<string, string>()
  return {
    put: (x, y, w, h, c) => {
      if (w > 0 && h > 0) m.set(c, (m.get(c) ?? '') + `M${x} ${y}h${w}v${h}h-${w}z`)
    },
    svg: () => [...m].map(([c, d]) => `<path d="${d}" fill="${c}"/>`).join(''),
  }
}

/** Sky bands, dithered into each other, under their own pattern ids. */
function sky(id: string, cols: readonly string[]): string {
  let d = '<defs>'
  cols.forEach((c, i) => {
    d += `<pattern id="${id}${i}" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="2" height="2" fill="${c}"/><rect x="2" y="2" width="2" height="2" fill="${c}"/></pattern>`
  })
  d += '</defs>'
  const h = Math.ceil((GROUND - 30) / cols.length / 2) * 2
  let s = d + `<rect width="${W}" height="${H}" fill="${cols[cols.length - 1]}"/>`
  cols.forEach((c, i) => {
    s += `<rect y="${i * h}" width="${W}" height="${h}" fill="${c}"/>`
    if (i < cols.length - 1) s += `<rect y="${(i + 1) * h - 4}" width="${W}" height="4" fill="url(#${id}${i + 1})"/>`
  })
  return s
}

function stars(at0: number, kit: Kit, n: number, cols: readonly string[], seed: number): string {
  let s = ''
  for (let i = 0; i < n; i++) {
    const x = Math.floor(rnd(i + seed) * (W / 2)) * 2
    const y = 6 + Math.floor(rnd(i + seed + 99) * 50) * 2
    const c = cols[i % cols.length] as string
    s += `<rect x="${x}" y="${y}" width="2" height="2" fill="${c}" style="${kit.loop('blink', +(1.5 + rnd(i + seed + 7) * 2.5).toFixed(2), at0 + i * 700, 'ease-in-out')}"/>`
  }
  return s
}

function moon(kit: Kit, x: number, y: number, r: number, light: string, dark: string): string {
  const rows: string[] = []
  for (let j = -r; j <= r; j++) {
    let row = ''
    for (let i = -r; i <= r; i++) {
      const d = Math.hypot(i + 0.5, j + 0.5)
      row += d <= r ? (Math.hypot(i - 3, j - 3) > r - 1 || Math.hypot(i + 3, j + 2) < 2 ? 'm' : 'M') : '.'
    }
    rows.push(row)
  }
  return kit.at(x, y, kit.sprite(`bm-moon-${light}`, rows, { M: light, m: dark }, P, { outline: false }))
}

/** Rounded hills (a canopy, a crowd of roofs): bumps [x, top height, radius] on a 240 px tile, three copies. */
function bumps(list: readonly (readonly [number, number, number])[], top: string, body: string, low: string, floor: number): string {
  const b = boxes()
  for (let i = 0; i < 120; i++) {
    const mid = i * 2 + 1
    let h = floor
    let lit = false
    for (const [px, ph, r] of list) {
      for (const off of [-240, 0, 240]) {
        const dx = Math.abs(mid - (px + off))
        if (dx > r) continue
        const v = ph - r + Math.sqrt(r * r - dx * dx)
        if (v > h) {
          h = v
          lit = mid < px + off
        }
      }
    }
    h = Math.round(h / 2) * 2
    for (let copy = 0; copy < 3; copy++) {
      const x = copy * 240 + i * 2
      b.put(x, GROUND - h, 2, h, body)
      b.put(x, GROUND - h, 2, 4, lit ? top : body)
      b.put(x, GROUND - Math.min(h, 12), 2, Math.min(h, 12), low)
    }
  }
  return b.svg()
}

/** The scroll of a layer: `share` of the ground speed on a tile of `tile` px; none when still. */
function go(kit: Kit, tile: 48 | 240 | 480, share: number, at0: number, still: boolean): string {
  return still ? '' : kit.loop(`scroll${tile}`, tile / (V * share), at0)
}

/** The animations the biomes add to the scene's. */
export const BIOME_CSS = `
@keyframes bm-in{from{opacity:0}to{opacity:1}}
@keyframes bm-up{0%{opacity:0;transform:translate(0,0)}15%{opacity:1}85%{opacity:.9}100%{opacity:0;transform:translate(var(--bx),-180px)}}
@keyframes bm-flick{0%,100%{opacity:1}40%{opacity:.7}70%{opacity:.9}}
@keyframes bm-sway{0%,100%{transform:rotate(-2deg)}50%{transform:rotate(2deg)}}
`

// ── The Code Flux: black void, code going by, glyphs flying up ───────────────

const SNIPPETS = [
  'if (hp <= 0) loot()',
  'for m in mobs:',
  'return spell;',
  '{ }',
  'await cast()',
  '=> {',
  'git commit -m "fix"',
  '</>',
  'λx.x',
  '0xC0DE',
  'try { } catch',
  'def vibe():',
  '// TODO',
  '!== null',
  '[...runes]',
  'mage.level++',
]
const CODE_INK = ['#7df9ff', '#b18cff', '#8af0b4', '#ffd76b', '#ff8ad8']

function codeFlux(kit: Kit, at0: number, still: boolean): string {
  let s = `<rect width="${W}" height="${H}" fill="#05030a"/>`
  // a faint violet glow along the horizon
  const glow = ['#07040f', '#0a0616', '#0e081e', '#120a26', '#160c2e']
  glow.forEach((c, i) => (s += `<rect y="${GROUND - 90 + i * 18}" width="${W}" height="18" fill="${c}"/>`))
  // the blinking prompt, high in the dark
  s += `<text x="300" y="26" font-size="11" font-weight="700" fill="#8af0b4" opacity=".85">&gt; vibe --sorcery</text>`
  s += `<rect x="410" y="17" width="7" height="11" fill="#8af0b4" style="${kit.loop('blink', 1, at0, 'steps(1)')}"/>`

  // far: the code itself, as a minimap of coloured bars, scrolling slowly
  const far = boxes()
  const dim = ['#22163e', '#162640', '#2c1a46', '#18303a', '#2a2040']
  for (let line = 0; line < 26; line++) {
    const y = 40 + line * 6
    let x = 8 + Math.floor(rnd(line * 7 + 1) * 4) * 8
    const segs = 1 + Math.floor(rnd(line * 7 + 2) * 3)
    for (let k = 0; k < segs && x < 236; k++) {
      const w = Math.min(236 - x, 8 + Math.floor(rnd(line * 7 + 3 + k) * 14) * 2)
      for (let copy = 0; copy < 3; copy++) far.put(x + copy * 240, y, w, 2, dim[(line + k) % dim.length] as string)
      x += w + 6
    }
  }
  s += `<g style="${go(kit, 240, 0.12, at0, still)}">${far.svg()}</g>`

  // mid: readable bits of code drifting by
  let mid = ''
  for (let copy = 0; copy < 2; copy++) {
    SNIPPETS.forEach((t, i) => {
      // eight lanes, two snippets each, so no two of them overlap
      const x = (i < 8 ? 0 : 240) + Math.floor(rnd(i * 13 + 5) * 70) * 2 + copy * W
      const y = 52 + (i % 8) * 18
      const c = CODE_INK[i % CODE_INK.length] as string
      const size = 9 + Math.floor(rnd(i * 13 + 7) * 3)
      // dim: the code goes by behind the fight, it never covers it
      const op = (0.22 + rnd(i * 13 + 8) * 0.3).toFixed(2)
      mid += `<text x="${x}" y="${y}" font-size="${size}" font-weight="700" fill="${c}" opacity="${op}" stroke="#05030a" stroke-width="2" paint-order="stroke">${t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</text>`
    })
  }
  s += `<g style="${go(kit, 480, 0.35, at0, still)}">${mid}</g>`

  // glyphs flying up from the floor
  const glyphs = ['0', '1', '{', '}', ';', '<', '>', '/', '1', '0', '*', '#', '0', '1']
  glyphs.forEach((g, i) => {
    const x = 20 + Math.floor(rnd(i * 31 + 2) * 220) * 2
    const bx = Math.round((rnd(i * 31 + 3) - 0.5) * 40)
    const dur = +(4 + rnd(i * 31 + 4) * 4).toFixed(2)
    const c = CODE_INK[(i + 2) % CODE_INK.length] as string
    s += `<text x="${x}" y="${GROUND - 4}" font-size="10" font-weight="700" fill="${c}" fill-opacity=".7" style="opacity:0;--bx:${bx}px;${kit.loop('bm-up', dur, at0 + i * 611, 'linear')}">${g.replace('<', '&lt;').replace('>', '&gt;')}</text>`
  })

  // the floor: a dark grid lit along its edge, its tiles going by
  s += `<rect x="0" y="${GROUND}" width="${W}" height="${H - GROUND}" fill="#0c0818"/>`
  s += `<rect x="0" y="${GROUND}" width="${W}" height="2" fill="#d0b8ff"/><rect x="0" y="${GROUND + 2}" width="${W}" height="2" fill="#7a52d0"/><rect x="0" y="${GROUND + 4}" width="${W}" height="2" fill="#3a2470"/>`
  const fl = boxes()
  for (let x = 0; x < W + 48; x += 48) {
    fl.put(x, GROUND + 6, 2, H - GROUND, '#1a1032')
    fl.put(x + 24, GROUND + 6, 2, H - GROUND, '#140c28')
    fl.put(x, GROUND + 22, 48, 2, '#160e2c')
    fl.put(x, GROUND + 40, 48, 2, '#120a24')
    fl.put(x + 8, GROUND + 12, 2, 2, '#7df9ff')
    fl.put(x + 34, GROUND + 30, 2, 2, '#ff8ad8')
    fl.put(x + 14, GROUND + 46, 4, 2, '#3a2470')
    fl.put(x + 30, GROUND + 14, 6, 2, '#2a1a50')
  }
  s += `<g style="${go(kit, 48, 1, at0, still)}">${fl.svg()}</g>`
  return s
}

// ── The jungle: night canopy, lianas, fireflies ──────────────────────────────

const JUNGLE_SKY = ['#08102a', '#0a1832', '#0c2038', '#0e283c', '#12303e', '#163a42', '#1a4446']
const PALM = [
  '...LLL.....LLL',
  '.LLLLLL...LLLLLL',
  'LL..LLLL.LLLL..LL',
  '......LLLLL',
  '...LLLLLLLLLLL',
  '.LLL..LLTLL..LLL',
  'LL....L.TT.L....LL',
  '.........T',
  '.........TT',
  '..........T',
  '..........T',
  '..........TT',
  '.........TT',
  '.........TT',
  '........TTTT',
]
/** Big leaves at the foot of the trees. */
const LEAVES = ['..L.......L', '.LL..L...LL', 'LLL.LLL.LLL.L', 'LLLLLLLLLLLLL', '.LLLLLLLLLLL']
const FERN = ['....L....L', '..L.LL..LL.L', '.LL.LLLLLL.LL', 'LLLLLLLLLLLLLL', '.LLLLLLLLLLLL']
const FLOWER = ['.p.p', 'ppyp', '.pp.', '..L', '.LL']

function jungle(kit: Kit, at0: number, still: boolean): string {
  let s = sky('bj', JUNGLE_SKY)
  s += stars(at0, kit, 22, ['#e8ecff', '#c8ffd8'], 300)
  s += moon(kit, 380, 22, 12, '#eef8c8', '#c8d89a')
  // two canopies, far and near
  s += `<g style="${go(kit, 240, 0.12, at0, still)}">${bumps([[20, 96, 26], [70, 110, 30], [128, 92, 24], [176, 116, 34], [222, 100, 22]], '#1e5a52', '#14403e', '#0e302e', 40)}</g>`
  s += `<g style="${go(kit, 240, 0.25, at0, still)}">${bumps([[40, 70, 22], [100, 62, 18], [150, 78, 26], [206, 66, 20]], '#2a7a4a', '#185034', '#103a26', 24)}</g>`

  // mid: palms, ferns, flowers, and lianas hanging from the canopy above
  let mid = ''
  const leaf: Ramp = ['#7ae08a', '#2f9a56', '#1a5c36']
  const palm = kit.sprite('bm-palm', PALM, { L: leaf, T: ['#c99258', '#8a5a2b', '#55351a'] }, 3)
  const leaves = kit.sprite('bm-leaves', LEAVES, { L: ['#4ab86a', '#1f7a42', '#12502c'] }, 3)
  const fern = kit.sprite('bm-fern', FERN, { L: ['#5ac87a', '#2a8a4a', '#185a32'] }, P)
  const flower = kit.sprite('bm-flower', FLOWER, { p: '#ff6ac8', y: '#ffe45c', L: '#2a8a4a' }, P)
  const vines = boxes()
  for (let copy = 0; copy < 2; copy++) {
    ;[24, 108, 180, 260, 340, 420].forEach((x0, i) => {
      const x = x0 + copy * W
      const pick = rnd(i * 23 + 4)
      if (pick < 0.5) mid += kit.at(x, GROUND - 2 - PALM.length * 3, palm) + kit.at(x + 6, GROUND - 2 - LEAVES.length * 3, leaves)
      else if (pick < 0.82) mid += kit.at(x, GROUND - 2 - FERN.length * P, fern)
      else mid += kit.at(x, GROUND - 2 - FLOWER.length * P, flower)
    })
    ;[60, 150, 230, 300, 390, 456].forEach((x0, i) => {
      const x = x0 + copy * W
      const len = 30 + Math.floor(rnd(i * 41 + 9) * 40) * 2
      vines.put(x, 0, 2, len, '#2a7a3a')
      vines.put(x + 2, 0, 2, len - 6, '#1a5a2a')
      for (let y = 8; y < len; y += 10) {
        const side = (y / 10) % 2 < 1 ? -4 : 4
        vines.put(x + side, y, 4, 2, '#5ac87a')
        vines.put(x + side + (side < 0 ? 0 : 2), y + 2, 2, 2, '#2a8a4a')
      }
    })
  }
  s += `<g opacity=".92" style="${go(kit, 480, 0.5, at0, still)}">${vines.svg()}${mid}</g>`

  // fireflies
  for (let i = 0; i < 12; i++) {
    const x = 20 + Math.floor(rnd(i * 17 + 50) * 220) * 2
    const y = 70 + Math.floor(rnd(i * 17 + 51) * 60) * 2
    s += `<g style="${kit.loop('fly', +(1.2 + rnd(i + 3)).toFixed(2), at0 + i * 300, 'ease-in-out')}"><rect x="${x}" y="${y}" width="2" height="2" fill="#e8ff7a" style="${kit.loop('blink', +(0.9 + rnd(i * 5) * 1.6).toFixed(2), at0 + i * 450, 'ease-in-out')}"/></g>`
  }

  // the ground: moss over dark earth, roots and mushrooms going by
  const grass: Ramp = ['#7ae08a', '#2aa05a', '#18663a']
  const dirt: Ramp = ['#4a3424', '#2c1e14', '#1a120c']
  s += `<rect x="0" y="${GROUND}" width="${W}" height="${H - GROUND}" fill="${dirt[1]}"/><rect x="0" y="${GROUND + 34}" width="${W}" height="${H - GROUND - 34}" fill="${dirt[2]}"/>`
  s += `<rect x="0" y="${GROUND}" width="${W}" height="6" fill="${grass[1]}"/><rect x="0" y="${GROUND}" width="${W}" height="2" fill="${grass[0]}"/>`
  const g = boxes()
  for (let x = 0; x < W + 48; x += 48) {
    for (const [dx, h] of [[2, 6], [6, 4], [10, 8], [18, 4], [24, 6], [30, 10], [36, 4], [42, 6]] as const) g.put(x + dx, GROUND - h, 2, h, grass[h > 6 ? 0 : 1])
    for (let i = 0; i < 48; i += 4) g.put(x + i, GROUND + 6, 2, 2 + ((i * 5) % 3) * 2, grass[2])
    // a root, a mushroom, specks
    g.put(x + 4, GROUND + 12, 8, 2, '#5a3a22')
    g.put(x + 10, GROUND + 14, 6, 2, '#5a3a22')
    g.put(x + 14, GROUND + 16, 4, 2, '#4a2e1a')
    g.put(x + 17, GROUND + 18, 2, 2, '#4a2e1a')
    g.put(x + 32, GROUND - 6, 6, 2, '#ff6a8a')
    g.put(x + 34, GROUND - 4, 2, 4, '#f0e0c8')
    g.put(x + 28, GROUND + 28, 6, 2, dirt[0])
    g.put(x + 10, GROUND + 40, 8, 2, dirt[0])
  }
  s += `<g style="${go(kit, 48, 1, at0, still)}">${g.svg()}</g>`
  return s
}

// ── The castle: towers on the sky, a rampart, torches; the lair of the duel ──

/** The castle's night sky, violet; the duel's is the scene's lair sky (its first colour marks the lair). */
const CASTLE_SKY = ['#0c0820', '#120c2c', '#181036', '#1e1440', '#26184a', '#2e1c52', '#36205a']
const LAIR_SKY = ['#0e0614', '#160a1e', '#200e28', '#2c1230', '#3a1634', '#4a1a34', '#5c2034']

const TORCH = ['.y.', 'yoy', 'yWy', '.y.']
const BANNER = ['bbbbbb', 'bbbbbb', 'bbYYbb', 'bYbbYb', 'bbYYbb', 'bbbbbb', 'bbbbbb', 'bb..bb', 'b....b']

/** The skyline: towers [x, width, height, roof] on a 240 px tile, three copies, windows lit. */
function towers(far: Ramp, lit: string, roof: string, at0: number, kit: Kit): string {
  const b = boxes()
  const list: [number, number, number, boolean][] = [[10, 26, 110, true], [44, 60, 70, false], [104, 22, 128, true], [134, 70, 84, false], [196, 30, 104, true]]
  let win = ''
  for (let copy = 0; copy < 3; copy++) {
    const ox = copy * 240
    for (const [x, w, h, pointed] of list) {
      const y = GROUND - h
      b.put(ox + x, y, w, h, far[1])
      b.put(ox + x, y, 4, h, far[0])
      b.put(ox + x + w - 4, y, 4, h, far[2])
      // crenels, or a pointed roof
      if (pointed) {
        // a steep stepped roof, overhanging the walls a little
        for (let k = 0; ; k++) {
          const inset = k * 2 - 2
          if (w - 2 * inset <= 0) break
          b.put(ox + x + inset, y - 4 - k * 4, w - 2 * inset, 4, roof)
        }
      } else for (let c = 0; c < w; c += 8) b.put(ox + x + c, y - 6, 4, 6, far[1])
      // windows: a few lit, some twinkling
      for (let k = 0; k < 3; k++) {
        const wy = y + 14 + k * 22
        if (wy > GROUND - 30) break
        const wx = ox + x + Math.floor(w / 2) - 2
        const blink = (x + k) % 3 === 0
        win += `<rect x="${wx}" y="${wy}" width="4" height="6" fill="${lit}"${blink ? ` style="${kit.loop('glow', 2.6 + k * 0.7, at0 + x * 97, 'ease-in-out')}"` : ''}/>`
      }
    }
  }
  return b.svg() + win
}

/** The rampart: a crenellated wall of stone on a 240 px tile. */
function rampart(near: Ramp, joint: string): string {
  const b = boxes()
  const top = GROUND - 52
  for (let copy = 0; copy < 3; copy++) {
    const ox = copy * 240
    b.put(ox, top, 240, 52, near[1])
    b.put(ox, top, 240, 2, near[0])
    for (let c = 0; c < 240; c += 16) {
      b.put(ox + c, top - 8, 10, 8, near[1])
      b.put(ox + c, top - 8, 10, 2, near[0])
    }
    // bricks
    for (let r = 0; r < 6; r++) {
      const y = top + 6 + r * 8
      b.put(ox, y, 240, 2, joint)
      for (let c = (r % 2) * 12; c < 240; c += 24) b.put(ox + c, y + 2, 2, 6, joint)
    }
    // two arches, dark inside
    for (const ax of [40, 160]) {
      b.put(ox + ax, top + 18, 28, 34, near[2])
      b.put(ox + ax + 4, top + 14, 20, 4, near[2])
      b.put(ox + ax + 8, top + 12, 12, 2, near[2])
    }
  }
  return b.svg()
}

function castle(kit: Kit, at0: number, still: boolean, boss: boolean): string {
  const far: Ramp = boss ? ['#5a2a4a', '#3a1a34', '#26101e'] : ['#3e2e70', '#2c2056', '#1e163e']
  const near: Ramp = boss ? ['#5a3036', '#3e2028', '#22101a'] : ['#4c4470', '#363056', '#221e3a']
  const lit = boss ? '#ff8a3a' : '#ffd76b'
  let s = sky(boss ? 'bl' : 'bc', boss ? LAIR_SKY : CASTLE_SKY)
  if (boss) {
    // embers instead of stars
    s += stars(at0, kit, 30, ['#ff9a6a', '#ffd24a'], 700)
  } else {
    s += stars(at0, kit, 36, ['#e8ecff', '#ffe9a8'], 500)
    s += moon(kit, 70, 24, 11, '#f6f2d4', '#cfc79a')
  }
  s += `<g style="${go(kit, 240, 0.12, at0, still)}">${towers(far, lit, boss ? '#6a1a28' : '#5a2a8a', at0, kit)}</g>`
  s += `<g style="${go(kit, 240, 0.25, at0, still)}">${rampart(near, near[2])}</g>`

  // mid: banners and torches along the wall
  let mid = ''
  const banner = kit.sprite(boss ? 'bm-banner-boss' : 'bm-banner', BANNER, { b: boss ? ['#e0505a', '#a8202e', '#6a1020'] : ['#9a72d8', '#5c3590', '#371e5c'], Y: '#f2c14e' }, P)
  const flame = kit.sprite('bm-torch', TORCH, { y: '#ff8a2a', o: '#ffd24a', W: '#fff4c0' }, P, { outline: false })
  const post = boxes()
  for (let copy = 0; copy < 2; copy++) {
    ;[30, 150, 270, 390].forEach((x0, i) => {
      const x = x0 + copy * W
      if (i % 2 === 0) mid += kit.at(x, GROUND - 92, banner)
      else {
        post.put(x + 2, GROUND - 50, 2, 48, '#2a1e1a')
        post.put(x, GROUND - 54, 6, 4, '#5a4a3a')
        mid += `<g style="${kit.loop('bm-flick', 0.5 + i * 0.07, at0 + i * 130, 'ease-in-out')}">${kit.at(x, GROUND - 62, flame)}<circle cx="${x + 3}" cy="${GROUND - 58}" r="16" fill="url(#glowF)" opacity=".55"/></g>`
      }
    })
  }
  s += `<g style="${go(kit, 480, 0.5, at0, still)}">${post.svg()}${mid}</g>`

  // the ground: flagstones going by
  const stone: Ramp = boss ? ['#6a4048', '#4a2a32', '#2e161e'] : ['#7a76a0', '#4e4a70', '#302c4a']
  s += `<rect x="0" y="${GROUND}" width="${W}" height="${H - GROUND}" fill="${stone[1]}"/><rect x="0" y="${GROUND}" width="${W}" height="2" fill="${stone[0]}"/>`
  const f = boxes()
  for (let x = 0; x < W + 48; x += 48) {
    f.put(x, GROUND + 2, 2, 18, stone[2])
    f.put(x + 24, GROUND + 22, 2, 18, stone[2])
    f.put(x, GROUND + 20, 48, 2, stone[2])
    f.put(x, GROUND + 40, 48, 2, stone[2])
    f.put(x + 12, GROUND + 42, 2, 16, stone[2])
    f.put(x + 36, GROUND + 42, 2, 16, stone[2])
    f.put(x + 4, GROUND + 4, 10, 2, stone[0])
    f.put(x + 28, GROUND + 24, 8, 2, stone[0])
  }
  s += `<g style="${go(kit, 48, 1, at0, still)}">${f.svg()}</g>`
  return s
}

/** A themed biome's whole backdrop (sky, layers, ground); `boss` lights the castle for the duel. */
export function biomeBackdrop(kit: Kit, id: Exclude<BiomeId, 'default'>, o: { at: number; still: boolean; boss: boolean }): string {
  switch (id) {
    case 'code':
      return codeFlux(kit, o.at, o.still)
    case 'jungle':
      return jungle(kit, o.at, o.still)
    case 'castle':
      return castle(kit, o.at, o.still, o.boss)
  }
}

/** The new biome fading in over the old one, `el` seconds after the switch. */
export function fadeIn(inner: string, el: number): string {
  return `<g style="opacity:0;animation:bm-in ${FADE_S}s ${(-el).toFixed(3)}s linear both">${inner}</g>`
}
