import { expect, test } from 'claude-code/testing'

import type { Foe, Mate, Quest } from '../types'
import { bigSpell } from '../hooks/big-spells'
import { FOE_ACTS } from '../hooks/foe-acts'
import { buildEvent, FOE_STATS, freshRun, logLine, NEUTRAL, NEW_SAVE, summonBoss } from '../hooks/game'
import { eventSeconds, sceneSvg } from '../hooks/scene'
import { setLang } from '../hooks/i18n'
import { castSpell, faceOf, PAGE_CHANCE, rollPage, SHRINE_PAGE, spellById, SPELLS } from '../hooks/spells'

const pages = SPELLS.flatMap(s => Array.from({ length: s.pages }, () => s.id))
const prog = { ...NEW_SAVE, level: 30, pages }
const SHOUTED = SPELLS.filter(s => s.cry).map(s => s.id)
const quest = (nonce: number): Quest => ({ phase: 'event', prog, run: freshRun(1), ev: null, boss: null, loot: null, diff: NEUTRAL, heroHp: 200, at: 5_000_000, steps: 1, nonce, tab: 'combat', pick: 0, log: [], page: 'sorts' })

test('each shouted spell has its own drawing, and every part of it hides itself once over', () => {
  expect(SHOUTED.length).toBe(3)
  const kit = { w: 480, h: 270, ground: 214, sprite: () => '<path/>', at: (_x: number, _y: number, s: string) => s, rnd: () => 0.5 }
  const cast = { o: { x: 90, y: 160 }, targets: [{ x: 300, y: 190 }], from: 0, leaves: 0.8, hit: 1.2, beat: 0.2, sp: 1, seed: 3, defs: new Map<string, string>() }
  const drawn = SPELLS.map(s => bigSpell(kit, s.fx, cast))
  expect(drawn.filter(x => x !== undefined).length).toBe(3)
  for (const big of drawn) {
    if (!big) continue
    // out of sight before and after: opacity 0 on its own, no animation that holds its last frame
    for (const m of `${big.under}${big.over}`.matchAll(/style="([^"]*animation:[^"]*)"/g)) {
      expect(m[1]).toContain('opacity:0')
      expect(m[1]).not.toMatch(/both|forwards|infinite/)
    }
    expect(big.shakes.length).toBeGreaterThan(0)
  }
  // played live, a finished 'step-end' stays at its first value in Chromium: no scene may count on one
  const f = { ...quest(3), prog: { ...prog, level: 9, pages: [] } }
  for (const foe of Object.keys(FOE_STATS) as Foe[]) expect(sceneSvg({ ...f, ev: buildEvent(f, 'foe', 'x', 'x', f.at, 1, foe) })).not.toMatch(/step-end both/)
  // every shared drawing used is written out
  for (const big of drawn) for (const m of `${big?.over ?? ''}`.matchAll(/href="#(bs[^"]+)"/g)) expect(cast.defs.has(m[1] ?? '')).toBe(true)
  // nothing to aim at: nothing drawn
  expect(bigSpell(kit, 'void', { ...cast, targets: [] })).toBe(undefined)
})

test('the heaviest shouted fights stay under the pane’s limit, familiars included', { timeoutMs: 60_000 }, () => {
  const mates: Mate[] = [0, 1, 2].map(slot => ({ id: `m${slot}`, from: 'agent', slot, at: 4_990_000, acts: 2, light: 2, coins: 0 }))
  let max = 0
  let who = ''
  for (const foe of Object.keys(FOE_STATS) as Foe[]) {
    for (const nonce of [1, 2]) {
      const q = { ...quest(nonce), mates }
      const ev = buildEvent(q, 'foe', 'Bash', 'Bash', q.at, 1, foe)
      // the worst that can be drawn: the most casts, each of them shouted
      const shouted = { ...ev, casts: ev.casts.map((c, i) => ({ ...c, spell: SHOUTED[(i + nonce) % 3] ?? 'ycomb', form: 'moon' as const })) }
      for (const id of nonce === 1 ? ['default', 'jungle'] : ['code', 'castle']) {
        const svg = sceneSvg({ ...q, ev: shouted, biome: { id, from: 'jungle', at: q.at - 100, n: 1, quiet: 0, lastAt: q.at } as never })
        if (svg.length > max) [max, who] = [svg.length, `${foe} ${id} ×${ev.casts.length}`]
      }
    }
  }
  for (const spell of SHOUTED) {
    const q = quest(4)
    const boss = { ...summonBoss(q, q.at), move: 'hero' as const, casts: 2, dealt: 500, cast: { spell, chance: 5, damage: 200 } }
    max = Math.max(max, sceneSvg({ ...q, phase: 'boss', boss, mates }).length)
  }
  expect(max < 125_000 ? 'under' : `${max} ${who}`).toBe('under')
  expect(Object.keys(FOE_ACTS).length).toBeGreaterThan(5)
})

test('shrines give pages too, less often than a chest; the scene and the journal show it', () => {
  const young = { ...NEW_SAVE, level: 5 }
  const found = (kind: 'shrine' | 'chest') => {
    let n = 0
    for (let nonce = 1; nonce <= 3000; nonce++) if (buildEvent({ ...quest(nonce), prog: young }, kind, 'x', 'x', 0, 1).page) n++
    return n / 3000
  }
  expect(Math.abs(found('shrine') - SHRINE_PAGE)).toBeLessThan(0.03)
  expect(Math.abs(found('chest') - PAGE_CHANCE)).toBeLessThan(0.03)
  // no spell left to learn: no page
  expect(rollPage(30, pages, 0, 0, SHRINE_PAGE)).toBe(undefined)
  for (const kind of ['shrine', 'chest'] as const) {
    let nonce = 1
    while (!buildEvent({ ...quest(nonce), prog: young }, kind, 'x', 'x', 0, 1).page) nonce++
    const q = { ...quest(nonce), prog: young }
    const ev = buildEvent(q, kind, 'x', 'x', q.at, 1)
    expect(logLine(ev)).toMatch(/page/)
    // the scene lasts long enough to read it
    expect(eventSeconds(ev)).toBeGreaterThan(eventSeconds({ ...ev, page: undefined }))
    expect(sceneSvg({ ...q, ev })).toContain('url(#glowP)"/>')
  }
})

test('the cataclysm takes its face from the sky: ice under the moon, fire under the sun, one in two where neither shows', () => {
  const sky = spellById('async')
  expect(faceOf(sky, 'sun', 0.9)).toEqual({ form: 'sun' })
  expect(faceOf(sky, 'moon', 0.1)).toEqual({ form: 'moon' })
  expect([faceOf(sky, null, 0.1).form, faceOf(sky, null, 0.9).form]).toEqual(['sun', 'moon'])
  expect(faceOf(spellById('match'), 'moon', 0.1)).toEqual({})
  expect([castSpell({ spell: 'async', form: 'sun' }).school, castSpell({ spell: 'async', form: 'moon' }).school]).toEqual(['feu', 'glace'])
  // a cast from before the faces keeps the spell as it was
  expect(castSpell({ spell: 'async' }).name).toBe(sky.name)
  // in play: always the moon where it shines, both faces in the code stream and against the wyrm
  const seen = (id: string) => {
    const forms = new Set<string>()
    for (let nonce = 1; nonce <= 400; nonce++) {
      const q = { ...quest(nonce), biome: { id, from: id, at: 0, n: 1, quiet: 0, lastAt: 0 } as never }
      for (const c of buildEvent(q, 'foe', 'Bash', 'Bash', q.at, 1).casts) if (c.spell === 'async') forms.add(c.form ?? 'none')
    }
    return [...forms].sort()
  }
  for (const id of ['default', 'jungle', 'castle']) expect(seen(id)).toEqual(['moon'])
  expect(seen('code')).toEqual(['moon', 'sun'])
  const duel = new Set<string>()
  for (let nonce = 1; nonce <= 400; nonce++) {
    const c = summonBoss(quest(nonce), 0).cast
    if (c.spell === 'async') duel.add(c.form ?? 'none')
  }
  expect([...duel].sort()).toEqual(['moon', 'sun'])
  // the name shouted is the face's own
  setLang('fr')
  const q = quest(4)
  const duelOf = (form: 'sun' | 'moon') => sceneSvg({ ...q, phase: 'boss', boss: { ...summonBoss(q, q.at), move: 'hero', casts: 2, dealt: 500, cast: { spell: 'async', form, chance: 5, damage: 200 } } })
  expect([duelOf('sun').includes('>LEIL<'), duelOf('sun').includes('>LUNE<')]).toEqual([true, false])
  expect([duelOf('moon').includes('>LEIL<'), duelOf('moon').includes('>LUNE<')]).toEqual([false, true])
  setLang('en')
})
