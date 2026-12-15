import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

import { NEUTRAL } from '../hooks/game'
import { makeRng } from '../tools/sim/rng'
import { DEFAULT_PROFILE, makeProfiles } from '../tools/sim/profile'
import { duel, duelMoves, endPrompt, newQuest, startPrompt, summon, takeEvent } from '../tools/sim/engine'
import { passif, sense } from '../tools/sim/player'
import { DEFAULT_SIM, simulate, simulateSeed, summarize } from '../tools/sim/run'
import type { SimOptions } from '../tools/sim/run'
import { reportHtml } from '../tools/sim/report'

/** Une petite simulation, assez courte pour un test. */
const SMALL: SimOptions = { ...DEFAULT_SIM, prompts: 60, horizon: 80, seeds: [7] }

test('simulator: the same seed gives exactly the same game, another seed another one', () => {
  const a = simulateSeed(7, SMALL)
  const b = simulateSeed(7, SMALL)
  expect(JSON.stringify(a)).toBe(JSON.stringify(b))
  const c = simulateSeed(8, SMALL)
  expect(JSON.stringify(c.records)).not.toBe(JSON.stringify(a.records))
  // the summary of two identical runs is identical too
  expect(JSON.stringify(summarize([a], SMALL))).toBe(JSON.stringify(summarize([b], SMALL)))
})

test('simulator: the week climbs then starts over, the context climbs then is compacted or a new session starts', () => {
  const ps = makeProfiles(400, makeRng(3), { ...DEFAULT_PROFILE, promptsPerWeek: 100 })
  expect(ps.length).toBe(400)
  for (const p of ps) {
    expect(p.usage.week).toBeGreaterThanOrEqual(0)
    expect(p.usage.week).toBeLessThanOrEqual(100)
    expect(p.usage.context).toBeLessThanOrEqual(DEFAULT_PROFILE.compactAt + 1)
    expect(p.steps.length).toBeGreaterThan(0)
  }
  // each week starts at 0 and ends well up
  for (const w of [0, 1, 2, 3]) {
    expect(ps[w * 100]?.usage.week).toBe(0)
    expect(ps[w * 100 + 99]?.usage.week ?? 0).toBeGreaterThan(50)
  }
  // the context goes back down at least once (compaction or a new session)
  expect(ps.some((p, i) => i > 0 && p.usage.context < (ps[i - 1]?.usage.context ?? 0))).toBe(true)
  // a cut prompt never brings the dragon
  expect(ps.filter(p => p.interrupted).every(p => !p.wrapUp)).toBe(true)
})

test('simulator: the duel lasts as long as the answer, at least one exchange', () => {
  // entrance 1.2 s, then a move every 1.3 s until the loot (3.8 s at the soonest): a spell, a breath
  expect(duelMoves(100)).toBe(2)
  expect(duelMoves(4000)).toBeGreaterThan(duelMoves(1500))
})

test('simulator: what the real engine gives adds up prompt after prompt', () => {
  const run = simulateSeed(11, SMALL)
  let level = 1
  for (const r of run.records) {
    expect(r.level).toBeGreaterThanOrEqual(level)
    level = r.level
    expect(r.hpEnd).toBeGreaterThan(0)
    expect(r.hpEnd).toBeLessThanOrEqual(r.hpMax)
    expect(r.hpLow).toBeLessThanOrEqual(r.hpStart)
    expect(r.goldTotal).toBeGreaterThanOrEqual(0)
    // the dragon is won exactly when Claude answered
    expect(r.win).toBe(r.boss)
  }
  expect(level).toBeGreaterThan(5)
})

test('simulator: a level not reached in the horizon is said so, never extrapolated', () => {
  const o = { ...SMALL, prompts: 10, horizon: 10 }
  const s = summarize(simulate(o), o)
  const l50 = s.levels.find(l => l.level === 50)
  expect(l50?.median).toBe(null)
  expect(l50?.reached).toBe(0)
})

test('simulator: the players differ only in their choices, and the report draws both', () => {
  const a = simulate({ ...SMALL, player: sense })
  const b = simulate({ ...SMALL, player: passif })
  // the same prompts and the same first fight: only what the player does in between changes
  expect(a[0]?.records[0]?.events).toBe(b[0]?.records[0]?.events)
  expect(a[0]?.records[0]?.gold).toBe(b[0]?.records[0]?.gold)
  const html = reportHtml(
    [
      { label: sense.label, runs: a, summary: summarize(a, { ...SMALL, player: sense }) },
      { label: passif.label, runs: b, summary: summarize(b, { ...SMALL, player: passif }) },
    ],
    { command: 'test', notes: ['note'] },
  )
  expect(html.startsWith('<!DOCTYPE html>')).toBe(true)
  expect(html).toMatch(/Prompts pour le niveau 10/)
  // inline only: nothing fetched from the web
  expect(html).not.toMatch(/<script src|<link /)
  expect((html.match(/<figure class="chart"/g) ?? []).length).toBe(7)
})

/** Le magasin partagé, comme dans pane.test.tsx : JSON en entrée, JSON en sortie. */
function memStore(on: Parameters<TestBody>[1]) {
  const kept = new Map<string, string>()
  on('store.get', (_, e) => {
    const s = kept.get(e.key)
    return { value: s === undefined ? undefined : (JSON.parse(s) as unknown) }
  })
  on('store.set', (_, e) => {
    kept.set(e.key, JSON.stringify(e.value))
    return { value: undefined }
  })
  return (key: string) => {
    const s = kept.get(key)
    return s === undefined ? undefined : (JSON.parse(s) as unknown)
  }
}

test('simulator: one prompt played in the real mod and in the simulator leaves the same save', async ($, on) => {
  on('command.register', () => ({ value: { command: 'sorcery' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.env(on, { LANG: 'fr_FR.UTF-8' })
  on('tool.call', () => ({ result: {} }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  const clock = mock.clock(on, { now: 1_000_000 })
  const store = memStore(on)

  const tools = ['Bash', 'Edit', 'Read', 'Edit', 'Bash']
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.start({ text: 'salut', turnId: 't1' })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.tool.call({ tool: 'Edit', file_path: '/y', old_string: 'a', new_string: 'b' })
  await $.tool.call({ tool: 'Read', file_path: '/x' })
  await $.tool.call({ tool: 'Edit', file_path: '/z', old_string: 'c', new_string: 'd' })
  await $.tool.call({ tool: 'Bash', command: 'pwd' })
  for (let i = 0; i < 20; i++) await clock.advance(3000)
  await $.turn.complete({ turnId: 't1', answer: 'ok', durationMs: 1, isAborted: false, reason: 'answer' })
  for (let i = 0; i < 10; i++) await clock.advance(3000)
  const real = store('save') as Record<string, unknown>

  // the same prompt in the simulator: no usage figures in a test, so a neutral difficulty
  let q = startPrompt(newQuest(0), NEUTRAL, 0).q
  for (const tool of tools) q = takeEvent(q, tool === 'Read' ? 'chest' : 'foe', tool, 0)
  q = summon(q, 0)
  q = duel(q, duelMoves(2), 0)
  q = endPrompt(q, true, 0).q
  const sim = { ...q.prog, hp: q.heroHp }
  expect(JSON.stringify(sim)).toBe(JSON.stringify(real))
})
