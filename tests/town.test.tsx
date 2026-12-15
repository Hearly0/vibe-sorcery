import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

import type { Progress, Quest } from '../types'
import { freshRun, heroMax, NEUTRAL, NEW_SAVE, readSave } from '../hooks/game'
import { setLang } from '../hooks/i18n'
import { claudeMoves, endRoad, enterTown, INN, innHeal, innPrice, inTown, leaveTown, NO_TOWN, startRoad, townRest, TOWN_REST, tradeLock } from '../hooks/town'
import { townSvg } from '../hooks/scene'

// The town (1.6): while Claude waits on the player, the hero stops in town.
setLang('fr')

const PANE = {
  plugin: 'vibe-sorcery',
  component: 'Pane',
  requestId: 'vibe-sorcery',
  props: { title: 'Vibe Sorcery', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const

// A wounded hero with gold to spend: a worn staff, a spare hat in the bag.
const SAVE = {
  ...NEW_SAVE,
  level: 3,
  prompts: 5,
  gold: 200,
  potions: 1,
  hp: 20,
  bag: [
    { uid: 1, base: 'baton', rarity: 'rare' },
    { uid: 2, base: 'chapeau', rarity: 'epique' },
  ],
  worn: { arme: 1, tete: 0, corps: 0, bijou: 0 },
  uid: 3,
}

type Hooks = Parameters<TestBody>
/** What the helpers below need of a mounted pane. */
type Mounted = {
  findAll: (q: { type?: string }) => Promise<{ key: string | undefined }[]>
  press: (t: { key: string }) => Promise<unknown>
}

/** A quest on the road, for drawing the town alone. */
function questOf(prog: Progress): Quest {
  return { phase: 'walk', prog, run: freshRun(6), ev: null, boss: null, loot: null, diff: NEUTRAL, heroHp: 20, at: 0, steps: 0, nonce: 0, tab: 'combat', pick: 0, log: [], page: 'sorts', skins: false }
}

/** A Button's key carries the state its press changes: presses the one whose key starts so. */
async function pressStart(ui: Mounted, prefix: string): Promise<void> {
  const b = (await ui.findAll({ type: 'Button' })).find(x => x.key?.startsWith(prefix))
  expect(b?.key ?? `no button ${prefix}`).toMatch(new RegExp(`^${prefix}`))
  await ui.press({ key: b?.key ?? prefix })
}
async function hasButton(ui: Mounted, prefix: string): Promise<boolean> {
  return (await ui.findAll({ type: 'Button' })).some(x => x.key?.startsWith(prefix) ?? false)
}

test('the town: only from the road, each signal leaves on its own, a question outlasts the rest', () => {
  // between prompts (or paused) the hero stays at the camp
  expect(enterTown(NO_TOWN, 'ask', 'question', 10)).toBe(NO_TOWN)
  const road = startRoad()
  const t1 = enterTown(road, 'permission', 'permission', 100)
  expect(inTown(t1)).toBe(true)
  expect(t1.since).toBe(100)
  const t2 = enterTown(t1, 'ask', 'question', 200)
  expect(t2.since).toBe(100)
  expect(t2.kind).toBe('question')
  // Claude moves again: the permission is over, the question still waits
  const t3 = claudeMoves(t2)
  expect(inTown(t3)).toBe(true)
  expect(t3.why).toEqual(['ask'])
  const t4 = leaveTown(t3, 'ask')
  expect(inTown(t4)).toBe(false)
  expect(t4.road).toBe(true)
  expect(endRoad()).toEqual(NO_TOWN)
})

test('buying and changing gear: shut on the road, open in town and between prompts', () => {
  const road = startRoad()
  expect(tradeLock(road)).toMatch(/En route/)
  expect(tradeLock(enterTown(road, 'ask', 'question', 0))).toBe('')
  expect(tradeLock(NO_TOWN)).toBe('')
})

test('the inn heals to full for gold, in town only; the free rest is slow and capped', () => {
  const p = readSave(SAVE) ?? NEW_SAVE
  const max = heroMax(p)
  // from 0 HP: the full price; nearly full: the minimum; full: nothing
  expect(innPrice(p, 0)).toBe(INN.full)
  expect(innPrice(p, max - 1)).toBe(INN.min)
  expect(innPrice(p, max)).toBe(0)
  const town = enterTown(startRoad(), 'ask', 'question', 1000)
  const stay = innHeal(town, p, 20)
  expect(stay.ok).toBe(true)
  expect(stay.heroHp).toBe(max)
  expect(stay.prog.gold).toBe(p.gold - stay.price)
  expect(stay.prog.count.spent).toBe(p.count.spent + stay.price)
  expect(innHeal(startRoad(), p, 20).ok).toBe(false)
  expect(innHeal(town, { ...p, gold: 1 }, 20).ok).toBe(false)
  // the free rest: nothing before the first tick, then a step each tick, never past the cap
  expect(townRest(town, p, 0, 1000 + TOWN_REST.everyMs - 1).gain).toBe(0)
  const r1 = townRest(town, p, 0, 1000 + 2 * TOWN_REST.everyMs)
  expect(r1.gain).toBe(2 * Math.round(max * TOWN_REST.step))
  // counted once: the same moment again gives nothing more
  expect(townRest(r1.town, p, r1.gain, 1000 + 2 * TOWN_REST.everyMs).gain).toBe(0)
  expect(townRest(town, p, 0, 1000 + 3_600_000).gain).toBe(Math.round(max * TOWN_REST.cap))
})

test('the town scene draws the houses, the stall and the hero, and speaks of the hero', () => {
  const p = readSave(SAVE) ?? NEW_SAVE
  const svg = townSvg(questOf(p), enterTown(startRoad(), 'permission', 'permission', 0))
  expect(svg.startsWith('<svg')).toBe(true)
  expect(svg).toMatch(/VILLE/)
  expect(svg).toMatch(/AUBERGE/)
  expect(svg).toMatch(/Le mage attend un laissez-passer/)
  // never "you" in the top pane
  expect(/\b(tu|ton|ta|tes|vous)\b/i.test(svg.replace(/<[^>]*>/g, ' '))).toBe(false)
})

/** A session in a test whose question tool waits until `answer()` is called. */
async function session($: Hooks[0], on: Hooks[1], save: unknown = SAVE) {
  on('command.register', () => ({ value: { command: 'sorcery' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.env(on, { LANG: 'fr_FR.UTF-8' })
  // the question waits for the answer wherever the engine runs it (its call, its run)
  let answer = () => {}
  let gate = Promise.resolve()
  const ask = () => void (gate = new Promise<void>(r => (answer = r)))
  on('tool.call', async (_, e) => {
    if (e.tool === 'AskUserQuestion') await gate
    return { result: {} }
  })
  on('tool.run', async (_, e) => {
    if (e.tool === 'AskUserQuestion') await gate
    return { result: {} }
  })
  on('classic.PermissionRequest', () => ({}))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  const clock = mock.clock(on, { now: 5_000_000 })
  mock.store(on, { save })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const alt = async () => {
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const a = String((await ui.find({ type: 'Svg' }))?.props.alt ?? '')
    await ui.unmount()
    return a
  }
  return { clock, alt, ask, answer: () => answer() }
}

const QUESTION = { tool: 'AskUserQuestion' as const, questions: [{ question: 'Lequel ?', header: 'Choix', multiSelect: false, options: [{ label: 'A', description: 'a' }, { label: 'B', description: 'b' }] }] }

test('in play: a question sends the hero to town, he heals and shops there, the answer sends him back on the road', { timeoutMs: 30_000 }, async ($, on) => {
  const s = await session($, on)
  await $.turn.start({ text: 'go', turnId: 't1' })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await s.clock.advance(400)
  // on the road: the shop is shut, and so is the armory
  let ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /En ville/ })).toBeFalsy()
  await pressStart(ui, 'tab-boutique-')
  expect(await ui.find({ type: 'Text', text: /En route/ })).toBeTruthy()
  expect(await hasButton(ui, 'buy-potion-')).toBe(false)
  await pressStart(ui, 'tab-inventaire-')
  await pressStart(ui, 'item-2-')
  expect(await hasButton(ui, 'equip-2')).toBe(false)
  await pressStart(ui, 'tab-combat-')
  await ui.unmount()

  // Claude asks a question: the hero walks into town
  s.ask()
  const asking = $.tool.call(QUESTION)
  await s.clock.advance(100)
  expect(await s.alt()).toMatch(/En ville\. Le mage attend des nouvelles/)
  ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Claude attend ta réponse/ })).toBeTruthy()
  // the free rest gives a few HP while he waits
  await ui.unmount()
  await s.clock.advance(TOWN_REST.everyMs * 2 + 100)
  ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(String((await ui.find({ type: 'Svg' }))?.props.alt ?? '')).toMatch(/se repose à l’auberge : \+\d+ PV/)
  // a night at the inn: full HP for gold
  await pressStart(ui, 'inn-')
  const res1 = (await $.command.run({ command: 'sorcery', args: '', origin: { kind: 'composer' as const }, presentation: { isFullscreen: false, columns: 80 } })) as { text?: string }
  const gold1 = Number(/· (\d+) or ·/.exec(res1.text ?? '')?.[1] ?? -1)
  expect(gold1).toBeLessThan(200)
  expect(await hasButton(ui, 'inn-')).toBe(false)
  // the merchant: a potion
  await pressStart(ui, 'town-shop')
  expect(await ui.find({ type: 'Text', text: /En route/ })).toBeFalsy()
  await pressStart(ui, 'buy-potion-')
  // the armory: the hat opened on the road (its buttons were shut) now goes on the head
  await pressStart(ui, 'tab-inventaire-')
  await pressStart(ui, 'equip-2')
  await ui.unmount()
  const res2 = (await $.command.run({ command: 'sorcery', args: '', origin: { kind: 'composer' as const }, presentation: { isFullscreen: false, columns: 80 } })) as { text?: string }
  expect(res2.text).toMatch(/2 potions/)
  expect(res2.text).toMatch(/Équipement porté : .*Chapeau étoilé/)
  expect(Number(/· (\d+) or ·/.exec(res2.text ?? '')?.[1] ?? -1)).toBe(gold1 - 25)

  // the answer comes: back on the road, where it stopped
  s.answer()
  await asking
  await s.clock.advance(100)
  expect(await s.alt()).not.toMatch(/En ville/)
  ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await pressStart(ui, 'tab-boutique-')
  expect(await hasButton(ui, 'buy-potion-')).toBe(false)
  await ui.unmount()
  // the adventure goes on: the next tool is a fight, the prompt ends with its loot
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await s.clock.advance(300)
  expect(await s.alt()).toMatch(/affronte|marche/)
  await $.turn.complete({ reason: 'answer', answer: 'fin', durationMs: 5000, isAborted: false, turnId: 't1' })
  for (let t = 0; t < 30_000; t += 500) await s.clock.advance(500)
  expect(await s.alt()).toMatch(/feu de camp/)
  // between prompts the merchant is open again
  ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await pressStart(ui, 'tab-boutique-')
  expect(await hasButton(ui, 'buy-potion-')).toBe(true)
  await ui.unmount()
  const res3 = (await $.command.run({ command: 'sorcery', args: '', origin: { kind: 'composer' as const }, presentation: { isFullscreen: false, columns: 80 } })) as { text?: string }
  expect(res3.text).toMatch(/en 6 prompts/)
})

test('in play: a permission request sends the hero to town, the fight waits, the tool allowed to run brings him back to it', { timeoutMs: 20_000 }, async ($, on) => {
  const s = await session($, on)
  await $.turn.start({ text: 'go', turnId: 't1' })
  // the engine's order: the call (its fight is queued), its permission dialog, then the run once allowed
  await s.clock.advance(50)
  await $.tool.call({ tool: 'Read', file_path: '/a' })
  await $.tool.call({ tool: 'Bash', command: 'rm -r build' })
  await $.classic.PermissionRequest({ tool_name: 'Bash', tool_input: { command: 'rm -r build' } })
  await s.clock.advance(100)
  expect(await s.alt()).toMatch(/attend un laissez-passer/)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Claude attend ton autorisation/ })).toBeTruthy()
  await ui.unmount()
  // a long wait: the hero stays in town, the queued fight does not play meanwhile
  for (let t = 0; t < 20_000; t += 1000) {
    await s.clock.advance(1000)
    expect(await s.alt()).toMatch(/En ville/)
  }
  await $.tool.run({ tool: 'Bash', command: 'rm -r build', tool_use_id: 'tu-rm' })
  await s.clock.advance(100)
  expect(await s.alt()).not.toMatch(/En ville/)
  // the fight that waited plays now
  let fought = false
  for (let t = 0; t < 8000 && !fought; t += 200) {
    await s.clock.advance(200)
    fought = /affronte/.test(await s.alt())
  }
  expect(fought).toBe(true)
})

test('in play: a question whose dialog also asks permission is still a question', { timeoutMs: 20_000 }, async ($, on) => {
  const s = await session($, on)
  await $.turn.start({ text: 'go', turnId: 't1' })
  s.ask()
  const asking = $.tool.call(QUESTION)
  await s.clock.advance(50)
  await $.classic.PermissionRequest({ tool_name: 'AskUserQuestion', tool_input: {} })
  await s.clock.advance(50)
  expect(await s.alt()).toMatch(/attend des nouvelles/)
  // its run starts the dialog: the question still waits for its answer
  const running = $.tool.run({ tool: 'AskUserQuestion', questions: QUESTION.questions, tool_use_id: 'tu-ask' })
  await s.clock.advance(50)
  expect(await s.alt()).toMatch(/En ville/)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Claude attend ta réponse/ })).toBeTruthy()
  await ui.unmount()
  s.answer()
  await asking
  await running
  await s.clock.advance(50)
  expect(await s.alt()).not.toMatch(/En ville/)
})

test('the pause of 1.4 wins: a question while the adventure is paused leaves the hero by the fire', { timeoutMs: 20_000 }, async ($, on) => {
  const s = await session($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'tab-reglages-off' })
  await ui.press({ key: 'pause-off' })
  await ui.unmount()
  await $.turn.start({ text: 'go', turnId: 't1' })
  s.ask()
  const asking = $.tool.call(QUESTION)
  await s.clock.advance(100)
  expect(await s.alt()).toMatch(/aventure est en pause/)
  s.answer()
  await asking
  await $.turn.complete({ reason: 'answer', answer: 'fin', durationMs: 5000, isAborted: false, turnId: 't1' })
  expect(await s.alt()).toMatch(/aventure est en pause/)
})

test('the town in English: no French word in it', { timeoutMs: 20_000 }, async ($, on) => {
  setLang('en')
  const p = readSave(SAVE) ?? NEW_SAVE
  const town = enterTown(startRoad(), 'ask', 'question', 0)
  expect(tradeLock(startRoad())).toMatch(/On the road/)
  expect(innHeal(startRoad(), p, 20).why).toMatch(/inn is in town/)
  const svg = townSvg(questOf(p), town)
  expect(svg).toMatch(/TOWN/)
  expect(svg).toMatch(/INN/)
  expect(svg).toMatch(/waits for news/)
  expect(/ville|auberge|attend/i.test(svg)).toBe(false)
  void $
  void on
  setLang('fr')
})
