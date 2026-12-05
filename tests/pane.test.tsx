import { expect, mock, test } from 'claude-code/testing'

const PANE = {
  plugin: 'mage-rpg',
  component: 'Pane',
  requestId: 'mage-rpg',
  props: {
    title: 'Mage RPG',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const SAVE = { level: 2, xp: 10, gold: 50, potions: 2, gear: ['baton'], prompts: 3, kills: 9, bosses: 3, pity: 0, off: [] }

test('the bottom screen draws, its tabs and buttons work, and the save follows', async ($, on) => {
  on('command.register', () => ({ value: { command: 'rpg' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))
  const clock = mock.clock(on, { now: 1_000_000 })
  mock.store(on, { save: SAVE })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Edit', file_path: '/x', old_string: 'a', new_string: 'b' })
  await clock.settle()

  for (const surface of ['desktop', 'mobile', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /Niv/ })).toBeTruthy()
    await ui.unmount()
  }

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // the journal shows the fight with the Edit bug
  expect(await ui.find({ type: 'Text', text: /Bug \(Edit\)/ })).toBeTruthy()

  // the grimoire: put a spell to rest, it leaves the draw and the save keeps it
  await ui.press({ key: 'tab-grimoire' })
  expect(await ui.find({ type: 'Text', text: /Boucle ardente/ })).toBeTruthy()
  await ui.press({ key: 'toggle-etincelle' })
  expect(await ui.find({ type: 'Text', text: /Étincelle · au repos/ })).toBeTruthy()

  // the inventory: inspect the staff
  await ui.press({ key: 'tab-inventaire' })
  await ui.press({ key: 'gear-baton' })
  expect(await ui.find({ type: 'Text', text: /Débloque : Boucle ardente/ })).toBeTruthy()
  await ui.unmount()
})
