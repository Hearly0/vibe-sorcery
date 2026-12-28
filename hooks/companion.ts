import type { Mate, Quest } from '../types'
import { L } from './i18n'

// ── The familiar: a small spirit that stays while a subagent works (v1.7) ────
//
// Claude sends a subagent, or a session beside this one: the mage calls a spirit, which stays with him until
// that work is done, prompts later if need be. Each tool the subagent uses recharges its light; it throws one
// a fight. Its work done, it brings back a little loot; stopped or failed, its light goes out.
//
// Pure functions only: register.tsx hears the engine and keeps the list in the quest.

/** The spirits drawn beside the hero; the others are only counted. */
export const MATES_SHOWN = 3
/** The lights a spirit can hold, the coins it can pick up on the road, the actions that still raise its loot. */
export const LIGHT_MAX = 3
export const COINS_MAX = 5
export const PAID_ACTS = 20
/** A light's damage, as a share of the hero's power. */
export const LIGHT_DAMAGE = 0.3
/** How long a spirit takes to leave, in ms. */
export const LEAVE_MS = 1500
/** A session's spirit with no news goes back after this long. */
const SESSION_MAX_MS = 2 * 3_600_000

type Mates = readonly Mate[]

const here = (mates: Mates, id: string): Mate | undefined => mates.find(m => m.id === id && !m.left)

/** Whether this tool sends someone to work: the familiar comes for them, not from the tool. */
export function isSummon(tool: string): boolean {
  return /^(Agent|Task|Workflow)$/.test(tool) || /^mcp__ccd_session__(start_session|hand_off_to_session)$/.test(tool)
}

/** The first place no spirit holds. */
const freeSlot = (mates: Mates): number => {
  let slot = 0
  while (mates.some(m => m.slot === slot)) slot += 1
  return slot
}

/** A subagent or a session starts: its spirit comes (once). */
export function join(mates: Mates, id: string, from: Mate['from'], now: number): Mates {
  if (here(mates, id)) return mates
  const others = mates.filter(m => m.id !== id)
  return [...others, { id, from, slot: freeSlot(others), at: now, acts: 0, light: 1, coins: 0 }]
}

/** The subagent used a tool: one more light; with no fight on, a coin off the road every other time. */
export function work(mates: Mates, id: string, now: number, quiet: boolean): Mates {
  return join(mates, id, 'agent', now).map(m => {
    if (m.id !== id) return m
    const acts = m.acts + 1
    const pick = quiet && acts % 2 === 0 && m.coins < COINS_MAX
    return { ...m, acts, light: Math.min(LIGHT_MAX, m.light + 1), ...(pick ? { coins: m.coins + 1, pickAt: now } : {}) }
  })
}

/** What a spirit brings back: the coins it picked up, and more the longer it worked (`bonus`: the hero's gold bonus). */
export function matePay(m: Mate, now: number, bonus: number): number {
  // a session's tools are not heard from here: a minute counts as an action
  const acts = m.from === 'session' ? Math.floor((now - m.at) / 60_000) : m.acts
  return m.coins + Math.round((2 + Math.min(PAID_ACTS, acts) / 2) * (1 + bonus))
}

/** The work ended: the spirit leaves, with its loot if it went well. */
export function leave(mates: Mates, id: string, ok: boolean, now: number, bonus: number): { mates: Mates; gold: number } {
  const m = here(mates, id)
  if (!m) return { mates, gold: 0 }
  const gold = ok ? matePay(m, now, bonus) : 0
  return { mates: mates.map(x => (x === m ? { ...x, left: { at: now, ok, gold } } : x)), gold }
}

/** Those still here once the ones that left are gone, and the sessions never heard from again too. */
export function settled(mates: Mates, now: number): Mates {
  const kept = mates.filter(m => (m.left ? now - m.left.at < LEAVE_MS : m.from === 'agent' || now - m.at < SESSION_MAX_MS))
  if (kept.length === mates.length) return mates
  // a place freed beside the hero goes to one that waited; the others stay where they are
  return kept.map(m => {
    const slot = m.slot < MATES_SHOWN ? m.slot : freeSlot(kept)
    if (slot < MATES_SHOWN && slot !== m.slot && kept.find(x => x.slot >= MATES_SHOWN) === m) return { ...m, slot, at: now }
    return m
  })
}

/** The spirits with a light to throw in the fight that starts. */
export function helpers(q: Pick<Quest, 'mates'>): Mate[] {
  return (q.mates ?? []).filter(m => !m.left && m.light > 0 && m.slot < MATES_SHOWN)
}

/** After a fight: the lights thrown are spent; a session's comes back every third step of the road. */
export function spend(mates: Mates | undefined, thrown: readonly { mate: string }[] | undefined, step: number): Mates | undefined {
  if (!mates || mates.length === 0) return mates
  return mates.map(m => {
    const used = thrown?.some(h => h.mate === m.id) ? 1 : 0
    const back = m.from === 'session' && !m.left && step % 3 === 0 ? 1 : 0
    return used || back ? { ...m, light: Math.min(LIGHT_MAX, m.light - used + back) } : m
  })
}

/** The session a start_session call opened, from its answer; undefined when none did (an offer, a refusal, a cloud one). */
export function startedSession(answer: unknown): string | undefined {
  let text = ''
  try {
    text = JSON.stringify(answer) ?? ''
  } catch {
    return undefined
  }
  return /Started session[\s\S]*?\b(local_[\w-]+)/.exec(text)?.[1]
}

/** The app says sessions started from here ended their turn: which spirits that sends back. */
export function sessionsDone(mates: Mates, text: string): string[] {
  if (!text.trimStart().startsWith('<side-sessions-event')) return []
  const mine = mates.filter(m => m.from === 'session' && !m.left).map(m => m.id)
  const named = mine.filter(id => text.includes(id))
  return named.length > 0 ? named : mine
}

/** The journal's line. */
export function mateLine(what: 'join' | 'done' | 'lost', from: Mate['from'], gold = 0): string {
  const who = from === 'session' ? L('a session', 'une session') : L('a subagent', 'un sous-agent')
  if (what === 'join') return L(`A familiar joins the mage: ${who} is at work`, `Un familier rejoint le mage : ${who} travaille`)
  if (what === 'done') return L(`The familiar brings back +${gold} gold`, `Le familier rapporte +${gold} or`)
  return L('The familiar’s light goes out: its work was cut short', 'La lumière du familier s’éteint : son travail est interrompu')
}

/** For the scene's description. */
export function matesAlt(q: Pick<Quest, 'mates'>): string {
  const n = (q.mates ?? []).filter(m => !m.left).length
  if (n === 0) return ''
  return n === 1 ? L(' A familiar keeps the mage company.', ' Un familier accompagne le mage.') : L(` ${n} familiars keep the mage company.`, ` ${n} familiers accompagnent le mage.`)
}
