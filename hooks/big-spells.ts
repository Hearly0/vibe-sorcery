// The three strongest spells, the shouted ones: while the hero calls out the name, the sky changes and
// the spell gathers; then it strikes the whole swarm, and the scene shakes. Only the drawing is here:
// what they deal is in spells.ts, and nothing in it depends on this file.
//
// An impact frame holds two colours and nothing else: a flat sheet with its lines goes behind the
// fighters, the fighters are inked in one colour (`inks`), and scene.ts puts out every sign (life bars,
// numbers, names) until the screen clears (`clear`).
//
// Every part is out of sight on its own (opacity 0) and shown only while its animation runs, with no
// fill: nothing can stay on screen once it is over, whatever the browser does with a finished animation.
// The flashes and the shaking are left out for a computer set to reduce motion.
// Discs, hands and blasts are drawn size by size, never stretched: the pixels stay square.

import type { Fx, SkyForm } from '../types'

type Point = { x: number; y: number }
type Mats = Record<string, string | readonly [string, string, string]>

/** The scene's pixel tools, lent by scene.ts. */
export type BigKit = {
  w: number
  h: number
  ground: number
  sprite: (key: string, rows: readonly string[], mats: Mats, p: number, o?: { flip?: boolean; outline?: boolean }) => string
  at: (x: number, y: number, inner: string) => string
  rnd: (n: number) => number
}

/** One cast: seconds from now (they may be past), already at the scene's speed `sp`. */
export type BigCast = {
  /** Where it leaves from, and each monster it hits. */
  o: Point
  targets: readonly Point[]
  /** The first beat of the shout, the moment the spell leaves, the moment it lands. */
  from: number
  leaves: number
  hit: number
  /** How long one beat of the shout lasts. */
  beat: number
  sp: number
  seed: number
  /** The face the sky gives the spell, and where its moon or its sun hangs, if there is one. */
  form?: SkyForm | undefined
  light?: Point | undefined
  /** The drawings used more than once, by id: each cast adds its own, the scene writes them out once. */
  defs: Map<string, string>
}

/** The style and the shared drawings of the casts of a scene, to put before them; nothing without a cast. */
export function bigHead(defs: ReadonlyMap<string, string>): string {
  return `<style>${BIG_CSS}</style><defs>${[...defs].map(([id, d]) => `<g id="${id}">${d}</g>`).join('')}</defs>`
}

/**
 * `under` goes behind the fighters, `over` in front of them; `shakes` are animations of the whole scene,
 * `inks` those of the fighters; `clear`: when the impact frames are over, and the damage can be read.
 */
export type Big = { under: string; over: string; shakes: string[]; inks: string[]; clear: number }

const BIG_CSS = `
@keyframes bsShow{0%,100%{opacity:1}}
@keyframes bsVeil{0%{opacity:0}30%,72%{opacity:var(--o)}100%{opacity:0}}
@keyframes bsSuck{0%{opacity:0;transform:translate(var(--px),var(--py))}35%{opacity:1}100%{opacity:1;transform:translate(0,0)}}
@keyframes bsRise{0%{opacity:0;transform:translateY(0)}15%{opacity:1}100%{opacity:0;transform:translateY(var(--py))}}
@keyframes bsFall{0%{opacity:1;transform:translate(var(--px),var(--py))}100%{opacity:1;transform:translate(0,0)}}
@keyframes bsFly{0%{opacity:1;transform:translate(0,0)}70%{opacity:1}100%{opacity:0;transform:translate(var(--px),var(--py))}}
@keyframes bsFlickA{0%,33.3%,66.6%{opacity:1}16.6%,50%,83.3%,100%{opacity:0}}
@keyframes bsFlickB{0%,33.3%,66.6%,100%{opacity:0}16.6%,50%,83.3%{opacity:1}}
@keyframes bsSweep{0%{opacity:1;transform:translateX(0)}100%{opacity:1;transform:translateX(var(--px))}}
@keyframes bsQuake{0%,100%{transform:none}8%{transform:scale(1.04) translate(5px,-4px)}22%{transform:scale(1.04) translate(-6px,3px)}38%{transform:scale(1.035) translate(4px,4px)}55%{transform:scale(1.025) translate(-3px,-2px)}75%{transform:scale(1.012) translate(2px,1px)}}
@keyframes bsInkB{0%,100%{filter:brightness(0)}}
@keyframes bsInkW{0%,100%{filter:brightness(0) invert(1)}}
@keyframes bsPush{0%{transform:none}85%,100%{transform:scale(1.09) translate(18px,-4px)}}
@keyframes bsDrop{0%{opacity:1;transform:translate(0,0)}80%{opacity:1}100%{opacity:0;transform:translate(var(--px),var(--py))}}
.bsp{opacity:0;animation:bsSuck .4s ease-in}
.bse{opacity:0;animation:bsRise .7s ease-out}
.bsq{opacity:0;animation:bsDrop .8s cubic-bezier(.1,.7,.4,1)}
@media (prefers-reduced-motion:reduce){.bs-flash{display:none}.bs-shaken,.bs-ink{animation:none!important}}`

const f2 = (n: number) => +n.toFixed(2)
const even = (n: number) => Math.round(n / 2) * 2
/** Shown while `name` runs, and only then. */
const run = (name: string, dur: number, d: number, timing = 'linear') => `opacity:0;animation:${name} ${f2(Math.max(0.01, dur))}s ${f2(d)}s ${timing}`
const show = (dur: number, d: number, inner: string) => `<g style="${run('bsShow', dur, d)}">${inner}</g>`

const discs = new Map<string, string>()
/** A disc made of 2px pixels (4px for the widest), centred on the origin: its outline, step by step. */
function discPath(r: number, z = r > 60 ? 4 : 2): string {
  const id = `${r}/${z}`
  const had = discs.get(id)
  if (had) return had
  const half: number[] = []
  for (let y = -r; y < r; y += z) half.push(Math.round(Math.sqrt(Math.max(0, r * r - (y + z / 2) ** 2)) / z) * z)
  // down the right side, then back up the left one
  const side = (dir: 1 | -1) => {
    let d = ''
    let was = 0
    let tall = 0
    for (const w of half) {
      if (w !== was) {
        d += `${tall ? `v${dir * tall}` : ''}h${dir * (w - was)}`
        was = w
        tall = 0
      }
      tall += z
    }
    return `${d}v${dir * tall}h${-dir * was}`
  }
  const d = `M0 ${-r}${side(1)}${side(-1)}z`
  discs.set(id, d)
  return d
}
/** Radii in few sizes, so that few drawings are written. */
const size = (r: number) => (r > 24 ? Math.round(r / 4) * 4 : Math.max(2, even(r)))
/** Writes a drawing once, and shows it from there. */
function shared(c: BigCast, id: string, draw: () => string, attrs = ''): string {
  if (!c.defs.has(id)) {
    // the drawings it is made of write themselves out meanwhile
    const d = draw()
    c.defs.set(id, d)
  }
  return `<use href="#${id}"${attrs}/>`
}
/** The disc-maker of a cast: a disc of radius `r`, its middle at x, y. */
const discsOf = (c: BigCast) => (radius: number, fill: string, x = 0, y = 0) =>
  shared(c, `bsd${size(radius)}`, () => `<path d="${discPath(size(radius))}"/>`, ` fill="${fill}"${x ? ` x="${x}"` : ''}${y ? ` y="${y}"` : ''}`)

function veil(k: BigKit, c: BigCast, fill: string, o: number, after: number): string {
  return `<rect width="${k.w}" height="${k.h}" fill="${fill}" style="--o:${o};${run('bsVeil', c.hit + after * c.sp - c.from, c.from)}"/>`
}

/** Pixels thrown from a point, over `reach` pixels; they fall back to the ground as they go. */
function burst(k: BigKit, c: BigCast, x: number, y: number, n: number, reach: number, cols: readonly string[], d: number, seed: number): string {
  let s = ''
  for (let i = 0; i < n; i++) {
    const a = ((i + k.rnd(seed + i) * 0.8) / n) * Math.PI * 2
    const l = reach * (0.35 + 0.65 * k.rnd(seed + i + 40))
    const z = i % 4 === 0 ? 6 : i % 2 ? 4 : 2
    const dy = Math.min(k.ground - 2 - y, Math.sin(a) * l * 0.8 + 16)
    s += `<path class="bsq" d="M0 0h${z}v${z}h-${z}z" fill="${cols[i % cols.length]}" style="--px:${even(Math.cos(a) * l)}px;--py:${even(dy)}px;animation-delay:${f2(d + 0.1 * k.rnd(seed + i + 80) * c.sp)}s"/>`
  }
  return k.at(even(x), even(y), s)
}

/** Pixels sucked into a point, more and more of them. */
function sucked(k: BigKit, c: BigCast, o: Point, n: number, cols: readonly string[], from: number, dur: number): string {
  let s = ''
  for (let i = 0; i < n; i++) {
    const a = k.rnd(c.seed + i) * Math.PI * 2
    const l = 80 + k.rnd(c.seed + i + 30) * 150
    const z = i % 4 === 0 ? 4 : 2
    s += `<path class="bsp" d="M0 0h${z}v${z}h-${z}z" fill="${cols[i % cols.length]}" style="--px:${even(Math.cos(a) * l)}px;--py:${even(Math.sin(a) * l * 0.8)}px;animation-delay:${f2(from + Math.sqrt(i / n) * dur)}s"/>`
  }
  return k.at(o.x, o.y, s)
}

/** The jagged lines of an impact frame, running out from the origin past every edge; drawn once, then turned. */
function spikes(k: BigKit): string {
  let d = ''
  const n = 64
  for (let i = 0; i < n; i++) {
    const a = ((i + k.rnd(i + 3) * 0.8) / n) * Math.PI * 2
    const w = 0.012 + k.rnd(i * 3 + 3) * 0.032
    const s = 52 * (1 + k.rnd(i * 7 + 3) * 0.9)
    const p = (q: number, l: number) => `${Math.round(Math.cos(q) * l)} ${Math.round(Math.sin(q) * l)}`
    d += `M${p(a, s)}L${p(a - w, 620)}L${p(a + w, 620)}z`
  }
  return `<path d="${d}"/>`
}

/** An impact frame, for a tenth of a second: a flat sheet and its lines, to put behind the inked fighters. */
function sheet(k: BigKit, c: BigCast, at: Point, dur: number, d: number, paper: string, ink: string, turn: number, wide = 1): string {
  return `<g class="bs-flash" style="${run('bsShow', dur, d)}"><rect width="${k.w}" height="${k.h}" fill="${paper}"/>${shared(c, 'bslines', () => spikes(k), ` fill="${ink}" transform="translate(${at.x} ${at.y}) rotate(${turn}) scale(${wide})"`)}</g>`
}
/** What goes over the fighters for the time of a frame. */
const flash = (dur: number, d: number, inner: string) => `<g class="bs-flash" style="${run('bsShow', dur, d)}">${inner}</g>`
/** The fighters all in black, or all in white. */
const inked = (how: 'B' | 'W', dur: number, d: number) => `bsInk${how} ${f2(dur)}s ${f2(d)}s linear`

/** A wave that opens from a point past the edges of the screen, size by size. */
function wave(k: BigKit, c: BigCast, m: Point, d: number, fill: string, w: number, sizes: readonly number[] = [40, 72, 104, 136, 168, 200]): string {
  return sizes
    .map((r, i) => show(0.07 * c.sp, d + i * 0.07 * c.sp, k.at(m.x, m.y, shared(c, `bsw${r}-${w}`, () => `<path fill-rule="evenodd" d="${discPath(r)}${discPath(r - w, r > 60 ? 4 : 2)}"/>`, ` fill="${fill}"${i > 3 ? ` opacity="${i === 4 ? 0.6 : 0.35}"` : ''}`))))
    .join('')
}

const middle = (ps: readonly Point[]): Point => ({ x: even(ps.reduce((n, p) => n + p.x, 0) / ps.length), y: even(ps.reduce((n, p) => n + p.y, 0) / ps.length) })

// ── Forbidden Purge: the light is sucked in, then everything goes ────────────

const PURPLE = ['#5b21b6', '#9a3df0', '#d8a6ff', '#ffffff'] as const

function purge(k: BigKit, c: BigCast): Big {
  const disc = discsOf(c)
  const { sp } = c
  // the orb hangs before the staff, big enough to hide the hero
  const o = { x: even(c.o.x) + 28, y: even(c.o.y) - 4 }
  const m = middle(c.targets)
  const tight = c.leaves - 0.42 * sp
  let over = sucked(k, c, o, 40, PURPLE.slice(1), c.from - 0.2 * sp, tight - c.from - 0.1 * sp)
  const orb = (radius: number) => {
    const r = size(radius)
    return shared(c, `bsorb${r}`, () => `<g opacity=".22">${disc(even(r * 1.55), PURPLE[1])}</g><g opacity=".35">${disc(even(r * 1.25), PURPLE[1])}</g>${disc(r, PURPLE[0])}${disc(even(r * 0.82), PURPLE[1])}${disc(even(r * 0.55), PURPLE[2], -even(r * 0.08), -even(r * 0.08))}${disc(even(r * 0.3), PURPLE[3], -even(r * 0.12), -even(r * 0.12))}`)
  }
  // it swells on each beat, past its size then back, and each beat sends a wave
  const sizes = [10, 18, 28, 40]
  sizes.forEach((r, i) => {
    const from = c.from + i * c.beat
    const until = i < 3 ? from + c.beat : tight
    over += show(0.06 * sp, from, k.at(o.x, o.y, orb(even(r * 1.3)))) + show(0.05 * sp, from + 0.06 * sp, k.at(o.x, o.y, orb(even(r * 1.12))))
    over += show(until - from - 0.11 * sp, from + 0.11 * sp, k.at(o.x, o.y, orb(r)))
    over += wave(k, c, o, from + 0.04 * sp, PURPLE[2], 4, [24, 40, 56, 72].slice(Math.max(0, i - 1), i + 2))
  })
  // a breath of silence: the orb is crushed to a point, which glints
  ;[28, 16, 8].forEach((r, i) => {
    over += show(0.04 * sp, tight + i * 0.04 * sp, k.at(o.x, o.y, orb(r)))
  })
  const star = (l: number) =>
    `<path d="${[[1, 1], [0.6, 2], [0.32, 4], [0.14, 8]].map(([q = 1, w = 1]) => `M${-w} ${-even(l * q)}h${2 * w}v${2 * even(l * q)}h${-2 * w}zM${-even(l * q)} ${-w}h${2 * even(l * q)}v${2 * w}h${-2 * even(l * q)}z`).join('')}" fill="#fff"/>`
  ;[52, 98, 74, 40].forEach((l, i) => {
    over += show((i === 1 ? 0.12 : 0.06) * sp, tight + (0.12 + [0, 0.06, 0.18, 0.24][i]!) * sp, k.at(o.x, o.y, star(l)))
  })
  // it leaves: black on white, then white on black, with the ray already drawn across
  const f = 0.1 * sp
  let under = veil(k, c, '#05020c', 0.72, 1)
  under += sheet(k, c, o, f, c.leaves, '#ffffff', '#000000', 0) + sheet(k, c, o, f, c.leaves + f, '#06020f', '#ffffff', 7)
  over += flash(f, c.leaves, k.at(o.x, o.y, disc(36, '#000000') + disc(28, '#ffffff')))
  const dx = m.x - o.x
  const dy = m.y - o.y
  // the ray is one line of flat steps, written once for each length and drawn four times, thinner and lighter
  const line = (to: number) => {
    const n = Math.max(1, Math.round((Math.abs(dy) * to) / 2))
    const x = (i: number) => even((dx * to * i) / n)
    let d = ''
    for (let i = 0; i < n; i++) d += `M${x(i)} ${even((dy * to * i) / n)}H${x(i + 1)}`
    return `<path d="${d}"/>`
  }
  const stroke = (to: number, w: number, col: string) => shared(c, `bsray${c.seed}-${Math.round(to * 100)}`, () => line(to), ` stroke="${col}" stroke-width="${2 * Math.max(1, even(w / 2))}"`)
  const thin = (to: number) => stroke(to, 12, '#ffffff')
  over += flash(f, c.leaves + f, k.at(o.x, o.y, disc(40, '#ffffff') + disc(32, '#06020f')))
  over += flash(f / 2, c.leaves + f, k.at(o.x, o.y, thin(0.4))) + flash(f / 2, c.leaves + 1.5 * f, k.at(o.x, o.y, thin(1)))
  const ray = (to: number, z: number, tip = true) =>
    ([[64, PURPLE[0]], [46, PURPLE[1]], [28, PURPLE[2]], [12, PURPLE[3]]] as const).map(([w, col]) => stroke(to, w * z, col)).join('') +
    (tip ? ([[40, PURPLE[0]], [30, PURPLE[1]], [20, PURPLE[2]], [12, PURPLE[3]]] as const).map(([r, col]) => disc(even(r * z), col, even(dx * to), even(dy * to))).join('') : '') +
    disc(even(38 * z), PURPLE[1]) + disc(even(26 * z), PURPLE[3])
  // it crosses the screen, thicker on each drawing
  const go = c.leaves + 2 * f
  const step = (c.hit - go) / 3
  ;([[0.4, 0.65], [0.75, 0.85], [1, 1.1]] as const).forEach(([to, z], i) => {
    over += show(step, go + i * step, k.at(o.x, o.y, ray(to, z)))
  })
  // it lands: one violet frame, then the blast swells over the swarm while the ray dies
  const land = 0.13 * sp
  const clear = c.hit + land
  under += sheet(k, c, m, land, c.hit, '#c98bff', '#12041f', 4, 1.35)
  over += flash(land, c.hit, k.at(m.x, m.y, disc(58, '#12041f') + disc(48, '#ffffff')))
  ;[0.95, 0.65, 0.4, 0.16].forEach((z, i) => {
    over += show(0.06 * sp, clear + i * 0.06 * sp, k.at(o.x, o.y, ray(1, z, false)))
  })
  ;[[60, 46], [78, 56], [90, 54], [96, 40], [88, 18], [66, 0], [38, 0]].forEach(([r = 20, core = 0], i) => {
    const ball = disc(even(r), PURPLE[0]) + disc(even(r - 6), PURPLE[1]) + (core > 0 ? disc(even(core + 10), PURPLE[2]) + disc(even(core), PURPLE[3]) : disc(even(r * 0.7), '#07020f'))
    over += show(0.06 * sp, clear + i * 0.06 * sp, k.at(m.x, m.y, ball))
  })
  over += wave(k, c, m, clear, PURPLE[3], 6) + wave(k, c, m, clear + 0.12 * sp, PURPLE[2], 6) + wave(k, c, m, clear + 0.26 * sp, PURPLE[1], 6)
  over += burst(k, c, m.x, m.y, 28, 210, PURPLE.slice(1), clear, c.seed + 9)
  return {
    under,
    over,
    shakes: [push(c), shake(0.3 * sp, c.leaves), shake(0.75 * sp, c.hit)],
    inks: [inked('B', f, c.leaves), inked('W', f, c.leaves + f), inked('B', land, c.hit)],
    clear,
  }
}

/** The whole scene leans toward the hero while the spell gathers. */
const push = (c: BigCast) => `bsPush ${f2(c.leaves - c.from)}s ${f2(c.from)}s ease-in`
const shake = (dur: number, d: number) => `bsQuake ${f2(dur)}s ${f2(d)}s linear`

// ── The cataclysm: the sun or the moon falls ───────────────────────────────────────

const ROCK = [
  '..............oo..',
  '............ooyo..',
  '..........ooyyo.oo',
  '......oo.ooyyoooyo',
  '.....oyyooyyyyyyo.',
  '...ooyWyyyyWyyoo..',
  '..RRRRyWWyyyyoo...',
  '.RRrRRRyWWyyo.....',
  'RRRRRrRRyWyyo.....',
  'RrRRyRRRRyyo......',
  'RRRyyyRrRRo.......',
  'RRrRyRRRRR........',
  '.RRRRRrRR.........',
  '..RRRRRR..........',
]
const ROCK_MATS: Mats = { o: '#ff6a1a', y: '#ffc23a', W: '#fff6d0', R: ['#8a4a34', '#5c2c22', '#331512'], r: '#ff8a2a' }
const FLAMES = [
  ['....y.....', '...yy..y..', '...yoy.yy.', '..yooy.yoy', '..yoooyyoy', '.yooWoooy.', '.yoWWWooy.', 'yooWWWWooy'],
  ['.....y....', '.y..yy....', '.yy.yoy...', 'yoy.yooy..', 'yoyyoooy..', '.yoooWooy.', '.yooWWWoy.', 'yooWWWWooy'],
] as const
const FLAME_MATS: Mats = { y: '#ff6a1a', o: '#ffc23a', W: '#fff6d0' }

/** A small moon keeps the rock's drawing, all white, its tail of frost. */
const MOONLET_MATS: Mats = { o: '#6fb3ff', y: '#cfe8ff', W: '#ffffff', R: ['#ffffff', '#e4ecf8', '#b4c4de'], r: '#c3d2e8' }
const ICE = [
  ['....W.....', '....Ww....', '.W..Wwb...', '.Ww.WwbW..', '.WwbWwbWw.', '.WwbWwbWwb', 'WWwbWwbWwb', 'WwwbWwbWwb'],
  ['......W...', '..W...Ww..', '..Ww..Wwb.', '..WwW.Wwb.', 'W.WwWwWwb.', 'WwWwWwWwbW', 'WwWwWwWwbW', 'WwWwWwbwbw'],
] as const
const ICE_MATS: Mats = { W: '#ffffff', w: '#a8d4ff', b: '#4f8fe0' }
/** The two faces of the cataclysm: the sun burns, the moon freezes. */
const FACES = {
  sun: { deep: '#c8321a', mid: '#ff6a1a', lite: '#ffc23a', hot: '#fff6d0', smoke: '#5c2c22', veil: '#3a0a02', paper: '#ff7a1f', ink: '#1c0602' },
  moon: { deep: '#2b5fc4', mid: '#6fb3ff', lite: '#cfe8ff', hot: '#ffffff', smoke: '#7f98c4', veil: '#020a20', paper: '#9fd0ff', ink: '#04102a' },
} as const
type Face = (typeof FACES)[SkyForm]

/** A blast, four drawings: a flash, a ball, a torn ball, smoke. */
function blast(k: BigKit, c: BigCast, x: number, y: number, d: number, r: number, col: Face): string {
  const { sp } = c
  const disc = discsOf(c)
  const z = (n: number) => even(n * r)
  const frames = [
    disc(z(16), '#ffffff'),
    disc(z(28), col.mid) + disc(z(22), col.lite) + disc(z(12), '#ffffff'),
    disc(z(30), col.deep) + disc(z(18), col.mid, z(-16), z(-14)) + disc(z(18), col.mid, z(16), z(-12)) + disc(z(20), col.lite, 0, z(-4)) + disc(z(8), col.hot),
    disc(z(12), col.smoke, z(-22), z(-18)) + disc(z(14), col.smoke, z(20), z(-20)) + disc(z(10), col.deep, z(-4), z(-28)) + disc(z(8), col.mid, z(26), 0) + disc(z(8), col.deep, z(-26), z(2)),
  ]
  return frames.map((g, i) => show((i === 3 ? 0.14 : 0.07) * sp, d + i * 0.07 * sp, k.at(even(x), even(y), shared(c, `bsb${c.form === 'moon' ? 'm' : ''}${r}-${i}`, () => g)))).join('')
}

/**
 * The cataclysm: a ball takes the shape of what shines in the sky, comes over the hero's head, and he throws
 * it at the swarm. With nothing in the sky, it is born over his head. The sun hardens into burning rock.
 */
function firestorm(k: BigKit, c: BigCast): Big {
  const { sp } = c
  const lunar = c.form === 'moon'
  const col: Face = FACES[lunar ? 'moon' : 'sun']
  const disc = discsOf(c)
  let over = ''
  // embers, or frost, rise from the ground while he shouts
  let embers = ''
  for (let i = 0; i < 20; i++) {
    const z = i % 3 === 0 ? 4 : 2
    embers += `<path class="bse" d="M${even(20 + k.rnd(c.seed + i) * 440)} 0h${z}v${z}h-${z}z"${i % 2 ? ` fill="${col.lite}"` : ''} style="--py:${-even(60 + k.rnd(c.seed + i + 50) * 110)}px;animation-delay:${f2(c.from + k.rnd(c.seed + i + 99) * 0.6 * sp)}s"/>`
  }
  over += `<g fill="${col.mid}" transform="translate(0 ${k.ground - 2})">${embers}</g>`
  const m = middle(c.targets)
  const low = { x: m.x, y: Math.min(k.ground - 24, m.y) }
  const fall = 0.3 * sp
  // where it hangs before he throws it, and where it is born: on the moon or the sun itself, unless that one is already at his side
  const over0 = { x: Math.max(74, even(c.o.x)), y: 60 }
  const near = c.light !== undefined && Math.abs(c.light.x - over0.x) < 60
  const sky = near && c.light ? c.light : over0
  const home = c.light ?? sky
  const travels = home.x !== sky.x
  const far = { x: sky.x - low.x, y: sky.y - low.y }
  const thrown = Math.min(c.leaves, c.hit - 0.4 * sp)
  const born = c.from + 3 * c.beat
  const formed = born + (travels ? 0.36 : 0.12) * sp
  // each part outlasts the start of the next by a frame or two: played live, no empty frame between them
  const lap = 0.04 * sp
  let fed = ''
  for (let i = 0; i < 10; i++) {
    const z = i % 3 === 0 ? 4 : 2
    fed += `<path class="bsp" d="M0 0h${z}v${z}h-${z}z" style="--px:${even(c.o.x - home.x + (k.rnd(c.seed + i + 130) - 0.5) * 20)}px;--py:${even(c.o.y - home.y)}px;animation-delay:${f2(c.from + i * 0.05 * sp)}s"/>`
  }
  over += `<g fill="${col.lite}" transform="translate(${home.x} ${home.y})">${fed}</g>`
  // the holes of the real moon, on a face without a stain
  const face = (r: number) => {
    const z = (n: number) => (n * r) / 38
    return disc(r, '#dfe9f8') + disc(z(34), '#ffffff', even(z(-2)), even(z(-2))) + ([[8, -10, -12], [6, 16, 2], [6, -6, 16], [4, 10, -18], [4, -22, 6]] as const).map(([q, x, y]) => disc(z(q), '#c3d2ea', even(z(x)), even(z(y)))).join('')
  }
  const ball = (r: number) =>
    shared(c, `bsk${size(r)}`, () =>
      `<g opacity=".25">${disc(r * 1.6, col.mid)}</g><g opacity=".4">${disc(r * 1.25, col.mid)}</g>` + (lunar ? disc(r * 1.1, col.lite) + face(r) : disc(r, col.deep) + disc(r * 0.84, col.mid) + disc(r * 0.6, col.lite) + disc(r * 0.36, col.hot)))
  // it swells on each beat; laid on the one in the sky, it starts at that one's size
  ;(travels || near ? [24, 28, 34] : [12, 22, 34]).forEach((r, i) => {
    const from = c.from + i * c.beat
    const until = (i < 2 ? from + c.beat : travels ? born : formed) + 0.03 * sp
    over += show(0.06 * sp, from, k.at(home.x, home.y, ball(r * 1.3))) + show(until - from - 0.06 * sp, from + 0.06 * sp, k.at(home.x, home.y, ball(r)))
    over += wave(k, c, home, from + 0.04 * sp, col.lite, 4, [24, 40, 56, 72].slice(i, i + 3))
  })
  // it leaves the sky and comes to him
  if (travels) over += `<g style="--px:${home.x - sky.x}px;--py:${home.y - sky.y}px;${run('bsFall', formed - born + lap, born, 'cubic-bezier(.5,0,.3,1)')}">${k.at(sky.x, sky.y, ball(34))}</g>`
  const crust = () =>
    lunar
      ? disc(42, col.lite) + face(38)
      : disc(42, '#ffc23a') + disc(38, '#331512') + disc(34, '#5c2c22', 2, 2) + disc(24, '#8a4a34', 8, 8) +
        disc(8, '#331512', -8, -12) + disc(6, '#331512', 18, 2) + disc(6, '#331512', -6, 16) + disc(4, '#ff8a2a', -8, -12) + disc(2, '#ff8a2a', 18, 2) + disc(2, '#ff8a2a', -6, 16)
  const giant = () => {
    // the tail points back to where it was thrown from
    const l = Math.hypot(far.x, far.y)
    const tail = (fill: string, r0: number, r1: number, n: number) =>
      Array.from({ length: n }, (_, i) => disc(even(r0 + ((r1 - r0) * i) / (n - 1)), fill, even((far.x / l) * (14 + i * 24)), even((far.y / l) * (14 + i * 24)))).join('')
    return tail(col.deep, 46, 14, 7) + tail(col.mid, 40, 8, 6) + tail(col.lite, 32, 6, 5) + crust()
  }
  // it takes its full size over his head, hangs there, then he throws it at the swarm
  over += show(thrown - formed + lap, formed, k.at(sky.x, sky.y, `<g opacity=".25">${disc(56, col.mid)}</g>${disc(48, col.deep)}${crust()}`))
  over += show(0.07 * sp, formed, k.at(sky.x, sky.y, disc(48, col.hot))) + wave(k, c, sky, thrown, col.hot, 4, [56, 72])
  over += `<g style="--px:${far.x}px;--py:${far.y}px;${run('bsFall', c.hit - thrown, thrown, 'ease-in')}">${k.at(low.x, low.y, giant())}</g>`
  // it lands: black on white, then its own colour, and the blast eats the screen
  const f = 0.09 * sp
  const clear = c.hit + 2 * f
  const under = veil(k, c, col.veil, 0.72, 1) + sheet(k, c, low, f + lap, c.hit - lap, '#ffffff', '#000000', 0) + sheet(k, c, low, f, c.hit + f, col.paper, col.ink, 5, 1.3)
  over += flash(f + lap, c.hit - lap, k.at(low.x, low.y, disc(40, '#000000') + disc(32, '#ffffff'))) + flash(f, c.hit + f, k.at(low.x, low.y, disc(58, col.ink) + disc(48, col.hot)))
  over += blast(k, c, low.x, low.y, clear, 2.9, col)
  over += wave(k, c, low, clear, col.hot, 6) + wave(k, c, low, clear + 0.14 * sp, col.mid, 6)
  // the sky goes on falling around it
  const rock = (x: number, y: number, land: number) => {
    const small = () => (lunar ? '' : '<circle cx="24" cy="18" r="24" fill="url(#glowF)"/>') + k.sprite(lunar ? 'big-moonlet' : 'big-meteor', ROCK, lunar ? MOONLET_MATS : ROCK_MATS, 2, { flip: true, outline: false })
    over += `<g style="--px:-150px;--py:${-even(y + 30)}px;${run('bsFall', fall, land - fall, 'ease-in')}">${k.at(even(x) - 24, even(y) - 20, shared(c, lunar ? 'bsmoonlet' : 'bsrock', small))}</g>`
    over += blast(k, c, x, y, land, 1, col)
  }
  ;[-96, 84, -44, 40].forEach((dx, i) => rock(Math.min(452, Math.max(160, m.x + dx)), k.ground - 8, clear + (0.3 + i * 0.08) * sp))
  // the ground catches fire, or freezes
  for (let i = 0; i < 9; i++) {
    const x = even(164 + i * 34 + k.rnd(c.seed + i + 7) * 10)
    const from = clear + (Math.abs(x - m.x) / 700) * sp
    if (lunar) {
      const n = i % 2 ? 1 : 0
      over += show(0.75 * sp, from, k.at(x, k.ground - 14, shared(c, `bsice${n}`, () => k.sprite(`big-ice-${n}`, ICE[n], ICE_MATS, 2, { outline: false }))))
      continue
    }
    // two drawings, each seen in turn, three times
    for (const n of [0, 1] as const)
      over += `<g style="${run(n ? 'bsFlickB' : 'bsFlickA', 0.6 * sp, from, 'step-end')}">${k.at(x, k.ground - 14, shared(c, `bsflame${n}`, () => k.sprite(`big-flame-${n}`, FLAMES[n], FLAME_MATS, 2, { outline: false })))}</g>`
  }
  over += burst(k, c, low.x, low.y, 24, 200, lunar ? [col.lite, col.mid, col.hot, '#c3d2ea'] : ['#ffc23a', '#ff6a1a', '#fff6d0', '#8a4a34'], clear, c.seed + 3)
  return {
    under,
    over,
    shakes: [push(c), shake(0.75 * sp, c.hit), shake(0.35 * sp, clear + 0.3 * sp)],
    inks: [inked('B', 2 * f + lap, c.hit - lap)],
    clear,
  }
}

// ── Hard Reset: the clock runs backwards, and so does the fight ──────────────

const TEAL = ['#0c6b62', '#19c4b4', '#a8fff4', '#ffffff'] as const
const CHEVRONS = ['...TT...TT', '..TT...TT.', '.TT...TT..', 'TT...TT...', '.TT...TT..', '..TT...TT.', '...TT...TT']

/** A hand of the clock at angle `a`, laid pixel by pixel. */
function hand(a: number, l: number, z: number): string {
  let d = ''
  let last = ''
  for (let r = 0; r <= l; r += z) {
    const p = `M${even(Math.cos(a) * r) - z / 2} ${even(Math.sin(a) * r) - z / 2}h${z}v${z}h${-z}z`
    if (p !== last) d += p
    last = p
  }
  return d
}

function hardReset(k: BigKit, c: BigCast): Big {
  const disc = discsOf(c)
  const { sp } = c
  const m = middle(c.targets)
  const y = Math.max(78, Math.min(m.y, 150))
  const R = 50
  const face = `<path d="${discPath(R + 4)}${discPath(R)}" fill-rule="evenodd" fill="${TEAL[1]}"/><g opacity=".22">${disc(R, TEAL[1])}</g>`
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2
    return { x: even(Math.cos(a) * (R - 8)), y: even(Math.sin(a) * (R - 8)), z: i % 3 === 0 ? 6 : 4 }
  })
  const marks = ticks.map(p => `M${p.x - p.z / 2} ${p.y - p.z / 2}h${p.z}v${p.z}h${-p.z}z`).join('')
  let over = show(c.hit - c.from, c.from, k.at(m.x, y, `${face}<path d="${marks}" fill="${TEAL[2]}"/>`))
  // the hands run backwards, faster and faster
  const steps = 14
  for (let i = 0; i < steps; i++) {
    const w = (n: number) => 1 - (1 - n / steps) ** 1.7
    const at0 = c.from + (c.hit - c.from) * (1 - w(steps - i))
    const at1 = c.from + (c.hit - c.from) * (1 - w(steps - i - 1))
    const a = -Math.PI / 2 - (i * Math.PI) / 6
    over += show(at1 - at0, at0, k.at(m.x, y, `<path d="${hand(a, 40, 4)}" fill="${TEAL[3]}"/><path d="${hand(-Math.PI / 2 - (i * Math.PI) / 18, 26, 4)}" fill="${TEAL[2]}"/>`))
  }
  // time runs back over the whole screen: chevrons and torn lines, from right to left
  const chev = k.sprite('big-rewind', CHEVRONS, { T: TEAL[2] }, 4, { outline: false })
  ;[58, 128, 186].forEach((cy, i) => {
    over += `<g style="--px:-620px;${run('bsSweep', (0.5 - i * 0.07) * sp, c.leaves - (0.1 - i * 0.07) * sp)}">${k.at(k.w + 40, cy, `<rect x="44" y="12" width="${90 + i * 30}" height="4" fill="${TEAL[1]}"/>${chev}`)}</g>`
  })
  for (let i = 0; i < 7; i++) over += `<g style="${run('bsShow', 0.06 * sp, c.leaves + (0.04 + i * 0.05) * sp)}"><rect y="${even(k.rnd(c.seed + i) * 220 + 10)}" width="${k.w}" height="${i % 2 ? 6 : 2}" fill="${TEAL[2]}" opacity=".5"/></g>`
  // it lands: white on black for an instant, then the clock flies to pieces
  const f = 0.09 * sp
  const clear = c.hit + 2 * f
  const mid = { x: m.x, y }
  const under = veil(k, c, '#00211e', 0.7, 1) + sheet(k, c, mid, f, c.hit, '#021a18', '#ffffff', 3) + sheet(k, c, mid, f, c.hit + f, '#8ff5ea', '#03211e', 8, 1.3)
  over += flash(f, c.hit, k.at(m.x, y, disc(54, '#ffffff') + disc(46, '#021a18') + `<path d="${hand(-Math.PI / 2, 40, 4)}${hand(Math.PI, 26, 4)}" fill="#fff"/>`)) + flash(f, c.hit + f, k.at(m.x, y, disc(60, '#03211e') + disc(50, '#ffffff')))
  for (const [i, p] of ticks.entries()) over += `<rect x="${m.x + p.x}" y="${y + p.y}" width="${p.z + 2}" height="${p.z + 2}" fill="${TEAL[1 + (i % 3)]}" style="--px:${even(p.x * 2.4)}px;--py:${even(p.y * 2)}px;${run('bsFly', 0.6 * sp, clear, 'ease-out')}"/>`
  over += wave(k, c, mid, clear, TEAL[3], 6) + wave(k, c, mid, clear + 0.12 * sp, TEAL[2], 6) + wave(k, c, mid, clear + 0.26 * sp, TEAL[1], 6)
  over += burst(k, c, m.x, y, 24, 200, TEAL.slice(1), clear, c.seed + 5)
  // what the monsters had just taken comes back to the hero
  for (let i = 0; i < 14; i++) {
    const x = even(c.o.x - 22 + (k.rnd(c.seed + i + 20) - 0.5) * 26)
    const y1 = even(k.ground - 14 - k.rnd(c.seed + i + 60) * 40)
    const z = i % 3 ? 2 : 4
    over += `<rect x="${x}" y="${y1}" width="${z}" height="${z}" fill="${TEAL[1 + (i % 3)]}" style="--px:${m.x - x}px;--py:${m.y - y1}px;${run('bsFall', 0.45 * sp, clear + (0.1 + i * 0.025) * sp, 'ease-in')}"/>`
  }
  return { under, over, shakes: [push(c), shake(0.6 * sp, c.hit)], inks: [inked('W', f, c.hit), inked('B', f, c.hit + f)], clear }
}

/** The drawing of a shouted spell, by its effect; undefined for an ordinary one. */
export function bigSpell(k: BigKit, fx: Fx, c: BigCast): Big | undefined {
  if (c.targets.length === 0) return undefined
  if (fx === 'void') return purge(k, c)
  if (fx === 'meteor') return firestorm(k, c)
  if (fx === 'beam') return hardReset(k, c)
  return undefined
}
