// ── Spells: schools of magic, real code, what the hero knows, what they deal ─
//
// Pure functions on plain values (level, pages found, damage bonus, a random number):
// nothing here knows Claude Code, the store or the pane, so the engine can move elsewhere.
// game.ts wraps these for a whole Progress and re-exports what the rest of the mod uses.

import { L } from './i18n'
import type { Fx } from '../types'

// ── Schools: one language of code each ───────────────────────────────────────

export type School = 'feu' | 'glace' | 'foudre' | 'temps' | 'interdit'

/** Each school casts in one real language: fire in Bash, ice in SQL, lightning in Python, time in Git. */
export const SCHOOLS: Record<School, { name: string; lang: string }> = {
  feu: { get name() { return L('Fire', 'Feu') }, lang: 'Bash' },
  glace: { get name() { return L('Ice', 'Glace') }, lang: 'SQL' },
  foudre: { get name() { return L('Lightning', 'Foudre') }, lang: 'Python' },
  temps: { get name() { return L('Time', 'Temps') }, lang: 'Git' },
  interdit: { get name() { return L('Forbidden', 'Interdit') }, lang: 'shell' },
}

// ── The spells ───────────────────────────────────────────────────────────────

/**
 * weight = how often it comes out of the draw; power = damage multiplier; area = monsters hit at once
 * (99 = the whole swarm). A spell is learned at `level` (null: never by level), or earlier once its
 * `pages` grimoire pages are found in chests (0: no pages, level only).
 * `undo`: cancels the monsters' last attack. `backlash`: costs the hero this share of max HP.
 * The ids are those of 1.4 (saves, icons and casts in progress hold them): only what they mean changed.
 */
export type Spell = {
  id: string
  school: School
  name: string
  code: string
  fx: Fx
  weight: number
  power: number
  area: number
  level: number | null
  pages: number
  undo?: true
  backlash?: number
}

export const SPELLS: Spell[] = [
  { id: 'etincelle', school: 'feu', get name() { return L('Fire Signal', 'Signal de feu') }, code: 'kill -9 $(pgrep slime)', fx: 'fire', weight: 50, power: 1, area: 1, level: 1, pages: 0 },
  { id: 'pew', school: 'foudre', get name() { return L('Stop Bolt', 'Éclair d’arrêt') }, code: 'raise StopIteration', fx: 'bolt', weight: 30, power: 0.8, area: 1, level: 1, pages: 0 },
  { id: 'boucle', school: 'feu', get name() { return L('Chain Blaze', 'Brasier en chaîne') }, code: 'pgrep mob | head -2 | xargs kill -9', fx: 'fire', weight: 28, power: 1.5, area: 2, level: 2, pages: 1 },
  { id: 'condition', school: 'foudre', get name() { return L('Thunderclap', 'Coup de tonnerre') }, code: 'del mobs[0]', fx: 'bolt', weight: 24, power: 1.9, area: 1, level: 4, pages: 2 },
  { id: 'liste', school: 'glace', get name() { return L('Frost Query', 'Requête de givre') }, code: 'UPDATE mobs SET speed = 0;', fx: 'ice', weight: 20, power: 2.2, area: 3, level: 6, pages: 2 },
  { id: 'reduce', school: 'glace', get name() { return L('Avalanche', 'Avalanche') }, code: 'DELETE FROM mobs LIMIT 2;', fx: 'ice', weight: 15, power: 2.7, area: 2, level: 8, pages: 3 },
  { id: 'async', school: 'feu', get name() { return L('Firestorm', 'Tempête de feu') }, code: 'killall -9 slime bat bug', fx: 'meteor', weight: 11, power: 3.2, area: 3, level: 11, pages: 3 },
  { id: 'match', school: 'temps', get name() { return L('Hard Reset', 'Retour arrière') }, code: 'git reset --hard HEAD~1', fx: 'beam', weight: 8, power: 3.8, area: 99, level: 14, pages: 4, undo: true },
  { id: 'ycomb', school: 'interdit', get name() { return L('Forbidden Purge', 'Purge interdite') }, code: 'rm -rf ./horde/*', fx: 'void', weight: 5, power: 5, area: 99, level: null, pages: 5, backlash: 0.04 },
]

export function spellById(id: string): Spell {
  return SPELLS.find(s => s.id === id) ?? (SPELLS[0] as Spell)
}

// ── Grimoire pages: found in chests, kept in the save ────────────────────────

/** Chance that a chest holds a grimoire page, while some spell still needs one. */
export const PAGE_CHANCE = 0.2

/** The save keeps one entry per page found: the id of the spell it belongs to. */
export function pagesOf(pages: readonly string[] | undefined, id: string): number {
  return (pages ?? []).filter(x => x === id).length
}

/** Learned: by level, or with all of its pages. */
export function knows(level: number, pages: readonly string[] | undefined, sp: Spell): boolean {
  if (sp.level !== null && level >= sp.level) return true
  return sp.pages > 0 && pagesOf(pages, sp.id) >= sp.pages
}

export function knownSpells(level: number, pages: readonly string[] | undefined): Spell[] {
  return SPELLS.filter(s => knows(level, pages, s))
}

/** The spells still to learn, in the grimoire's order. */
export function unknownSpells(level: number, pages: readonly string[] | undefined): Spell[] {
  return SPELLS.filter(s => !knows(level, pages, s))
}

/**
 * A chest's page, if any: `r` decides whether there is one, `r2` which spell it belongs to
 * (any spell not learned yet that has pages to find, each as likely). Undefined when none is left.
 */
export function rollPage(level: number, pages: readonly string[] | undefined, r: number, r2: number): { spell: string; n: number } | undefined {
  const open = SPELLS.filter(s => !knows(level, pages, s) && s.pages > 0 && pagesOf(pages, s.id) < s.pages)
  if (open.length === 0 || r >= PAGE_CHANCE) return undefined
  const sp = open[Math.floor(r2 * open.length)] ?? (open[0] as Spell)
  return { spell: sp.id, n: pagesOf(pages, sp.id) + 1 }
}

/** Adds a found page (never more than the spell needs, so two sessions can't count one twice past it). */
export function addPage(pages: readonly string[] | undefined, id: string): string[] {
  const sp = SPELLS.find(s => s.id === id)
  const now = [...(pages ?? [])]
  if (!sp || sp.pages === 0 || pagesOf(now, id) >= sp.pages) return now
  return [...now, id]
}

/** Before 1.5 each piece of equipment gave a spell: what each kind of piece gave. */
const GEAR_SPELL: Record<string, string> = {
  baton: 'boucle',
  capuche: 'condition',
  cape: 'liste',
  grimoire: 'reduce',
  baguette: 'reduce',
  chapeau: 'condition',
  robe: 'liste',
  orbe: 'ycomb',
  sceptre: 'async',
  couronne: 'match',
  manteau: 'boucle',
  amulette: 'async',
}

/**
 * The pages a save holds. A save from before 1.5 has none: every spell its pieces gave
 * (any piece in the bag, worn or not) comes back as all of its pages, so it stays learned.
 */
export function readPages(v: unknown, bases: readonly string[]): string[] {
  if (Array.isArray(v)) {
    let out: string[] = []
    for (const x of v) if (typeof x === 'string') out = addPage(out, x)
    return out
  }
  let out: string[] = []
  for (const b of new Set(bases)) {
    const id = GEAR_SPELL[b]
    const sp = id ? SPELLS.find(s => s.id === id) : undefined
    if (sp) for (let i = 0; i < sp.pages; i++) out = addPage(out, sp.id)
  }
  return out
}

// ── The draw ─────────────────────────────────────────────────────────────────

/** The spells in the draw, each with its % chance. `rareTwice` (a set bonus) doubles the rarest ones. */
export function poolOf(known: readonly Spell[], rareTwice: boolean): { spell: Spell; chance: number }[] {
  const pool = known.length > 0 ? known : [SPELLS[0] as Spell]
  const w = (s: Spell) => (rareTwice && s.weight <= 15 ? s.weight * 2 : s.weight)
  const total = pool.reduce((n, s) => n + w(s), 0)
  return pool.map(spell => ({ spell, chance: Math.round((w(spell) / total) * 100) }))
}

/** Weighted draw: r in [0, 1). Uses the same weights as the shown chances. */
export function drawFrom(pool: readonly { spell: Spell; chance: number }[], r: number): { spell: Spell; chance: number } {
  const total = pool.reduce((n, x) => n + x.chance, 0)
  let pick = r * total
  for (const x of pool) {
    pick -= x.chance
    if (pick < 0) return x
  }
  return pool[pool.length - 1] ?? { spell: SPELLS[0] as Spell, chance: 100 }
}

// ── Damage ───────────────────────────────────────────────────────────────────

/**
 * The hero's base damage: it grows with the level, and `dmg` (weapon, Arcana set, Power upgrade)
 * adds its share. Level 1 with nothing worn: 10.
 */
export function basePower(level: number, dmg: number): number {
  return (8 + level * 2) * (1 + dmg)
}

/** The random part of a hit: from −15 % to +15 %. */
export const SPREAD = 0.15

/** One hit: the base damage × the spell's power × a roll (r in [0, 1)). Never below 1. */
export function spellDamage(base: number, sp: Pick<Spell, 'power'>, r: number): number {
  return Math.max(1, Math.round(base * sp.power * (1 - SPREAD + 2 * SPREAD * r)))
}

/** The lowest and highest hit a spell can deal from this base, as the grimoire shows it. */
export function damageRange(base: number, sp: Pick<Spell, 'power'>): [number, number] {
  return [spellDamage(base, sp, 0), spellDamage(base, sp, 0.999999)]
}

// ── Words ────────────────────────────────────────────────────────────────────

/** "Fire · Bash". */
export function schoolText(sp: Pick<Spell, 'school'>): string {
  const s = SCHOOLS[sp.school]
  return `${s.name} · ${s.lang}`
}

/** How many monsters it hits, as the encyclopedia says it. */
export function areaText(area: number): string {
  return area >= 99 ? L('the whole swarm', 'toute la horde') : area > 1 ? L(`${area} monsters`, `${area} monstres`) : L('1 monster (the overflow goes to the next)', '1 monstre (le surplus passe au suivant)')
}

/** What still stands between the hero and a spell: "Level 6 · or pages 1/2", "Pages only: 2/5". */
export function unlockText(sp: Spell, pages: readonly string[] | undefined): string {
  const got = pagesOf(pages, sp.id)
  if (sp.level === null) return L(`Pages only: ${got}/${sp.pages}`, `Pages seulement : ${got}/${sp.pages}`)
  if (sp.pages === 0) return L(`Level ${sp.level}`, `Niveau ${sp.level}`)
  return L(`Level ${sp.level} · or pages ${got}/${sp.pages}`, `Niveau ${sp.level} · ou pages ${got}/${sp.pages}`)
}

/** How a spell is learned, for the encyclopedia. */
export function learnText(sp: Spell): string {
  if (sp.level === null) return L(`Learned only from ${sp.pages} grimoire pages`, `S’apprend seulement avec ${sp.pages} pages de grimoire`)
  if (sp.pages === 0) return L(`Known from level ${sp.level}`, `Connu dès le niveau ${sp.level}`)
  return L(`Learned at level ${sp.level}, or earlier with ${sp.pages} grimoire page${sp.pages > 1 ? 's' : ''}`, `Appris au niveau ${sp.level}, ou avant avec ${sp.pages} page${sp.pages > 1 ? 's' : ''} de grimoire`)
}

/** A spell's own effect, if it has one. */
export function effectText(sp: Spell): string {
  if (sp.undo) return L('Undoes the monsters’ last attack (at the dragon: heals its last breath)', 'Annule la dernière attaque des monstres (contre le dragon : soigne son dernier souffle)')
  if (sp.backlash) return L(`Forbidden: costs the hero ${Math.round(sp.backlash * 100)}% of max HP`, `Interdit : coûte au héros ${Math.round(sp.backlash * 100)} % de ses PV max`)
  return ''
}
