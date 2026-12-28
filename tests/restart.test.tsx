import { expect, mock, test } from 'claude-code/testing'

import type { Progress } from '../types'
import { buildEvent, freshRun, heroMax, NEUTRAL, NEW_SAVE, wornItems } from '../hooks/game'
import { setLang } from '../hooks/i18n'
import { payEvent } from '../hooks/rhythm'
import { addLine, LOGBOOK_MAX, readOrder } from '../hooks/restart'
import { sceneSvg } from '../hooks/scene'
import { testHero } from '../tools/sim/hero'

setLang('fr')

const quest = (prog: Progress, nonce: number, mult = 1) => ({ phase: 'walk' as const, prog, run: freshRun(1), ev: null, boss: null, loot: null, diff: { ...NEUTRAL, mult }, heroHp: heroMax(prog), at: 0, steps: nonce, nonce, tab: 'combat' as const, pick: 0, log: [], page: 'sorts' as const })

test('no hero is emptied by one reaper, nor by the five waves of a long rm', () => {
  for (const level of [1, 3, 10, 20, 35, 50]) {
    const prog = testHero(level)
    const max = heroMax(prog)
    for (const mult of [1, 2, 3]) {
      let one = 0
      let five = 0
      for (let n = 1; n <= 60; n++) {
        const ev = buildEvent(quest(prog, n, mult), 'foe', 'Bash', 'rm', 0, 1, 'reaper')
        one += ev.hurt
        for (let horde = 1; horde <= 5; horde++) {
          const paid = payEvent(ev, horde, {}, 0.5)
          five += paid.hurt
          // what each spell's bite costs still adds up
          expect(paid.casts.reduce((h, c) => h + (c.hurt ?? 0), 0)).toBe(paid.hurt)
        }
      }
      expect(one / 60 / max).toBeLessThan(0.3)
      expect(five / 60 / max).toBeLessThan(0.65)
    }
  }
})

test('a monster that dies is held out of sight by an animation still running (the iPhone app paints no finished one)', () => {
  const q = quest(testHero(20), 1)
  let ev = buildEvent(q, 'foe', 'Bash', 'x', 0, 1, 'slime')
  for (let nonce = 2; !ev.killed; nonce++) ev = buildEvent({ ...q, nonce }, 'foe', 'Bash', 'x', 0, 1, 'slime')
  const svg = sceneSvg({ ...q, phase: 'event', ev })
  expect(svg).toContain('@keyframes off{')
  expect(svg).toContain('animation:off 60s')
  expect(svg).not.toContain('animation:fade 0.01s')
})

test('the commands are read in both languages', () => {
  expect(readOrder('')).toBe(undefined)
  expect(readOrder('fr')).toBe(undefined)
  expect(readOrder('reset')).toEqual({ kind: 'reset', sure: false })
  expect(readOrder('reset oui')).toEqual({ kind: 'reset', sure: true })
  expect(readOrder('restaurer')).toEqual({ kind: 'restore' })
  // nothing else touches the game: no level, gold or monster on demand
  for (const x of ['test niveau 50', 'test or 5000', 'test monstre faucheuse', 'niveau 50']) expect(readOrder(x)).toBe(undefined)
  const hero = testHero(50, 'claude')
  expect([hero.level, hero.pending, wornItems(hero).length]).toEqual([50, 0, 4])
  expect(addLine(Array.from({ length: LOGBOOK_MAX }, () => 1), {} as never).length).toBe(LOGBOOK_MAX)
})

test('a reset asks first and can be undone; each prompt leaves a line in the logbook', async ($, on) => {
  on('command.register', () => ({ value: { command: 'sorcery' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.env(on, { LANG: 'fr_FR.UTF-8' })
  const clock = mock.clock(on, { now: 5_000_000 })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  const real = { ...NEW_SAVE, level: 19, prompts: 154, gold: 7028, potions: 40, hp: 200, perks: { puissance: 5 } }
  const kept = new Map<string, unknown>(Object.entries({ save: real }))
  on('store.get', (_, e) => ({ value: kept.get(e.key) as never }))
  on('store.set', (_, e) => {
    kept.set(e.key, e.value)
    return { value: undefined }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const say = async (args: string): Promise<string> => JSON.stringify(await $.command.run({ command: 'sorcery', args } as never))
  const now = () => kept.get('save') as Progress
  expect(await say('reset')).toContain('Pour confirmer')
  expect(now().level).toBe(19)
  await say('test niveau 50')
  expect(now()).toEqual(real)
  // the reset, and a reload that must not bring the old game back
  await say('reset oui')
  expect([now().level, now().gold, now().prompts]).toEqual([1, 0, 0])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(await say('')).toContain('niveau 1 ')
  await $.turn.start({ turnId: 't1', text: 'x' })
  await $.turn.complete({ turnId: 't1', answer: 'ok', durationMs: 1, isAborted: false, reason: 'answer' })
  await clock.advance(20_000)
  const book = kept.get('logbook') as { prompt: number; level: number; ko: number; max: number }[]
  expect([book.length, book[0]?.prompt, book[0]?.ko, book[0]?.level, book[0]?.max]).toEqual([1, 1, 0, now().level, heroMax(now())])
  // the first wyrm dropped a body piece, worn at once: its HP are the whole gap with a bare hero
  expect(heroMax(now()) - heroMax({ ...now(), bag: [] })).toBe(42)
  expect(heroMax({ ...now(), bag: [] })).toBe(74)
  await say('restaurer')
  expect([now().level, now().gold, now().hp]).toEqual([19, 7028, 200])
})
