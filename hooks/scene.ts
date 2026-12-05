import type { Cast, Foe, Fx, MapEvent, Quest } from '../types'
import { fr, gearById, heroMax, rnd, shortTool, spellById } from './game'

// ── Pixel helpers ────────────────────────────────────────────────────────────

type Palette = Record<string, string>

function px(rows: readonly string[], pal: Palette, ox: number, oy: number, s: number, flip = false): string {
  let out = ''
  rows.forEach((raw, y) => {
    const r = flip ? raw.split('').reverse().join('') : raw
    let x = 0
    while (x < r.length) {
      const c = r[x] ?? '.'
      const fill = pal[c]
      if (c === '.' || !fill) {
        x++
        continue
      }
      let w = 1
      while (x + w < r.length && r[x + w] === c) w++
      out += `<rect x="${ox + x * s}" y="${oy + y * s}" width="${w * s}" height="${s}" fill="${fill}"/>`
      x += w
    }
  })
  return out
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

// ── Sprites (all original) ───────────────────────────────────────────────────

const HERO_BODY = [
  '....SSSS....',
  '...SSSSSS...',
  '...SESSES...',
  '...SSSSSS...',
  '....SSSS....',
  '...RRRRRR...',
  '..RRRRRRRR..',
  '.SRRRRRRRRS.',
  '..RRBBBBRR..',
  '..RRRRRRRR..',
  '..RrRRRRrR..',
  '.RRRRRRRRRR.',
]
const LEGS_APART = ['..FF....FF..', '.FF......FF.']
const LEGS_TOGETHER = ['....FFFF....', '...FF..FF...']
const HOOD = ['...HHHHHH...', '..HHHHHHHH..', '..HH....HH..', '..H......H..']
const WIZARD_HAT = [
  '.......Y....',
  '......PP....',
  '.....PPP....',
  '....PPPP....',
  '...PPPPPP...',
  '..PPPPPPPP..',
  '.GGGGGGGGGG.',
]

const FOES: Record<Foe, { rows: string[]; pal: Palette; fly?: boolean; s: number }> = {
  slime: {
    rows: ['...SSSS...', '..SSSSSS..', '.SSESSESS.', '.SSSSSSSS.', 'SSSSSSSSSS', 'SSSSSSSSSS', '.S.SS.SS.S'],
    pal: { S: '#4fd18b', E: '#0d1b14' },
    s: 3,
  },
  bat: {
    rows: ['B........B', 'BB..BB..BB', 'BBBBBBBBBB', '.BBBEEBBB.', '..BB..BB..'],
    pal: { B: '#8b6bd6', E: '#ffdf6b' },
    fly: true,
    s: 3,
  },
  bug: {
    rows: ['..A....A..', '...A..A...', '..BBBBBB..', '.BEBBBBEB.', 'BBBBBBBBBB', '.BBBBBBBB.', 'B.B.BB.B.B'],
    pal: { A: '#f2c14e', B: '#e0525e', E: '#fff6d5' },
    s: 3,
  },
  ghost: {
    rows: ['..GGGGGG..', '.GGGGGGGG.', 'GGEGGGGEGG', 'GGGGGGGGGG', 'GGGGGGGGGG', 'GGGGGGGGGG', 'G.GG.GG.GG'],
    pal: { G: '#cfe8ff', E: '#2a3350' },
    fly: true,
    s: 3,
  },
  golem: {
    rows: ['..KKKKKK..', '.KKKKKKKK.', '.KEKKKKEK.', 'KKKKKKKKKK', 'KK.KKKK.KK', 'KK.KKKK.KK', '..KK..KK..'],
    pal: { K: '#9aa3b5', E: '#ff7a59' },
    s: 4,
  },
}

const CHEST = ['.WWWWWWWW.', 'WwwwwwwwwW', 'WWWWGGWWWW', 'WwwwGGwwwW', 'WwwwwwwwwW', 'WWWWWWWWWW']
const CHEST_PAL = { W: '#7a4a24', w: '#a8693a', G: '#f2c14e' }
const SHRINE = ['..YY..', '.YYYY.', 'YYYYYY', '.SSSS.', '.SSSS.', '.SSSS.', 'SSSSSS', 'SSSSSS']
const SHRINE_PAL = { Y: '#ffd76b', S: '#6b7393' }
const CRYSTAL = ['..C..', '.CcC.', 'CcccC', '.CcC.', '..C..']
const CRYSTAL_PAL = { C: '#b18cff', c: '#e9dcff' }
const COIN = ['.YYY.', 'YYoYY', 'YoYoY', 'YYoYY', '.YYY.']
const COIN_PAL = { Y: '#f2c14e', o: '#b8862b' }
const POTION = ['.cc.', '.gg.', 'rrrr', 'rRrr', 'rrrr', '.rr.']
const POTION_PAL = { c: '#c9a27a', g: '#cfe8ff', r: '#e0405e', R: '#ff9aae' }
const BOOK = ['BBBBBB', 'BppppB', 'BpBBpB', 'BppppB', 'BpBBpB', 'BppppB', 'BBBBBB']
const BOOK_PAL = { B: '#3d7bd9', p: '#e9f0ff' }

const DRAGON = [
  '......W..W....................',
  '.....WW..WW...................',
  '....WWWWWWWW..........DD......',
  '...WWWWWWWWWW........DDDD.....',
  '..WWWWWWWWWWWW......DDEDDDD...',
  '.WWWWW..WWWWWW.....DDDDDDDDDD.',
  'WWWW......WWWW....DDDDDDDTTTT.',
  'WW.........WWW...DDDDDD.......',
  '.............WW.DDDDDD........',
  '...........DDDDDDDDDD.........',
  '........DDDDDDDDDDDD..........',
  '......DDDDDDDDDDDDDD..........',
  '....DDDDDDBBBBBDDDDD..........',
  '...DDDDDDBBBBBBBDDDD..........',
  '..DDD.DDDBBBBBBBDDD...........',
  '.DDD..DDDDBBBBBDDD............',
  'DD....DDD.DDDD.DDD............',
  'D.....DD...DD...DD............',
  '......CC...CC...CC............',
]
const DRAGON_PAL = { W: '#5b1d3a', D: '#b8323f', B: '#f0a04b', E: '#ffe45c', T: '#fff2e0', C: '#2b1020' }

// ── Scene constants ──────────────────────────────────────────────────────────

const W = 480
const H = 270
const GROUND = 214
/** Ground speed in px per second: one 48px tile every half second. */
const V = 96
const STEP = 0.25
const HX = 64
const S = 3
/** Top of the body; the feet end 2px into the grass. */
const BODY_Y = GROUND + 2 - 14 * S
const STAFF = { x: HX + 12 * S + 1, y: BODY_Y - 6 * S }

const CSS = `
text{font-family:ui-monospace,Menlo,monospace}
.fb{transform-box:fill-box;transform-origin:center}
@keyframes scroll48{to{transform:translateX(-48px)}}
@keyframes scroll160{to{transform:translateX(-160px)}}
@keyframes scroll480{to{transform:translateX(-480px)}}
@keyframes legA{0%,49.9%{opacity:1}50%,100%{opacity:0}}
@keyframes legB{0%,49.9%{opacity:0}50%,100%{opacity:1}}
@keyframes squash{0%{transform:scale(1.08,.9)}35%{transform:scale(1,1)}62%{transform:scale(.96,1.05)}100%{transform:scale(1.08,.9)}}
@keyframes shadow{0%,100%{transform:scaleX(1.1)}60%{transform:scaleX(.9)}}
@keyframes blink{0%,100%{opacity:.25}50%{opacity:1}}
@keyframes glow{0%,100%{opacity:.35}50%{opacity:1}}
@keyframes orbit{from{transform:rotate(0deg) translateX(26px) rotate(0deg)}to{transform:rotate(360deg) translateX(26px) rotate(-360deg)}}
@keyframes fly{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}
@keyframes approach{from{transform:translateX(170px)}to{transform:translateX(0)}}
@keyframes drift{to{transform:translateX(-30px)}}
@keyframes slide{to{transform:translateX(var(--mx))}}
@keyframes fade{to{opacity:0}}
@keyframes win{0%{opacity:0}6%,94%{opacity:1}100%{opacity:0}}
@keyframes stay{0%{opacity:0}10%,100%{opacity:1}}
@keyframes reveal{from{transform:scaleX(1)}to{transform:scaleX(0)}}
@keyframes shot{0%{transform:translate(0,0) scale(.4);opacity:0}12%{opacity:1}100%{transform:translate(var(--dx),var(--dy)) scale(1);opacity:1}}
@keyframes zap{0%,100%{opacity:0}10%,30%{opacity:1}20%{opacity:.3}}
@keyframes beam{0%{transform:scaleX(0);opacity:1}40%{transform:scaleX(1);opacity:1}100%{transform:scaleX(1);opacity:0}}
@keyframes ring{0%{transform:scale(.1);opacity:1}100%{transform:scale(2.4);opacity:0}}
@keyframes hit{0%,100%{filter:none;transform:translateX(0)}20%{filter:brightness(4);transform:translateX(5px)}50%{transform:translateX(-3px)}}
@keyframes die{0%{transform:scale(1);opacity:1;filter:none}15%{filter:brightness(5)}100%{transform:scale(1.8);opacity:0}}
@keyframes part{0%{opacity:1;transform:translate(0,0)}100%{opacity:0;transform:translate(var(--px),var(--py))}}
@keyframes num{0%{opacity:0;transform:translateY(0)}15%{opacity:1}100%{opacity:0;transform:translateY(-34px)}}
@keyframes loot{0%{opacity:0;transform:translate(0,0)}15%{opacity:1;transform:translate(0,-22px)}35%{transform:translate(0,0)}60%{opacity:1;transform:translate(0,0) scale(1)}100%{opacity:0;transform:translate(var(--lx),var(--ly)) scale(.4)}}
@keyframes pillar{0%{opacity:0;transform:scaleY(0)}30%{opacity:.9;transform:scaleY(1)}100%{opacity:0;transform:scaleY(1)}}
@keyframes flash{0%,100%{opacity:0}35%,65%{opacity:1}}
@keyframes fire{0%{opacity:0;transform:translateX(0) scale(.3)}15%{opacity:1}85%{opacity:1}100%{opacity:0;transform:translateX(-180px) scale(1.3)}}
@keyframes shield{0%,62%,100%{opacity:0}72%,90%{opacity:.85}}
@keyframes fall{0%{transform:translateY(0);opacity:1;filter:none}10%,30%,50%{filter:brightness(4)}20%,40%{filter:none}100%{transform:translateY(80px);opacity:0}}
@keyframes rain{from{transform:translateY(-30px)}to{transform:translateY(290px)}}
@keyframes pop{0%{transform:scale(0)}60%{transform:scale(1.06)}100%{transform:scale(1)}}
@keyframes rise{0%{opacity:0;transform:translateY(6px)}100%{opacity:1;transform:translateY(0)}}
`

// ── Biomes: the region changes every three prompts ──────────────────────────

type Biome = { name: string; far: string; grass: string; hi: string; dirt: string; speck: string; tree: 'oak' | 'pine' | 'cactus' | 'snow' }
const BIOMES: Biome[] = [
  { name: 'Plaine', far: '#1a2350', grass: '#2f7a4a', hi: '#59c27a', dirt: '#3b2a22', speck: '#5a4033', tree: 'oak' },
  { name: 'Forêt', far: '#142040', grass: '#1f5e3a', hi: '#3f9a5e', dirt: '#2a2018', speck: '#45321f', tree: 'pine' },
  { name: 'Désert', far: '#3a2a50', grass: '#c9a24a', hi: '#e8c46a', dirt: '#8a6334', speck: '#a77b44', tree: 'cactus' },
  { name: 'Toundra', far: '#26305a', grass: '#c8d6ea', hi: '#ffffff', dirt: '#6d7a98', speck: '#8b97b5', tree: 'snow' },
]
export function biomeName(q: Quest): string {
  return biomeOf(q).name
}
function biomeOf(q: Quest): Biome {
  return BIOMES[Math.floor(Math.max(0, q.run.prompt - 1) / 3) % BIOMES.length] ?? (BIOMES[0] as Biome)
}

function tree(kind: Biome['tree'], x: number, y: number, v: number): string {
  if (kind === 'cactus') {
    const rows = ['..G..', '..G.G', 'G.GGG', 'GGG..', '..G..', '..G..', '..G..']
    return px(rows, { G: v ? '#2f6b3a' : '#3d8a4a' }, x, y - 21, 3)
  }
  if (kind === 'pine' || kind === 'snow') {
    const rows = ['...P...', '..PPP..', '..PPP..', '.PPPPP.', '.PPPPP.', 'PPPPPPP', '...T...', '...T...']
    const pal = kind === 'snow' ? { P: v ? '#e8f0ff' : '#cfdcf2', T: '#5a4a3a' } : { P: v ? '#16452c' : '#1d5a38', T: '#4a3424' }
    return px(rows, pal, x, y - 24, 3)
  }
  const rows = ['.LLLL.', 'LLLLLL', 'LLLLLL', '.LLLL.', '..TT..', '..TT..']
  return px(rows, { L: v ? '#2c6e45' : '#348152', T: '#5a3d26' }, x, y - 18, 3)
}

function rock(x: number, y: number, c: string): string {
  return px(['.RR.', 'RRRR'], { R: c }, x, y - 6, 3)
}

// ── The world: sky, parallax layers and ground, all endlessly scrolling ─────

function defs(): string {
  return `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c1230"/><stop offset="1" stop-color="#2b3a6b"/></linearGradient>
<linearGradient id="skyB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a0a12"/><stop offset="1" stop-color="#7a1f1f"/></linearGradient>
<radialGradient id="orb"><stop offset="0" stop-color="#ffffff"/><stop offset=".4" stop-color="#7df9ff"/><stop offset="1" stop-color="#7df9ff" stop-opacity="0"/></radialGradient>
<radialGradient id="flame"><stop offset="0" stop-color="#fff3b0"/><stop offset=".45" stop-color="#ff9a3c"/><stop offset="1" stop-color="#ff3c2e" stop-opacity="0"/></radialGradient>
<radialGradient id="voidG"><stop offset="0" stop-color="#05010d"/><stop offset=".55" stop-color="#5b2a9a"/><stop offset="1" stop-color="#b18cff" stop-opacity="0"/></radialGradient>
<radialGradient id="aura"><stop offset="0" stop-color="#ffd76b" stop-opacity=".55"/><stop offset="1" stop-color="#ffd76b" stop-opacity="0"/></radialGradient>
<linearGradient id="beamG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7df9ff" stop-opacity=".2"/><stop offset=".5" stop-color="#ffffff"/><stop offset="1" stop-color="#7df9ff" stop-opacity=".2"/></linearGradient></defs>`
}

function world(q: Quest, boss: boolean): string {
  const at = q.at
  const b = biomeOf(q)
  let s = `<rect width="${W}" height="${H}" fill="url(#${boss ? 'skyB' : 'sky'})"/>`
  for (let i = 0; i < 30; i++) {
    const x = Math.floor(rnd(i) * W)
    const y = 34 + Math.floor(rnd(i + 99) * 110)
    s += `<rect x="${x}" y="${y}" width="2" height="2" fill="${boss ? '#ff8a5c' : '#e8ecff'}" style="${loop('blink', +(1.5 + rnd(i + 7) * 2.5).toFixed(2), at + i * 700, 'ease-in-out')}"/>`
  }
  if (!boss) s += px(['.MMM.', 'MMMMM', 'MMMMm', 'MMMmm', '.MMm.'], { M: '#f4f1d0', m: '#c9c49a' }, 404, 72, 5)

  // far mountains: one 160px tile, repeated, moving at 15 % of ground speed
  const farCol = boss ? '#3d0f19' : b.far
  let far = ''
  for (let x = 0; x < W + 160; x += 160) {
    far += `<polygon points="${x},${GROUND} ${x + 35},${GROUND - 62} ${x + 70},${GROUND}"/><polygon points="${x + 50},${GROUND} ${x + 92},${GROUND - 86} ${x + 134},${GROUND}"/><polygon points="${x + 115},${GROUND} ${x + 140},${GROUND - 48} ${x + 165},${GROUND}"/>`
  }
  s += `<g fill="${farCol}" style="${loop('scroll160', 160 / (V * 0.15), at)}">${far}</g>`

  // mid layer: trees and rocks on a 480px tile, half the ground speed
  let mid = `<rect x="0" y="${GROUND - 4}" width="${W * 2 + 10}" height="6" fill="${boss ? '#3a1210' : b.grass}" opacity=".55"/>`
  const spots = [26, 98, 168, 236, 318, 400]
  for (let copy = 0; copy < 2; copy++) {
    spots.forEach((x0, i) => {
      const x = x0 + copy * W
      const pick = rnd(i * 17 + 3)
      mid += pick < 0.62 ? tree(b.tree, x, GROUND - 2, i % 2) : rock(x, GROUND - 2, boss ? '#4a1a1a' : '#4a4f66')
    })
  }
  s += `<g opacity=".8" style="${loop('scroll480', W / (V * 0.5), at)}">${mid}</g>`

  // ground: plain bands stay put, only the details scroll, tile of 48px
  const grass = boss ? '#5a1a14' : b.grass
  s += `<rect x="0" y="${GROUND}" width="${W}" height="${H - GROUND}" fill="${boss ? '#2a0e0b' : b.dirt}"/><rect x="0" y="${GROUND}" width="${W}" height="6" fill="${grass}"/>`
  const hi = boss ? '#ff6a2e' : b.hi
  const speck = boss ? '#ff4a1c' : b.speck
  let det = ''
  for (let x = 0; x < W + 48; x += 48) {
    det += `<rect x="${x + 2}" y="${GROUND}" width="6" height="3" fill="${hi}"/><rect x="${x + 18}" y="${GROUND}" width="6" height="3" fill="${hi}"/><rect x="${x + 34}" y="${GROUND}" width="6" height="3" fill="${hi}"/>`
    det += `<rect x="${x + 7}" y="${GROUND + 14}" width="4" height="4" fill="${speck}"/><rect x="${x + 29}" y="${GROUND + 31}" width="4" height="4" fill="${speck}"/><rect x="${x + 40}" y="${GROUND + 21}" width="4" height="4" fill="${speck}"/><rect x="${x + 18}" y="${GROUND + 45}" width="6" height="3" fill="${speck}"/>`
  }
  s += `<g style="${loop('scroll48', 48 / V, at)}">${det}</g>`
  return s
}

// ── The hero: always walking, feet on the grass, a squash at every step ─────

function hero(q: Quest, flashes: number[]): string {
  const at = q.at
  const gear = q.prog.gear
  const has = (id: string) => gear.includes(id)
  const robe = has('cape') ? '#4b2a7a' : '#3b5b8c'
  const pal: Palette = { S: '#f1c9a5', E: '#1b1b2a', R: robe, r: '#2a2f4a', B: '#f2c14e', F: '#2b1d16', H: '#6b4f3a', P: '#5b3fa8', Y: '#ffe45c', G: '#f2c14e' }
  const footY = GROUND + 2
  const cx = HX + 6 * S
  let s = ''
  if (has('orbe')) s += `<circle cx="${cx}" cy="${BODY_Y + 16}" r="36" fill="url(#aura)" style="${loop('glow', 1.6, at, 'ease-in-out')}"/>`
  s += `<ellipse cx="${cx}" cy="${footY}" rx="15" ry="3" fill="#000" opacity=".35" style="transform-origin:${cx}px ${footY}px;${loop('shadow', STEP, at)}"/>`
  // legs: two frames, one step each quarter second
  s += `<g style="${loop('legA', STEP, at)}">${px(LEGS_APART, pal, HX, BODY_Y + 12 * S, S)}</g>`
  s += `<g style="${loop('legB', STEP, at)}">${px(LEGS_TOGETHER, pal, HX, BODY_Y + 12 * S, S)}</g>`
  // body: squashes from the hips (origin on the line where the legs start)
  let body = ''
  if (has('cape')) body += `<rect x="${HX}" y="${BODY_Y + 5 * S}" width="${4 * S}" height="${7 * S}" fill="#8a2f8f"/>`
  body += px(HERO_BODY, pal, HX, BODY_Y, S)
  if (has('amulette')) body += `<rect x="${HX + 5 * S}" y="${BODY_Y + 6 * S}" width="${2 * S}" height="${2 * S}" fill="#7df9ff"/>`
  body += has('chapeau') ? px(WIZARD_HAT, pal, HX, BODY_Y - 7 * S, S) : px(HOOD, pal, HX, BODY_Y - 2 * S, S)
  if (has('couronne')) body += px(['Y.Y.Y', 'YYYYY'], { Y: '#ffd76b' }, HX + 4 * S, BODY_Y - 9 * S, 2)
  if (has('baton')) {
    body += `<rect x="${HX + 12 * S}" y="${BODY_Y - 4 * S}" width="${S}" height="${16 * S}" fill="#8a5a2b"/>`
    body += `<rect x="${HX + 11 * S}" y="${BODY_Y - 6 * S}" width="${3 * S}" height="${3 * S}" fill="#7df9ff"/>`
  } else {
    body += `<rect x="${HX + 11 * S}" y="${BODY_Y + 4 * S}" width="${S}" height="${6 * S}" fill="#8a5a2b"/><rect x="${HX + 11 * S}" y="${BODY_Y + 3 * S}" width="${S}" height="${S}" fill="#7df9ff"/>`
  }
  s += `<g style="transform-origin:${cx}px ${BODY_Y + 12 * S}px;${loop('squash', STEP, at)}">${body}</g>`
  if (has('grimoire')) {
    s += `<g transform="translate(${cx} ${BODY_Y + 14})"><g style="${loop('orbit', 3, at)}">${px(BOOK, BOOK_PAL, -6, -7, 2)}</g></g>`
  }
  // a small life bar over the hero's head
  const max = heroMax(q.prog.level)
  const barY = BODY_Y - 36
  s += `<rect x="${HX + 1}" y="${barY}" width="34" height="5" fill="#2a0e14" stroke="#000" stroke-width=".5"/><rect x="${HX + 2}" y="${barY + 1}" width="${Math.round((32 * Math.max(0, q.heroHp)) / max)}" height="3" fill="${q.heroHp < max * 0.3 ? '#ff5a3c' : '#e0405e'}"/>`
  const tip = has('baton') ? STAFF : { x: HX + 11 * S + 1, y: BODY_Y + 3 * S }
  for (const d of flashes) {
    s += `<circle cx="${tip.x}" cy="${tip.y}" r="9" fill="url(#orb)" style="opacity:0;${once('flash', 0.3, d)}"/>`
  }
  return s
}

function staffTip(q: Quest): { x: number; y: number } {
  return q.prog.gear.includes('baton') ? STAFF : { x: HX + 11 * S + 1, y: BODY_Y + 3 * S }
}

// ── Spell effects: one per kind, from the staff to a target ──────────────────

function spellFx(fx: Fx, o: { x: number; y: number }, t: { x: number; y: number }, d: number, seed: number): string {
  const dx = Math.round(t.x - o.x)
  const dy = Math.round(t.y - o.y)
  const shot = (inner: string, delay: number, ox = o.x, oy = o.y, ddx = dx, ddy = dy) =>
    `<g transform="translate(${ox} ${oy})"><g style="opacity:0;--dx:${ddx}px;--dy:${ddy}px;${once('shot', 0.4, delay, 'ease-in')}">${inner}</g></g>`
  switch (fx) {
    case 'orb':
      return shot(`<circle r="11" fill="url(#orb)"/><text y="4" font-size="10" text-anchor="middle" fill="#0b0f24" font-weight="700">{}</text>`, d)
    case 'fire':
      return [0.09, 0.05, 0].map((lag, i) => shot(`<circle r="${6 + i * 4}" fill="url(#flame)"/>`, d + lag)).join('')
    case 'ice':
      return [0, 0.07, 0.14]
        .map((lag, i) => shot(`<rect x="-9" y="-2" width="18" height="4" fill="#cfefff" transform="rotate(${-8 + i * 8})"/><rect x="5" y="-1" width="5" height="2" fill="#ffffff"/>`, d + lag, o.x, o.y + (i - 1) * 7, dx, dy - (i - 1) * 7))
        .join('')
    case 'bolt': {
      let pts = `${t.x},32`
      for (let y = 52, i = 0; y < t.y; y += 20, i++) pts += ` ${t.x + (i % 2 ? 9 : -9) + Math.round(rnd(seed + i) * 6)},${y}`
      pts += ` ${t.x},${t.y}`
      return `<polyline points="${pts}" fill="none" stroke="#fff59d" stroke-width="4" style="opacity:0;${once('zap', 0.6, d + 0.25, 'linear')}"/><polyline points="${pts}" fill="none" stroke="#ffffff" stroke-width="1.5" style="opacity:0;${once('zap', 0.6, d + 0.25, 'linear')}"/>`
    }
    case 'beam': {
      const len = Math.max(10, dx)
      return `<g transform="translate(${o.x} ${o.y}) rotate(${((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(1)})"><rect x="0" y="-4" width="${len}" height="8" fill="url(#beamG)" style="opacity:0;transform-origin:0 0;${once('beam', 0.6, d + 0.1, 'ease-out')}"/></g>`
    }
    case 'meteor':
      return [0, 0.08, 0.16]
        .map((lag, i) => {
          const sx = t.x + 70 + i * 26
          const sy = 30
          return shot(`<circle r="8" fill="url(#flame)"/><circle cx="7" cy="-7" r="4" fill="url(#flame)" opacity=".6"/>`, d + lag, sx, sy, t.x - sx + (i - 1) * 10, t.y - sy)
        })
        .join('')
    case 'void':
      return (
        shot(`<circle r="10" fill="url(#voidG)"/>`, d) +
        `<g transform="translate(${t.x} ${t.y})"><circle r="16" fill="none" stroke="#b18cff" stroke-width="3" style="opacity:0;${once('ring', 0.6, d + 0.4)}"/><circle r="12" fill="url(#voidG)" style="opacity:0;${once('ring', 0.5, d + 0.45)}"/></g>`
      )
  }
}

// ── The spell banner: what the hero casts, as a line of code ────────────────

function banner(label: string, code: string, style: string): string {
  const w = 452
  let s = `<g transform="translate(14 6)" style="${style}"><rect width="${w}" height="42" rx="4" fill="#0b0f24" fill-opacity=".92" stroke="#7df9ff" stroke-opacity=".55"/>`
  s += `<text x="10" y="15" font-size="11" fill="#7df9ff">${esc(label)}</text>`
  s += `<text x="10" y="34" font-size="15" font-weight="700" fill="#e6fbff">${esc(cut(code, 50))}</text>`
  return s + `</g>`
}

/** A banner whose code line types itself in: a cover slides off it. `dur` 0 keeps it up. */
function typedBanner(label: string, code: string, d: number, dur: number): string {
  const show = dur > 0 ? once('win', dur, d, 'linear') : once('stay', 0.3, d, 'linear')
  const b = banner(label, code, `opacity:0;${show}`)
  const cover = `<rect x="22" y="25" width="440" height="20" fill="#0b0f24" style="transform-box:fill-box;transform-origin:right;${once('reveal', 0.7, d + 0.1, 'steps(14)')}"/>`
  return `<g>${b}<g style="opacity:0;${show}">${cover}</g></g>`
}


function castLabel(c: Cast, prefix = 'SORT'): string {
  const sp = spellById(c.spell)
  return `${prefix} · ${sp.name} · ${c.chance} % de chance`
}

// ── Map events ───────────────────────────────────────────────────────────────

const T0 = 1.3
const GAP = 0.6
const FLY = 0.4

export function eventSeconds(ev: Pick<MapEvent, 'kind' | 'casts' | 'speed'>): number {
  const n = ev.kind === 'shrine' || ev.kind === 'thought' ? 1 : Math.max(1, ev.casts.length)
  return (T0 + n * GAP + 1.1) * ev.speed
}

function foeSprite(foe: Foe, x: number, y: number, at: number): string {
  const d = FOES[foe]
  const sprite = px(d.rows, d.pal, x, y, d.s)
  return d.fly ? `<g style="${loop('fly', 0.8, at, 'ease-in-out')}">${sprite}</g>` : sprite
}

function numberAt(x: number, y: number, text: string, color: string, d: number): string {
  return `<text x="${x}" y="${y}" font-size="18" font-weight="700" text-anchor="middle" fill="${color}" stroke="#1a0a00" stroke-width=".6" style="opacity:0;${once('num', 0.9, d)}">${esc(text)}</text>`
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
    const fw = 10 * f.s
    const fh = f.rows.length * f.s
    const fx = 330
    const fy = f.fly ? 132 : GROUND + 2 - fh
    // where the foe stands at time sec (approach, then a slow drift)
    const xAt = (sec: number) => fx + fw / 2 - 30 * Math.min(1, Math.max(0, (sec * sp - 1.2 * sp) / (dur - 1.2 * sp)))
    let foe = `<g class="fb" style="${ev.killed ? once('die', 0.5 * sp, t(T0 + (n - 1) * GAP + FLY)) : once('fade', 0.4 * sp, dur - 0.5 * sp - el)}">`
    foe += `<g class="fb">${foeSprite(ev.foe, fx, fy, q.at)}</g>`
    // flash at each impact that did not finish it
    ev.casts.forEach((_, i) => {
      if (ev.killed && i === n - 1) return
      foe += `<g style="opacity:0;${once('flash', 0.25, t(T0 + i * GAP + FLY), 'linear')}">${px(f.rows, Object.fromEntries(Object.keys(f.pal).map(k => [k, '#ffffff'])), fx, fy, f.s)}</g>`
    })
    foe += `</g>`
    foe += `<text x="${fx + fw / 2}" y="${fy - 8}" font-size="12" font-weight="700" text-anchor="middle" fill="#c8d2ff" style="${once('fade', 0.3, t(T0 + (n - 1) * GAP + FLY))}">${esc(cut(shortTool(ev.label), 18))}</text>`
    s += `<g style="${once('approach', 1.2 * sp, -el, 'cubic-bezier(.2,.7,.3,1)')}"><g style="${once('drift', dur - 1.2 * sp, 1.2 * sp - el, 'linear')}">${foe}</g></g>`

    ev.casts.forEach((c, i) => {
      const d = t(T0 + i * GAP)
      flashes.push(d)
      const hitSec = T0 + i * GAP + FLY
      const target = { x: xAt(hitSec), y: fy + fh / 2 }
      s += spellFx(spellById(c.spell).fx, o, target, d, q.nonce + i)
      s += numberAt(target.x, fy - 4, `-${c.damage}`, '#ffdf6b', t(hitSec))
      // the foe strikes back after each cast that did not finish it
      if (!(ev.killed && i === n - 1) && ev.hurt > 0) {
        const per = Math.round(ev.hurt / (ev.killed ? n - 1 : n))
        s += `<rect x="${HX + 6}" y="${BODY_Y + 6}" width="24" height="24" fill="#ff3c2e" opacity=".0" style="${once('flash', 0.3, t(hitSec + 0.15), 'linear')}"/>`
        s += numberAt(HX + 18, BODY_Y - 6, `-${per}`, '#ff6a6a', t(hitSec + 0.15))
      }
      s += typedBanner(castLabel(c), spellById(c.spell).code, t(T0 + i * GAP - 0.35), i === n - 1 ? 1.5 * sp : GAP * sp)
    })
    const endSec = T0 + (n - 1) * GAP + FLY
    if (ev.killed) {
      const cx = xAt(endSec)
      const col = Object.values(f.pal)[0] ?? '#ffffff'
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2
        const ppx = Math.round(Math.cos(a) * (24 + rnd(q.nonce + i) * 20))
        const ppy = Math.round(Math.sin(a) * (20 + rnd(q.nonce + i + 50) * 16))
        s += `<rect x="${Math.round(cx) - 2}" y="${fy + fh / 2 - 2}" width="4" height="4" fill="${col}" style="opacity:0;--px:${ppx}px;--py:${ppy}px;${once('part', 0.6 * sp, t(endSec))}"/>`
      }
      if (ev.gold > 0) s += `<g style="opacity:0;--lx:${140 - cx}px;--ly:${10 - fy}px;${once('loot', 1, t(endSec + 0.15))}">${px(COIN, COIN_PAL, cx - 6, fy, 2.4)}</g>`
    } else {
      s += `<text x="${fx + fw / 2 - 30}" y="${fy - 18}" font-size="10" text-anchor="middle" fill="#c8d2ff" style="opacity:0;${once('num', 1, t(endSec + 0.2))}">s'enfuit !</text>`
    }
  } else if (ev.kind === 'chest') {
    const mx = -Math.round(V * dur)
    const cy = GROUND + 2 - 18
    const xAt = (sec: number) => 500 + 15 - V * sec * sp
    let g = px(CHEST, CHEST_PAL, 500, cy, 3)
    g += `<rect x="500" y="${cy - 8}" width="30" height="6" fill="#ffd76b" style="opacity:0;${once('flash', 0.6 * sp, t(T0 + FLY))}"/>`
    g += `<text x="515" y="${cy - 12}" font-size="12" font-weight="700" text-anchor="middle" fill="#c8d2ff">${esc(cut(shortTool(ev.label), 18))}</text>`
    s += `<g style="--mx:${mx}px;${once('slide', dur, -el, 'linear')}"><g style="${once('fade', 0.3, dur - 0.35 - el)}">${g}</g></g>`
    const c = ev.casts[0]
    if (c) {
      flashes.push(t(T0))
      s += spellFx(spellById(c.spell).fx, o, { x: xAt(T0 + FLY), y: cy + 8 }, t(T0), q.nonce)
      s += typedBanner(castLabel(c, 'COFFRE'), `chest.unlock(${spellById(c.spell).code.split(' ')[0] ?? 'spell'})`, t(T0 - 0.35), 1.6 * sp)
    }
    const lx = xAt(T0 + FLY + 0.1)
    s += `<g style="opacity:0;--lx:${140 - lx}px;--ly:${10 - cy}px;${once('loot', 1, t(T0 + FLY + 0.1))}">${px(COIN, COIN_PAL, lx - 6, cy - 6, 2.4)}</g>`
    if (ev.potion) s += `<g style="opacity:0;--lx:${196 - lx}px;--ly:${8 - cy}px;${once('loot', 1.1, t(T0 + FLY + 0.3))}">${px(POTION, POTION_PAL, lx + 4, cy - 10, 2.4)}</g>`
  } else if (ev.kind === 'shrine') {
    const mx = -Math.round(V * dur)
    const sy = GROUND + 2 - 24
    let g = px(SHRINE, SHRINE_PAL, 500, sy, 3)
    g += `<rect x="503" y="40" width="12" height="${sy - 40}" fill="#ffd76b" style="opacity:0;transform-box:fill-box;transform-origin:center bottom;${once('pillar', 1.3 * sp, t(T0))}"/>`
    s += `<g style="--mx:${mx}px;${once('slide', dur, -el, 'linear')}"><g style="${once('fade', 0.3, dur - 0.35 - el)}">${g}</g></g>`
    s += typedBanner('ÉTAPE DU PLAN · sanctuaire : +15 PV', ev.label, t(T0 - 0.6), 2 * sp)
    s += numberAt(HX + 18, BODY_Y - 6, '+15', '#7de0a0', t(T0 + 0.5))
  } else {
    // thought: a crystal floats in and bursts into the hero
    const cx = 330
    let g = `<g style="${loop('fly', 1.2, q.at, 'ease-in-out')}">${px(CRYSTAL, CRYSTAL_PAL, cx, 118, 4)}</g>`
    g = `<g class="fb" style="${once('die', 0.5 * sp, t(T0))}">${g}</g>`
    s += `<g style="${once('approach', 1.2 * sp, -el, 'cubic-bezier(.2,.7,.3,1)')}">${g}</g>`
    for (let i = 0; i < 8; i++) {
      s += `<rect x="${cx + 8 + (i % 3) * 3}" y="${126 + (i % 4) * 3}" width="4" height="4" fill="#d9c8ff" style="opacity:0;--px:${HX + 16 - cx - 8}px;--py:${BODY_Y + 10 - 126 + (i % 5) * 4}px;${once('part', 0.7 * sp, t(T0 + 0.1 + i * 0.04), 'ease-in')}"/>`
    }
    s += typedBanner('RÉFLEXION · cristal de pensée : +6 PV, +2 XP', 'think(deeply=True)  # le mage médite', t(T0 - 0.6), 2 * sp)
    s += numberAt(HX + 18, BODY_Y - 6, '+6', '#c8b4ff', t(T0 + 0.6))
  }
  return hero(q, flashes) + s
}

// ── The dragon of the answer ─────────────────────────────────────────────────

const DX = 296
const DY = GROUND - 112

function dragonSvg(style: string): string {
  return `<g class="fb" style="${style}">${px(DRAGON, DRAGON_PAL, DX, DY, 5, true)}</g>`
}

function boss(q: Quest): string {
  const b = q.boss
  if (!b) return hero(q, [])
  const elIntro = Math.max(0, (q.at - b.at) / 1000)
  const o = staffTip(q)
  const target = { x: DX + 60, y: DY + 50 }
  const d = b.casts === 0 ? 1.2 - elIntro : 0.1
  let s = `<g style="${once('approach', 1.2, -elIntro, 'cubic-bezier(.2,.7,.3,1)')}"><g style="${loop('fly', 1.8, q.at, 'ease-in-out')}">${dragonSvg(b.casts > 0 ? once('hit', 0.4, d + FLY) : '')}</g></g>`
  // the dragon breathes fire every 2.4 s, the hero's shield takes it
  s += `<g transform="translate(${DX + 14} ${DY + 40})"><g style="opacity:0;${loop('fire', 2.4, q.at + 900, 'ease-in')}"><circle r="16" fill="url(#flame)"/><circle cx="12" r="11" fill="url(#flame)"/></g></g>`
  s += `<circle cx="${HX + 20}" cy="${GROUND - 24}" r="34" fill="none" stroke="#7df9ff" stroke-width="3" style="opacity:0;${loop('shield', 2.4, q.at + 900)}"/>`
  s += spellFx(spellById(b.cast.spell).fx, o, target, d, q.nonce)
  if (b.casts > 0) s += numberAt(target.x, DY - 2, `-${b.cast.damage}`, '#ffdf6b', d + FLY)
  const hp = Math.max(0, Math.min(1, b.hp / b.max))
  s += `<text x="${DX}" y="${DY - 18}" font-size="12" font-weight="700" fill="#ffb3a0">DRAGON DE LA RÉPONSE · ${Math.round(b.hp)} PV</text>`
  s += `<rect x="${DX}" y="${DY - 13}" width="160" height="7" fill="#2a0e0b" stroke="#ff6a4a"/><rect x="${DX + 1}" y="${DY - 12}" width="${Math.round(158 * hp)}" height="5" fill="#ff3c2e"/>`
  s += typedBanner(castLabel(b.cast, 'SORT ULTIME'), spellById(b.cast.spell).code, d - 0.3, 0)
  return hero(q, [d]) + s
}

// ── End of a prompt: the dragon falls, the loot goes to the bottom screen ───

function lootScreen(q: Quest): string {
  const l = q.loot
  if (!l) return hero(q, [])
  const el = Math.max(0, (q.at - l.at) / 1000)
  let s = hero(q, [])
  if (l.win) {
    s += dragonSvg(once('fall', 2.2, -el, 'ease-in'))
    for (let i = 0; i < 18; i++) {
      const x = 150 + Math.floor(rnd(i + l.prompt) * 310)
      s += `<g style="opacity:0;${once('rain', 1.4 + rnd(i + 11), 0.2 + rnd(i + 5) * 1.6 - el, 'linear')}">${px(COIN, COIN_PAL, x, 0, 2)}</g>`
    }
  }
  const title = l.win ? 'VICTOIRE !' : 'RETRAITE'
  const sub = l.win ? `+${l.gold} or · +${l.xp} XP${l.items.length ? ' · équipement !' : ''}` : `butin partiel · +${l.gold} or`
  s += `<g style="transform-origin:${W / 2 + 50}px 96px;${once('pop', 0.5, 0.4 - el)}"><rect x="${W / 2 - 90}" y="66" width="280" height="62" rx="5" fill="#0b0f24" fill-opacity=".92" stroke="${l.win ? '#ffd76b' : '#8f9ad0'}" stroke-width="2"/>`
  s += `<text x="${W / 2 + 50}" y="95" font-size="24" font-weight="700" text-anchor="middle" fill="${l.win ? '#ffd76b' : '#c8d2ff'}">${title}</text>`
  s += `<text x="${W / 2 + 50}" y="117" font-size="13" text-anchor="middle" fill="#e8ecff">${esc(sub)}</text></g>`
  return s
}


// ── Walking between events ───────────────────────────────────────────────────

function walk(q: Quest): string {
  let s = hero(q, [])
  if (q.run.prompt === 0) {
    s += `<text x="${W / 2 + 60}" y="100" font-size="18" font-weight="700" text-anchor="middle" fill="#e8ecff">Le mage part à l'aventure</text>`
    s += `<text x="${W / 2 + 60}" y="124" font-size="13" text-anchor="middle" fill="#c8d2ff">envoie un message pour lancer un combat</text>`
  }
  return s
}

export function sceneSvg(q: Quest): string {
  const isBoss = q.phase === 'boss'
  let body = world(q, isBoss)
  switch (q.phase) {
    case 'event':
      body += q.ev ? event(q, q.ev) : walk(q)
      break
    case 'boss':
      body += boss(q)
      break
    case 'loot':
      body += lootScreen(q)
      break
    default:
      body += walk(q)
  }
  // drawn at twice its size: the surface shrinks it to the pane's width, never past it
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * 2}" height="${H * 2}" overflow="hidden" shape-rendering="crispEdges"><style>${CSS}</style>${defs()}<clipPath id="frame"><rect width="${W}" height="${H}"/></clipPath><g clip-path="url(#frame)">${body}</g></svg>`
}

export function sceneAlt(q: Quest): string {
  const p = q.prog
  const head = `Niveau ${p.level}, ${p.gold + q.run.gold} or, ${p.potions} potions, ${p.gear.length} équipements. Difficulté ×${fr(q.diff.mult)} (${q.diff.main}).`
  switch (q.phase) {
    case 'event': {
      const ev = q.ev
      if (!ev) return head
      if (ev.kind === 'foe') {
        const c = ev.casts[ev.casts.length - 1]
        return `${head} Le mage affronte un ${ev.foe} (${shortTool(ev.label)}) : ${c ? spellById(c.spell).name : ''}, ${ev.killed ? 'vaincu' : 'il s’enfuit'}.`
      }
      if (ev.kind === 'chest') return `${head} Le mage ouvre un coffre (${shortTool(ev.label)}).`
      if (ev.kind === 'shrine') return `${head} Sanctuaire, étape du plan : ${ev.label}.`
      return `${head} Le mage médite devant un cristal de pensée.`
    }
    case 'boss':
      return `${head} Combat contre le dragon de la réponse, ${Math.round(q.boss?.hp ?? 0)} PV restants.`
    case 'loot': {
      const l = q.loot
      if (!l) return head
      const items = l.items.map(id => gearById(id)?.name ?? id).join(', ')
      return `${head} ${l.win ? 'Butin' : 'Retraite'} du prompt #${l.prompt} : +${l.gold} or, +${l.xp} XP${items ? `, ${items}` : ''}.`
    }
    default:
      return `${head} Le mage marche.`
  }
}
