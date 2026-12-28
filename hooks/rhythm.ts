import { dec, L } from './i18n'
import type { Difficulty, Effort, EventKind, Foe, MapEvent } from '../types'

// The rhythm of the fights (1.6): pure functions, no `$`. register.tsx holds the
// timers and the queue; everything it decides goes through here.
//
// 1. A tool that lasts (a long command, a subagent) brings a new swarm every
//    RESPAWN_MS while it runs, up to MAX_HORDES swarms for that one state, each
//    paying less than the one before.
// 2. Claude's effort on each step weighs on the difficulty, risk for reward.

// ── New swarms while a tool lasts ───────────────────────────────────────────

/** A new swarm every 4 s while the same tool keeps running. */
export const RESPAWN_MS = 4000
/** At most 5 swarms per state, the tool's own first one included (so 4 that come back). */
export const MAX_HORDES = 5
/** What each swarm of a state pays, gold and XP, by its number: the first in full, then less and less. */
export const HORDE_PAY = [1, 0.5, 0.35, 0.2, 0.1] as const

/** Waiting for these is waiting for the person, not for Claude's work: nothing comes back while they run. */
const CALM_TOOLS = /AskUserQuestion|ExitPlanMode|EnterPlanMode|request_access|wrap_up|update_plan|TodoWrite/

/**
 * What Claude is doing, as far as the swarms go: `gen` names the state (a timer
 * from an older one does nothing), `live` counts the tool calls still running,
 * `hordes` the swarms this state brought already, `on` whether it brings more.
 */
/** `foe` is the monster the tool brought (its swarm comes back as the same one: a long `npm test` stays a flaky test). */
export type Beat = { gen: number; live: number; tool: string; label: string; hordes: number; on: boolean; foe?: Foe }

export const CALM: Beat = { gen: 0, live: 0, tool: '', label: '', hordes: 0, on: false }

/** Whether a tool brings its swarm back while it lasts: monsters only (a chest or a shrine never comes back), never a wait on the person. */
export function respawns(tool: string, kind: EventKind): boolean {
  return kind === 'foe' && !CALM_TOOLS.test(tool)
}

/** A tool call starts: a new state, its first swarm already on the road. */
export function beatStart(b: Beat, tool: string, label: string, kind: EventKind, foe?: Foe): Beat {
  return { gen: b.gen + 1, live: b.live + 1, tool, label, hordes: 1, on: respawns(tool, kind), ...(foe ? { foe } : {}) }
}

/** A tool call is over: the state ends with the last call still running. */
export function beatEnd(b: Beat): Beat {
  return b.live <= 1 ? { ...b, gen: b.gen + 1, live: 0, on: false } : { ...b, live: b.live - 1 }
}

/** A prompt starts or ends: whatever ran is forgotten. */
export function beatReset(b: Beat): Beat {
  return { ...CALM, gen: b.gen + 1 }
}

/**
 * Whether a tick of the clock brings a new swarm: the tool still runs, the cap
 * is not reached, and nothing stands in the way (the dragon, the pause, a
 * prompt that plays no game, a swarm still waiting its turn on the road).
 */
export function respawnDue(b: Beat, now: { boss: boolean; paused: boolean; skip: boolean; queued: boolean }): boolean {
  return b.on && b.live > 0 && b.hordes < MAX_HORDES && !now.boss && !now.paused && !now.skip && !now.queued
}

/** The swarm that comes back: the state counts one more. */
export function beatSpawn(b: Beat): Beat {
  return { ...b, hordes: b.hordes + 1 }
}

/** What the n-th swarm of a state pays (1 = the tool's own, in full); past the cap, nothing. */
export function hordePay(n: number): number {
  return HORDE_PAY[Math.max(1, Math.round(n)) - 1] ?? 0
}

// ── Claude's effort ─────────────────────────────────────────────────────────

/**
 * Per level of effort: `diff` multiplies the difficulty (the monsters and the
 * dragon, and so the gold and XP, as any difficulty does: ×REWARD_POW); `gold`
 * and `xp` multiply what is earned on top of that.
 *   low    : difficulty −10 % (gold and XP follow: about −15 %)
 *   medium : −5 % gold
 *   high   : neutral
 *   xhigh  : difficulty +10 % (gold and XP about +15 %, rarer loot)
 *   max    : difficulty +20 % (gold and XP about +31 %, rarer loot)
 */
export const EFFORT: Record<Effort, { diff: number; gold: number; xp: number }> = {
  low: { diff: 0.9, gold: 1, xp: 1 },
  medium: { diff: 1, gold: 0.95, xp: 1 },
  high: { diff: 1, gold: 1, xp: 1 },
  xhigh: { diff: 1.1, gold: 1, xp: 1 },
  max: { diff: 1.2, gold: 1, xp: 1 },
}

/** The step's effort as the engine gives it: a level, or nothing (a number, or no effort on this model, is neutral). */
export function readEffort(v: unknown): Effort | undefined {
  return typeof v === 'string' && v in EFFORT ? (v as Effort) : undefined
}

/** The difficulty with this effort in it, always from the measured one (a new effort never multiplies the last). */
export function withEffort(d: Difficulty, effort: Effort | undefined): Difficulty {
  const base = d.base ?? d.mult
  const { effort: _, base: __, ...rest } = d
  if (!effort) return { ...rest, mult: base }
  return { ...rest, mult: Math.round(base * EFFORT[effort].diff * 100) / 100, base, effort }
}

/** The extra gold and XP of the difficulty's effort (none when there is no effort). */
export function effortPay(d: Pick<Difficulty, 'effort'>): { gold: number; xp: number } {
  return d.effort ? { gold: EFFORT[d.effort].gold, xp: EFFORT[d.effort].xp } : { gold: 1, xp: 1 }
}

/**
 * What an event pays once its swarm's number and the effort are counted:
 * `r` in [0, 1) rounds fairly, so −5 % of a few coins still counts on average.
 */
export function payEvent(ev: MapEvent, horde: number, d: Pick<Difficulty, 'effort'>, r: number): MapEvent {
  const e = effortPay(d)
  const h = hordePay(horde)
  if (h === 1 && e.gold === 1 && e.xp === 1) return ev
  // a swarm that pays less bites less, as much: a long command must not empty the hero for a few coins
  let raw = 0
  let hurt = 0
  const casts = (h < 1 ? ev.casts : []).map(c => {
    raw += (c.hurt ?? 0) * h
    const bite = Math.round(raw) - hurt
    hurt += bite
    return c.hurt === undefined ? c : { ...c, hurt: bite }
  })
  return { ...ev, ...(h < 1 && ev.kind === 'foe' ? { casts, hurt } : {}), gold: Math.floor(ev.gold * h * e.gold + r), xp: Math.floor(ev.xp * h * e.xp + r) }
}

/** The effort, worded small beside the difficulty. */
export function effortName(e: Effort): string {
  switch (e) {
    case 'low':
      return L('low effort', 'effort bas')
    case 'medium':
      return L('medium effort', 'effort moyen')
    case 'high':
      return L('high effort', 'effort élevé')
    case 'xhigh':
      return L('very high effort', 'effort très élevé')
    case 'max':
      return L('max effort', 'effort max')
  }
}

/** "gold and XP ×1.15", or each on its own when the effort sets them apart. `reward` is the difficulty's own (game.ts). */
export function payText(d: Pick<Difficulty, 'effort'>, reward: number): string {
  const e = effortPay(d)
  const g = Math.round(reward * e.gold * 100) / 100
  const x = Math.round(reward * e.xp * 100) / 100
  if (g === x) return L(`gold and XP ×${dec(g)}`, `or et XP ×${dec(g)}`)
  // set apart, each keeps its second decimal when it has one (×0.95)
  const f = (v: number) => dec(v, Math.round(v * 10) === v * 10 ? 1 : 2)
  return L(`gold ×${f(g)}, XP ×${f(x)}`, `or ×${f(g)}, XP ×${f(x)}`)
}

/** The journal's mark on a swarm that came back: "wave 2/5". */
export function hordeMark(n: number): string {
  return n > 1 ? L(` · wave ${n}/${MAX_HORDES}`, ` · vague ${n}/${MAX_HORDES}`) : ''
}
