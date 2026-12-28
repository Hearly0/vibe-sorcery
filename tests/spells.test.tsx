import { expect, mock, test } from 'claude-code/testing'

import type { TestBody } from 'claude-code/testing'

import type { Progress, Quest } from '../types'
import { setLang } from '../hooks/i18n'
import { iconById } from '../hooks/icons'
import { sceneSvg } from '../hooks/scene'
import { BASES, buildEvent, duelMove, equip, freshRun, heroMax, heroPower, logLine, NEUTRAL, NEW_SAVE, ownedSpells, readSave, spellPool, summonBoss, takePage } from '../hooks/game'
import { addPage, basePower, damageRange, knownSpells, knows, PAGE_CHANCE, pagesOf, readPages, rollPage, SCHOOLS, spellById, spellDamage, SPELLS, unknownSpells } from '../hooks/spells'

setLang('fr')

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

function quest(prog: Progress, nonce = 1): Quest {
  return { phase: 'walk', prog, run: freshRun(1), ev: null, boss: null, loot: null, diff: NEUTRAL, heroHp: heroMax(prog), at: 0, steps: nonce, nonce, tab: 'combat', pick: 0, log: [], page: 'sorts' }
}

/** Every page of these spells, as the save keeps them. */
function allPages(...ids: string[]): string[] {
  let out: string[] = []
  for (const id of ids) for (let i = 0; i < spellById(id).pages; i++) out = addPage(out, id)
  return out
}

test('incantations are real code: one language per school, short enough for the banner', () => {
  const ids = SPELLS.map(s => s.id)
  expect(new Set(ids).size).toBe(ids.length)
  for (const sp of SPELLS) {
    expect(sp.code.length).toBeLessThanOrEqual(50)
    // every spell keeps its icon (the ids are those of 1.4)
    expect(iconById(`spell:${sp.id}`)).not.toBe('')
    if (sp.school === 'feu') expect(sp.code).toMatch(/\b(kill|pgrep|xargs|killall)\b/)
    if (sp.school === 'glace') expect(sp.code).toMatch(/^(UPDATE|DELETE|SELECT|INSERT|DROP|LOCK)\b.*;$/)
    if (sp.school === 'foudre') expect(sp.code).toMatch(/^(raise|del|return|yield|import)\b/)
    if (sp.school === 'temps') expect(sp.code).toMatch(/^git /)
    expect(SCHOOLS[sp.school].lang).toBeTruthy()
  }
  // the fake ones of 1.4 are gone
  expect(SPELLS.some(s => /print\("pew"\)|λ/.test(s.code))).toBe(false)
  expect(spellById('match').code).toBe('git reset --hard HEAD~1')
  expect(spellById('ycomb').code).toBe('rm -rf ./horde/*')
  // names exist in both languages
  const fr = SPELLS.map(s => s.name)
  setLang('en')
  const en = SPELLS.map(s => s.name)
  setLang('fr')
  expect(new Set(fr).size).toBe(SPELLS.length)
  expect(new Set(en).size).toBe(SPELLS.length)
  expect(en).not.toEqual(fr)
})

test('spells come with the levels; the forbidden one only with its pages', () => {
  expect(knownSpells(1, []).map(s => s.id)).toEqual(['etincelle', 'pew'])
  expect(knownSpells(2, []).length).toBe(3)
  expect(knownSpells(8, []).length).toBe(6)
  expect(knownSpells(14, []).length).toBe(8)
  // never by level
  expect(knows(999, [], spellById('ycomb'))).toBe(false)
  expect(knows(1, allPages('ycomb'), spellById('ycomb'))).toBe(true)
  // pages learn a spell before its level, and not before all of them are found
  expect(knows(1, allPages('liste').slice(1), spellById('liste'))).toBe(false)
  expect(knows(1, allPages('liste'), spellById('liste'))).toBe(true)
  expect(unknownSpells(1, allPages('liste')).some(s => s.id === 'liste')).toBe(false)
  // every known spell is in the draw, and the chances add up
  const p = { ...NEW_SAVE, level: 6, pages: allPages('ycomb') }
  expect(spellPool(p).map(x => x.spell.id)).toEqual(ownedSpells(p).map(s => s.id))
  expect(spellPool(p).reduce((n, x) => n + x.chance, 0)).toBeGreaterThanOrEqual(98)
})

test('equipment gives stats only: wearing a piece adds no spell', () => {
  for (const b of BASES) expect('spell' in b).toBe(false)
  const naked = { ...NEW_SAVE, bag: [{ uid: 1, base: 'couronne', rarity: 'legendaire' as const }], uid: 2 }
  const dressed = equip(naked, 1)
  expect(dressed.worn.tete).toBe(1)
  expect(ownedSpells(dressed)).toEqual(ownedSpells(naked))
  // but a weapon still hits harder
  const armed = { ...NEW_SAVE, bag: [{ uid: 1, base: 'baton', rarity: 'rare' as const }], worn: { arme: 1, tete: 0, corps: 0, bijou: 0 }, uid: 2 }
  expect(heroPower(armed)).toBeGreaterThan(heroPower(NEW_SAVE))
})

test('grimoire pages: only for spells still to learn, never more than they need', () => {
  expect(rollPage(1, [], PAGE_CHANCE, 0)).toBeUndefined()
  const pg = rollPage(1, [], 0, 0)
  expect(pg?.n).toBe(1)
  expect(spellById(pg?.spell ?? '').pages).toBeGreaterThan(0)
  // every page spell, every draw: never one already known by level
  for (let r = 0; r < 1; r += 0.05) {
    const x = rollPage(6, [], 0, r)
    expect(knows(6, [], spellById(x?.spell ?? 'etincelle'))).toBe(false)
  }
  // nothing left to find: no page
  const every = allPages(...SPELLS.map(s => s.id))
  expect(rollPage(1, every, 0, 0.5)).toBeUndefined()
  expect(knownSpells(1, every).length).toBe(SPELLS.length)
  // a page past what the spell needs is not counted twice
  const two = allPages('condition')
  expect(addPage(two, 'condition')).toEqual(two)
  expect(addPage([], 'etincelle')).toEqual([])
  expect(pagesOf(addPage(['liste'], 'liste'), 'liste')).toBe(2)
})

test('chests drop pages: the save keeps them, the journal says so', () => {
  let found = 0
  let prog: Progress = { ...NEW_SAVE }
  for (let n = 0; n < 3000; n++) {
    // twenty levels, 150 chests at each
    prog = { ...prog, level: 1 + Math.floor(n / 150) }
    const ev = buildEvent(quest(prog, n), 'chest', 'Read', 'Read', 0, 1)
    if (!ev.page) continue
    found += 1
    // never the page of a spell more than three levels ahead, nor of the forbidden one before level 18
    expect(prog.level).toBeGreaterThanOrEqual((spellById(ev.page.spell).level ?? 21) - 3)
    expect(ev.page.n).toBe(pagesOf(prog.pages, ev.page.spell) + 1)
    expect(logLine(ev)).toMatch(/page de grimoire : .+ \d\/\d/)
    if (ev.page.n === spellById(ev.page.spell).pages) expect(logLine(ev)).toMatch(/sort appris/)
    prog = takePage(prog, ev.page)
  }
  expect(found).toBeGreaterThan(10)
  expect(knownSpells(20, prog.pages).length).toBe(SPELLS.length)
  // a young hero, however many chests he opens, never learns the whole book
  let young: Progress = { ...NEW_SAVE, level: 7 }
  for (let n = 0; n < 3000; n++) young = takePage(young, buildEvent(quest(young, n), 'chest', 'Read', 'Read', 0, 1).page)
  expect(unknownSpells(7, young.pages).map(s => s.id)).toEqual(['async', 'match', 'ycomb'])
  // a swarm never drops a page
  for (let n = 0; n < 20; n++) expect(buildEvent(quest(NEW_SAVE, n), 'foe', 'Bash', 'Bash', 0, 1).page).toBeUndefined()
})

test('old saves keep the spells their pieces gave, and reading twice changes nothing', () => {
  // v1: one id per piece (the staff, the hat, the crown)
  const v1 = readSave({ level: 2, xp: 10, gold: 50, potions: 2, gear: ['baton', 'chapeau', 'couronne'], prompts: 3, kills: 9, bosses: 3, pity: 0 })
  const ids = ownedSpells(v1 ?? NEW_SAVE).map(s => s.id)
  expect(ids).toContain('boucle')
  expect(ids).toContain('condition')
  expect(ids).toContain('match')
  expect(readSave(v1)).toEqual(v1)
  // v2 (1.4): a bag, an orb kept unworn in it: the forbidden spell is learned
  const v2 = { ...NEW_SAVE, level: 3, bag: [{ uid: 1, base: 'orbe', rarity: 'commun' }], worn: { arme: 0, tete: 0, corps: 0, bijou: 0 }, uid: 2 } as Record<string, unknown>
  delete v2.pages
  const read = readSave(v2)
  expect(ownedSpells(read ?? NEW_SAVE).some(s => s.id === 'ycomb')).toBe(true)
  expect(readSave(read)).toEqual(read)
  // a new save and a 1.5 save start from their own pages, whatever the bag
  expect(readSave(NEW_SAVE)?.pages).toEqual([])
  expect(readSave({ ...NEW_SAVE, bag: [{ uid: 1, base: 'orbe', rarity: 'commun' }], uid: 2 })?.pages).toEqual([])
  // junk in the save is dropped
  expect(readPages(['liste', 'liste', 'liste', 'nope', 3], [])).toEqual(['liste', 'liste'])
  // the level never moves
  expect(v1?.level).toBe(2)
})

test('damage: level, weapon and upgrades, with ±15 % at random', () => {
  expect(basePower(1, 0)).toBe(10)
  expect(basePower(5, 0)).toBe(18)
  expect(basePower(1, 0.5)).toBe(15)
  const fire = spellById('etincelle')
  expect(spellDamage(10, fire, 0)).toBe(9)
  expect(spellDamage(10, fire, 0.5)).toBe(10)
  expect(spellDamage(10, fire, 0.9999)).toBe(11)
  expect(damageRange(100, spellById('ycomb'))).toEqual([425, 575])
  // the same as 1.4 at a given level: (8 + 2 × level) × (1 + bonus)
  const strong = { ...NEW_SAVE, level: 4, perks: { puissance: 2 } }
  expect(Math.round(heroPower(strong) * 100)).toBe(Math.round(16 * 1.2 * 100))
  // a higher level hits harder with the same spell
  const lo = damageRange(heroPower(NEW_SAVE), fire)
  const hi = damageRange(heroPower({ ...NEW_SAVE, level: 10 }), fire)
  expect(hi[0]).toBeGreaterThan(lo[1])
})

test('Git undoes the last attack, the forbidden spell burns the hero too', () => {
  // a hero who knows Hard Reset and the Purge from their pages
  const prog = { ...NEW_SAVE, level: 3, potions: 0, pages: allPages('match', 'ycomb') }
  let undo = 0
  let burn = 0
  for (let n = 0; n < 300; n++) {
    const ev = buildEvent(quest(prog, n), 'foe', 'Bash', 'Bash', 0, 1)
    // what each cast costs adds up to what the event costs, whatever undoes what
    expect(ev.casts.reduce((h, c) => h + (c.hurt ?? 0), 0)).toBe(ev.hurt)
    ev.casts.forEach((c, i) => {
      // a Hard Reset that clears the swarm after the first spell gives back the last bite
      if (c.spell === 'match' && i > 0 && (c.targets ?? []).length > 0 && ev.foes.every(f => f.dies >= 0 && f.dies <= i)) {
        expect(c.hurt ?? 0).toBeLessThanOrEqual(0)
        undo += 1
      }
      // a Purge cast first, that clears the swarm, still costs the hero 4 % of max HP
      if (c.spell === 'ycomb' && i === 0 && ev.foes.every(f => f.dies === 0)) {
        expect(c.hurt ?? 0).toBeGreaterThanOrEqual(Math.round(heroMax(prog) * 0.04) - 1)
        burn += 1
      }
    })
  }
  expect(undo).toBeGreaterThan(0)
  expect(burn).toBeGreaterThan(0)

  // at the dragon: a Hard Reset heals the last breath
  let healed = 0
  for (let n = 0; n < 200; n++) {
    const q = { ...quest(prog, n), heroHp: 30, phase: 'boss' as const }
    const b = { ...summonBoss(q, 0), move: 'dragon' as const, breaths: 1, breath: 7 }
    const after = duelMove({ ...q, boss: b }, 'hero', 1)
    const sp = after.boss?.cast.spell
    if (sp === 'match') {
      expect(after.heroHp).toBe(37)
      healed += 1
    } else if (sp === 'ycomb') expect(after.heroHp).toBe(30 - Math.round(heroMax(prog) * 0.04))
    else expect(after.heroHp).toBe(30)
  }
  expect(healed).toBeGreaterThan(0)
})

test('the grimoire shows the spells known, the pages found and what is left to learn', async ($, on) => {
  on('command.register', () => ({ value: { command: 'sorcery' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.env(on, { LANG: 'fr_FR.UTF-8' })
  mock.clock(on, { now: 1_000_000 })
  mock.store(on, { save: { ...NEW_SAVE, level: 2, pages: ['condition', 'ycomb', 'ycomb'] } })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'tab-grimoire-off' })
  // known: name, chance, damage range, school and language
  expect(await ui.find({ type: 'Text', text: 'Signal de feu' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /\d+ % de chance · \d+ à \d+ dégâts/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: 'Feu · Bash' })).toBeTruthy()
  // to learn: the level, or the pages already found
  expect(await ui.find({ type: 'Text', text: /6 sorts encore inconnus/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: 'Niveau 4 · ou pages 1/2' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: 'Pages seulement, dès le niveau 18 : 2/5' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /3 pages de grimoire trouvées/ })).toBeTruthy()
  // the code lines stay in the Encyclopedia
  expect(await ui.find({ type: 'Text', text: /kill -9/ })).toBeFalsy()
  await ui.press({ key: 'tab-encyclopedie-off' })
  expect(await ui.find({ type: 'Text', text: 'rm -rf ./horde/*' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /S’apprend seulement avec 5 pages de grimoire/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Annule la dernière attaque/ })).toBeTruthy()
  await ui.unmount()
})

/** A store in memory, as every open session shares it (JSON in, JSON out). */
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
  return { get: out }
}

test('in play: the page of a chest goes into the save at once, and the journal says so', { timeoutMs: 20_000 }, async ($, on) => {
  on('command.register', () => ({ value: { command: 'sorcery' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.env(on, { LANG: 'fr_FR.UTF-8' })
  on('tool.call', () => ({ result: {} }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  const clock = mock.clock(on, { now: 1_000_000 })
  const kept = memStore(on, NEW_SAVE)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.start({ text: 'salut', turnId: 't1' })
  let pages: string[] = []
  for (let i = 0; i < 40 && pages.length === 0; i++) {
    await $.tool.call({ tool: 'Read', file_path: `/f${i}` })
    for (let k = 0; k < 3; k++) await clock.advance(3000)
    pages = readSave(kept.get('save'))?.pages ?? []
  }
  // one chest in five holds a page: in 40 chests, at least one
  expect(pages.length).toBe(1)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /page de grimoire : .+ 1\/\d/ })).toBeTruthy()
  await ui.press({ key: 'tab-grimoire-off' })
  expect(await ui.find({ type: 'Text', text: /1 page de grimoire trouvée/ })).toBeTruthy()
  await ui.unmount()
})

test('the three strongest spells are shouted across the screen, the others stay in the bubble', () => {
  const byPower = [...SPELLS].sort((a, b) => b.power - a.power).map(s => s.id)
  expect(SPELLS.filter(s => s.cry).map(s => s.id).sort()).toEqual(byPower.slice(0, 3).sort())
  const q: Quest = { phase: 'event', prog: { ...NEW_SAVE, level: 16 }, run: freshRun(1), ev: null, boss: null, loot: null, diff: NEUTRAL, heroHp: 200, at: 0, steps: 1, nonce: 1, tab: 'combat', pick: 0, log: [], page: 'sorts' }
  const ev = buildEvent(q, 'foe', 'Bash', 'Bash', 0, 1)
  for (const sp of SPELLS) {
    const casts = ev.casts.slice(0, 1).map(c => ({ ...c, spell: sp.id }))
    const swarm = sceneSvg({ ...q, ev: { ...ev, casts } })
    const boss = { ...summonBoss(q, 0), move: 'hero' as const, casts: 1, cast: { spell: sp.id, chance: 0.1, damage: 90 }, dealt: 90 }
    for (const svg of [swarm, sceneSvg({ ...q, phase: 'boss', boss })]) {
      expect(svg.includes('animation:slam')).toBe(sp.cry !== undefined)
      // every beat of the name, or the bubble
      for (const word of sp.cry ? sp.cry.split(/[· ]/) : [sp.name]) expect(svg.includes(`>${word}<`)).toBe(true)
      // the letters are the spell's own name
      if (sp.cry) expect(sp.cry.replaceAll('·', '')).toBe(sp.name.toUpperCase())
    }
  }
})
