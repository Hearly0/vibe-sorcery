import { expect, mock, test } from 'claude-code/testing'

import type { Quest } from '../types'
import { sceneAlt, sceneSvg } from '../hooks/scene'
import { addItem, BAG_MAX, buildEvent, finalize, heroMax, rarityOdds, restHeal, buyChest, buyOffer, buyPotion, forge, rerollShop, shopOffers, freshRun, NEUTRAL, NEW_SAVE, readSave, sell, spellPool, unequip } from '../hooks/game'

const PANE = {
  plugin: 'vibe-sorcery',
  component: 'Pane',
  requestId: 'vibe-sorcery',
  props: {
    title: 'Vibe Sorcery',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

// A v1 save (one id per piece): it must carry over as worn rare pieces.
const OLD_SAVE = { level: 2, xp: 10, gold: 50, potions: 2, gear: ['baton', 'chapeau', 'couronne'], prompts: 3, kills: 9, bosses: 3, pity: 0, off: [] }

// A v2 save: a worn staff, a spare hat and a spare common coat.
const NEW = {
  ...NEW_SAVE,
  level: 3,
  prompts: 5,
  bag: [
    { uid: 1, base: 'baton', rarity: 'rare' },
    { uid: 2, base: 'chapeau', rarity: 'epique' },
    { uid: 3, base: 'manteau', rarity: 'commun' },
  ],
  worn: { arme: 1, tete: 0, corps: 0, bijou: 0 },
  uid: 4,
}

test('a v1 save carries over and reading a save twice changes nothing', () => {
  const p = readSave(OLD_SAVE)
  expect(p?.bag.map(x => x.base)).toEqual(['baton', 'chapeau', 'couronne'])
  expect(p?.bag.every(x => x.rarity === 'rare')).toBe(true)
  // one piece per slot is worn: the hat, not the crown, both go on the head
  expect(p?.worn).toEqual({ arme: 1, tete: 2, corps: 0, bijou: 0 })
  expect(readSave(p)).toEqual(p)
  expect(readSave(NEW)).toEqual(readSave(readSave(NEW)))
  // a worn uid pointing to the wrong slot is dropped
  expect(readSave({ ...NEW, worn: { arme: 2, tete: 0, corps: 0, bijou: 0 } })?.worn.arme).toBe(0)
})

test('found items go to the bag, a full bag sells them, worn pieces are never sold', () => {
  const prog = readSave(NEW) ?? NEW_SAVE
  const got = addItem(prog, { uid: 0, base: 'orbe', rarity: 'epique' })
  expect(got.kept).toBe(true)
  expect(got.prog.worn.bijou).toBe(4) // its slot was empty: worn at once
  expect(got.prog.uid).toBe(5)
  const full = { ...prog, bag: Array.from({ length: BAG_MAX }, (_, i) => ({ uid: i + 1, base: 'robe', rarity: 'commun' as const })) }
  const sold = addItem(full, { uid: 0, base: 'orbe', rarity: 'legendaire' })
  expect(sold.kept).toBe(false)
  expect(sold.prog.gold).toBe(full.gold + 100)
  expect(sell(prog, [1, 3]).prog.bag.map(x => x.uid)).toEqual([1, 2]) // the worn staff stays
})

test('taking off a piece never leaves the grimoire showing a draw it does not make', () => {
  const prog = { ...(readSave(NEW) ?? NEW_SAVE), off: ['etincelle', 'pew'] }
  const bare = unequip(prog, 1)
  expect(bare.off).toEqual([])
  expect(spellPool(bare).every(x => !bare.off.includes(x.spell.id))).toBe(true)
})

test('the shop takes gold, never more than there is, and the stall holds until bought or refreshed', () => {
  const rich = { ...(readSave(NEW) ?? NEW_SAVE), gold: 1000 }
  const offers = shopOffers(rich)
  expect(offers.length).toBe(3)
  expect(shopOffers({ ...rich, worn: { arme: 0, tete: 0, corps: 0, bijou: 0 } })).toEqual(offers)
  const first = offers[0]
  const b = buyOffer(rich, 0)
  expect(b.ok).toBe(true)
  expect(b.prog.gold).toBe(1000 - (first?.price ?? 0))
  expect(b.prog.bag.length).toBe(4)
  expect(shopOffers(b.prog)[0]?.sold).toBe(true)
  expect(buyOffer(b.prog, 0).ok).toBe(false)
  // a new prompt brings a new stall
  expect(shopOffers({ ...b.prog, prompts: b.prog.prompts + 1 }).some(o => o.sold)).toBe(false)
  expect(rerollShop(b.prog).prog.shop.sold).toEqual([])
  const poor = { ...rich, gold: 10 }
  expect(buyChest(poor).ok).toBe(false)
  expect(buyPotion(poor).prog).toBe(poor)
  expect(buyPotion(rich).prog.potions).toBe(rich.potions + 1)
  // the forge: rare staff to epic for 120 gold
  const f = forge(rich, 1)
  expect(f.prog.bag[0]?.rarity).toBe('epique')
  expect(f.prog.gold).toBe(880)
  expect(forge({ ...rich, gold: 50 }, 1).ok).toBe(false)
  expect(readSave(f.prog)).toEqual(f.prog)
})

test('the shop shows the real odds, and good pieces are rare', () => {
  const odds = rarityOdds()
  expect(odds.map(o => Math.round(o.pct))).toEqual([65, 26, 8, 1])
  expect(Math.round(odds.reduce((n, o) => n + o.pct, 0))).toBe(100)
  // luck from the head piece makes every rarity but the common one likelier
  expect((rarityOdds(0.5)[3]?.pct ?? 0) > (odds[3]?.pct ?? 0)).toBe(true)
})

test('HP carry over: a prompt only rests 20 %, a knock-out costs the dragon piece, the save keeps the HP', () => {
  const prog = readSave(NEW) ?? NEW_SAVE
  const max = heroMax(prog)
  expect(restHeal({ prog, heroHp: 10 })).toBe(Math.round(max * 0.2))
  expect(restHeal({ prog, heroHp: max - 3 })).toBe(3)
  const q: Quest = { phase: 'boss', prog: { ...prog, pity: 5 }, run: { ...freshRun(6), ko: 1 }, ev: null, boss: null, loot: null, diff: NEUTRAL, heroHp: 30, at: 0, steps: 1, nonce: 1, tab: 'combat', pick: 0, log: [] }
  expect(finalize(q, true, 0).loot.items).toEqual([])
  expect(finalize({ ...q, run: { ...q.run, ko: 0 } }, true, 0).loot.items.length).toBe(1)
  expect(readSave({ ...prog, hp: 42 })?.hp).toBe(42)
  expect(readSave(OLD_SAVE)?.hp).toBe(-1)
})

test('a swarm shares exactly the HP of one monster', () => {
  const prog = readSave(NEW) ?? NEW_SAVE
  for (let nonce = 0; nonce < 50; nonce++) {
    const q: Quest = { phase: 'walk', prog, run: freshRun(1), ev: null, boss: null, loot: null, diff: NEUTRAL, heroHp: 80, at: 0, steps: nonce, nonce, tab: 'combat', pick: 0, log: [] }
    const ev = buildEvent(q, 'foe', 'Grep', 'Grep', 0, 1)
    expect(ev.foes.reduce((n, f) => n + f.max, 0)).toBe(ev.foeHp)
    expect(ev.kills).toBe(ev.foes.filter(f => f.dies >= 0).length)
    expect(ev.casts.length).toBeLessThanOrEqual(3)
  }
})

test('the bottom screen draws, its tabs and buttons work, and the save follows', async ($, on) => {
  on('command.register', () => ({ value: { command: 'sorcery' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))
  const clock = mock.clock(on, { now: 1_000_000 })
  mock.store(on, { save: OLD_SAVE })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Edit', file_path: '/x', old_string: 'a', new_string: 'b' })
  await clock.settle()

  for (const surface of ['desktop', 'mobile', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /Niv/ })).toBeTruthy()
    await ui.unmount()
  }

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // the journal shows the fight with the Edit bugs
  expect(await ui.find({ type: 'Text', text: /Bugs? \(Edit\)/ })).toBeTruthy()

  // the grimoire: put a spell to rest, it leaves the draw and the save keeps it
  await ui.press({ key: 'tab-grimoire' })
  expect(await ui.find({ type: 'Text', text: /Boucle ardente/ })).toBeTruthy()
  await ui.press({ key: 'toggle-etincelle' })
  expect(await ui.find({ type: 'Text', text: /Étincelle · au repos/ })).toBeTruthy()

  // the inventory: the old staff is worn, the crown waits in the bag
  await ui.press({ key: 'tab-inventaire' })
  await ui.press({ key: 'slot-arme' })
  expect(await ui.find({ type: 'Text', text: /Débloque : Boucle ardente/ })).toBeTruthy()
  // swap the hat for the crown: its spell joins the grimoire
  await ui.press({ key: 'item-3' })
  await ui.press({ key: 'equip' })
  await ui.press({ key: 'tab-grimoire' })
  expect(await ui.find({ type: 'Text', text: /Filtrage fatal · \d+ %/ })).toBeTruthy()
  // the hat went back to the bag: sell it, then take the staff off
  await ui.press({ key: 'tab-inventaire' })
  await ui.press({ key: 'item-2' })
  await ui.press({ key: 'sell' })
  expect(await ui.find({ type: 'Button', key: 'item-2' })).toBeFalsy()
  await ui.press({ key: 'slot-arme' })
  await ui.press({ key: 'unequip' })
  expect(await ui.find({ type: 'Text', text: /Arme : vide/ })).toBeTruthy()
  // the shop: 50 gold + 15 from the sold rare hat, a potion costs 25
  await ui.press({ key: 'tab-boutique' })
  expect(await ui.find({ type: 'Text', text: /65 or à dépenser/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Commun 65 %/ })).toBeTruthy()
  await ui.press({ key: 'buy-potion' })
  expect(await ui.find({ type: 'Text', text: /40 or à dépenser/ })).toBeTruthy()
  await ui.unmount()
})

test('switching to Claude persists through the save and the pane still draws', async ($, on) => {
  on('command.register', () => ({ value: { command: 'sorcery' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.clock(on, { now: 1_000_000 })
  // a store in memory that keeps what the mod writes
  const kept = new Map<string, unknown>([['save', NEW]])
  on('store.get', (_, e) => ({ value: kept.get(e.key) }))
  on('store.set', (_, e) => {
    kept.set(e.key, e.value)
    return { value: undefined }
  })
  // old saves have no character: the sorcerer
  expect(readSave(NEW)?.hero).toBe('sorcier')
  expect(readSave({ ...NEW, hero: 'gobelin' })?.hero).toBe('sorcier')

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'hero-claude' })
  expect(await ui.find({ type: 'Button', key: 'hero-sorcier' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Niv/ })).toBeTruthy()
  await ui.unmount()

  const saved = readSave(kept.get('save'))
  expect(saved?.hero).toBe('claude')
  expect(readSave(saved)).toEqual(saved)

  // the scene follows the character, every set worn, and stays under the pane's size limit
  for (const worn of [
    { arme: 0, tete: 0, corps: 0, bijou: 0 },
    { arme: 1, tete: 2, corps: 3, bijou: 0 },
  ]) {
    const prog = { ...(saved ?? NEW_SAVE), worn }
    const q: Quest = { phase: 'walk', prog, run: freshRun(1), ev: null, boss: null, loot: null, diff: NEUTRAL, heroHp: heroMax(prog), at: 0, steps: 0, nonce: 1, tab: 'combat', pick: 0, log: [] }
    expect(sceneAlt(q)).toMatch(/Claude marche/)
    const svg = sceneSvg({ ...q, phase: 'event', ev: buildEvent(q, 'foe', 'Bash', 'Bash', 0, 1), at: 1500 })
    expect(svg.length).toBeLessThan(131072)
  }
})
