// Le suivi de l'équilibrage : mesure le jeu tel qu'il est maintenant, range la mesure dans
// tools/balance/mesures.json et redessine tools/out/equilibrage.html (avant / après, cibles).
//   node tools/balance.mjs --label "1.8 · forge plus chère"   mesure et garde sous ce nom
//   node tools/balance.mjs --page                              redessine la page sans mesurer
// Un nom déjà pris est remplacé. Mêmes graines à chaque fois : un écart vient du jeu, pas du hasard.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { wornItems } from '../hooks/game'
import { DEFAULT_SIM, LEVEL_BANDS, median, simulateSeed } from './sim/run'
import { PLAYERS } from './sim/player'
import type { Player } from './sim/player'
import type { Quest } from '../types'
import { balanceHtml, SAMPLE } from './sim/balance-page'
import type { Curves, Measure, PlayerMeasure, Targets } from './sim/balance-page'

const HERE = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const opt = (k: string) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined }

const SEEDS = Array.from({ length: 10 }, (_, i) => i + 1)
const HORIZON = 800
/** Les courbes s'arrêtent là ; la suite ne sert qu'aux paliers et aux KO par niveau. */
const SHOWN = 600

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
const r1 = (v: number) => Math.round(v * 10) / 10

function measurePlayer(base: Player): PlayerMeasure {
  const seeds = SEEDS.map(seed => {
    // ce que les fiches de prompt ne disent pas : l'or dépensé et l'équipement, relevés après les achats
    const after: { purse: number; spent: number; leg: number }[] = []
    const player: Player = { ...base, between: (q: Quest) => {
      const r = base.between(q)
      after.push({ purse: r.prog.gold, spent: r.prog.count.spent, leg: wornItems(r.prog).filter(i => i.rarity === 'legendaire').length })
      return r
    } }
    const { records } = simulateSeed(seed, { ...DEFAULT_SIM, prompts: SHOWN, horizon: HORIZON, seeds: [seed], player })
    return { records, after }
  })
  const points = Array.from({ length: SHOWN / SAMPLE }, (_, i) => (i + 1) * SAMPLE)
  type Seed = (typeof seeds)[number]
  const curve = (f: (s: Seed, n: number) => number) => points.map(n => r1(median(seeds.map(s => f(s, n)))))
  const avg = (f: (s: Seed, n: number) => number) => points.map(n => r1(mean(seeds.map(s => f(s, n)))))
  const last = <T,>(xs: T[], n: number, k: number) => xs.slice(Math.max(0, n - k), n)
  const curves: Curves = {
    level: curve((s, n) => s.records[n - 1]?.level ?? 0),
    leg: avg((s, n) => s.after[n - 1]?.leg ?? 0),
    purse: curve((s, n) => s.after[n - 1]?.purse ?? 0),
    spent: curve((s, n) => s.after[n - 1]?.spent ?? 0),
    low: avg((s, n) => mean(last(s.records, n, 20).map(x => (100 * x.hpLow) / x.hpMax))),
  }
  // un palier manqué par la moitié des parties n'a pas de médiane
  const reach = (f: (s: Seed) => number) => {
    const m = median(seeds.map(s => { const i = f(s); return i < 0 ? Infinity : i + 1 }))
    return Number.isFinite(m) ? m : null
  }
  const ko = LEVEL_BANDS.map(([from, to]) => {
    const xs = seeds.flatMap(s => s.records.filter((_, i) => {
      const lv = i === 0 ? 1 : (s.records[i - 1]?.level ?? 1)
      return lv >= from && lv < to
    }))
    // trop peu de prompts dans la tranche : pas de chiffre plutôt qu'un chiffre au hasard
    return { from, to, pct: xs.length < 30 ? null : Math.round(mean(xs.map(x => (x.ko > 0 ? 100 : 0))) * 100) / 100 }
  })
  const at = (n: number) => n / SAMPLE - 1
  const earned = (curves.purse[at(200)] ?? 0) + (curves.spent[at(200)] ?? 0)
  return {
    curves,
    ko,
    steps: {
      lv10: reach(s => s.records.findIndex(x => x.level >= 10)),
      lv20: reach(s => s.records.findIndex(x => x.level >= 20)),
      lv30: reach(s => s.records.findIndex(x => x.level >= 30)),
      lv50: reach(s => s.records.findIndex(x => x.level >= 50)),
      leg1: reach(s => s.after.findIndex(x => x.leg >= 1)),
      leg4: reach(s => s.after.findIndex(x => x.leg >= 4)),
    },
    marks: {
      purse200: curves.purse[at(200)] ?? 0,
      spentPct200: earned > 0 ? r1((100 * (curves.spent[at(200)] ?? 0)) / earned) : 0,
      goldPerPrompt: r1(mean(seeds.flatMap(s => s.records.slice(0, 200).map(x => x.gold)))),
      koPer200: Math.round(mean(seeds.flatMap(s => s.records.slice(0, 200).map(x => x.ko))) * 100) / 100,
      ko200: Math.round(mean(seeds.flatMap(s => s.records.slice(0, 200).map(x => (x.ko > 0 ? 100 : 0)))) * 100) / 100,
      low200: r1(mean(seeds.flatMap(s => s.records.slice(0, 200).map(x => (100 * x.hpLow) / x.hpMax)))),
    },
  }
}

const file = opt('data') ?? join(HERE, 'balance', 'mesures.json')
const all: Measure[] = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Measure[]) : []
if (!args.includes('--page')) {
  const label = opt('label')
  if (!label) {
    process.stderr.write('Il manque un nom : node tools/balance.mjs --label "ce qui change"\n')
    process.exit(1)
  }
  const m: Measure = { label, date: opt('date') ?? new Date().toISOString().slice(0, 10), players: { moyen: measurePlayer(PLAYERS.moyen as Player), sense: measurePlayer(PLAYERS.sense as Player), passif: measurePlayer(PLAYERS.passif as Player) } }
  const i = all.findIndex(x => x.label === label)
  if (i >= 0) all[i] = m
  else all.push(m)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, `[\n${all.map(x => JSON.stringify(x)).join(',\n')}\n]\n`)
  const s = m.players.moyen
  process.stdout.write(`${label}\n  paliers ${JSON.stringify(s.steps)}\n  repères ${JSON.stringify(s.marks)}\n  KO ${s.ko.map(k => k.pct).join(' / ')}\n  appliqué ${JSON.stringify(m.players.sense.steps)} ${JSON.stringify(m.players.sense.marks)}\n  passif ${JSON.stringify(m.players.passif.steps)} ${JSON.stringify(m.players.passif.marks)}\n`)
}
const targets = JSON.parse(readFileSync(join(HERE, 'balance', 'cibles.json'), 'utf8')) as Targets
const out = opt('out') ?? join(HERE, 'out', 'equilibrage.html')
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, balanceHtml(all, targets, { seeds: SEEDS.length, shown: SHOWN }))
process.stdout.write(`Page : ${out}\n`)
