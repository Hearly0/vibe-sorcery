import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

import type { BiomeTrack, Foe, Quest } from '../types'
import { ALL_BIOME_FOES, BIOME_FOES, BIOME_SHARE, biomeFoe, biomeView, biomeVote, enterBiome, IDLE_MS, MIN_MS, START, stepBiome, trackOf } from '../hooks/biomes'
import { buildEvent, foeName, FOE_STATS, freshRun, heroMax, NEUTRAL, NEW_SAVE, SWARM } from '../hooks/game'
import { foeIcon, iconById, miscIcon } from '../hooks/icons'
import { setLang } from '../hooks/i18n'
import { biomeName, sceneAlt, sceneSvg } from '../hooks/scene'

// ── v1.6 "Le monde bouge": biomes that follow what Claude does ──────────────

const PANE = {
  plugin: 'vibe-sorcery',
  component: 'Pane',
  requestId: 'vibe-sorcery',
  props: { title: 'Vibe Sorcery', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const

const CLASSIC: Foe[] = ['slime', 'bat', 'bug', 'ghost', 'golem']
/** Colours only each backdrop draws: the Code Flux's void, the jungle's sky, the castle's sky, the duel's lair sky. */
const MARK = { code: '#05030a', jungle: '#08102a', castle: '#0c0820', lair: '#0e0614', night: '#0a0e2a' }

const T = 5_000_000
const quest = (over: Partial<Quest> = {}): Quest => ({
  phase: 'walk',
  prog: { ...NEW_SAVE, prompts: 4 },
  run: freshRun(4),
  ev: null,
  boss: null,
  loot: null,
  diff: NEUTRAL,
  heroHp: heroMax(NEW_SAVE),
  at: T,
  steps: 20,
  nonce: 3,
  tab: 'combat',
  pick: 0,
  log: [],
  page: 'sorts',
  ...over,
})
const settled = (id: BiomeTrack['id']): BiomeTrack => ({ id, from: id, at: 1, n: 5, quiet: 0, lastAt: 1 })

setLang('fr')

test('each tool votes for the biome of what Claude does', () => {
  expect(biomeVote('Edit')).toBe('code')
  expect(biomeVote('Write')).toBe('code')
  expect(biomeVote('MultiEdit')).toBe('code')
  expect(biomeVote('NotebookEdit')).toBe('code')
  expect(biomeVote('WebSearch')).toBe('jungle')
  expect(biomeVote('WebFetch')).toBe('jungle')
  expect(biomeVote('mcp__x__firecrawl_search')).toBe('jungle')
  expect(biomeVote('mcp__Claude_Browser__navigate')).toBe('jungle')
  // local reads and searches keep the default scenery
  for (const t of ['Bash', 'Read', 'Grep', 'Glob', 'ToolSearch', 'Task']) expect(biomeVote(t)).toBe('default')
  // plan mode, or a plan laid out anew, is the castle; moving a plan along does not vote
  expect(biomeVote('EnterPlanMode')).toBe('castle')
  expect(biomeVote('ExitPlanMode')).toBe('castle')
  expect(biomeVote('mcp__ccd_turn__update_plan', { items: [{ content: 'a', status: 'in_progress' }, { content: 'b', status: 'pending' }] })).toBe('castle')
  expect(biomeVote('mcp__ccd_turn__update_plan', { advance: true })).toBe(null)
  expect(biomeVote('TodoWrite', { todos: [{ content: 'a', status: 'completed' }, { content: 'b', status: 'in_progress' }] })).toBe(null)
  // the dragon and thinking do not vote
  expect(biomeVote('mcp__ccd_turn__wrap_up')).toBe(null)
  expect(biomeVote('')).toBe(null)
})

test('a biome holds a while: no switch at every small tool, an edit loop stays in the Code Flux', () => {
  // a new game switches at once
  let t = stepBiome(undefined, 'code', 1000)
  expect(t.id).toBe('code')
  expect(t.from).toBe('default')
  // too soon to leave, however hard the jungle votes
  t = stepBiome(t, 'jungle', 2000)
  t = stepBiome(t, 'jungle', 3000)
  expect(t.id).toBe('code')
  // Edit, Bash, Edit, Bash…: the Code Flux holds
  for (let i = 0; i <= 10; i++) t = stepBiome(t, i % 2 ? 'default' : 'code', 10_000 + i * 3000)
  expect(t.id).toBe('code')
  // three other votes in a row once settled: back to the default scenery
  t = stepBiome(t, 'default', 50_000)
  t = stepBiome(t, 'default', 53_000)
  expect(t.id).toBe('code')
  t = stepBiome(t, 'default', 56_000)
  expect(t.id).toBe('default')
  expect(t.from).toBe('code')
  // a themed vote, once settled, moves at once
  t = stepBiome(t, 'default', 60_000)
  t = stepBiome(t, 'default', 63_000)
  t = stepBiome(t, 'jungle', 56_000 + Math.max(MIN_MS, 8000))
  expect(t.id).toBe('jungle')
  // a long time without a vote of its own: one default vote is enough
  t = stepBiome(t, 'jungle', 70_000)
  t = stepBiome(t, 'jungle', 71_000)
  t = stepBiome(t, 'default', 71_000 + IDLE_MS)
  expect(t.id).toBe('default')
  // no vote changes nothing
  expect(stepBiome(t, null, 999_999)).toEqual(t)
  // the default scenery never holds: just back to it (the camp), the first edit still brings the Code Flux
  const camp = enterBiome({ ...START, id: 'castle', at: 1, n: 9 }, 'default', 100_000, false)
  expect(camp).toEqual({ id: 'default', from: 'default', at: 100_000, n: 0, quiet: 0, lastAt: 100_000 })
  expect(stepBiome(camp, 'code', 100_001).id).toBe('code')
  // forced entries ignore the hold
  expect(enterBiome(stepBiome(undefined, 'code', 5), 'castle', 6).id).toBe('castle')
})

test('a state from before 1.6 reads as the default scenery, garbage too', () => {
  expect(trackOf(undefined)).toEqual(START)
  expect(trackOf(null)).toEqual(START)
  expect(trackOf({ id: 'lava', from: 3, at: 'x' } as unknown as BiomeTrack)).toEqual({ ...START })
  expect(biomeName(quest())).toBe('Forêt')
  expect(biomeName(quest({ biome: settled('jungle') }))).toBe('Jungle')
  // the crossfade lasts a moment, then only the new biome is drawn
  expect(biomeView({ ...settled('jungle'), from: 'default', at: T - 500 }, T, false).from).toBe('default')
  expect(biomeView({ ...settled('jungle'), from: 'default', at: T - 5000 }, T, false).from).toBe(null)
  // the duel is always in the castle
  expect(biomeView(settled('code'), T, true).id).toBe('castle')
})

test('every new monster is whole: stats, swarm, names in both languages, sprite, icon', () => {
  expect(ALL_BIOME_FOES.length).toBe(8)
  for (const b of ['code', 'jungle', 'castle'] as const) expect(BIOME_FOES[b].length).toBeGreaterThanOrEqual(2)
  const chest = miscIcon('chest')
  const lo = Math.min(...CLASSIC.map(f => FOE_STATS[f].hp))
  const hi = Math.max(...CLASSIC.map(f => FOE_STATS[f].hp))
  for (const f of ALL_BIOME_FOES) {
    const s = FOE_STATS[f]
    // in the range of the classic five: no new balance
    expect(s.hp).toBeGreaterThanOrEqual(lo)
    expect(s.hp).toBeLessThanOrEqual(hi)
    expect(s.atk).toBeGreaterThanOrEqual(3)
    expect(s.atk).toBeLessThanOrEqual(8)
    expect(s.gold).toBeGreaterThanOrEqual(1)
    expect(s.gold).toBeLessThanOrEqual(6)
    const [a, z] = SWARM[f]
    expect(a).toBeGreaterThanOrEqual(1)
    expect(z).toBeGreaterThanOrEqual(a)
    // names, one and many, in French and in English
    setLang('en')
    const en = [foeName(f), foeName(f, 3)]
    setLang('fr')
    const fr = [foeName(f), foeName(f, 3)]
    for (const n of [...en, ...fr]) expect(n.length).toBeGreaterThan(2)
    expect(fr[1]).not.toBe(fr[0])
    // its own icon, never the chest's fallback
    expect(foeIcon(f)).not.toBe(chest)
    expect(iconById(`foe:${f}`)).toBe(foeIcon(f))
    // its sprite is drawn in a fight
    const ev = { kind: 'foe' as const, foe: f, label: 'Edit', casts: [], foeHp: 30, foes: [{ max: 30, dies: -1 }], kills: 0, killed: false, hurt: 0, gold: 0, xp: 0, potion: false, item: null, at: T - 1500, speed: 1 }
    const svg = sceneSvg(quest({ phase: 'event', ev, biome: settled('code') }))
    expect(svg.length).toBeGreaterThan(sceneSvg(quest({ biome: settled('code') })).length + 400)
  }
})

test('the swarms: a themed biome brings its own monsters two times in three, the default one never', () => {
  const q = quest({ prog: { ...NEW_SAVE, level: 3 } })
  // nothing changes without a biome: the same swarm as before 1.6
  for (let n = 0; n < 40; n++) {
    const a = buildEvent({ ...q, nonce: n }, 'foe', 'Edit', 'Edit', T, 1)
    const b = buildEvent({ ...q, nonce: n, biome: settled('default') }, 'foe', 'Edit', 'Edit', T, 1)
    expect(b).toEqual(a)
    expect(a.foe).toBe('bug')
  }
  for (const id of ['code', 'jungle', 'castle'] as const) {
    let own = 0
    const seen = new Set<Foe>()
    for (let n = 0; n < 300; n++) {
      const ev = buildEvent({ ...q, nonce: n, biome: settled(id) }, 'foe', 'Bash', 'Bash', T, 1)
      if ((BIOME_FOES[id] as readonly Foe[]).includes(ev.foe)) {
        own++
        seen.add(ev.foe)
      } else expect(ev.foe).toBe('slime')
      // a swarm of a new monster still shares exactly one monster's HP
      expect(ev.foes.reduce((s, f) => s + f.max, 0)).toBe(ev.foeHp)
    }
    expect(own / 300).toBeGreaterThan(BIOME_SHARE - 0.12)
    expect(own / 300).toBeLessThan(BIOME_SHARE + 0.12)
    expect(seen.size).toBe(BIOME_FOES[id].length)
  }
  expect(biomeFoe(undefined, 0, 0)).toBe(undefined)
})

test('the scene draws each biome, fades from one to the next, and keeps the lair for the duel only', () => {
  const plain = sceneSvg(quest())
  expect(plain).toContain(MARK.night)
  expect(plain).not.toContain('bm-in ')
  for (const id of ['code', 'jungle', 'castle'] as const) {
    const s = sceneSvg(quest({ biome: settled(id) }))
    expect(s).toContain(MARK[id])
    // the lair's sky is the duel's alone: tests and the player read it as "the dragon is here"
    expect(s).not.toContain(MARK.lair)
    expect(sceneAlt(quest({ biome: settled(id) }))).toMatch(/Le mage marche dans (le Flux de code|la jungle|le château)\./)
  }
  // halfway through a switch: both drawn, the new one fading in
  const mid = sceneSvg(quest({ biome: { ...settled('jungle'), from: 'code', at: T - 600 } }))
  expect(mid).toContain(MARK.code)
  expect(mid).toContain(MARK.jungle)
  expect(mid).toContain('bm-in ')
  // the duel: the castle under the lair's sky, whatever the road was
  const q = quest({ biome: settled('code') })
  const duel = sceneSvg({ ...q, phase: 'boss', boss: { hp: 100, max: 120, cast: { spell: 'etincelle', chance: 50, damage: 5 }, casts: 1, at: T - 3000, move: 'intro', breaths: 0, breath: 0 } })
  expect(duel).toContain(MARK.lair)
  expect(duel).not.toContain(MARK.code)
  // the camp after it: straight back to the default scenery (no crossfade left drawn while the hero rests), never the lair
  const camp = sceneSvg(quest({ phase: 'camp', biome: enterBiome(settled('castle'), 'default', T, false) }))
  expect(camp).not.toContain(MARK.lair)
  expect(camp).not.toContain(MARK.castle)
  expect(camp).toContain(MARK.night)
  // at the camp the land stands still: no layer scrolls
  expect(sceneSvg(quest({ phase: 'camp', biome: settled('jungle') }))).not.toMatch(/animation:scroll48/)
})

/** A session in a test, with a store in memory and the clock in hand. */
async function session($: Parameters<TestBody>[0], on: Parameters<TestBody>[1], env: Record<string, string>, settings?: unknown) {
  on('command.register', () => ({ value: { command: 'sorcery' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.env(on, env)
  on('tool.call', () => ({ result: {} }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  const clock = mock.clock(on, { now: 3_000_000 })
  // each step streams what the test scripts, `gap` ms apart
  let script: { chunks: ({ kind: 'text'; text: string } | { kind: 'tool'; name: string })[]; gap: number } = { chunks: [], gap: 0 }
  on('turn.step', async function* (_, e) {
    let n = 0
    for (const c of script.chunks) {
      await clock.sleep(script.gap)
      if (c.kind === 'tool') yield { kind: 'tool', index: 9 + n, id: `tu${n++}`, name: c.name }
      else yield { kind: 'text', index: 0, text: c.text }
    }
    yield { kind: 'stop', stopReason: n > 0 ? 'tool_use' : 'end_turn', usage: null }
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: n > 0 ? 'tool_use' : 'end_turn', usage: null }
  })
  mock.store(on, { save: { ...NEW_SAVE, level: 3, prompts: 2 }, ...(settings ? { settings } : {}) })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const look = async () => {
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const svg = (await ui.findAll({ type: 'Svg' })).find(n => String(n.props.source).includes('id="frame"'))
    const chip = await ui.find({ key: 'now' })
    await ui.unmount()
    return { alt: String(svg?.props.alt ?? ''), source: String(svg?.props.source ?? ''), chip: JSON.stringify(chip ?? '') }
  }
  /** Calls the tools one by one, each played out on the road before the next. */
  const tools = async (list: { tool: string; [k: string]: unknown }[]) => {
    for (const t of list) {
      await $.tool.call(t as never)
      for (let i = 0; i < 14; i++) await clock.advance(500)
    }
  }
  /** Streams one step of the turn while the clock runs. */
  const step = async (chunks: typeof script.chunks, gap: number) => {
    script = { chunks, gap }
    const run = (async () => {
      for await (const _ of $.turn.step({ turnId: 't1', index: 1, model: 'claude', messageCount: 3 })) void _
    })()
    for (let t = 0; t <= chunks.length * gap + 400; t += 200) await clock.advance(200)
    await run
  }
  return { clock, look, tools, step }
}

test('in play: edits bring the Code Flux, the web the jungle, a new plan the castle, the duel the castle, the camp the plains', { timeoutMs: 30_000 }, async ($, on) => {
  const s = await session($, on, { LANG: 'fr_FR.UTF-8' })
  await $.turn.start({ text: 'salut', turnId: 't1' })
  await s.tools([{ tool: 'Edit', file_path: '/a', old_string: 'a', new_string: 'b' }, { tool: 'Edit', file_path: '/a', old_string: 'b', new_string: 'c' }])
  let v = await s.look()
  expect(v.alt).toMatch(/Le mage marche dans le Flux de code/)
  expect(v.source).toContain(MARK.code)
  // one search on the web is not enough before the Code Flux has held three votes; the next one is
  await s.tools([{ tool: 'Edit', file_path: '/a', old_string: 'c', new_string: 'd' }, { tool: 'WebSearch', query: 'x' }])
  v = await s.look()
  expect(v.alt).toMatch(/dans la jungle/)
  expect(v.source).toContain(MARK.jungle)
  // a plan laid out anew: the castle
  await s.tools([{ tool: 'WebFetch', url: 'https://x' }, { tool: 'WebFetch', url: 'https://y' }, { tool: 'mcp__ccd_turn__update_plan', items: [{ content: 'Écrire', status: 'in_progress' }] }])
  v = await s.look()
  expect(v.alt).toMatch(/dans le château/)
  // the journal names the biomes' monsters like the others
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const all = JSON.stringify(await ui.findAll({ type: 'Text' }))
  expect(all).toMatch(/Glitch|Conflit|Boucle infinie|Pop-up|Liane|Araignée|Gargouille|Chevalier/)
  // the encyclopedia lists them, each with its picture
  await ui.press({ key: 'tab-encyclopedie-off' })
  await ui.press({ key: 'page-monstres-off' })
  expect(await ui.find({ type: 'Text', text: 'Chevaliers obsolètes' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /au cœur de la jungle/ })).toBeTruthy()
  expect((await ui.findAll({ type: 'Svg' })).some(x => x.props.alt === 'Glitch')).toBe(true)
  await ui.unmount()
  // the answer: the duel in the castle, then the campfire back on the plains
  await $.turn.complete({ turnId: 't1', answer: 'fin', durationMs: 1, isAborted: false, reason: 'answer' })
  for (let i = 0; i < 4; i++) await s.clock.advance(500)
  v = await s.look()
  expect(v.source).toContain(MARK.lair)
  for (let i = 0; i < 30; i++) await s.clock.advance(500)
  v = await s.look()
  expect(v.alt).toMatch(/feu de camp/)
  expect(v.source).not.toContain(MARK.lair)
  expect(v.source).not.toContain(MARK.castle)
})

test('in play: the next prompt, fresh from the campfire, the first edit brings the Code Flux at once', { timeoutMs: 30_000 }, async ($, on) => {
  const s = await session($, on, { LANG: 'fr_FR.UTF-8' })
  await $.turn.start({ text: 'salut', turnId: 't1' })
  await s.tools([{ tool: 'WebSearch', query: 'x' }])
  await $.turn.complete({ turnId: 't1', answer: 'fin', durationMs: 1, isAborted: false, reason: 'answer' })
  for (let i = 0; i < 30; i++) await s.clock.advance(500)
  expect((await s.look()).alt).toMatch(/feu de camp/)
  await $.turn.start({ text: 'encore', turnId: 't2' })
  await s.tools([{ tool: 'Edit', file_path: '/a', old_string: 'a', new_string: 'b' }])
  const v = await s.look()
  expect(v.alt).toMatch(/Le mage marche dans le Flux de code/)
  expect(v.source).toContain(MARK.code)
})

test('in play: a dragon sent back (its text was not the answer) leaves the road where it was, not in the castle', { timeoutMs: 30_000 }, async ($, on) => {
  const s = await session($, on, { LANG: 'fr_FR.UTF-8' })
  await $.turn.start({ text: 'salut', turnId: 't1' })
  await s.tools([{ tool: 'Edit', file_path: '/a', old_string: 'a', new_string: 'b' }])
  // a long text, then a tool: the dragon came, then goes back
  await s.step([{ kind: 'text', text: 'x'.repeat(300) }, { kind: 'text', text: 'x'.repeat(300) }, { kind: 'tool', name: 'Edit' }], 400)
  await s.tools([{ tool: 'Edit', file_path: '/a', old_string: 'b', new_string: 'c' }])
  for (let i = 0; i < 14; i++) await s.clock.advance(500)
  // the dragon did come, and went back
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(JSON.stringify(await ui.findAll({ type: 'Text' }))).toMatch(/Le wyrm se retire/)
  await ui.unmount()
  const v = await s.look()
  expect(v.alt).toMatch(/Le mage marche dans le Flux de code/)
  expect(v.source).not.toContain(MARK.castle)
  expect(v.source).not.toContain(MARK.lair)
})

test('in play: with the scene hidden the road still changes, and the Fight tab says where the hero is', { timeoutMs: 30_000 }, async ($, on) => {
  const s = await session($, on, { LANG: 'fr_FR.UTF-8' }, { scene: false, autoPotion: true, autoOpen: true })
  await $.turn.start({ text: 'salut', turnId: 't1' })
  await s.tools([{ tool: 'Edit', file_path: '/a', old_string: 'a', new_string: 'b' }])
  for (let i = 0; i < 10; i++) await s.clock.advance(500)
  const v = await s.look()
  expect(v.source).toBe('')
  expect(v.chip).toMatch(/Le mage marche · Flux de code/)
})

test('in English: the biomes and their monsters have English names', { timeoutMs: 30_000 }, async ($, on) => {
  const s = await session($, on, { LANG: 'en_US.UTF-8' })
  await $.turn.start({ text: 'hi', turnId: 't1' })
  await s.tools([{ tool: 'WebSearch', query: 'x' }])
  for (let i = 0; i < 10; i++) await s.clock.advance(500)
  const v = await s.look()
  expect(v.alt).toMatch(/walks on through the jungle/)
  expect(v.chip).toMatch(/· Jungle ·/)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'tab-encyclopedie-off' })
  await ui.press({ key: 'page-monstres-off' })
  const words = JSON.stringify(await ui.findAll({ type: 'Text' }))
  expect(words).toMatch(/Deprecated Knights/)
  expect(words).toMatch(/Come from any tool in the jungle/)
  expect(words).not.toMatch(/Chevalier|Gargouille|Liane|Araignée|Boucle infinie|Conflit|château|jungle \(quand/)
  await ui.unmount()
  setLang('fr')
})

test('no scene goes past the size the pane accepts, a crossfade under a full swarm included', { timeoutMs: 20_000 }, () => {
  // the pane refuses an Svg over 131072 characters; 1.6.0 went past it on every road between the plains and the jungle
  const bag = (['baton', 'chapeau', 'cape', 'amulette'] as const).map((base, i) => ({ uid: i + 1, base, rarity: 'rare' as const }))
  const prog = { ...NEW_SAVE, prompts: 10, level: 14, bag, worn: { arme: 1, tete: 2, corps: 3, bijou: 4 }, uid: 5 }
  const ids = ['default', 'code', 'jungle', 'castle'] as const
  let max = 0
  for (const from of ids)
    for (const id of ids)
      for (const foe of Object.keys(FOE_STATS) as Foe[])
        for (let nonce = 1; nonce <= 6; nonce++) {
          // the sky changes with the hour: each draw is at another one
          const now = T + nonce * 199_853_000
          const q = quest({ prog, at: now, nonce, biome: { id, from, at: now - 100, n: 1, quiet: 0, lastAt: now },
            // three familiars beside the hero, one of them just called
            mates: ['a', 'b', 'c'].map((m, i) => ({ id: m, from: 'agent' as const, slot: i, at: now - i * 4000, acts: 3, light: 1, coins: 0 })) })
          max = Math.max(max, sceneSvg({ ...q, phase: 'event', ev: buildEvent(q, 'foe', 'WebFetch', 'WebFetch', now, 1, foe) }).length)
        }
  expect(max).toBeGreaterThan(60_000)
  expect(max).toBeLessThan(125_000)
})
