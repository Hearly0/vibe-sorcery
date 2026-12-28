import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

import type { Quest } from '../types'
import { setLang } from '../hooks/i18n'
import { buildEvent, diffLabel, freshRun, heroMax, NEUTRAL, NEW_SAVE, readSave, reward } from '../hooks/game'
import { beatEnd, beatReset, beatSpawn, beatStart, CALM, EFFORT, HORDE_PAY, hordePay, MAX_HORDES, payEvent, payText, readEffort, respawnDue, respawns, withEffort } from '../hooks/rhythm'

// The game draws in French for these tests, as for the others.
setLang('fr')

type Hooks = Parameters<TestBody>

const PANE = {
  plugin: 'vibe-sorcery',
  component: 'Pane',
  requestId: 'vibe-sorcery',
  props: { title: 'Vibe Sorcery', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const

const SAVE = { ...NEW_SAVE, level: 3, prompts: 5, bag: [{ uid: 1, base: 'baton', rarity: 'rare' }], worn: { arme: 1, tete: 0, corps: 0, bijou: 0 }, uid: 2 }

/** Every string a found element draws, its children's included. */
function allText(node: unknown): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (typeof node !== 'object' || node === null) return ''
  const o = node as { text?: unknown; children?: unknown[] }
  if (Array.isArray(o.children) && o.children.length > 0) return o.children.map(allText).join(' ')
  return typeof o.text === 'string' ? o.text : ''
}

/**
 * A session whose tools take their time: `Bash` with `command: 'sleep N'` runs
 * N seconds of the test's clock. Hands back the clock and a reader of the journal.
 */
async function slowTools($: Hooks[0], on: Hooks[1]) {
  on('command.register', () => ({ value: { command: 'sorcery' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.env(on, { LANG: 'fr_FR.UTF-8' })
  const clock = mock.clock(on, { now: 3_000_000 })
  on('tool.call', async (_, e) => {
    const s = /sleep (\d+)/.exec(String((e as { command?: unknown }).command ?? ''))
    if (s) await clock.sleep(Number(s[1]) * 1000)
    return { result: {} }
  })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('turn.step', async function* (_, e) {
    yield { kind: 'stop', stopReason: 'tool_use', usage: null }
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'tool_use', usage: null }
  })
  mock.store(on, { save: SAVE })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  /** The journal's lines, oldest first. */
  const journal = async (): Promise<string[]> => {
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    // the journal is on the Fight tab (the loot opens its own)
    if (await ui.find({ type: 'Button', key: 'tab-combat-off' })) await ui.press({ key: 'tab-combat-off' })
    const keys = (await ui.findAll({ type: 'Box' })).map(b => b.key ?? '').filter(k => /^log-\d+$/.test(k))
    const out: string[] = []
    for (const k of keys) out.push(allText(await ui.find({ key: k })))
    await ui.unmount()
    return out.reverse()
  }
  /** The whole pane's text. */
  const pane = async (): Promise<string> => {
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const t = (await ui.findAll({ type: 'Text' })).map(x => x.text).join('\n')
    await ui.unmount()
    return t
  }
  return { clock, journal, pane }
}

/** Runs a slow tool unawaited and moves the clock on `ms`, half a second at a time. */
async function runFor($: Hooks[0], clock: ReturnType<typeof mock.clock>, input: Record<string, unknown>, ms: number): Promise<Promise<unknown>> {
  const call = $.tool.call(input as never)
  for (let t = 0; t < ms; t += 500) await clock.advance(500)
  return call
}

const swarms = (lines: string[], tool = 'Bash') => lines.filter(l => l.includes(`(${tool})`))

// ── The pure rules ──────────────────────────────────────────────────────────

test('a lasting state: one swarm every tick at most, five per state, then nothing', () => {
  const free = { boss: false, paused: false, skip: false, queued: false }
  let b = beatStart(CALM, 'Bash', 'Bash', 'foe')
  expect(b.hordes).toBe(1)
  let n = 1
  for (let i = 0; i < 40; i++) {
    if (respawnDue(b, free)) {
      b = beatSpawn(b)
      n += 1
    }
  }
  expect(n).toBe(MAX_HORDES)
  // a chest, a shrine, a question to the person never come back
  expect(respawns('Read', 'chest')).toBe(false)
  expect(respawns('mcp__ccd_turn__update_plan', 'shrine')).toBe(false)
  expect(respawns('AskUserQuestion', 'foe')).toBe(false)
  expect(respawnDue(beatStart(CALM, 'Read', 'Read', 'chest'), free)).toBe(false)
  // the dragon, the pause, a skipped prompt, a swarm still waiting: no new one
  const fresh = beatStart(CALM, 'Bash', 'Bash', 'foe')
  for (const k of ['boss', 'paused', 'skip', 'queued'] as const) expect(respawnDue(fresh, { ...free, [k]: true })).toBe(false)
  // two calls at once: the state lasts until the last one ends, then a new prompt forgets it
  const two = beatStart(beatStart(CALM, 'Bash', 'Bash', 'foe'), 'Bash', 'Bash', 'foe')
  expect(beatEnd(two).live).toBe(1)
  expect(beatEnd(two).gen).toBe(two.gen)
  expect(beatEnd(beatEnd(two)).gen).toBe(two.gen + 1)
  expect(respawnDue(beatEnd(beatEnd(two)), free)).toBe(false)
  expect(beatReset(two)).toEqual({ ...CALM, gen: two.gen + 1 })
})

test('swarms that come back pay less and less: a whole state is worth little more than twice the first', () => {
  expect(hordePay(1)).toBe(1)
  for (let i = 1; i < HORDE_PAY.length; i++) expect(HORDE_PAY[i]).toBeLessThan(HORDE_PAY[i - 1] ?? 1)
  expect(hordePay(MAX_HORDES + 1)).toBe(0)
  expect(HORDE_PAY.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(2.2)
  const prog = readSave(SAVE) ?? NEW_SAVE
  const q = { prog, run: freshRun(6), diff: NEUTRAL, heroHp: heroMax(prog), nonce: 4, steps: 2 } as unknown as Quest
  const ev = buildEvent(q, 'foe', 'Bash', 'Bash', 0, 1)
  expect(ev.xp).toBeGreaterThan(0)
  // on average over the fair rounding, the n-th swarm pays its share
  for (let n = 1; n <= MAX_HORDES; n++) {
    let xp = 0
    let gold = 0
    for (let k = 0; k < 100; k++) {
      const p = payEvent(ev, n, NEUTRAL, k / 100)
      xp += p.xp
      gold += p.gold
    }
    expect(Math.abs(xp / 100 - ev.xp * hordePay(n))).toBeLessThan(0.02)
    expect(Math.abs(gold / 100 - ev.gold * hordePay(n))).toBeLessThan(0.02)
  }
})

test('effort: low is easier and pays less, medium costs 5 % of the gold, xhigh and max are harder and pay more', () => {
  const d = { ...NEUTRAL, mult: 1.5 }
  expect(withEffort(d, 'low').mult).toBe(1.35)
  expect(withEffort(d, 'high').mult).toBe(1.5)
  expect(withEffort(d, 'xhigh').mult).toBe(1.65)
  expect(withEffort(d, 'max').mult).toBe(1.8)
  // a new effort is counted from the measured difficulty, never on top of the last one
  expect(withEffort(withEffort(withEffort(d, 'max'), 'max'), 'low').mult).toBe(1.35)
  expect(withEffort(withEffort(d, 'max'), undefined)).toEqual(d)
  // no effort given, or a number: neutral, and no label
  expect(readEffort(undefined)).toBeUndefined()
  expect(readEffort(32000)).toBeUndefined()
  expect(readEffort('xhigh')).toBe('xhigh')
  expect(diffLabel(withEffort(d, undefined))).not.toMatch(/effort/)
  // the rewards follow the difficulty (×REWARD_POW); medium takes 5 % of the gold on top
  expect(reward(withEffort(d, 'low').mult)).toBeLessThan(reward(d.mult))
  expect(reward(withEffort(d, 'max').mult)).toBeGreaterThan(reward(withEffort(d, 'xhigh').mult))
  expect(EFFORT.medium.gold).toBe(0.95)
  const ev = { gold: 20, xp: 10 } as unknown as Parameters<typeof payEvent>[0]
  expect(payEvent(ev, 1, { effort: 'medium' }, 0)).toMatchObject({ gold: 19, xp: 10 })
  expect(payEvent(ev, 1, { effort: 'high' }, 0)).toBe(ev)
  // shown small beside the difficulty, in both languages
  expect(diffLabel(withEffort(d, 'xhigh'))).toMatch(/effort très élevé/)
  expect(payText({ effort: 'medium' }, 1)).toBe('or ×0,95, XP ×1,0')
  setLang('en')
  expect(diffLabel(withEffort(d, 'low'))).toMatch(/low effort/)
  expect(payText({ effort: 'high' }, 1.5)).toBe('gold and XP ×1.5')
  setLang('fr')
})

// ── In play ─────────────────────────────────────────────────────────────────

test('a 2-minute command: five swarms in all, the ones that come back pay less, one action in the book', { timeoutMs: 30_000 }, async ($, on) => {
  const h = await slowTools($, on)
  await $.turn.start({ text: 'build', turnId: 't1' })
  await h.clock.settle()
  const call = await runFor($, h.clock, { tool: 'Bash', command: 'sleep 120' }, 125_000)
  await call
  const lines = swarms(await h.journal())
  // the tool's own swarm, then four that came back, each marked; never a sixth
  expect(lines.length).toBe(MAX_HORDES)
  expect(lines[0]).not.toMatch(/vague/)
  for (let n = 2; n <= MAX_HORDES; n++) expect(lines[n - 1]).toMatch(new RegExp(`vague ${n}/${MAX_HORDES}`))
  // the command is over: nothing comes back any more
  for (let t = 0; t < 20_000; t += 500) await h.clock.advance(500)
  expect(swarms(await h.journal()).length).toBe(MAX_HORDES)
  // the swarms that came back are not more actions of Claude's: the book counts one
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'tab-livre-off' })
  expect(Number(/\d+/.exec(allText(await ui.find({ key: 'bk-actions' })))?.[0] ?? -1)).toBe(1)
  await ui.unmount()
  // the gold of each swarm, read from the journal: the four that came back bring little
  const gold = lines.map(l => Number(/\+(\d+) or/.exec(l)?.[1] ?? 0))
  const first = Math.max(1, gold[0] ?? 0)
  expect(gold.slice(1).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(Math.ceil(first * 1.5) + 4)
  // and the prompt's XP stays well under five full swarms' (win bonus 25 + 6 XP per full slime swarm)
  await $.turn.complete({ reason: 'answer', answer: 'fin', durationMs: 1, isAborted: false, turnId: 't1' })
  for (let t = 0; t < 20_000; t += 500) await h.clock.advance(500)
  const loot = (await h.journal()).find(l => /Victoire/.test(l)) ?? ''
  const xp = Number(/\+(\d+) XP/.exec(loot)?.[1] ?? 999)
  // 2.15 = 100 + 50 + 35 + 20 + 10 % of one swarm; five full ones would pay 30 (one rounding per swarm allowed)
  expect(xp).toBeLessThanOrEqual(25 + Math.ceil(6 * 2.15) + MAX_HORDES)
})

test('a long test run brings Flaky Tests, and its swarms that come back are Flaky Tests too', { timeoutMs: 30_000 }, async ($, on) => {
  const h = await slowTools($, on)
  await $.turn.start({ text: 'test', turnId: 't1' })
  await h.clock.settle()
  await (await runFor($, h.clock, { tool: 'Bash', command: 'npm test; sleep 20' }, 30_000))
  const lines = swarms(await h.journal())
  expect(lines.length).toBeGreaterThan(2)
  for (const l of lines) expect(l).toMatch(/Tests? instables?/)
  // a plain command is the slime, as before
  await (await runFor($, h.clock, { tool: 'Bash', command: 'sleep 1' }, 10_000))
  expect(swarms(await h.journal()).at(-1)).toMatch(/Slime/)
})

test('a quick command brings its one swarm; a question to the person brings none back', { timeoutMs: 30_000 }, async ($, on) => {
  const h = await slowTools($, on)
  await $.turn.start({ text: 'go', turnId: 't1' })
  await h.clock.settle()
  await (await runFor($, h.clock, { tool: 'Bash', command: 'sleep 2' }, 30_000))
  expect(swarms(await h.journal()).length).toBe(1)
  await (await runFor($, h.clock, { tool: 'AskUserQuestion', command: 'sleep 60' }, 70_000))
  expect(swarms(await h.journal(), 'AskUserQuestion').length).toBeLessThanOrEqual(1)
  expect((await h.journal()).some(l => /vague/.test(l))).toBe(false)
})

test('the pause turned on during a long command stops the swarms at once', { timeoutMs: 30_000 }, async ($, on) => {
  const h = await slowTools($, on)
  await $.turn.start({ text: 'go', turnId: 't1' })
  await h.clock.settle()
  const call = $.tool.call({ tool: 'Bash', command: 'sleep 60' } as never)
  for (let t = 0; t < 9_000; t += 500) await h.clock.advance(500)
  const before = swarms(await h.journal()).length
  expect(before).toBeGreaterThanOrEqual(2)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'tab-reglages-off' })
  await ui.press({ key: 'pause-off' })
  await ui.unmount()
  for (let t = 0; t < 60_000; t += 500) await h.clock.advance(500)
  await call
  // at most the one already on its way when the pause came
  expect(swarms(await h.journal()).length).toBeLessThanOrEqual(before + 1)
  expect(swarms(await h.journal()).length).toBeLessThan(MAX_HORDES)
})

test('the dragon is up: a tool still running brings no swarm back', { timeoutMs: 30_000 }, async ($, on) => {
  const h = await slowTools($, on)
  await $.turn.start({ text: 'go', turnId: 't1' })
  await h.clock.settle()
  const call = $.tool.call({ tool: 'Agent', command: 'sleep 60', prompt: 'x' } as never)
  await h.clock.advance(500)
  // the closing message comes while the subagent still runs: the dragon is up
  await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'fait' } as never)
  for (let t = 0; t < 60_000; t += 500) await h.clock.advance(500)
  await call
  expect(swarms(await h.journal(), 'Agent').length).toBe(1)
})

test('Claude’s effort shows beside the difficulty and moves it; a step with none leaves it as measured', { timeoutMs: 30_000 }, async ($, on) => {
  const h = await slowTools($, on)
  await $.turn.start({ text: 'go', turnId: 't1' })
  await h.clock.settle()
  for await (const _ of $.turn.step({ turnId: 't1', index: 0, model: 'claude', messageCount: 1, effort: 'max' })) void _
  await h.clock.advance(500)
  let text = await h.pane()
  expect(text).toMatch(/Difficulté ×1,2/)
  expect(text).toMatch(/effort max/)
  expect(text).toMatch(/or et XP ×1,2/)
  for await (const _ of $.turn.step({ turnId: 't1', index: 1, model: 'claude', messageCount: 2, effort: 'medium' })) void _
  await h.clock.advance(500)
  text = await h.pane()
  expect(text).toMatch(/Difficulté ×1,0/)
  expect(text).toMatch(/effort moyen/)
  expect(text).toMatch(/or ×0,95, XP ×1,0/)
  // the next prompt starts with the last effort known already counted
  await $.turn.complete({ reason: 'answer', answer: 'fin', durationMs: 1, isAborted: false, turnId: 't1' })
  for (let t = 0; t < 20_000; t += 500) await h.clock.advance(500)
  await $.turn.start({ text: 'encore', turnId: 't2' })
  await h.clock.advance(500)
  expect((await h.journal()).some(l => /Prompt #7 · difficulté ×1,0 \(.*effort moyen/.test(l))).toBe(true)
  // a step with no effort (a model without it): back to the measured difficulty, no label
  for await (const _ of $.turn.step({ turnId: 't2', index: 0, model: 'claude', messageCount: 1 })) void _
  await h.clock.advance(500)
  // (the journal keeps the older lines that named it)
  expect(await h.pane()).toMatch(/Difficulté ×1,0 : pas encore mesurée · or et XP ×1,0/)
})

test('an effort that changes in the middle of a fight never leaves the scene stuck on it', { timeoutMs: 30_000 }, async ($, on) => {
  const h = await slowTools($, on)
  await $.turn.start({ text: 'go', turnId: 't1' })
  await h.clock.settle()
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await h.clock.advance(200)
  // a new step, with another effort, while the swarm is still being fought
  for await (const _ of $.turn.step({ turnId: 't1', index: 1, model: 'claude', messageCount: 2, effort: 'xhigh' })) void _
  for (let t = 0; t < 10_000; t += 500) await h.clock.advance(500)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(String((await ui.find({ type: 'Svg' }))?.props.alt ?? '')).toMatch(/Le mage marche/)
  await ui.unmount()
  expect(await h.pane()).toMatch(/effort très élevé/)
})
