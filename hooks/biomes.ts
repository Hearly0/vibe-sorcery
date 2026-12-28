import type { BiomeFoe, BiomeId, BiomeTrack, Foe, SkyForm } from '../types'
import { L } from './i18n'

// ── Biomes that follow what Claude does (v1.6 "Le monde bouge") ──────────────
//
// The road changes with Claude's work: the Code Flux while it edits files, the
// Jungle while it searches or reads the web, the Castle while it lays out a plan
// and for the duel with the End-Turn Wyrm. Everything else keeps the default
// scenery (the plains, forest, desert and tundra that turn every three prompts).
//
// Pure functions only: no `$`, no clock read here. register.tsx steps the track
// when it shows an event; scene.ts draws it; game.ts asks it for a monster.

/** The themed biomes, in the order the encyclopedia lists them. */
export const THEMED: readonly Exclude<BiomeId, 'default'>[] = ['code', 'jungle', 'castle']

/** A biome holds at least this many votes and this long before it gives way. */
export const MIN_STEPS = 3
export const MIN_MS = 6000
/** Leaving a themed biome for the default one takes this many other votes in a row… */
export const LEAVE_AFTER = 3
/** …or this long without a vote of its own. */
export const IDLE_MS = 30_000
/** The crossfade between two biomes, in seconds. */
export const FADE_S = 1.2

/** Where a new game (or a state from before 1.6) stands: the default scenery, settled. */
export const START: BiomeTrack = { id: 'default', from: 'default', at: 0, n: 0, quiet: 0, lastAt: 0 }

/** The track as stored, or the start for a state from before the biomes. */
export function trackOf(t: BiomeTrack | undefined | null): BiomeTrack {
  if (!t || typeof t !== 'object') return START
  const ok = (v: unknown): v is BiomeId => v === 'default' || v === 'code' || v === 'jungle' || v === 'castle'
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
  return { id: ok(t.id) ? t.id : 'default', from: ok(t.from) ? t.from : 'default', at: num(t.at), n: num(t.n), quiet: num(t.quiet), lastAt: num(t.lastAt) }
}

/** Is a plan tool laying out a new plan (no step done yet), rather than moving one along? */
function newPlan(input: unknown): boolean {
  const o = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>
  const items = Array.isArray(o.items) ? o.items : Array.isArray(o.todos) ? o.todos : undefined
  if (!items || items.length === 0) return false
  return items.every(it => typeof it !== 'object' || it === null || (it as Record<string, unknown>).status !== 'completed')
}

/**
 * The biome a tool call votes for, or null when it does not vote.
 * - Code Flux: file edits (Edit, Write, MultiEdit, NotebookEdit, apply_patch…)
 * - Jungle: the web (WebSearch, WebFetch, a browser, web search tools such as firecrawl)
 * - Castle: plan mode (EnterPlanMode, ExitPlanMode), or a plan laid out anew (update_plan, TodoWrite
 *   with no step done yet). Moving a plan along does not vote: the app does it at nearly every step.
 * - Default: everything else (Bash, Read, Grep, Glob…). A weak vote: see stepBiome.
 * Thinking (no tool) and wrap_up (the dragon) do not vote.
 */
export function biomeVote(tool: string, input?: unknown): BiomeId | null {
  if (!tool || /wrap_up/.test(tool)) return null
  if (/PlanMode/.test(tool)) return 'castle'
  if (/update_plan|TodoWrite/.test(tool)) return newPlan(input) ? 'castle' : null
  if (/^(Edit|Write|MultiEdit|NotebookEdit)$|apply_patch|write_file|edit_file|str_replace/i.test(tool)) return 'code'
  if (/^Web(Search|Fetch)$|firecrawl|Browser|navigate|chrome|web_?search|web_?fetch|fetch_url|scrape/i.test(tool)) return 'jungle'
  return 'default'
}

/**
 * A biome entered now: the one it leaves is kept for the crossfade. `fade` false cuts
 * straight to it (the camp: nothing redraws the scene there, the old biome would stay drawn under it).
 */
export function enterBiome(t: BiomeTrack | undefined, id: BiomeId, now: number, fade = true): BiomeTrack {
  const cur = trackOf(t)
  if (cur.id === id) return cur
  return { id, from: fade ? cur.id : id, at: now, n: 0, quiet: 0, lastAt: now }
}

/**
 * One vote, when an event is shown. From the default scenery, a themed vote moves there at
 * once. A themed biome holds MIN_STEPS votes and MIN_MS at least; then another themed vote
 * moves there at once, while the default one takes LEAVE_AFTER votes in a row (or IDLE_MS
 * without a vote of the biome's own): an Edit, Bash, Edit loop stays in the Code Flux.
 */
export function stepBiome(t: BiomeTrack | undefined, vote: BiomeId | null | undefined, now: number): BiomeTrack {
  const cur = trackOf(t)
  if (!vote) return cur
  if (vote === cur.id) return { ...cur, n: cur.n + 1, quiet: 0, lastAt: now }
  // the default scenery never holds the road back: the first edit of a prompt brings the Code Flux
  const settled = cur.id === 'default' || (cur.n >= MIN_STEPS && now - cur.at >= MIN_MS)
  const quiet = cur.quiet + 1
  if (settled && vote !== 'default') return { ...enterBiome(cur, vote, now), n: 1 }
  if (settled && vote === 'default' && (quiet >= LEAVE_AFTER || now - cur.lastAt >= IDLE_MS)) return { ...enterBiome(cur, 'default', now), n: 1 }
  return { ...cur, n: cur.n + 1, quiet }
}

/** The biome to draw, and the one fading out under it (null once the crossfade is over). */
export function biomeView(t: BiomeTrack | undefined, nowMs: number, boss: boolean): { id: BiomeId; from: BiomeId | null; el: number } {
  const cur = trackOf(t)
  // the duel is always fought in the castle, whatever the track says (it cuts in, as the lair always did);
  // the track keeps the road's biome, so a dragon sent back leaves the hero where he was
  const id = boss ? 'castle' : cur.id
  const el = Math.max(0, (nowMs - cur.at) / 1000)
  const from = !boss && cur.from !== id && cur.at > 0 && el < FADE_S ? cur.from : null
  return { id, from, el }
}

// ── The biomes' own monsters ─────────────────────────────────────────────────

/** The new monsters, by biome; the first ones come out most often. */
export const BIOME_FOES: Record<Exclude<BiomeId, 'default'>, readonly BiomeFoe[]> = {
  code: ['conflict', 'glitch', 'infloop'],
  jungle: ['popup', 'vine', 'crawler'],
  castle: ['gargoyle', 'knight'],
}
export const ALL_BIOME_FOES: readonly BiomeFoe[] = [...BIOME_FOES.code, ...BIOME_FOES.jungle, ...BIOME_FOES.castle]

/** Their stats, in the range of the five classic monsters (each sits near the one it stands in for). */
export const BIOME_FOE_STATS: Record<BiomeFoe, { hp: number; atk: number; gold: number }> = {
  glitch: { hp: 26, atk: 5, gold: 3 },
  conflict: { hp: 15, atk: 3, gold: 1 },
  infloop: { hp: 40, atk: 7, gold: 5 },
  popup: { hp: 14, atk: 3, gold: 1 },
  vine: { hp: 22, atk: 4, gold: 2 },
  crawler: { hp: 32, atk: 6, gold: 4 },
  gargoyle: { hp: 30, atk: 6, gold: 4 },
  knight: { hp: 46, atk: 8, gold: 6 },
}

export const BIOME_SWARM: Record<BiomeFoe, [number, number]> = {
  glitch: [1, 1],
  // each is already two goblins
  conflict: [1, 2],
  infloop: [1, 2],
  popup: [3, 5],
  vine: [2, 4],
  crawler: [1, 3],
  gargoyle: [1, 3],
  knight: [1, 2],
}

/** Each monster's name, one and many, in English then in French. */
export const BIOME_FOE_NAMES: Record<BiomeFoe, [string, string, string, string]> = {
  glitch: ['Glitch', 'Glitches', 'Glitch', 'Glitchs'],
  conflict: ['Merge Conflict', 'Merge Conflicts', 'Conflit de fusion', 'Conflits de fusion'],
  infloop: ['Infinite Loop', 'Infinite Loops', 'Boucle infinie', 'Boucles infinies'],
  popup: ['Pop-up', 'Pop-ups', 'Pop-up', 'Pop-ups'],
  vine: ['404 Vine', '404 Vines', 'Liane 404', 'Lianes 404'],
  crawler: ['Web Crawler', 'Web Crawlers', 'Araignée d’indexation', 'Araignées d’indexation'],
  gargoyle: ['Gargoyle', 'Gargoyles', 'Gargouille', 'Gargouilles'],
  knight: ['Deprecated Knight', 'Deprecated Knights', 'Chevalier obsolète', 'Chevaliers obsolètes'],
}

/** Share of the swarms a themed biome draws from its own monsters (the rest: the classic one for the tool). */
export const BIOME_SHARE = 2 / 3
/** How often each of a biome's monsters comes out, first to last. */
const PICK = [0.5, 0.33, 0.17]

/**
 * The biome's monster for a swarm, or undefined for the classic one (the default
 * biome, or one swarm in three elsewhere). `r1`, `r2` are two rolls in [0, 1).
 */
export function biomeFoe(t: BiomeTrack | undefined, r1: number, r2: number): Foe | undefined {
  const id = trackOf(t).id
  if (id === 'default' || r1 >= BIOME_SHARE) return undefined
  const list = BIOME_FOES[id]
  const w = PICK.slice(0, list.length)
  let pick = r2 * w.reduce((a, b) => a + b, 0)
  for (let i = 0; i < list.length; i++) {
    pick -= w[i] ?? 0
    if (pick < 0) return list[i]
  }
  return list[list.length - 1]
}

/** The biome a monster lives in. */
export function homeOf(foe: Foe): Exclude<BiomeId, 'default'> | undefined {
  return THEMED.find(b => (BIOME_FOES[b] as readonly string[]).includes(foe))
}

// ── Names ────────────────────────────────────────────────────────────────────

/** The biome's name, or undefined for the default scenery (scene.ts names that one). */
export function themedName(id: BiomeId): string | undefined {
  switch (id) {
    case 'code':
      return L('Code Flux', 'Flux de code')
    case 'jungle':
      return L('Jungle', 'Jungle')
    case 'castle':
      return L('Castle', 'Château')
    default:
      return undefined
  }
}

/** " in the jungle", " dans la jungle": what the scene's description adds when the hero walks there. */
export function biomeWhere(id: BiomeId): string {
  switch (id) {
    case 'code':
      return L(' through the Code Flux', ' dans le Flux de code')
    case 'jungle':
      return L(' through the jungle', ' dans la jungle')
    case 'castle':
      return L(' through the castle', ' dans le château')
    default:
      return ''
  }
}

/** What brings a biome up, for the encyclopedia. */
export function biomeCause(id: Exclude<BiomeId, 'default'>): string {
  switch (id) {
    case 'code':
      return L('while Claude edits files', 'quand Claude modifie des fichiers')
    case 'jungle':
      return L('while Claude searches or reads the web', 'quand Claude cherche ou lit sur le web')
    case 'castle':
      return L('while Claude lays out a plan, and for the duel', 'quand Claude établit un plan, et pour le duel')
  }
}

/** Where a biome monster comes from, worded to follow "Come from" / "Viennent de" in the encyclopedia. */
export function biomeFoeFrom(foe: BiomeFoe): string {
  const home = homeOf(foe) ?? 'code'
  const where = { code: L('the Code Flux', 'du Flux de code'), jungle: L('the jungle', 'de la jungle'), castle: L('the castle', 'du château') }[home]
  // "Viennent de" + "tous les outils, au cœur du…": the French reads on from the shared opening
  return L(`any tool in ${where} (${biomeCause(home)}), 2 swarms out of 3 there`, `tous les outils, au cœur ${where} (${biomeCause(home)}), 2 hordes sur 3 là-bas`)
}

/** Where each biome monster comes from, for the encyclopedia's list. */
export function biomeFoeSources(): Record<BiomeFoe, string> {
  return Object.fromEntries(ALL_BIOME_FOES.map(f => [f, biomeFoeFrom(f)])) as Record<BiomeFoe, string>
}

/** What shines in each region's sky; neither in the code stream, nor in the wyrm's lair. */
export const SKY_LIGHT: Record<BiomeId, SkyForm | null> = { default: 'moon', jungle: 'moon', castle: 'moon', code: null }
