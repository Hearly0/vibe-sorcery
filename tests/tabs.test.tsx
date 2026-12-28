import { expect, mock, test } from 'claude-code/testing'

import type { Progress, Quest, Tab } from '../types'
import { freshRun, NEUTRAL, NEW_SAVE } from '../hooks/game'
import { isOpen, looked, tabNews, withNews } from '../hooks/tabs'
import { setLang } from '../hooks/i18n'

const ALL: Tab[] = ['combat', 'butin', 'inventaire', 'grimoire', 'boutique', 'encyclopedie', 'livre', 'reglages']
const openOf = (p: Progress) => ALL.filter(t => isOpen(p, t))
const PANE = {
  plugin: 'vibe-sorcery',
  component: 'Pane',
  requestId: 'vibe-sorcery',
  props: { title: 'Vibe Sorcery', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const

test('a new game has three tabs; each of the others opens when it is of use, and stays', () => {
  expect(openOf(NEW_SAVE)).toEqual(['combat', 'grimoire', 'reglages'])
  const after = (patch: Partial<Progress>) => openOf({ ...NEW_SAVE, ...patch }).filter(t => !isOpen(NEW_SAVE, t))
  expect(after({ prompts: 1 })).toEqual(['butin'])
  expect(after({ bag: [{ uid: 1, base: 'baton', rarity: 'commun' }] })).toEqual(['inventaire'])
  // the only piece sold, the gold spent: the tabs stay
  expect(after({ count: { ...NEW_SAVE.count, items: 1 } })).toEqual(['inventaire'])
  expect(after({ gold: 19 })).toEqual([])
  expect(after({ gold: 20 })).toEqual(['boutique'])
  expect(after({ count: { ...NEW_SAVE.count, spent: 25 } })).toEqual(['boutique'])
  expect(after({ level: 2 })).toEqual(['encyclopedie'])
  // from level 3, whatever an old save holds, everything is there
  expect(openOf({ ...NEW_SAVE, level: 3 })).toEqual(ALL)
})

test('a tab just opened is news once, until it is looked at', () => {
  const q: Quest = { phase: 'walk', prog: NEW_SAVE, run: freshRun(1), ev: null, boss: null, loot: null, diff: NEUTRAL, heroHp: 74, at: 0, steps: 0, nonce: 1, tab: 'combat', pick: 0, log: [], page: 'sorts' }
  const rich = withNews(q, { ...q, prog: { ...NEW_SAVE, gold: 30 } })
  expect(rich.fresh).toEqual(['boutique'])
  const more = withNews(rich, { ...rich, prog: { ...rich.prog, gold: 50, level: 2 } })
  expect(more.fresh).toEqual(['boutique', 'encyclopedie'])
  expect(looked(more.fresh, 'boutique')).toEqual(['encyclopedie'])
  for (const lang of ['fr', 'en'] as const) {
    setLang(lang)
    for (const t of ALL.filter(x => !isOpen(NEW_SAVE, x))) expect(tabNews(t).length).toBeGreaterThan(10)
  }
  setLang('fr')
})

test('in play: a first prompt opens tabs one by one, says so, and a reset closes them again', { timeoutMs: 20_000 }, async ($, on) => {
  on('command.register', () => ({ value: { command: 'sorcery' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.env(on, { LANG: 'fr_FR.UTF-8' })
  on('tool.call', () => ({ result: {} }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  const clock = mock.clock(on, { now: 1_000_000 })
  mock.store(on, {})
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  let ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const tabs = async () => (await ui.findAll({ type: 'Button' })).flatMap(b => (b.key?.startsWith('tab-') ? [b.key.split('-')[1]] : []))
  const buttons = async () => (await ui.findAll({ type: 'Button' })).length
  expect(await tabs()).toEqual(['combat', 'grimoire', 'reglages'])
  // three buttons in all, and the game says how it is played
  expect(await buttons()).toBe(3)
  expect(await ui.find({ type: 'Text', text: /Tu joues en parlant à Claude/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Nouvel onglet/ })).toBeFalsy()
  // no way round to a closed tab
  await ui.press({ key: 'tab-grimoire-off' })
  expect(await buttons()).toBe(3)
  // the skin is in the Settings
  await ui.press({ key: 'tab-reglages-off' })
  await ui.press({ key: 'skin-pick-claude-sorcier' })
  expect(await ui.find({ type: 'Button', key: 'skin-pick-sorcier-claude' })).toBeTruthy()
  // automatic potions off: the inventory is where to drink, so it opens
  await ui.press({ key: 'autopot-on' })
  expect(await tabs()).toContain('inventaire')
  await ui.press({ key: 'autopot-off' })
  expect(await tabs()).toEqual(['combat', 'grimoire', 'reglages'])
  await ui.unmount()

  await $.turn.start({ text: 'salut', turnId: 't1' })
  for (let i = 0; i < 4; i++) await $.tool.call({ tool: 'Bash', command: 'ls' })
  for (let i = 0; i < 12; i++) await clock.advance(3000)
  await $.turn.complete({ turnId: 't1', answer: 'ok', durationMs: 1, isAborted: false, reason: 'answer' })
  for (let i = 0; i < 12; i++) await clock.advance(3000)
  ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Button', key: 'tab-butin-on' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Nouvel onglet : Butin/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Tu joues en parlant/ })).toBeFalsy()
  await ui.press({ key: 'tab-butin-on' })
  expect(await ui.find({ type: 'Text', text: /Nouvel onglet : Butin/ })).toBeFalsy()
  await ui.unmount()

  // started over with a closed tab on screen: back to the fight, three tabs
  await $.command.run({ command: 'sorcery', args: 'reset oui' } as never)
  ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await tabs()).toEqual(['combat', 'grimoire', 'reglages'])
  expect(await ui.find({ type: 'Button', key: 'tab-combat-on' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Nouvel onglet/ })).toBeFalsy()
  await ui.unmount()
})
