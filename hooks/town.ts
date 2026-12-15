// ── The town (1.6): while Claude waits on the player, the hero stops in town ──
//
// Claude asks a question (AskUserQuestion, a plan to approve) or waits for a permission:
// the adventure holds still and the hero walks into town. There, and only there, the inn
// heals him (for gold, or slowly for free). The merchant and the armory (buying, selling,
// forging, changing gear) are shut while he is out on the road during a prompt, and open
// in town and between prompts. As soon as the player answers, the adventure goes on
// where it stopped.
//
// Pure functions only (no `$`): register.tsx holds the state in an atom and calls these.
// Nothing here is saved: the town lasts as long as Claude waits, the save never sees it.

import type { Progress } from '../types'
import { heroMax } from './game'
import { L, pc } from './i18n'

/**
 * What sent the hero to town, one per signal the engine gives (each leaves on its own):
 * `ask` a question tool underway, `permission` a permission dialog. `wait` is kept ready
 * for the engine's `session.state` (the session waiting on the person): the Claude Code
 * the tests run on (2.1.327) does not know that event yet, so nothing sends it today.
 */
export type TownWhy = 'ask' | 'permission' | 'wait'

/** What Claude waits for, as the scene and the panel tell it. */
export type TownKind = 'question' | 'permission'

export type Town = {
  /** A prompt is underway and the hero is out on the road (false between prompts, while paused, in the terminal). */
  road: boolean
  /** The signals keeping the hero in town; empty: he is not in town. */
  why: TownWhy[]
  /** What Claude waits for (the last signal wins). */
  kind: TownKind
  /** Clock time the hero came into town (0 when he is not there). */
  since: number
  /** HP the free rest has given during this stay. */
  rested: number
}

export const NO_TOWN: Town = { road: false, why: [], kind: 'question', since: 0, rested: 0 }

export function inTown(t: Pick<Town, 'why'>): boolean {
  return t.why.length > 0
}

/** The tools that wait on the player's answer: a question, a plan to approve. */
export function isQuestionTool(tool: string): boolean {
  return tool === 'AskUserQuestion' || tool === 'ExitPlanMode'
}

/** What a `session.state` wait is about: a permission (or sandbox) request, else a question. Ready for later (see TownWhy). */
export function kindOfWait(waitingFor: string | undefined): TownKind {
  return waitingFor === 'permission prompt' || waitingFor === 'sandbox request' ? 'permission' : 'question'
}

/** A prompt starts (the adventure is not paused): the hero sets out on the road, never from town. */
export function startRoad(): Town {
  return { ...NO_TOWN, road: true }
}

/** The prompt is over (or never was): no road, no town. */
export function endRoad(): Town {
  return NO_TOWN
}

/**
 * Claude waits on the player: the hero goes to town. Only from the road: between
 * prompts or while the adventure is paused, he stays where he is (the camp).
 */
export function enterTown(t: Town, why: TownWhy, kind: TownKind, now: number): Town {
  if (!t.road) return t
  if (t.why.includes(why)) return t.kind === kind ? t : { ...t, kind }
  const fresh = !inTown(t)
  return { ...t, why: [...t.why, why], kind, since: fresh ? now : t.since, rested: fresh ? 0 : t.rested }
}

/** One signal ends (all of them with no `why`): the hero leaves town when none is left. */
export function leaveTown(t: Town, ...why: TownWhy[]): Town {
  if (!inTown(t)) return t
  const left = why.length === 0 ? [] : t.why.filter(w => !why.includes(w))
  if (left.length === t.why.length) return t
  return left.length > 0 ? { ...t, why: left } : { ...t, why: [], since: 0, rested: 0 }
}

/**
 * Claude moves again (a tool runs, a new step streams, another tool is called): the
 * permission and the session's wait are over. A question tool still underway keeps the hero.
 */
export function claudeMoves(t: Town): Town {
  return leaveTown(t, 'permission', 'wait')
}

// ── Buying and changing gear: never on the road ─────────────────────────────

/**
 * Whether the shop and the armory are open between prompts too (at the camp, or while the
 * adventure is paused). True: they are shut only while the hero is on the road. Set it to
 * false to open them in town alone.
 */
export const TRADE_AT_CAMP = true

/** Why buying, selling, forging and changing gear are shut now (empty: they are open). Shown in the screen below. */
export function tradeLock(t: Town): string {
  if (inTown(t)) return ''
  if (!t.road && TRADE_AT_CAMP) return ''
  return t.road
    ? L(
        'On the road: no buying, selling or change of gear. The merchant and the armory open in town (when Claude waits for your answer) and between prompts.',
        'En route : ni achat, ni vente, ni changement d’équipement. Le marchand et l’armurerie ouvrent en ville (quand Claude attend ta réponse) et entre deux prompts.',
      )
    : L('The merchant and the armory are in town: they open when Claude waits for your answer.', 'Le marchand et l’armurerie sont en ville : ils ouvrent quand Claude attend ta réponse.')
}

// ── The inn: healing in town ─────────────────────────────────────────────────

/** The inn's bed: a full heal costs `full` gold from 0 HP, less when fewer HP are missing, never under `min`. */
export const INN = { full: 40, min: 5 }
/** The free rest: +`step` of max HP every `everyMs` spent in town, at most `cap` of max HP per stay. */
export const TOWN_REST = { step: 0.05, everyMs: 15_000, cap: 0.5 }

/** What the inn charges to heal the hero to full (0: nothing to heal). */
export function innPrice(p: Pick<Progress, 'level' | 'bag' | 'worn' | 'perks'>, heroHp: number): number {
  const max = heroMax(p)
  const missing = max - Math.max(0, heroHp)
  if (missing <= 0) return 0
  return Math.max(INN.min, Math.ceil((missing / max) * INN.full))
}

export type InnStay = { ok: boolean; why: string; prog: Progress; heroHp: number; price: number }

/** A night at the inn: full HP for gold, in town only. */
export function innHeal(t: Town, p: Progress, heroHp: number): InnStay {
  const price = innPrice(p, heroHp)
  const no = (why: string): InnStay => ({ ok: false, why, prog: p, heroHp, price })
  if (!inTown(t)) return no(L('the inn is in town', 'l’auberge est en ville'))
  if (price === 0) return no(L('HP already full', 'PV déjà au max'))
  if (p.gold < price) return no(L(`${price - p.gold} gold short`, `il manque ${price - p.gold} or`))
  return { ok: true, why: '', price, heroHp: heroMax(p), prog: { ...p, gold: p.gold - price, count: { ...p.count, spent: p.count.spent + price } } }
}

/** The free rest earned so far in town: the HP it gives now, and the stay with them counted. */
export function townRest(t: Town, p: Pick<Progress, 'level' | 'bag' | 'worn' | 'perks'>, heroHp: number, now: number): { gain: number; town: Town } {
  if (!inTown(t)) return { gain: 0, town: t }
  const max = heroMax(p)
  const ticks = Math.max(0, Math.floor((now - t.since) / TOWN_REST.everyMs))
  const earned = Math.min(Math.round(max * TOWN_REST.cap), ticks * Math.max(1, Math.round(max * TOWN_REST.step)))
  const gain = Math.max(0, Math.min(max - heroHp, earned - t.rested))
  return gain > 0 ? { gain, town: { ...t, rested: t.rested + gain } } : { gain: 0, town: t }
}

// ── Words ────────────────────────────────────────────────────────────────────

/** The screen below: what Claude waits for (it may speak to the player). */
export function townNote(t: Pick<Town, 'kind'>): string {
  return t.kind === 'permission'
    ? L('In town: Claude waits for your permission. The adventure resumes as soon as you answer.', 'En ville : Claude attend ton autorisation. L’aventure reprend dès que tu réponds.')
    : L('In town: Claude waits for your answer. The adventure resumes as soon as you answer.', 'En ville : Claude attend ta réponse. L’aventure reprend dès que tu réponds.')
}

/** The free rest as the screen below explains it. */
export function townRestNote(t: Pick<Town, 'rested'>): string {
  return L(
    `Free rest: +${pc(Math.round(TOWN_REST.step * 100))} of max HP every ${TOWN_REST.everyMs / 1000} s in town, up to +${pc(Math.round(TOWN_REST.cap * 100))} per stay${t.rested > 0 ? ` (+${t.rested} HP so far)` : ''}.`,
    `Repos gratuit : +${pc(Math.round(TOWN_REST.step * 100))} des PV max toutes les ${TOWN_REST.everyMs / 1000} s en ville, jusqu’à +${pc(Math.round(TOWN_REST.cap * 100))} par séjour${t.rested > 0 ? ` (+${t.rested} PV pour l’instant)` : ''}.`,
  )
}

/** The scene's line under the town's name: it speaks of the hero, never to the player. */
export function townLine(t: Pick<Town, 'kind' | 'rested'>, name: string): string {
  if (t.rested > 0) return L(`${name} rests at the inn: +${t.rested} HP`, `${name} se repose à l’auberge : +${t.rested} PV`)
  return t.kind === 'permission' ? L(`${name} waits for a pass`, `${name} attend un laissez-passer`) : L(`${name} waits for news`, `${name} attend des nouvelles`)
}
