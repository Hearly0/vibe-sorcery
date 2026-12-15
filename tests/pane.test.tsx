import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

import type { Quest } from '../types'
import { sceneAlt, sceneSvg } from '../hooks/scene'
import { langOfLocale, setLang } from '../hooks/i18n'
import { addItem, BAG_MAX, book, buildEvent, choosePerk, difficulty, diffLabel, heroPower, hurtHero, setAutoPotion, perkOffer, PERKS, potionHeal, stats, finalize, heroMax, rarityOdds, restHeal, buyChest, buyOffer, buyPotion, forge, rerollShop, shopOffers, freshRun, NEUTRAL, NEW_SAVE, readSave, sell, spellPool, ownedSpells, unequip } from '../hooks/game'

/** What the helpers below need of a mounted pane, whatever its surface. */
type Mounted = {
  find: (q: { type?: string; key?: string }) => Promise<{ text: string; children: unknown[] } | undefined>
  findAll: (q: { type?: string }) => Promise<{ key: string | undefined; text: string; props: Record<string, unknown> }[]>
  press: (t: { key: string }) => Promise<unknown>
}

/** Every string a found element draws, its children's included. */
function allText(node: unknown): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (typeof node !== 'object' || node === null) return ''
  const o = node as { text?: unknown; children?: unknown[] }
  // a Button carries its words in `text`, with no children
  if (Array.isArray(o.children) && o.children.length > 0) return o.children.map(allText).join(' ')
  return typeof o.text === 'string' ? o.text : ''
}

/** A Button's key carries the state its press changes: presses the one whose key starts so. */
async function pressStart(ui: Mounted, prefix: string): Promise<void> {
  const b = (await ui.findAll({ type: 'Button' })).find(x => x.key?.startsWith(prefix))
  expect(b?.key ?? `no button ${prefix}`).toMatch(new RegExp(`^${prefix}`))
  await ui.press({ key: b?.key ?? prefix })
}

/** The number a stats book card shows. */
async function statOf(ui: Mounted, key: string): Promise<number> {
  return Number(/\d+/.exec(allText(await ui.find({ key })))?.[0] ?? -1)
}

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
const OLD_SAVE = { level: 2, xp: 10, gold: 50, potions: 2, gear: ['baton', 'chapeau', 'couronne'], prompts: 3, kills: 9, bosses: 3, pity: 0, off: ['pew'] }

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

// The tests below were written in French: the game draws in French for them (the English test sets its own).
setLang('fr')

/** A store in memory, as every open session shares it (JSON in, JSON out); `other` writes as another session would. */
function memStore(on: Parameters<TestBody>[1], save: unknown) {
  const kept = new Map<string, string>([['save', JSON.stringify(save)]])
  const out = (key: string) => {
    const s = kept.get(key)
    return s === undefined ? undefined : (JSON.parse(s) as unknown)
  }
  on('store.get', (_, e) => ({ value: out(e.key) }))
  on('store.set', (_, e) => {
    kept.set(e.key, JSON.stringify(e.value))
    return { value: undefined }
  })
  return { get: out, other: (key: string, value: unknown) => void kept.set(key, JSON.stringify(value)) }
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

test('every spell owned is in the draw: the resting spells of an old save come back', () => {
  const prog = readSave({ ...NEW, off: ['etincelle', 'pew'] }) ?? NEW_SAVE
  expect('off' in prog).toBe(false)
  expect(spellPool(prog).map(x => x.spell.id).sort()).toEqual(ownedSpells(prog).map(s => s.id).sort())
  const bare = unequip(prog, 1)
  expect(spellPool(bare).reduce((n, x) => n + x.chance, 0)).toBeGreaterThanOrEqual(99)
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
  const q: Quest = { phase: 'boss', prog: { ...prog, pity: 5 }, run: { ...freshRun(6), ko: 1 }, ev: null, boss: null, loot: null, diff: NEUTRAL, heroHp: 30, at: 0, steps: 1, nonce: 1, tab: 'combat', pick: 0, log: [], page: 'sorts', skins: false }
  expect(finalize(q, true, 0).loot.items).toEqual([])
  expect(finalize({ ...q, run: { ...q.run, ko: 0 } }, true, 0).loot.items.length).toBe(1)
  expect(readSave({ ...prog, hp: 42 })?.hp).toBe(42)
  expect(readSave(OLD_SAVE)?.hp).toBe(-1)
})

test('the stats book counts what Claude did, old saves start it at zero', () => {
  // a save from before V2: its counters start now, with the potions it holds as the base
  const old = readSave(OLD_SAVE) ?? NEW_SAVE
  expect(old.count.since).toBe(3)
  expect(old.count.actions).toBe(0)
  expect(readSave(old)).toEqual(old)
  // a prompt with 2 swarms, a chest, a shrine and a thought crystal, one potion found and one KO
  const run = { ...freshRun(4), events: 5, chests: 1, shrines: 1, thoughts: 1, kills: 6, gold: 12, potions: 1, ko: 1 }
  const q: Quest = { phase: 'boss', prog: old, run, ev: null, boss: null, loot: null, diff: NEUTRAL, heroHp: 30, at: 0, steps: 1, nonce: 1, tab: 'combat', pick: 0, log: [], page: 'sorts', skins: false }
  // while the prompt runs, the book already counts it
  const live = book(q)
  expect(live.live).toBe(true)
  expect(live.actions).toBe(4)
  expect(live.swarms).toBe(2)
  expect(live.kills).toBe(9 + 6)
  expect(live.prompts).toBe(4)
  // the end of the prompt rolls it into the save, and the book shows the same numbers, not twice
  const done = finalize(q, false, 0)
  const after = book({ prog: done.prog, run })
  expect(after.live).toBe(false)
  expect(after.actions).toBe(4)
  expect(after.kills).toBe(15)
  expect(after.ko).toBe(1)
  expect(after.retreats).toBe(1)
  // potions drunk are what came in minus what is held: 2 held + 1 found, the hero drank one
  expect(book({ prog: { ...done.prog, potions: 2 }, run }).drunk).toBe(1)
  // the shop counts what it sells
  const rich = { ...done.prog, gold: 500 }
  const pot = buyPotion(rich).prog
  expect(pot.count.potBought).toBe(1)
  expect(pot.count.spent).toBe(25)
  expect(readSave(pot)).toEqual(pot)
})

test('a swarm shares exactly the HP of one monster', () => {
  const prog = readSave(NEW) ?? NEW_SAVE
  for (let nonce = 0; nonce < 50; nonce++) {
    const q: Quest = { phase: 'walk', prog, run: freshRun(1), ev: null, boss: null, loot: null, diff: NEUTRAL, heroHp: 80, at: 0, steps: nonce, nonce, tab: 'combat', pick: 0, log: [], page: 'sorts', skins: false }
    const ev = buildEvent(q, 'foe', 'Grep', 'Grep', 0, 1)
    expect(ev.foes.reduce((n, f) => n + f.max, 0)).toBe(ev.foeHp)
    expect(ev.kills).toBe(ev.foes.filter(f => f.dies >= 0).length)
    expect(ev.casts.length).toBeLessThanOrEqual(4)
  }
})

test('the bottom screen draws, its tabs and buttons work, and the save follows', async ($, on) => {
  on('command.register', () => ({ value: { command: 'sorcery' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.env(on, { LANG: 'fr_FR.UTF-8' })
  on('tool.call', () => ({ result: {} }))
  const clock = mock.clock(on, { now: 1_000_000 })
  mock.store(on, { save: OLD_SAVE })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Edit', file_path: '/x', old_string: 'a', new_string: 'b' })
  await clock.settle()

  for (const surface of ['desktop', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /Niv/ })).toBeTruthy()
    await ui.unmount()
  }
  // the terminal only says where the game is
  const term = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await term.find({ type: 'Text', text: /se joue dans l’app Claude/ })).toBeTruthy()
  expect(await term.find({ type: 'Text', text: /Niv/ })).toBeFalsy()
  await term.unmount()

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // the journal shows the fight with the Edit bugs
  expect(await ui.find({ type: 'Text', text: /Bugs? \(Edit\)/ })).toBeTruthy()

  // the grimoire: spell names and chances only; the code lines stay in the Encyclopedia
  await ui.press({ key: 'tab-grimoire-off' })
  expect(await ui.find({ type: 'Text', text: 'Brasier en chaîne' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /xargs kill/ })).toBeFalsy()
  expect(await ui.find({ type: 'Text', text: /\d+ % de chance/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /puissance/i })).toBeFalsy()
  expect(await ui.find({ type: 'Text', text: /sorts? encore inconnus?/ })).toBeTruthy()
  // no spell can be put to rest any more
  expect((await ui.findAll({ type: 'Button' })).some(b => String(b.key).startsWith('toggle-'))).toBe(false)
  expect(await ui.find({ type: 'Text', text: 'au repos' })).toBeFalsy()

  // the inventory: a character sheet with the four slots, then every piece in a list
  await ui.press({ key: 'tab-inventaire-off' })
  expect((await ui.findAll({ type: 'Svg' })).some(x => x.props.alt === 'Corps vide')).toBe(true)
  expect((await ui.findAll({ type: 'Svg' })).some(x => x.props.alt === 'Bâton runique')).toBe(true)
  // the worn slots have no button; every piece opens from the list, worn ones marked
  expect((await ui.findAll({ type: 'Button' })).some(b => String(b.key).startsWith('slot-'))).toBe(false)
  expect(await ui.find({ type: 'Button', key: 'item-1-shut' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /· porté/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /PV ne remontent/ })).toBeFalsy()
  // a slot's piece opens under the slots; the pressed button is a new one (Fermer), so the pane never scrolls back to it
  await ui.press({ key: 'item-1-shut' })
  expect(await ui.find({ type: 'Text', text: /de dégâts/ })).toBeTruthy()
  // a piece gives stats only, no spell (1.5)
  expect(await ui.find({ type: 'Text', text: /xargs kill/ })).toBeFalsy()
  expect(await ui.find({ type: 'Button', key: 'unequip-1' })).toBeTruthy()
  expect(await ui.find({ type: 'Button', key: 'item-1-shut' })).toBeFalsy()
  expect(await ui.find({ type: 'Button', key: 'item-1-open' })).toBeTruthy()
  // swap the hat for the crown: gear brings no spell any more, but this old save kept for good
  // the spells its pieces gave (the crown's Git spell is known, long before level 14)
  await ui.press({ key: 'item-3-shut' })
  await ui.press({ key: 'equip-3' })
  await ui.press({ key: 'tab-grimoire-off' })
  expect(await ui.find({ type: 'Text', text: 'Retour arrière' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: 'Coup de tonnerre' })).toBeTruthy()
  // the hat went back to the bag: sell it, then take the staff off
  await ui.press({ key: 'tab-inventaire-off' })
  await ui.press({ key: 'item-2-shut' })
  await ui.press({ key: 'sell-2' })
  expect(await ui.find({ type: 'Button', key: 'item-2-shut' })).toBeFalsy()
  await ui.press({ key: 'item-1-shut' })
  await ui.press({ key: 'unequip-1' })
  expect((await ui.findAll({ type: 'Svg' })).some(x => x.props.alt === 'Arme vide')).toBe(true)
  // the shop: 50 gold + 15 from the sold rare hat, a potion costs 25
  await ui.press({ key: 'tab-boutique-off' })
  expect(await ui.find({ type: 'Text', text: /65 or à dépenser/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Commun/ })).toBeTruthy()
  await pressStart(ui, 'buy-potion-')
  expect(await ui.find({ type: 'Text', text: /40 or à dépenser/ })).toBeTruthy()

  // the encyclopedia holds the details: names, code lines, power, area, which piece gives what
  await ui.press({ key: 'tab-encyclopedie-off' })
  expect(await ui.find({ type: 'Text', text: 'Brasier en chaîne' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: 'pgrep mob | head -2 | xargs kill -9' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Puissance ×1,5 · poids 28 · touche 2 monstres/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Appris au niveau 2, ou avant avec 1 page de grimoire/ })).toBeTruthy()
  await ui.press({ key: 'page-objets-off' })
  expect(await ui.find({ type: 'Text', text: /· sort :/ })).toBeFalsy()
  expect(await ui.find({ type: 'Text', text: /Set Compilateur · \+25 % de dégâts/ })).toBeTruthy()
  await ui.press({ key: 'page-raretes-off' })
  expect(await ui.find({ type: 'Text', text: /Légendaire · 1,0 % · bonus ×2,6/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /2 pièces : \+20 PV max/ })).toBeTruthy()
  await ui.press({ key: 'page-monstres-off' })
  expect(await ui.find({ type: 'Text', text: 'Chauves-souris' })).toBeTruthy()
  expect((await ui.findAll({ type: 'Svg' })).some(x => x.props.alt === 'Golem')).toBe(true)
  await ui.press({ key: 'page-pv-off' })
  expect(await ui.find({ type: 'Text', text: /sous 30 %/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Kenney/ })).toBeTruthy()

  // the stats book: the shop counters are there at once
  await ui.press({ key: 'tab-livre-off' })
  expect(await ui.find({ type: 'Text', text: /actions de Claude = |= actions de Claude/ })).toBeTruthy()
  expect(await statOf(ui, 'bk-spent')).toBe(25) // the potion bought
  expect(await statOf(ui, 'bk-sold')).toBe(1) // the hat sold
  // no emoji anywhere: every picture is a pixel icon
  const emoji = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u
  for (const t of await ui.findAll({ type: 'Text' })) expect(emoji.test(t.text)).toBe(false)
  for (const b of await ui.findAll({ type: 'Button' })) expect(emoji.test(allText(b))).toBe(false)
  await ui.unmount()
})

test('the stats book counts a whole prompt: each tool call is an action of Claude', async ($, on) => {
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
  await $.turn.start({ text: 'salut', turnId: 't1' })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.tool.call({ tool: 'Edit', file_path: '/y', old_string: 'a', new_string: 'b' })
  await $.tool.call({ tool: 'Read', file_path: '/x' })
  // each encounter plays its animation before the next one
  for (let i = 0; i < 10; i++) await clock.advance(3000)

  for (const surface of ['desktop', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    await pressStart(ui, 'tab-livre-')
    // live, before the prompt ends: 3 actions = 2 swarms + 1 chest
    expect(await statOf(ui, 'bk-actions')).toBe(3)
    expect(await statOf(ui, 'bk-swarms')).toBe(2)
    expect(await statOf(ui, 'bk-chests')).toBe(1)
    expect(await statOf(ui, 'bk-prompts')).toBe(1)
    await ui.unmount()
  }

  await $.turn.complete({ turnId: 't1', answer: 'ok', durationMs: 1, isAborted: false, reason: 'answer' })
  for (let i = 0; i < 10; i++) await clock.advance(3000)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await pressStart(ui, 'tab-livre-')
  // rolled into the save at the end of the prompt, counted once
  expect(await statOf(ui, 'bk-actions')).toBe(3)
  expect(await statOf(ui, 'bk-bosses')).toBe(1)
  await ui.unmount()

  // every tab and encyclopedia page draws on desktop and on a phone
  for (const surface of ['desktop', 'mobile'] as const) {
    const m = await $.ui.mount({ ...PANE, surface })
    for (const tab of ['combat', 'butin', 'inventaire', 'grimoire', 'boutique', 'livre', 'reglages', 'encyclopedie']) {
      await pressStart(m, `tab-${tab}-`)
      expect(await m.find({ type: 'Text', text: /Niveau \d/ })).toBeTruthy()
    }
    for (const page of ['sorts', 'objets', 'raretes', 'monstres', 'pv']) {
      await pressStart(m, `page-${page}-`)
      expect(await m.find({ type: 'Button', key: `page-${page}-on` })).toBeTruthy()
    }
    // a phone leaves the small repeated icons out, not one picture each
    if (surface === 'mobile') {
      expect((await m.findAll({ type: 'Svg' })).length).toBe(1)
      await pressStart(m, 'tab-livre-')
      expect((await m.findAll({ type: 'Svg' })).length).toBe(1)
      // the inventory keeps only the scene and the four slots
      await pressStart(m, 'tab-inventaire-')
      expect((await m.findAll({ type: 'Svg' })).length).toBe(5)
    }
    await m.unmount()
  }
})

type Seen = { phase: string; hp: number; lair: boolean; move: string }
type Chunk = { kind: 'text' | 'thinking'; text: string } | { kind: 'tool'; name: string }
type Hooks = Parameters<TestBody>
type Harness = { $: Hooks[0]; clock: ReturnType<typeof mock.clock>; seen: Seen[]; look: () => Promise<void>; step: (n: number, chunks: Chunk[], gapMs: number) => Promise<void>; script: (s: { chunks: Chunk[]; gap: number }) => void }

/** A session in a test: the engine beneath, a clock, and what the scene shows sampled at will. */
async function harness($: Hooks[0], on: Hooks[1], env: Record<string, string> = { LANG: 'fr_FR.UTF-8' }, save: unknown = NEW, more: Record<string, unknown> = {}): Promise<Harness> {
  on('command.register', () => ({ value: { command: 'sorcery' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.env(on, env)
  on('tool.call', () => ({ result: {} }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  const clock = mock.clock(on, { now: 2_000_000 })
  mock.store(on, { save, ...more })
  // each step streams the chunks the test hands it, `gap` ms apart
  let script: { chunks: Chunk[]; gap: number } = { chunks: [], gap: 0 }
  on('turn.step', async function* (_, e) {
    let tools = 0
    for (const c of script.chunks) {
      await clock.sleep(script.gap)
      if (c.kind === 'tool') yield { kind: 'tool', index: 9 + tools, id: `tu${tools++}`, name: c.name }
      else yield { kind: c.kind, index: 0, text: c.text }
    }
    yield { kind: 'stop', stopReason: tools > 0 ? 'tool_use' : 'end_turn', usage: null }
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: tools > 0 ? 'tool_use' : 'end_turn', usage: null }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const seen: Seen[] = []
  const look = async () => {
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const svg = await ui.find({ type: 'Svg' })
    await ui.unmount()
    const alt = String(svg?.props.alt ?? '')
    const phase = /Duel contre le wyrm/.test(alt) ? 'boss' : /(Butin|Retraite) du prompt/.test(alt) ? 'loot' : /feu de camp/.test(alt) ? 'camp' : /Le mage marche/.test(alt) ? 'walk' : 'event'
    const move = /le mage lance/.test(alt) ? 'hero' : /crache du feu/.test(alt) ? 'dragon' : ''
    seen.push({ phase, hp: Number(/(\d+) PV restants/.exec(alt)?.[1] ?? -1), lair: String(svg?.props.source ?? '').includes('#0e0614'), move })
  }
  // streams one step while the clock runs, looking at the scene every 200 ms
  const step = async (n: number, chunks: Chunk[], gapMs: number) => {
    script = { chunks, gap: gapMs }
    const run = (async () => {
      for await (const _ of $.turn.step({ turnId: 't1', index: n, model: 'claude', messageCount: 3 })) void _
    })()
    for (let t = 0; t <= chunks.length * gapMs; t += 200) {
      await clock.advance(200)
      await look()
    }
    await run
  }
  return { $, clock, seen, look, step, script: x => (script = x) }
}

const complete = (h: Harness) => h.$.turn.complete({ reason: 'answer', answer: 'fin', durationMs: 5000, isAborted: false, turnId: 't1' })
const text = (n: number): Chunk[] => Array.from({ length: n }, () => ({ kind: 'text', text: 'x'.repeat(300) }))

/** From the dragon's entrance on: boss, then loot in the lair, then the campfire, nothing else, the moves alternating. */
function checkDuel(seen: Seen[]): Seen[] {
  const first = seen.findIndex(s => s.phase === 'boss')
  expect(first).toBeGreaterThanOrEqual(0)
  const after = seen.slice(first)
  const campAt = after.findIndex(s => s.phase === 'camp')
  const fight = campAt < 0 ? after : after.slice(0, campAt)
  expect(fight.every(s => s.phase === 'boss' || s.phase === 'loot')).toBe(true)
  const lootAt = fight.findIndex(s => s.phase === 'loot')
  expect(lootAt).toBeGreaterThan(0)
  expect(fight.slice(lootAt).every(s => s.phase === 'loot')).toBe(true)
  expect(fight.every(s => s.lair)).toBe(true)
  // once the panel is read, the hero sits by the fire, back under the night sky, until the next prompt
  if (campAt >= 0) expect(after.slice(campAt).every(s => s.phase === 'camp' && !s.lair)).toBe(true)
  const duel = after.slice(0, lootAt)
  const hps = [...new Set(duel.map(s => s.hp))]
  expect(hps).toEqual([...hps].sort((a, b) => b - a))
  const moves = duel.map(s => s.move).filter((m, i, a) => m !== '' && m !== a[i - 1])
  expect(moves.every((m, i) => i === 0 || m !== moves[i - 1])).toBe(true)
  expect(moves[0]).toBe('hero')
  return duel
}

test('a long answer: the hero and the dragon trade blows, then boss → loot in the same lair', { timeoutMs: 20_000 }, async ($, on) => {
  const h = await harness($, on)
  await $.turn.start({ text: 'salut', turnId: 't1' })
  await $.tool.call({ tool: 'Edit', file_path: '/x', old_string: 'a', new_string: 'b' })
  // the final answer: a thought, then 1500 characters in five big chunks
  await h.step(1, [{ kind: 'thinking', text: 'hmm' }, ...text(5)], 800)
  await complete(h)
  for (let t = 0; t < 9000; t += 200) {
    await h.clock.advance(200)
    await h.look()
  }
  const duel = checkDuel(h.seen)
  expect(new Set(duel.map(s => s.hp)).size).toBeGreaterThanOrEqual(3)
  expect(duel.some(s => s.move === 'dragon')).toBe(true)
  // the loot panel stays about 4 s, then the campfire until the next message
  const lootAt = h.seen.findIndex(s => s.phase === 'loot')
  for (let t = 0; t < 6000; t += 200) {
    await h.clock.advance(200)
    await h.look()
  }
  const campAt = h.seen.findIndex(s => s.phase === 'camp')
  expect(campAt - lootAt).toBeGreaterThanOrEqual(19)
  expect(campAt - lootAt).toBeLessThanOrEqual(23)
  checkDuel(h.seen)
  expect(h.seen[h.seen.length - 1]?.phase).toBe('camp')
  // the next prompt gets the hero up and walking again
  await $.turn.start({ text: 'encore', turnId: 't2' })
  await h.clock.advance(200)
  await h.look()
  expect(h.seen[h.seen.length - 1]?.phase).not.toBe('camp')
})

test('the app’s way: wrap_up brings the dragon, the duel runs all through the answer, the loot comes at once', { timeoutMs: 20_000 }, async ($, on) => {
  const h = await harness($, on)
  await $.turn.start({ text: 'salut', turnId: 't1' })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await h.clock.advance(5000)
  await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'fait' } as never)
  // the closing message: a thought (no crystal now), then 3000 characters over 10 s
  await h.step(2, [{ kind: 'thinking', text: 'hmm' }, ...text(10)], 1000)
  const before = h.seen.length
  await complete(h)
  for (let t = 0; t < 6000; t += 200) {
    await h.clock.advance(200)
    await h.look()
  }
  const duel = checkDuel(h.seen)
  // several exchanges while the answer streamed, and the HP bar never stuck
  expect(duel.filter((s, i, a) => s.move === 'hero' && a[i - 1]?.move !== 'hero').length).toBeGreaterThanOrEqual(3)
  expect(new Set(duel.map(s => s.hp)).size).toBeGreaterThanOrEqual(4)
  // the answer was long done with its budget: the loot comes right after the turn ends
  expect(h.seen.slice(before, before + 2).some(s => s.phase === 'loot')).toBe(true)
})

test('a long text before tools was not the answer: the dragon leaves and the road comes back', { timeoutMs: 20_000 }, async ($, on) => {
  const h = await harness($, on)
  await $.turn.start({ text: 'salut', turnId: 't1' })
  await h.clock.settle()
  // the step streams while the clock runs; the scene is looked at once it is over
  h.script({ chunks: [...text(2), { kind: 'tool', name: 'Read' }], gap: 400 })
  const run = (async () => {
    for await (const _ of $.turn.step({ turnId: 't1', index: 1, model: 'claude', messageCount: 3 })) void _
  })()
  for (let t = 0; t < 6; t++) await h.clock.advance(200)
  await run
  for (const f of ['/a', '/b']) await $.tool.call({ tool: 'Read', file_path: f })
  for (let t = 0; t < 12000; t += 500) {
    await h.clock.advance(500)
    await h.look()
  }
  const lastBoss = h.seen.map(s => s.phase).lastIndexOf('boss')
  // the reads after it are drawn on the road, not swallowed by a duel that never ends
  expect(h.seen.slice(lastBoss + 1).some(s => s.phase === 'event')).toBe(true)
  expect(h.seen[h.seen.length - 1]?.phase).toBe('walk')
})

test('the Skin button opens the chooser; switching to Claude persists through the save', async ($, on) => {
  on('command.register', () => ({ value: { command: 'sorcery' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.env(on, { LANG: 'fr_FR.UTF-8' })
  mock.clock(on, { now: 1_000_000 })
  // a store in memory that keeps what the mod writes
  const kept = memStore(on, NEW)
  // old saves have no character: the sorcerer
  expect(readSave(NEW)?.hero).toBe('sorcier')
  expect(readSave({ ...NEW, hero: 'gobelin' })?.hero).toBe('sorcier')

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // one Skin button; the chooser shows each skin, the one in play marked
  expect(await ui.find({ type: 'Button', key: 'skin-pick-claude-sorcier' })).toBeFalsy()
  await ui.press({ key: 'skin-shut' })
  expect((await ui.findAll({ type: 'Svg' })).some(x => x.props.alt === 'Claude')).toBe(true)
  expect(await ui.find({ type: 'Text', text: 'en jeu' })).toBeTruthy()
  await ui.press({ key: 'skin-pick-claude-sorcier' })
  // the pick closes the chooser
  expect(await ui.find({ type: 'Button', key: 'skin-shut' })).toBeTruthy()
  await ui.press({ key: 'skin-shut' })
  expect(await ui.find({ type: 'Button', key: 'skin-pick-sorcier-claude' })).toBeTruthy()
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
    const q: Quest = { phase: 'walk', prog, run: freshRun(1), ev: null, boss: null, loot: null, diff: NEUTRAL, heroHp: heroMax(prog), at: 0, steps: 0, nonce: 1, tab: 'combat', pick: 0, log: [], page: 'sorts', skins: false }
    expect(sceneAlt(q)).toMatch(/Claude marche/)
    const svg = sceneSvg({ ...q, phase: 'event', ev: buildEvent(q, 'foe', 'Bash', 'Bash', 0, 1), at: 1500 })
    expect(svg.length).toBeLessThan(131072)
  }
})

test('each level gained gives a choice of 1 upgrade among 3, kept in the save', async ($, on) => {
  // rules: an old save gets one choice per level it already has
  const old = readSave({ ...NEW, perks: undefined, pending: undefined, level: 4 })
  expect(old?.pending).toBe(3)
  const p = { ...NEW_SAVE, level: 2, pending: 1 }
  const offer = perkOffer(p)
  expect(offer.length).toBe(3)
  expect(new Set(offer.map(x => x.id)).size).toBe(3)
  // the offer never changes under the player
  expect(perkOffer(p).map(x => x.id)).toEqual(offer.map(x => x.id))
  // only an offered upgrade, only with a choice waiting
  const notOffered = PERKS.find(x => !offer.some(o => o.id === x.id))?.id ?? ''
  expect(choosePerk(p, notOffered).ok).toBe(false)
  expect(choosePerk({ ...p, pending: 0 }, offer[0]?.id ?? '').ok).toBe(false)
  const took = choosePerk(p, offer[0]?.id ?? '')
  expect(took.ok).toBe(true)
  expect(took.prog.pending).toBe(0)
  expect(took.prog.perks[offer[0]?.id ?? '']).toBe(1)

  // effects
  const strong = { ...NEW_SAVE, perks: { puissance: 2, vitalite: 1, armure: 4, alchimie: 2, portee: 1 } }
  expect(Math.round(heroPower(strong) * 100)).toBe(Math.round(heroPower(NEW_SAVE) * 1.2 * 100))
  expect(heroMax(strong)).toBe(heroMax(NEW_SAVE) + 15)
  expect(Math.round(stats(strong).armor * 100)).toBe(32)
  // the full compilateur set (30 %) plus 4 × 8 % stops at the 60 % cap
  const tank = {
    bag: ['baton', 'capuche', 'cape', 'grimoire'].map((base, i) => ({ uid: i + 1, base, rarity: 'commun' as const })),
    worn: { arme: 1, tete: 2, corps: 3, bijou: 4 },
    perks: { armure: 4 },
  }
  expect(Math.round(stats(tank).armor * 100)).toBe(60)
  expect(stats(strong).area).toBe(1)
  expect(Math.round(potionHeal(strong) * 100)).toBe(80)
  const tired: Quest = { phase: 'walk', prog: { ...NEW_SAVE, perks: { regen: 3 } }, run: freshRun(1), ev: null, boss: null, loot: null, diff: NEUTRAL, heroHp: 10, at: 0, steps: 0, nonce: 1, tab: 'combat', pick: 0, log: [], page: 'sorts', skins: false }
  expect(restHeal(tired)).toBe(Math.round(heroMax(tired.prog) * 0.5))

  // a level gained at the end of a prompt adds a choice
  const q: Quest = { ...tired, prog: { ...NEW_SAVE, xp: 10_000 }, run: { ...freshRun(1), xp: 0 } }
  const end = finalize(q, true, 0)
  expect(end.prog.level).toBeGreaterThan(1)
  expect(end.prog.pending).toBe(end.prog.level - 1)

  // the pane: the 3 buttons show, a press takes the upgrade and saves it
  on('command.register', () => ({ value: { command: 'sorcery' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.env(on, { LANG: 'fr_FR.UTF-8' })
  mock.clock(on, { now: 1_000_000 })
  const waiting = { ...NEW, pending: 2 }
  const kept = memStore(on, waiting)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const first = perkOffer(readSave(waiting) ?? NEW_SAVE)
  for (const x of first) expect(await ui.find({ type: 'Button', key: `perk-${x.id}-3-2` })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /1 parmi 3/ })).toBeTruthy()
  await ui.press({ key: `perk-${first[0]?.id}-3-2` })
  const saved = readSave(kept.get('save'))
  expect(saved?.pending).toBe(1)
  expect(saved?.perks[first[0]?.id ?? '']).toBe(1)
  expect(readSave(saved)).toEqual(saved)
  await ui.unmount()
})

test('the difficulty starts at ×1, a harder prompt hits much harder and pays more', () => {
  expect(difficulty({ week: 0, context: 30, tokens: 0 }).mult).toBe(1.24)
  expect(difficulty({ week: 0, context: 10, tokens: 0 }).mult).toBe(0.98)
  expect(difficulty({ week: 100, context: 100, tokens: 400_000 }).mult).toBe(3)
  const prog = readSave(NEW) ?? NEW_SAVE
  const q: Quest = { phase: 'walk', prog, run: freshRun(1), ev: null, boss: null, loot: null, diff: NEUTRAL, heroHp: 80, at: 0, steps: 1, nonce: 1, tab: 'combat', pick: 0, log: [], page: 'sorts', skins: false }
  const hard: Quest = { ...q, diff: { ...NEUTRAL, mult: 2 } }
  // the same chest and the same win: twice the difficulty pays about 2,8 times the gold and XP
  expect(buildEvent(hard, 'chest', 'Read', 'Read', 0, 1).gold).toBeGreaterThan(2.5 * buildEvent(q, 'chest', 'Read', 'Read', 0, 1).gold)
  expect(finalize(hard, true, 0).loot.xp).toBeGreaterThan(2.5 * finalize(q, true, 0).loot.xp)
  // and the monsters hit harder, the shrine heals a share of max HP
  let soft = 0
  let tough = 0
  for (let n = 0; n < 40; n++) {
    soft += buildEvent({ ...q, nonce: n }, 'foe', 'Bash', 'Bash', 0, 1).hurt
    tough += buildEvent({ ...hard, nonce: n }, 'foe', 'Bash', 'Bash', 0, 1).hurt
  }
  expect(tough).toBeGreaterThan(soft * 2.5)
  // a swarm is no longer one spell: with the starting spells it takes 2 to 4
  let casts = 0
  for (let n = 0; n < 40; n++) casts += buildEvent({ ...q, nonce: n, prog: NEW_SAVE }, 'foe', 'Bash', 'Bash', 0, 1).casts.length
  expect(casts / 40).toBeGreaterThanOrEqual(2.5)
  expect(-buildEvent(q, 'shrine', 'update_plan', 'x', 0, 1).hurt).toBe(Math.round(heroMax(prog) * 0.1))
})

test('two sessions open: the gear chosen in one is kept, the other never puts the old gear back', async ($, on) => {
  on('command.register', () => ({ value: { command: 'sorcery' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.env(on, { LANG: 'fr_FR.UTF-8' })
  on('tool.call', () => ({ result: {} }))
  const clock = mock.clock(on, { now: 1_000_000 })
  const kept = memStore(on, NEW)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  // meanwhile, another session puts the epic hat on and spends gold
  kept.other('save', { ...NEW, worn: { ...NEW.worn, tete: 2 }, gold: 7, hp: -1 })

  // this session fights: its save starts from the other's, the hat stays on
  await $.tool.call({ tool: 'Edit', file_path: '/x', old_string: 'a', new_string: 'b' })
  await clock.settle()
  const after = readSave(kept.get('save'))
  expect(after?.worn.tete).toBe(2)
  expect(after?.gold).toBeGreaterThanOrEqual(7)

  // its pane shows the hat worn, and a change made here builds on it
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'tab-inventaire-off' })
  expect((await ui.findAll({ type: 'Svg' })).some(x => x.props.alt === 'Tête vide')).toBe(false)
  expect(await ui.find({ type: 'Text', text: /· porté/ })).toBeTruthy()
  await ui.press({ key: 'item-1-shut' })
  await ui.press({ key: 'unequip-1' })
  const last = readSave(kept.get('save'))
  expect(last?.worn).toEqual({ arme: 0, tete: 2, corps: 0, bijou: 0 })
  await ui.unmount()
})

// ── English ──────────────────────────────────────────────────────────────────

/** `/sorcery <args>` typed at the prompt. */
const sorcery = (args: string) => ({ command: 'sorcery', args, origin: { kind: 'composer' as const }, presentation: { isFullscreen: false, columns: 80 } })

/** Accented letters and short French words that never belong in an English text. */
const FRENCH = /[àâçéèêëîïôûùœÀÂÇÉÈÊÎÔÛ]|\b(le|la|les|des|du|une|est|avec|pour|dans|sur|PV|niveau|sorts?|objets?|coffres?|vaincus?|butin|boutique|monstres?|équip\w*|porté|vendre|acheter|rien|chance de)\b/i

/** Every text the pane shows: texts, buttons, pictures' descriptions and the scene's own words. */
async function pageWords(ui: Mounted): Promise<string[]> {
  const out: string[] = []
  for (const t of await ui.findAll({ type: 'Text' })) out.push(t.text)
  // the language buttons are each written in their own language, on purpose
  for (const b of await ui.findAll({ type: 'Button' })) out.push(allText(b).trim() === 'Français' ? '' : allText(b))
  for (const s of await ui.findAll({ type: 'Svg' })) {
    out.push(String(s.props.alt ?? ''))
    for (const m of String(s.props.source ?? '').matchAll(/<text[^>]*>([^<]*)<\/text>/g)) out.push(m[1] ?? '')
  }
  return out
}

test('a computer in English plays in English: no French word anywhere the player can see', { timeoutMs: 30_000 }, async ($, on) => {
  const h = await harness($, on, { LANG: 'en_US.UTF-8' }, { ...NEW, pending: 1, gold: 900, potions: 2, hp: 30, bag: [...NEW.bag, { uid: 4, base: 'robe', rarity: 'commun' }, { uid: 5, base: 'orbe', rarity: 'commun' }], uid: 6 })
  const words: string[] = []
  const sweep = async () => {
    for (const surface of ['desktop', 'mobile', 'terminal'] as const) {
      const ui = await $.ui.mount({ ...PANE, surface })
      words.push(...(await pageWords(ui)))
      if (surface === 'desktop') {
        await pressStart(ui, 'skin-')
        words.push(...(await pageWords(ui)))
        await pressStart(ui, 'skin-')
        for (const tab of ['combat', 'butin', 'inventaire', 'grimoire', 'boutique', 'livre', 'reglages', 'encyclopedie']) {
          await pressStart(ui, `tab-${tab}-`)
          words.push(...(await pageWords(ui)))
          if (tab === 'inventaire') {
            await pressStart(ui, 'item-2-')
            words.push(...(await pageWords(ui)))
            await pressStart(ui, 'item-2-')
          }
        }
        for (const page of ['sorts', 'objets', 'raretes', 'monstres', 'pv', 'niveaux']) {
          await pressStart(ui, `page-${page}-`)
          words.push(...(await pageWords(ui)))
        }
        await pressStart(ui, 'tab-combat-')
      }
      await ui.unmount()
    }
  }
  await sweep()
  // a whole prompt: a monster of each kind, a chest, a shrine, a thought, then the dragon and the loot
  await $.turn.start({ text: 'go', turnId: 't1' })
  for (const tool of ['Bash', 'Grep', 'Edit', 'WebFetch', 'Task', 'Read']) {
    await $.tool.call({ tool, command: 'ls' } as never)
    await h.clock.advance(400)
    await sweep()
  }
  await $.tool.call({ tool: 'TodoWrite', todos: [{ content: 'Write the tests', status: 'in_progress' }] } as never)
  await h.clock.advance(400)
  await sweep()
  await h.step(1, [{ kind: 'thinking', text: 'hmm' }, ...text(3)], 600)
  await sweep()
  await complete(h)
  for (let t = 0; t < 20000; t += 500) {
    await h.clock.advance(500)
    if (t % 2000 === 0) await sweep()
  }
  await sweep()
  const res = await $.command.run(sorcery(''))
  words.push(String((res as { text?: string }).text ?? ''))

  const french = [...new Set(words.filter(w => FRENCH.test(w)))]
  expect(french).toEqual([])
  // and it did play in English, through every part of the game
  for (const seen of [/Level \d/, /Shrine/, /Chest \(Read\)/, /VICTORY!|RETREAT/, /DRAGON OF THE ANSWER/, /Mystery chest/, /Power ×/, /\b(Equip|Remove)\b/, /Choose an upgrade/, /Thought crystal|THINKING/, /\d+% chance/]) {
    expect(`${seen}: ${words.some(w => seen.test(w))}`).toBe(`${seen}: true`)
  }
  expect(FRENCH.test('Le mage marche · 3 rencontres')).toBe(true)
  expect(words.some(w => /Language: en \(system locale\)/.test(w))).toBe(true)
  setLang('fr')
})

test('the language: French for any French locale, macOS’s own setting when the locale says nothing, English otherwise', async ($, on) => {
  expect(langOfLocale('fr_FR.UTF-8')).toBe('fr')
  expect(langOfLocale('fr_CA')).toBe('fr')
  expect(langOfLocale('"fr-FR",')).toBe('fr')
  expect(langOfLocale('en_US.UTF-8')).toBe('en')
  expect(langOfLocale('de_DE')).toBe('en')
  expect(langOfLocale('')).toBeUndefined()
  expect(langOfLocale('C')).toBeUndefined()
  expect(langOfLocale('C.UTF-8')).toBeUndefined()

  // no locale variable (the desktop app): macOS says French
  on('command.register', () => ({ value: { command: 'sorcery' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.env(on, {})
  mock.clock(on, { now: 1_000_000 })
  mock.store(on, { save: NEW })
  on('process.run', () => ({ value: { exitCode: 0, stdout: '(\n    "fr-FR",\n    "en-US"\n)\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  let res = (await $.command.run(sorcery(''))) as { text?: string }
  expect(res.text).toMatch(/Langue: fr \(réglage macOS\)/)
  // /sorcery en switches this session to English, /sorcery auto goes back
  res = (await $.command.run(sorcery('en'))) as { text?: string }
  expect(res.text).toMatch(/^The sorcerer · level 3/)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Level 3/ })).toBeTruthy()
  res = (await $.command.run(sorcery('auto'))) as { text?: string }
  expect(res.text).toMatch(/^Le sorcier · niveau 3/)
  expect(await ui.find({ type: 'Text', text: /Niveau 3/ })).toBeTruthy()
  await ui.unmount()
  setLang('fr')
})

test('every upgrade really changes what it says, measured in play before and after', () => {
  const hero = { ...NEW_SAVE, level: 5, potions: 1 }
  const quest = (perks: Record<string, number>, heroHp: number): Quest => {
    const prog = { ...hero, perks }
    return { phase: 'walk', prog, run: freshRun(1), ev: null, boss: null, loot: null, diff: NEUTRAL, heroHp, at: 0, steps: 3, nonce: 11, tab: 'combat', pick: 0, log: [], page: 'sorts', skins: false }
  }
  // what the game itself computes, for one set of upgrades
  const measure = (perks: Record<string, number>) => {
    const full = quest(perks, heroMax({ ...hero, perks }))
    const st = stats(full.prog)
    // a prompt of 40 hordes then the dragon: what the hero takes and what he earns
    let hurt = 0
    let gold = 0
    let xp = 0
    const tools = ['Bash', 'Grep', 'Edit', 'WebFetch']
    for (let s = 0; s < 40; s++) {
      const tool = tools[s % tools.length] ?? 'Bash'
      const ev = buildEvent({ ...full, steps: s }, 'foe', tool, tool, 0, 1)
      hurt += ev.hurt
      gold += ev.gold
      xp += ev.xp
    }
    const end = finalize({ ...full, run: { ...full.run, gold, xp } }, true, 0)
    const low = quest(perks, 5)
    return {
      degats: Math.round(heroPower(full.prog) * 100) / 100,
      pvMax: heroMax(full.prog),
      legendaire: Math.round((rarityOdds(st.luck).find(r => r.id === 'legendaire')?.pct ?? 0) * 100) / 100,
      orDuPrompt: end.loot.gold,
      xpDuPrompt: end.loot.xp,
      degatsSubis40Hordes: hurt,
      reposPv: restHeal(low),
      cibles: st.area,
      pvApresPotion: hurtHero(low, 0).heroHp,
    }
  }
  const before = measure({})
  const expected: Record<string, keyof typeof before> = {
    puissance: 'degats',
    vitalite: 'pvMax',
    chance: 'legendaire',
    avarice: 'orDuPrompt',
    savoir: 'xpDuPrompt',
    armure: 'degatsSubis40Hordes',
    regen: 'reposPv',
    portee: 'cibles',
    alchimie: 'pvApresPotion',
  }
  const rows: string[] = []
  for (const perk of PERKS) {
    const after = measure({ [perk.id]: 1 })
    const key = expected[perk.id] as keyof typeof before
    rows.push(`${perk.id.padEnd(10)} ${key.padEnd(20)} ${String(before[key]).padStart(7)} → ${after[key]}`)
    // the stat it names moves the right way…
    if (perk.id === 'armure') expect(after[key]).toBeLessThan(before[key])
    else expect(after[key]).toBeGreaterThan(before[key])
    // …and nothing else moves, except what follows from it: max HP feeds the HP-based heals,
    // and monsters killed sooner (more damage, more targets) hit back less and pay more
    const follows: Record<string, (keyof typeof before)[]> = {
      vitalite: ['reposPv', 'pvApresPotion', 'degatsSubis40Hordes'],
      puissance: ['degatsSubis40Hordes', 'orDuPrompt', 'xpDuPrompt'],
      portee: ['degatsSubis40Hordes', 'orDuPrompt', 'xpDuPrompt'],
    }
    for (const k of Object.keys(before) as (keyof typeof before)[]) {
      if (k === key) continue
      if (follows[perk.id]?.includes(k)) {
        if (perk.id !== 'vitalite') {
          if (k === 'degatsSubis40Hordes') expect(after[k]).toBeLessThanOrEqual(before[k])
          else expect(after[k]).toBeGreaterThanOrEqual(before[k])
        }
        continue
      }
      expect(`${perk.id} ${k} ${after[k]}`).toBe(`${perk.id} ${k} ${before[k]}`)
    }
  }
  // the table, for a person reading the test run
  ;(globalThis as { console?: { log(s: string): void } }).console?.log(`\nAMÉLIORATION ×1 — avant → après\n${rows.join('\n')}`)
})

test('the input tokens are shown next to the difficulty, the week stays in the formula', () => {
  setLang('fr')
  const d = difficulty({ week: 90, context: 30, tokens: 45_300 })
  expect(diffLabel(d)).toBe('45k tokens en entrée')
  expect(diffLabel(difficulty({ tokens: 4_250 }))).toBe('4,3k tokens en entrée')
  expect(diffLabel(difficulty({ tokens: 820 }))).toBe('820 tokens en entrée')
  // the week still counts: same tokens, a fuller week, a harder prompt
  expect(difficulty({ week: 90, context: 30, tokens: 45_300 }).mult).toBeGreaterThan(difficulty({ week: 10, context: 30, tokens: 45_300 }).mult)
  // not measured: what weighs most, as before
  expect(diffLabel(difficulty({}))).toBe('pas de mesure')
  setLang('en')
  expect(diffLabel(d)).toBe('45k input tokens')
})

test('the Settings tab picks the language and keeps it for the next sessions', async ($, on) => {
  on('command.register', () => ({ value: { command: 'sorcery' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.env(on, { LANG: 'fr_FR.UTF-8' })
  mock.clock(on, { now: 1_000_000 })
  const kept = new Map<string, unknown>([['save', NEW]])
  on('store.get', (_, e) => ({ value: kept.get(e.key) }))
  on('store.set', (_, e) => {
    kept.set(e.key, e.value)
    return { value: undefined }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // the HP and XP bars share one frame
  const bars = await ui.find({ type: 'Box', key: 'bars' })
  expect(bars).toBeTruthy()
  await ui.press({ key: 'tab-reglages-off' })
  expect(await ui.find({ type: 'Button', key: 'lang-auto-on' })).toBeTruthy()
  await ui.press({ key: 'lang-en-off' })
  expect(kept.get('lang')).toBe('en')
  expect(await ui.find({ type: 'Button', key: 'lang-en-on' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Level 3/ })).toBeTruthy()
  await ui.unmount()
  // a new session: the choice holds, even on a French computer
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const res = (await $.command.run({ command: 'sorcery', args: '', origin: { kind: 'composer' as const }, presentation: { isFullscreen: false, columns: 80 } })) as { text?: string }
  expect(res.text).toMatch(/Language: en \(Settings tab\)/)
  // back to automatic: the computer's French again
  const ui2 = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // the tab stays where it was left
  expect(await ui2.find({ type: 'Button', key: 'tab-reglages-on' })).toBeTruthy()
  await ui2.press({ key: 'lang-auto-off' })
  expect(kept.get('lang')).toBe('auto')
  expect(await ui2.find({ type: 'Text', text: /Niveau 3/ })).toBeTruthy()
  await ui2.unmount()
  setLang('fr')
})

test('the pause: prompts change nothing in the game, the hero waits by the fire, and it holds across sessions', { timeoutMs: 20_000 }, async ($, on) => {
  const h = await harness($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'tab-reglages-off' })
  await ui.press({ key: 'pause-off' })
  expect(await ui.find({ type: 'Button', key: 'pause-on' })).toBeTruthy()
  const before = String((await ui.find({ type: 'Svg' }))?.props.alt ?? '')
  expect(before).toMatch(/aventure est en pause/)
  await ui.unmount()
  // a whole prompt while paused: no monster, no dragon, no loot, no prompt counted
  await $.turn.start({ text: 'salut', turnId: 't1' })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.tool.call({ tool: 'Read', file_path: '/x' })
  await complete(h)
  for (let t = 0; t < 8000; t += 500) {
    await h.clock.advance(500)
    await h.look()
  }
  // nothing but the paused camp the whole time: no swarm, no dragon, no loot
  expect(h.seen.length).toBeGreaterThan(10)
  expect(h.seen.every(s => s.phase === 'camp' && !s.lair)).toBe(true)
  const ui2 = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(String((await ui2.find({ type: 'Svg' }))?.props.alt ?? '')).toMatch(/aventure est en pause/)
  const res = (await $.command.run({ command: 'sorcery', args: '', origin: { kind: 'composer' as const }, presentation: { isFullscreen: false, columns: 80 } })) as { text?: string }
  // read back from the store: the save counts no new prompt, and the pause is kept
  expect(res.text).toMatch(/en 5 prompts/)
  expect(res.text).toMatch(/aventure en pause/)
  // back on: the next prompt fights again
  await ui2.press({ key: 'pause-on' })
  expect(await ui2.find({ type: 'Button', key: 'pause-off' })).toBeTruthy()
  await ui2.unmount()
  await $.turn.start({ text: 'go', turnId: 't2' })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await h.clock.advance(400)
  await h.look()
  expect(h.seen[h.seen.length - 1]?.phase).not.toBe('walk')
  setLang('fr')
})

test('hide the scene: only the screen below stays, the Fight tab still tells the story, and it holds across sessions', async ($, on) => {
  on('command.register', () => ({ value: { command: 'sorcery' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.env(on, { LANG: 'fr_FR.UTF-8' })
  mock.clock(on, { now: 1_000_000 })
  const kept = new Map<string, unknown>([['save', NEW]])
  on('store.get', (_, e) => ({ value: kept.get(e.key) }))
  on('store.set', (_, e) => {
    kept.set(e.key, e.value)
    return { value: undefined }
  })
  const scenes = async (ui: { findAll(q: { type: string }): Promise<{ props: Record<string, unknown> }[]> }) => (await ui.findAll({ type: 'Svg' })).filter(n => n.props.isInteractive === true).length
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await scenes(ui)).toBe(1)
  await ui.press({ key: 'tab-reglages-off' })
  await ui.press({ key: 'scene-on' })
  expect(await scenes(ui)).toBe(0)
  expect(await ui.find({ type: 'Button', key: 'scene-off' })).toBeTruthy()
  expect((kept.get('settings') as { scene: boolean }).scene).toBe(false)
  // the Fight tab still says where the hero is
  await ui.press({ key: 'tab-combat-off' })
  expect(await ui.find({ type: 'Text', text: /premier combat|Le mage marche/ })).toBeTruthy()
  await ui.unmount()
  // a new session: still hidden; then shown again
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui2 = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await scenes(ui2)).toBe(0)
  await ui2.press({ key: 'tab-reglages-off' })
  await ui2.press({ key: 'scene-off' })
  expect(await scenes(ui2)).toBe(1)
  await ui2.unmount()
  setLang('fr')
})

test('automatic potions off: the hero keeps them below 30 %, a knock-out gets him back up at 40 %, the switch holds', async ($, on) => {
  const prog = { ...NEW_SAVE, potions: 3 }
  const max = heroMax(prog)
  const q: Quest = { phase: 'walk', prog, run: freshRun(1), ev: null, boss: null, loot: null, diff: NEUTRAL, heroHp: Math.round(max * 0.5), at: 0, steps: 0, nonce: 1, tab: 'combat', pick: 0, log: [], page: 'sorts', skins: false }
  const low = Math.round(max * 0.35)
  // on (the default): falling under 30 % drinks one
  const auto = hurtHero(q, low)
  expect(auto.potions).toBe(2)
  setAutoPotion(false)
  try {
    const kept = hurtHero(q, low)
    expect(kept.potions).toBe(3)
    expect(kept.heroHp).toBe(q.heroHp - low)
    const ko = hurtHero(q, max)
    expect(ko).toEqual({ heroHp: Math.round(max * 0.4), potions: 3, ko: 1 })
  } finally {
    setAutoPotion(true)
  }
  // the switch in Settings is saved and read back by the next session
  on('command.register', () => ({ value: { command: 'sorcery' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.env(on, { LANG: 'fr_FR.UTF-8' })
  mock.clock(on, { now: 1_000_000 })
  const store = new Map<string, unknown>([['save', NEW]])
  on('store.get', (_, e) => ({ value: store.get(e.key) }))
  on('store.set', (_, e) => {
    store.set(e.key, e.value)
    return { value: undefined }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'tab-reglages-off' })
  await ui.press({ key: 'autopot-on' })
  expect((store.get('settings') as { autoPotion: boolean }).autoPotion).toBe(false)
  expect(await ui.find({ type: 'Button', key: 'autopot-off' })).toBeTruthy()
  await ui.press({ key: 'tab-encyclopedie-off' })
  await ui.press({ key: 'page-pv-off' })
  expect(await ui.find({ type: 'Text', text: /Potions automatiques coupées/ })).toBeTruthy()
  await ui.unmount()
  // a new session reads it back from the store
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui2 = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui2.find({ type: 'Text', text: /Potions automatiques coupées/ })).toBeTruthy()
  await ui2.press({ key: 'tab-reglages-off' })
  await ui2.press({ key: 'autopot-off' })
  expect((store.get('settings') as { autoPotion: boolean }).autoPotion).toBe(true)
  await ui2.unmount()
  setAutoPotion(true)
  setLang('fr')
})

test('open at startup off: a new session leaves the pane closed, /sorcery still opens it', async ($, on) => {
  let opened = 0
  on('command.register', () => ({ value: { command: 'sorcery' } }))
  on('ui.open', () => {
    opened += 1
    return { value: { isPlaced: true } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.env(on, { LANG: 'fr_FR.UTF-8' })
  mock.clock(on, { now: 1_000_000 })
  const store = new Map<string, unknown>([['save', NEW]])
  on('store.get', (_, e) => ({ value: store.get(e.key) }))
  on('store.set', (_, e) => {
    store.set(e.key, e.value)
    return { value: undefined }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(opened).toBe(1)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'tab-reglages-off' })
  await ui.press({ key: 'autoopen-on' })
  expect((store.get('settings') as { autoOpen: boolean }).autoOpen).toBe(false)
  expect(await ui.find({ type: 'Text', text: /tape \/sorcery/ })).toBeTruthy()
  await ui.unmount()
  // the next session: no pane by itself
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(opened).toBe(1)
  // the command opens it
  await $.command.run({ command: 'sorcery', args: '', origin: { kind: 'composer' as const }, presentation: { isFullscreen: false, columns: 80 } })
  expect(opened).toBe(2)
  const ui2 = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui2.press({ key: 'autoopen-off' })
  expect((store.get('settings') as { autoOpen: boolean }).autoOpen).toBe(true)
  await ui2.unmount()
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(opened).toBe(3)
  setLang('fr')
})

/** A whole prompt of a wounded hero holding 3 potions, with the settings given; returns what /sorcery says after. */
async function woundedPrompt($: Hooks[0], on: Hooks[1], settings: Record<string, boolean>): Promise<string> {
  const save = { ...NEW, hp: 8, potions: 3, count: { ...NEW.count, potBase: 3 } }
  const h = await harness($, on, { LANG: 'fr_FR.UTF-8' }, save, { settings })
  await $.turn.start({ text: 'go', turnId: 't1' })
  for (let i = 0; i < 6; i++) await $.tool.call({ tool: 'Bash', command: 'ls' })
  await complete(h)
  for (let t = 0; t < 60_000; t += 500) await h.clock.advance(500)
  const res = (await $.command.run({ command: 'sorcery', args: '', origin: { kind: 'composer' as const }, presentation: { isFullscreen: false, columns: 80 } })) as { text?: string }
  return res.text ?? ''
}

test('in play: a wounded hero drinks his potions alone, unless automatic potions are off', { timeoutMs: 30_000 }, async ($, on) => {
  const text = await woundedPrompt($, on, { autoPotion: true })
  expect(text).toMatch(/en 6 prompts/)
  expect(Number(/(\d+) potions bues/.exec(text)?.[1] ?? 0)).toBeGreaterThan(0)
})

test('in play: automatic potions off, the potions stay in the bag through a whole prompt', { timeoutMs: 30_000 }, async ($, on) => {
  const text = await woundedPrompt($, on, { autoPotion: false })
  expect(text).toMatch(/en 6 prompts/)
  expect(text).toMatch(/ 0 potions bues/)
  setLang('fr')
})

test('in play: with the scene hidden, a prompt still plays and counts', { timeoutMs: 30_000 }, async ($, on) => {
  const text = await woundedPrompt($, on, { scene: false })
  expect(text).toMatch(/en 6 prompts/)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.findAll({ type: 'Svg' })).filter(n => n.props.isInteractive === true).length).toBe(0)
  await ui.unmount()
  setLang('fr')
})
