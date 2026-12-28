import { expect, mock, test } from 'claude-code/testing'

import type { Mate, Quest } from '../types'
import { COINS_MAX, helpers, isSummon, join, leave, LEAVE_MS, LIGHT_MAX, matePay, PAID_ACTS, sessionsDone, settled, spend, startedSession, work } from '../hooks/companion'
import { buildEvent, freshRun, heroMax, NEUTRAL, NEW_SAVE } from '../hooks/game'
import { setLang } from '../hooks/i18n'
import { miscIcon } from '../hooks/icons'
import { sceneAlt, sceneSvg } from '../hooks/scene'

setLang('fr')

const T = 5_000_000
const quest = (o: Partial<Quest> = {}): Quest => ({ phase: 'walk', prog: { ...NEW_SAVE, level: 12 }, run: freshRun(1), ev: null, boss: null, loot: null, diff: NEUTRAL, heroHp: 100, at: T, steps: 1, nonce: 4, tab: 'combat', pick: 0, log: [], page: 'sorts', ...o })
const mate = (id: string, o: Partial<Mate> = {}): Mate => ({ id, from: 'agent', slot: 0, at: T - 5000, acts: 0, light: 1, coins: 0, ...o })

test('a familiar comes once, recharges as its subagent works, and is paid by the work done', () => {
  let ms = join([], 'a', 'agent', T)
  expect(join(ms, 'a', 'agent', T + 5)).toBe(ms)
  for (let i = 0; i < 60; i++) ms = work(ms, 'a', T + i, true)
  expect(ms.length).toBe(1)
  expect(ms[0]?.light).toBe(LIGHT_MAX)
  expect(ms[0]?.coins).toBe(COINS_MAX)
  // however long it works, the loot has a top
  expect(matePay(ms[0] as Mate, T, 0)).toBe(2 + PAID_ACTS / 2 + COINS_MAX)
  const done = leave(ms, 'a', true, T + 100, 0)
  expect(done.gold).toBe(17)
  // twice the same end pays once; a failure pays nothing
  expect(leave(done.mates, 'a', true, T + 101, 0).gold).toBe(0)
  expect(leave(ms, 'a', false, T + 100, 0).gold).toBe(0)
  expect(settled(done.mates, T + 100 + LEAVE_MS - 1).length).toBe(1)
  expect(settled(done.mates, T + 100 + LEAVE_MS).length).toBe(0)
})

test('each keeps its place; one that waited takes the place freed', () => {
  let ms: readonly Mate[] = []
  for (const id of ['a', 'b', 'c', 'd', 'e']) ms = join(ms, id, 'agent', T)
  expect(ms.map(m => m.slot)).toEqual([0, 1, 2, 3, 4])
  ms = settled(leave(ms, 'b', true, T, 0).mates, T + LEAVE_MS)
  expect(ms.map(m => [m.id, m.slot])).toEqual([['a', 0], ['c', 2], ['d', 1], ['e', 4]])
})

test('its light wounds the swarm and never finishes a monster by itself; each fight spends one', () => {
  for (let nonce = 1; nonce < 200; nonce++) {
    const q = quest({ nonce, mates: [mate('a'), mate('b', { slot: 1 }), mate('c', { slot: 2 }), mate('d', { slot: 3 })] })
    const ev = buildEvent(q, 'foe', 'Bash', 'Bash', T, 1)
    expect(helpers(q).length).toBe(3)
    const left = ev.foes.map(f => f.max)
    for (const h of ev.helps ?? []) left[h.target] = (left[h.target] ?? 0) - h.damage
    expect(left.every(h => h >= 1)).toBe(true)
    expect(ev.foes.every(f => f.dies !== -2)).toBe(true)
    const after = spend(q.mates, ev.helps, 1) ?? []
    for (const h of ev.helps ?? []) expect(after.find(m => m.id === h.mate)?.light).toBe(0)
  }
  // without a familiar the fight is exactly what it was
  expect(buildEvent(quest(), 'foe', 'Bash', 'Bash', T, 1).helps).toBe(undefined)
})

test('a session started beside this one is recognised, and so is its end', () => {
  expect(isSummon('mcp__ccd_session__start_session')).toBe(true)
  expect(isSummon('SendMessage')).toBe(false)
  expect(startedSession({ result: [{ type: 'text', text: 'Started session "Un truc" (session_id: local_ab-12, name: x). It runs.' }] })).toBe('local_ab-12')
  expect(startedSession({ result: [{ type: 'text', text: 'The user chose "New session" (task_id: task_1)' }] })).toBe(undefined)
  const ms = [mate('local_1', { from: 'session' }), mate('local_2', { from: 'session' }), mate('a')]
  expect(sessionsDone(ms, 'finis local_1')).toEqual([])
  expect(sessionsDone(ms, '<side-sessions-event>local_2 ended</side-sessions-event>')).toEqual(['local_2'])
  expect(sessionsDone(ms, '<side-sessions-event>done</side-sessions-event>')).toEqual(['local_1', 'local_2'])
})

test('the familiars are drawn in every phase, and the scene says so', () => {
  const mates = [mate('a'), mate('b', { slot: 1, at: T - 200 }), mate('c', { slot: 2, left: { at: T - 100, ok: true, gold: 7 } })]
  for (const phase of ['walk', 'camp'] as const) {
    const svg = sceneSvg(quest({ phase, mates }))
    expect(svg.length).toBeGreaterThan(sceneSvg(quest({ phase })).length + 800)
    expect(svg).toContain('+7')
    const ids = new Set([...svg.matchAll(/ id="([^"]+)"/g)].map(m => m[1]))
    expect([...svg.matchAll(/href="#([^"]+)"/g)].every(m => ids.has(m[1] ?? ''))).toBe(true)
  }
  expect(sceneAlt(quest({ mates }))).toContain('2 familiers')
  expect(miscIcon('familiar')).not.toBe(miscIcon('chest'))
})

test('in the game: it joins with the subagent, outlives the prompt, brings its loot, and leaves', async ($, on) => {
  on('command.register', () => ({ value: { command: 'sorcery' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.env(on, { LANG: 'fr_FR.UTF-8' })
  const clock = mock.clock(on, { now: T })
  on('tool.call', (_, e) => ({ result: /start_session/.test(e.tool) ? { text: 'Started session "x" (session_id: local_9).' } : {} }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  const kept = new Map<string, unknown>(Object.entries({ save: { ...NEW_SAVE, level: 3, prompts: 5, gold: 100, hp: heroMax({ ...NEW_SAVE, level: 3 }) } }))
  on('store.get', (_, e) => ({ value: kept.get(e.key) as never }))
  on('store.set', (_, e) => {
    kept.set(e.key, e.value)
    return { value: undefined }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const alt = async (): Promise<string> => {
    const ui = await $.ui.mount({ plugin: 'vibe-sorcery', component: 'Pane', requestId: 'vibe-sorcery', surface: 'desktop', props: { title: 'x', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} } })
    const svgs = await ui.findAll({ type: 'Svg' })
    const out = JSON.stringify(svgs[0]?.props ?? svgs[0])
    await ui.unmount()
    return out
  }
  const gold = () => (kept.get('save') as { gold: number }).gold
  await $.turn.start({ turnId: 'a1', text: 'cherche', agentId: 'ag1' })
  expect(await alt()).toContain('Un familier')
  for (let i = 0; i < 4; i++) await $.tool.call({ tool: 'Grep', pattern: 'x', agentId: 'ag1' } as never)
  // the main prompt ends: the familiar is still there
  await $.turn.complete({ turnId: 't1', answer: 'ok', durationMs: 1, isAborted: false, reason: 'answer' })
  await clock.advance(20_000)
  expect(await alt()).toContain('Un familier')
  const before = gold()
  await $.turn.complete({ turnId: 'a1', answer: 'trouvé', durationMs: 1, isAborted: false, reason: 'answer', agentId: 'ag1' })
  expect(gold() - before).toBe(6)
  await clock.advance(2000)
  expect(await alt()).not.toContain('familier')
  // a session: it comes with the start, leaves with the app's note
  await $.tool.call({ tool: 'mcp__ccd_session__start_session', title: 'x' } as never)
  expect(await alt()).toContain('Un familier')
  await clock.advance(20_000)
  await $.turn.start({ turnId: 't2', text: '<side-sessions-event>local_9 ended its turn</side-sessions-event>' })
  await clock.advance(2000)
  expect(await alt()).not.toContain('familier')
})
