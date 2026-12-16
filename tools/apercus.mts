// The README previews (docs/*.svg), drawn by the game's own scene code and turned into
// endless loops: every one-shot animation of the scene is replayed on one shared clock.
// Run: node tools/apercus.mjs  → docs/<name>.svg (French) and docs/<name>-en.svg (English)
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { sceneSvg, townSvg, eventSeconds } from '../hooks/scene.ts'
import { NEW_SAVE, NEUTRAL, buildEvent, finalize, freshRun, heroMax, summonBoss } from '../hooks/game.ts'
import { setLang } from '../hooks/i18n.ts'

const DOCS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs')
const T = 5_000_000

const prog = {
  ...NEW_SAVE,
  level: 9, xp: 120, gold: 640, prompts: 38, kills: 210, bosses: 30, potions: 3,
  bag: [
    { uid: 1, base: 'baton', rarity: 'rare' },
    { uid: 2, base: 'chapeau', rarity: 'epique' },
    { uid: 3, base: 'robe', rarity: 'rare' },
    { uid: 4, base: 'amulette', rarity: 'commun' },
  ],
  worn: { arme: 1, tete: 2, corps: 3, bijou: 4 },
  uid: 5,
} as any
const track = (id: string) => ({ id, from: id, at: 1, n: 3, quiet: 0, lastAt: 1 })
const base = (extra: object = {}) => ({
  phase: 'walk', prog, run: { ...freshRun(38), events: 6, kills: 14, gold: 90, xp: 160 }, ev: null, boss: null, loot: null,
  diff: NEUTRAL, heroHp: heroMax(prog), at: T, steps: 12, nonce: 7, tab: 'combat', pick: 0, log: [], page: 'sorts', skins: false,
  biome: track('default'), ...extra,
}) as any

/** Turn every `name dur delay timing both` animation into a loop of `L` seconds on a shared clock. */
function loopify(svg: string, L: number): string {
  const frames = new Map<string, { at: number[]; body: string }[]>()
  for (const m of svg.matchAll(/@keyframes ([\w-]+)\{((?:[^{}]*\{[^{}]*\})*)\}/g)) {
    const stops = [...m[2]!.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(s => ({
      at: s[1]!.split(',').map(x => x.trim()).map(x => (x === 'from' ? 0 : x === 'to' ? 100 : parseFloat(x))),
      body: s[2]!,
    }))
    frames.set(m[1]!, stops)
  }
  const extra: string[] = []
  let k = 0
  const out = svg.replace(/([\w-]+) ([\d.]+)s (-?[\d.]+)s ([a-z-]+(?:\([^)]*\))?) both/g, (all, name: string, dur: string, delay: string, timing: string) => {
    const stops = frames.get(name)
    if (!stops) return all
    const d = Number(dur), s0 = Number(delay)
    const pct = (p: number) => Math.min(100, Math.max(0, ((s0 + (p / 100) * d) / L) * 100))
    const flat = stops.flatMap(s => s.at.map(p => ({ p, body: s.body }))).sort((a, b) => a.p - b.p)
    // a missing first or last stop means "the element's own value": opacity 1, no transform here
    const own = (body: string) => body.split(';').map(d => d.split(':')[0]!.trim()).filter(Boolean)
      .map(prop => `${prop}:${prop === 'opacity' ? '1' : prop === 'transform' ? 'none' : 'initial'}`).join(';')
    if (flat[0]!.p > 0) flat.unshift({ p: 0, body: own(flat[0]!.body) })
    if (flat[flat.length - 1]!.p < 100) flat.push({ p: 100, body: own(flat[flat.length - 1]!.body) })
    const mapped = flat.map(f => ({ p: pct(f.p), body: f.body }))
    if (mapped[0]!.p > 0) mapped.unshift({ p: 0, body: flat[0]!.body })
    if (mapped[mapped.length - 1]!.p < 100) mapped.push({ p: 100, body: flat[flat.length - 1]!.body })
    const id = `vsloop${k++}`
    extra.push(`@keyframes ${id}{${mapped.map(f => `${f.p.toFixed(3)}%{${f.body}}`).join('')}}`)
    return `${id} ${L.toFixed(2)}s 0s ${timing} infinite both`
  })
  return out.replace('</style>', extra.join('\n') + '\n</style>')
}

function write(name: string, lang: 'fr' | 'en', svg: string, L: number | null): void {
  const file = path.join(DOCS, lang === 'fr' ? `${name}.svg` : `${name}-en.svg`)
  writeFileSync(file, L === null ? svg : loopify(svg, L))
  console.log(path.relative(process.cwd(), file))
}

for (const lang of ['fr', 'en'] as const) {
  setLang(lang)

  // a horde in the Code Flux, met with spells in real code
  const qc = base({ biome: track('code'), nonce: 1 })
  const ev = buildEvent(qc, 'foe', 'Edit', 'Edit', T - 60, 1)
  write('combat', lang, sceneSvg({ ...qc, phase: 'event', ev }), eventSeconds(ev) + 1.2)

  // the duel with the End-Turn Wyrm at the castle: the hero's spell hits it
  const qb = base({ phase: 'boss', biome: track('castle') })
  const boss = summonBoss(qb, T - 9000)
  qb.boss = { ...boss, hp: Math.round(boss.max * 0.7), casts: 3, move: 'hero', at: T - 60 }
  write('dragon', lang, sceneSvg(qb), 2.4)

  // the road through the jungle (its animations already loop)
  write('marche', lang, sceneSvg(base({ biome: track('jungle') })), null)

  // the victory screen at the end of a prompt
  const ql = base({ phase: 'boss', biome: track('castle') })
  ql.boss = { ...summonBoss(ql, T - 9000), hp: 0, casts: 6, move: 'fall', at: T - 60 }
  const done = finalize(ql, true, T - 60)
  write('butin', lang, sceneSvg({ ...ql, phase: 'loot', loot: done.loot, prog: done.prog, at: T - 60 }), 6.5)

  // Claude asks something: the hero waits in town
  const town = { road: true, why: ['ask'], kind: 'question', since: T - 60, rested: 0 } as any
  write('ville', lang, townSvg(base(), town), 6)
}
