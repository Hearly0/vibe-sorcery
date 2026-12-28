// The README previews (docs/*.svg), drawn by the game's own scene code and turned into
// endless loops: every one-shot animation of the scene is replayed on one shared clock.
// Run: node tools/apercus.mjs  → docs/<name>.svg (French) and docs/<name>-en.svg (English)
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { sceneSvg, townSvg, eventSeconds } from '../hooks/scene.ts'
import { NEW_SAVE, NEUTRAL, buildEvent, finalize, finishBoss, freshRun, heroMax, summonBoss } from '../hooks/game.ts'
import { setLang } from '../hooks/i18n.ts'
import { SPELLS } from '../hooks/spells.ts'

const DOCS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs')
const T = 5_000_000

const prog = {
  ...NEW_SAVE,
  level: 12, xp: 120, gold: 640, prompts: 38, kills: 210, bosses: 30, potions: 3,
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
  diff: NEUTRAL, heroHp: heroMax(prog), at: T, steps: 12, nonce: 7, tab: 'combat', pick: 0, log: [], page: 'sorts',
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
  // the big spells (big-spells.ts) write their animations without `both`: out of their time the element keeps its
  // own style, out of sight. Their pixels take theirs from a class and only say their delay: spelled out here.
  const byClass = new Map([...svg.matchAll(/\.(bs[a-z])\{opacity:0;animation:([\w-]+) ([\d.]+)s ([^}]+)\}/g)].map(m => [m[1]!, m]))
  // the 60 s holds that follow a one-shot (scene.ts, once) would hide the second round: a loop holds by itself
  const spelled = svg
    .replace(/( both),off 60s -?[\d.]+s linear/g, '$1')
    .replace(/class="(bs[a-z])"([^>]*?)animation-delay:(-?[\d.]+)s/g, (all, c: string, mid: string, delay: string) => {
      const a = byClass.get(c)
      return a ? `class="${c}"${mid}animation:${a[2]} ${a[3]}s ${delay}s ${a[4]}` : all
    })
    .replace(/\b(bs[A-Z]\w*|blow-in|hush|gone|seen|knock) [\d.]+s -?[\d.]+s [a-z-]+(?:\([^)]*\))?(?! infinite| both)(?:,\1 [\d.]+s -?[\d.]+s [a-z-]+(?! infinite| both))*/g, (all, name: string) => {
      const stops = frames.get(name)
      if (!stops) return all
      // the same one played several times in a row (a monster out of sight during each of its moves) makes one loop
      const turns = [...all.matchAll(/([\d.]+)s (-?[\d.]+)s ([a-z-]+(?:\([^)]*\))?)/g)].map(m => {
        const at = (p: number) => ((Number(m[2]) + (p / 100) * Number(m[1])) / L) * 100
        return stops.flatMap(s => s.at.map(p => ({ p: at(p), body: s.body }))).sort((a, b) => a.p - b.p)
      }).sort((a, b) => a[0]!.p - b[0]!.p)
      const timing = all.match(/s ([a-z-]+(?:\([^)]*\))?)(?:,|$)/)?.[1] ?? 'linear'
      if (turns[0]![0]!.p < 0 || turns.at(-1)!.at(-1)!.p > 100) return all
      const shown = name === 'hush' || name === 'gone' ? '1' : '0'
      const rest = [...new Set(turns[0]!.flatMap(f => f.body.split(';').map(d => d.split(':')[0]!.trim())).filter(Boolean))].map(p => `${p}:${p === 'opacity' ? shown : 'none'}`).join(';')
      const id = `vsbig${k++}`
      const at = (p: number, body: string) => `${p.toFixed(3)}%{${body}}`
      const body = turns.map(t => `${t[0]!.p > 0.002 ? at(t[0]!.p - 0.001, rest) : ''}${t.map(f => at(f.p, f.body)).join('')}${t.at(-1)!.p < 99.998 ? at(t.at(-1)!.p + 0.001, rest) : ''}`).join('')
      extra.push(`@keyframes ${id}{${at(0, rest)}${body}${at(100, rest)}}`)
      return `${id} ${L.toFixed(2)}s 0s ${timing} infinite`
    })
  const out = spelled.replace(/([\w-]+) ([\d.]+)s (-?[\d.]+)s ([a-z-]+(?:\([^)]*\))?) both/g, (all, name: string, dur: string, delay: string, timing: string) => {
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

/** The first real fight, among many drawn at random, that shows what is wanted. */
function first(kind: 'foe', tool: string, biome: string, want: (ev: any) => boolean): any {
  for (let nonce = 1; nonce < 20_000; nonce++) {
    const q = base({ biome: track(biome), nonce })
    const ev = buildEvent(q, kind, tool, tool, T - 60, 1)
    if (want(ev)) return { ...q, phase: 'event', ev }
  }
  throw new Error(`no fight found for ${tool}`)
}

function write(name: string, lang: 'fr' | 'en', svg: string, L: number | null): void {
  const file = path.join(DOCS, lang === 'fr' ? `${name}.svg` : `${name}-en.svg`)
  writeFileSync(file, L === null ? svg : loopify(svg, L))
  console.log(path.relative(process.cwd(), file))
}

for (const lang of ['fr', 'en'] as const) {
  setLang(lang)

  // Moonfall, one of the shouted spells, on a swarm in the plains
  const qs = first('foe', 'Bash', 'default', ev => ev.foe === 'slime' && ev.killed && ev.foes.length > 2 && ev.casts.length === 1 && ev.casts[0].spell === 'async')
  write('sort', lang, sceneSvg(qs), eventSeconds(qs.ev) + 0.8)

  // the Glitch, in the Code Flux, met with ordinary spells
  const qc = first('foe', 'Edit', 'code', ev => ev.foe === 'glitch' && ev.killed && ev.hurt > 0 && ev.casts.length === 2 && ev.casts.every((c: any) => !SPELLS.find(s => s.id === c.spell)?.cry))
  const ev = qc.ev
  write('combat', lang, sceneSvg(qc), eventSeconds(ev) + 0.8)

  // the duel with the End-Turn Wyrm at the castle: the hero's spell hits it
  const qb = base({ phase: 'boss', biome: track('castle') })
  const boss = summonBoss(qb, T - 9000)
  qb.boss = { ...boss, hp: Math.round(boss.max * 0.7), casts: 3, dealt: 640, move: 'hero', at: T - 60 }
  write('dragon', lang, sceneSvg(qb), 2.4)

  // the road through the jungle, two familiars beside the mage (its animations already loop)
  const mates = [0, 1].map(slot => ({ id: `m${slot}`, from: 'agent', slot, at: T - 60_000, acts: 4, light: 2, coins: 1 }))
  write('marche', lang, sceneSvg(base({ biome: track('jungle'), mates })), null)

  // the victory screen at the end of a prompt
  const ql = base({ phase: 'boss', biome: track('castle') })
  ql.boss = { ...summonBoss(ql, T - 9000), casts: 6, dealt: 980, at: T - 60 }
  const done = finalize(ql, true, T - 60)
  // as in the game (register.tsx, 'end'): the loot counts the final blow, then the fall is shown
  ql.boss = finishBoss(ql.boss, ql)
  write('butin', lang, sceneSvg({ ...ql, phase: 'loot', loot: done.loot, prog: done.prog, at: T - 60 }), 6.5)

  // Claude asks something: the hero waits in town
  const town = { road: true, why: ['ask'], kind: 'question', since: T - 60, rested: 0 } as any
  write('ville', lang, townSvg(base(), town), 6)
}
