// Starting over, and the logbook of the game: pure functions, no `$` (register.tsx holds the store).
//
// `/sorcery reset` starts the game over, once confirmed; the game it replaces is kept aside
// and `/sorcery restore` brings it back. No command gives anything: levels, gold and
// monsters are only met by playing.

import { heroMax, NEW_SAVE } from './game'
import type { Loot, Progress } from '../types'

export type Order = { kind: 'reset'; sure: boolean } | { kind: 'restore' }

/** What `/sorcery <args>` asks of the save; undefined when it is about something else. */
export function readOrder(args: string): Order | undefined {
  const [head = '', what = ''] = args.toLowerCase().trim().split(/\s+/)
  if (head === 'reset') return { kind: 'reset', sure: /^(oui|yes)$/.test(what) }
  if (/^(restore|restaurer)$/.test(head)) return { kind: 'restore' }
  return undefined
}

/** A game started over: a new hero of the same look. `era` tells it from the one it replaces. */
export function startOver(p: Progress, now: number): Progress {
  return { ...NEW_SAVE, hero: p.hero, hp: heroMax(NEW_SAVE), era: now }
}

// ── The logbook: one short line per prompt played, on this computer only ─────

/** The last prompts kept. */
export const LOGBOOK_MAX = 400

export type LogbookLine = {
  at: number
  era: number
  prompt: number
  level: number
  mult: number
  /** Input tokens measured as the prompt started (what weighs on the difficulty); absent when not measured. */
  tokens?: number
  /** Claude's actions during the prompt. */
  actions: number
  win: boolean
  ko: number
  kills: number
  gold: number
  xp: number
  purse: number
  hp: number
  max: number
  potions: number
  bought: number
  found: number
  spent: number
  gear: string
}

export function logbookLine(p: Progress, loot: Loot, heroHp: number, actions: number): LogbookLine {
  const gear = Object.values(p.worn).flatMap(uid => p.bag.filter(x => x.uid === uid)).map(x => `${x.rarity}${x.plus ? `+${x.plus}` : ''}`)
  return { at: loot.at, era: p.era ?? 0, prompt: p.prompts, level: p.level, mult: loot.diff.mult, ...(loot.diff.tokens === undefined ? {} : { tokens: loot.diff.tokens }), actions, win: loot.win, ko: loot.ko, kills: loot.kills, gold: loot.gold, xp: loot.xp, purse: p.gold, hp: heroHp, max: heroMax(p), potions: p.potions, bought: p.count.potBought, found: p.count.potFound, spent: p.count.spent, gear: gear.join(' ') }
}

/** The stored logbook with one more line; whatever was stored that is not a list is dropped. */
export function addLine(stored: unknown, line: LogbookLine): unknown[] {
  return [...(Array.isArray(stored) ? stored : []), line].slice(-LOGBOOK_MAX)
}
