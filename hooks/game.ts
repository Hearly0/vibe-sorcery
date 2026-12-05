import type { Cast, Difficulty, EventKind, Foe, Fx, Loot, MapEvent, Progress, Quest, Run } from '../types'

// ── Random numbers: seeded, so a redraw never re-rolls ───────────────────────

export function rnd(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280
  return x - Math.floor(x)
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

// ── Gear and spells ──────────────────────────────────────────────────────────

export type GearItem = { id: string; name: string; icon: string; spell: string }
export type Spell = { id: string; name: string; code: string; fx: Fx; weight: number; power: number; gear: string | null }

/** Gear drops in this order; each piece unlocks one spell. */
export const GEAR: GearItem[] = [
  { id: 'baton', name: 'Bâton à accolades', icon: '{}', spell: 'boucle' },
  { id: 'chapeau', name: 'Chapeau étoilé', icon: '★', spell: 'condition' },
  { id: 'cape', name: 'Cape du compilateur', icon: '◣', spell: 'liste' },
  { id: 'grimoire', name: 'Grimoire lambda', icon: 'λ', spell: 'reduce' },
  { id: 'amulette', name: 'Amulette async', icon: '◎', spell: 'async' },
  { id: 'couronne', name: 'Couronne du filtrage', icon: '♛', spell: 'match' },
  { id: 'orbe', name: 'Orbe du point fixe', icon: '✦', spell: 'ycomb' },
]

/** weight = how often it comes out of the draw; power = damage multiplier. */
export const SPELLS: Spell[] = [
  { id: 'etincelle', name: 'Étincelle', code: 'hp -= 1', fx: 'orb', weight: 50, power: 1, gear: null },
  { id: 'pew', name: 'Print magique', code: 'print("pew")', fx: 'orb', weight: 30, power: 0.8, gear: null },
  { id: 'boucle', name: 'Boucle ardente', code: 'for m in mobs: m.hp -= 3', fx: 'fire', weight: 28, power: 1.5, gear: 'baton' },
  { id: 'condition', name: 'Foudre conditionnelle', code: 'if foe.hp > 0: foe.hp = 0', fx: 'bolt', weight: 24, power: 1.9, gear: 'chapeau' },
  { id: 'liste', name: 'Liste glaciale', code: '[m.freeze() for m in mobs if m.hot]', fx: 'ice', weight: 20, power: 2.2, gear: 'cape' },
  { id: 'reduce', name: 'Rayon réducteur', code: 'reduce(lambda a, b: a | b, runes)', fx: 'beam', weight: 15, power: 2.7, gear: 'grimoire' },
  { id: 'async', name: 'Pluie asynchrone', code: 'await gather(*map(meteor, mobs))', fx: 'meteor', weight: 11, power: 3.2, gear: 'amulette' },
  { id: 'match', name: 'Filtrage fatal', code: 'match foe: case Bug(hp=h) if h > 0: smite(h)', fx: 'void', weight: 8, power: 3.8, gear: 'couronne' },
  { id: 'ycomb', name: 'Point fixe', code: 'Y(λf.λn. n<2 ? n : f(n-1)+f(n-2))', fx: 'void', weight: 5, power: 5, gear: 'orbe' },
]

export function spellById(id: string): Spell {
  return SPELLS.find(s => s.id === id) ?? (SPELLS[0] as Spell)
}
export function gearById(id: string): GearItem | undefined {
  return GEAR.find(g => g.id === id)
}

/** The spells the hero owns with this gear (resting ones included). */
export function ownedSpells(gear: readonly string[]): Spell[] {
  return SPELLS.filter(s => s.gear === null || gear.includes(s.gear))
}

/** The spells in the draw, each with its % chance; resting spells are left out (at least one stays). */
export function spellPool(gear: readonly string[], off: readonly string[] = []): { spell: Spell; chance: number }[] {
  const owned = ownedSpells(gear)
  const awake = owned.filter(s => !off.includes(s.id))
  const pool = awake.length > 0 ? awake : owned
  const total = pool.reduce((n, s) => n + s.weight, 0)
  return pool.map(spell => ({ spell, chance: Math.round((spell.weight / total) * 100) }))
}

/** Weighted draw: r in [0, 1). */
export function drawSpell(gear: readonly string[], r: number, off: readonly string[] = []): { spell: Spell; chance: number } {
  const pool = spellPool(gear, off)
  const total = pool.reduce((n, p) => n + p.spell.weight, 0)
  let pick = r * total
  for (const p of pool) {
    pick -= p.spell.weight
    if (pick < 0) return p
  }
  return pool[pool.length - 1] ?? { spell: SPELLS[0] as Spell, chance: 100 }
}

export function heroPower(level: number): number {
  return 8 + level * 2
}
export function heroMax(level: number): number {
  return 50 + level * 10
}
export function xpNeeded(level: number): number {
  return 40 * level
}

// ── Difficulty ───────────────────────────────────────────────────────────────

export const NEUTRAL: Difficulty = { mult: 1, week: 0, context: 0, input: 0, light: false, main: 'pas encore mesurée' }

/**
 * Difficulté = 0,8 + 0,8 × semaine + 0,6 × contexte + 0,4 × entrée − 0,1 si contexte léger
 *   semaine  : part de la limite hebdomadaire consommée (0 à 1)
 *   contexte : remplissage de la fenêtre de contexte (0 à 1)
 *   entrée   : tokens envoyés à chaque requête, rapportés à 200 000 (0 à 1)
 *   contexte léger : moins de 25 % de la fenêtre utilisée
 * Bornée entre ×0,6 et ×2,5. Exemples : session fraîche ≈ ×0,7 ; semaine 40 %, contexte 62 % ≈ ×1,7.
 */
export function difficulty(u: { week?: number; context?: number; tokens?: number }): Difficulty {
  const week = clamp((u.week ?? 0) / 100, 0, 1)
  const context = clamp((u.context ?? 0) / 100, 0, 1)
  const input = clamp((u.tokens ?? 0) / 200_000, 0, 1)
  const light = u.context !== undefined && u.context < 25
  const mult = Math.round(clamp(0.8 + 0.8 * week + 0.6 * context + 0.4 * input - (light ? 0.1 : 0), 0.6, 2.5) * 100) / 100
  const terms: [number, string][] = [
    [0.8 * week, `semaine ${Math.round(week * 100)} %`],
    [0.6 * context, `contexte ${Math.round(context * 100)} %`],
    [0.4 * input, `entrée ${Math.round((u.tokens ?? 0) / 1000)}k`],
  ]
  terms.sort((a, b) => b[0] - a[0])
  const top = terms[0]
  let main = top && top[0] >= 0.05 ? top[1] : 'contexte léger'
  if (u.week === undefined && u.context === undefined && u.tokens === undefined) main = 'pas de mesure'
  else if (light && mult < 1) main = `contexte léger ${Math.round(context * 100)} %`
  return { mult, week, context, input, light, main }
}

export function fr(n: number, digits = 1): string {
  return n.toFixed(digits).replace('.', ',')
}

// ── Map events ───────────────────────────────────────────────────────────────

const FOE_STATS: Record<Foe, { hp: number; atk: number; gold: number }> = {
  slime: { hp: 18, atk: 4, gold: 2 },
  bat: { hp: 14, atk: 3, gold: 1 },
  bug: { hp: 26, atk: 5, gold: 3 },
  ghost: { hp: 32, atk: 6, gold: 4 },
  golem: { hp: 46, atk: 8, gold: 6 },
}

export function foeFor(tool: string): Foe {
  if (tool === 'Bash' || /terminal/.test(tool)) return 'slime'
  if (/^(Grep|Glob|ToolSearch)$|search|find/i.test(tool)) return 'bat'
  if (/^(Edit|Write|NotebookEdit)$/.test(tool)) return 'bug'
  if (/Web|firecrawl|Browser|navigate|chrome/i.test(tool)) return 'ghost'
  return 'golem'
}

export function kindFor(tool: string): EventKind {
  if (/update_plan|TodoWrite/.test(tool)) return 'shrine'
  if (tool === 'Read' || /read_file|get_page_text|read_page/.test(tool)) return 'chest'
  return 'foe'
}

export function shortTool(tool: string): string {
  return tool.startsWith('mcp__') ? (tool.split('__').pop() ?? tool) : tool
}

/** Builds what happens when the hero meets something on the map. */
export function buildEvent(q: Quest, kind: EventKind, tool: string, label: string, at: number, speed: number): MapEvent {
  const seed = q.nonce * 7 + q.steps * 13
  const mult = q.diff.mult
  const level = q.prog.level
  const base: MapEvent = { kind, foe: 'slime', label, casts: [], foeHp: 0, killed: true, hurt: 0, gold: 0, xp: 0, potion: false, at, speed }
  if (kind === 'shrine') return { ...base, hurt: -15, xp: 4 }
  if (kind === 'thought') return { ...base, hurt: -6, xp: 2 }
  if (kind === 'chest') {
    const d = drawSpell(q.prog.gear, rnd(seed), q.prog.off)
    const cast: Cast = { spell: d.spell.id, chance: d.chance, damage: 0 }
    return { ...base, casts: [cast], gold: 4 + Math.floor(rnd(seed + 1) * 6), xp: 3, potion: rnd(seed + 2) < 0.35 / mult }
  }
  const foe = foeFor(tool)
  const st = FOE_STATS[foe]
  const foeHp = Math.round(st.hp * mult * (1 + 0.08 * (level - 1)))
  const casts: Cast[] = []
  let left = foeHp
  for (let i = 0; i < 3 && left > 0; i++) {
    const d = drawSpell(q.prog.gear, rnd(seed + 10 + i), q.prog.off)
    const damage = Math.max(1, Math.round(heroPower(level) * d.spell.power * (0.85 + 0.3 * rnd(seed + 20 + i))))
    casts.push({ spell: d.spell.id, chance: d.chance, damage })
    left -= damage
  }
  const killed = left <= 0
  const counters = killed ? casts.length - 1 : casts.length
  const hurt = Math.round(st.atk * mult * counters)
  return {
    ...base,
    foe,
    casts,
    foeHp,
    killed,
    hurt,
    gold: killed ? st.gold + Math.floor(rnd(seed + 3) * 3) : 0,
    xp: killed ? Math.round(st.hp / 3) : 1,
  }
}

/** Applies damage or healing to the hero; a knock-out drinks a potion or gets back up at 40 %. */
export function hurtHero(q: Quest, hurt: number): { heroHp: number; potions: number; ko: number } {
  const max = heroMax(q.prog.level)
  let heroHp = clamp(q.heroHp - hurt, 0, max)
  let potions = q.prog.potions
  let ko = 0
  if (heroHp <= 0) {
    ko = 1
    heroHp = Math.round(max * 0.4)
  }
  if (heroHp < max * 0.3 && potions > 0) {
    potions -= 1
    heroHp = Math.min(max, heroHp + Math.round(max * 0.5))
  }
  return { heroHp, potions, ko }
}

// ── End of a prompt: the loot ────────────────────────────────────────────────

export function freshRun(prompt: number): Run {
  return { prompt, gold: 0, xp: 0, kills: 0, chests: 0, shrines: 0, thoughts: 0, potions: 0, events: 0, ko: 0 }
}

export function finalize(q: Quest, win: boolean, at: number): { prog: Progress; loot: Loot } {
  const { run, diff } = q
  const mult = diff.mult
  let gold = run.gold + (win ? Math.round(15 * mult) : 0)
  let xp = run.xp + (win ? Math.round(25 * mult) : 0)
  if (run.ko > 0) gold = Math.round(gold * 0.6)
  if (!win) xp = Math.round(xp * 0.5)

  const owned = q.prog.gear
  const next = GEAR.find(g => !owned.includes(g.id))
  const chance = clamp((0.3 + 0.1 * run.chests + 0.1 * run.shrines) / mult, 0, 0.9)
  const drop = win && next !== undefined && (rnd(q.nonce * 31 + run.prompt) < chance || q.prog.pity >= 2)
  const items = drop && next ? [next.id] : []
  const spells = items.map(id => gearById(id)?.spell ?? '').filter(s => s !== '')

  let level = q.prog.level
  let pool = q.prog.xp + xp
  while (pool >= xpNeeded(level)) {
    pool -= xpNeeded(level)
    level += 1
  }
  const prog: Progress = {
    ...q.prog,
    level,
    xp: pool,
    gold: q.prog.gold + gold,
    gear: [...owned, ...items],
    prompts: Math.max(q.prog.prompts, run.prompt),
    kills: q.prog.kills + run.kills,
    bosses: q.prog.bosses + (win ? 1 : 0),
    pity: drop ? 0 : q.prog.pity + 1,
  }
  const loot: Loot = {
    prompt: run.prompt,
    win,
    gold,
    xp,
    potions: run.potions,
    items,
    spells,
    levelUp: level > q.prog.level,
    level,
    ko: run.ko,
    kills: run.kills,
    diff,
    at,
  }
  return { prog, loot }
}

// ── The save ($.store) ───────────────────────────────────────────────────────

export const NEW_SAVE: Progress = { level: 1, xp: 0, gold: 0, potions: 1, gear: [], prompts: 0, kills: 0, bosses: 0, pity: 0, off: [] }

/** $.store hands back unknown JSON: keep only fields of the right type. */
export function readSave(v: unknown): Progress | undefined {
  if (typeof v !== 'object' || v === null) return undefined
  const o = v as Record<string, unknown>
  const num = (k: keyof Progress, d: number) => {
    const x = o[k]
    return typeof x === 'number' && Number.isFinite(x) ? x : d
  }
  const gear = Array.isArray(o.gear) ? o.gear.filter((g): g is string => typeof g === 'string' && gearById(g) !== undefined) : []
  return {
    level: Math.max(1, num('level', 1)),
    xp: num('xp', 0),
    gold: num('gold', 0),
    potions: num('potions', 1),
    gear,
    prompts: num('prompts', 0),
    kills: num('kills', 0),
    bosses: num('bosses', 0),
    pity: num('pity', 0),
    off: Array.isArray(o.off) ? o.off.filter((x): x is string => typeof x === 'string' && SPELLS.some(sp => sp.id === x)) : [],
  }
}

// ── The journal on the bottom screen ─────────────────────────────────────────

const FOE_NAMES: Record<Foe, string> = { slime: 'Slime', bat: 'Chauve-souris', bug: 'Bug', ghost: 'Fantôme', golem: 'Golem' }

export function foeName(foe: Foe): string {
  return FOE_NAMES[foe]
}

/** One line of the journal for a map event. */
export function logLine(ev: MapEvent): string {
  const tool = shortTool(ev.label)
  if (ev.kind === 'shrine') return `⛩ Sanctuaire · ${ev.label} · +15 PV`
  if (ev.kind === 'thought') return '💭 Cristal de pensée · +6 PV, +2 XP'
  if (ev.kind === 'chest') return `🎁 Coffre (${tool}) · +${ev.gold} or${ev.potion ? ', +1 potion' : ''}`
  const spells = ev.casts.map(c => spellById(c.spell).name).join(', ')
  const end = ev.killed ? `vaincu, +${ev.gold} or` : "s'enfuit"
  return `⚔ ${foeName(ev.foe)} (${tool}) · ${spells} · ${end}${ev.hurt > 0 ? ` · −${ev.hurt} PV` : ''}`
}

export function pushLog(log: readonly string[], line: string): string[] {
  return [...log, line].slice(-8)
}
