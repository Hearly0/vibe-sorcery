// La simulation : pour chaque graine, des prompts fictifs joués à la suite par le même héros.
// Aucune horloge réelle, aucun hasard non semé : la même graine donne exactement le même résultat.

import { makeRng } from './rng'
import { DEFAULT_PROFILE, makeProfiles } from './profile'
import type { ProfileOptions } from './profile'
import { DEFAULT_PLAY, newQuest, playPrompt } from './engine'
import type { PlayOptions, PromptRecord } from './engine'
import { PLAYERS } from './player'
import type { Player } from './player'

export type SimOptions = {
  /** Prompts des courbes et des moyennes (KO, or, boss). */
  prompts: number
  /** Prompts joués en tout : au-delà de `prompts`, ils ne servent qu'aux paliers de niveau. */
  horizon: number
  seeds: number[]
  player: Player
  profile: ProfileOptions
  play: PlayOptions
}

export const DEFAULT_SIM: SimOptions = { prompts: 200, horizon: 1000, seeds: [1, 2, 3, 4, 5], player: PLAYERS.sense as Player, profile: DEFAULT_PROFILE, play: DEFAULT_PLAY }

export type SeedRun = { seed: number; records: PromptRecord[] }

export function simulateSeed(seed: number, o: SimOptions = DEFAULT_SIM): SeedRun {
  const rng = makeRng(seed)
  const profiles = makeProfiles(Math.max(o.prompts, o.horizon), rng, o.profile)
  // le nonce de départ vient de la graine : les tirages du moteur changent aussi d'une graine à l'autre
  let q = newQuest(seed * 1000)
  let clock = 1_000_000
  const records: PromptRecord[] = []
  for (const p of profiles) {
    const r = playPrompt(q, p, clock, o.play)
    records.push(r.record)
    q = o.player.between(r.q)
    clock += (p.seconds + 60) * 1000
  }
  return { seed, records }
}

export function simulate(o: SimOptions = DEFAULT_SIM): SeedRun[] {
  return o.seeds.map(s => simulateSeed(s, o))
}

// ── Le résumé chiffré ────────────────────────────────────────────────────────

export const MILESTONES = [10, 20, 30, 50]

export type Summary = {
  player: string
  seeds: number
  prompts: number
  horizon: number
  /** Prompts pour atteindre chaque palier : médiane, min et max des graines (null : pas atteint dans l'horizon). */
  levels: { level: number; median: number | null; min: number | null; max: number | null; reached: number }[]
  /** Sur les `prompts` premiers : */
  levelAt: { median: number; min: number; max: number }
  koRate: number
  koPerPrompt: number
  goldPerPrompt: number
  xpPerPrompt: number
  bossWon: number
  bossLost: number
  bossWinRate: number
  meanMult: number
  hpStartPct: number
  hpLowPct: number
  potionsDrunkPerPrompt: number
  itemsPerPrompt: number
  /** Sur tout l'horizon, par tranche de niveau : part des prompts avec un KO, et combien de prompts y tombent. */
  koByLevel: { from: number; to: number; koRate: number; prompts: number }[]
}

/** Les tranches de niveau du KO : les moyennes sur 200 prompts mêlent le niveau 1 et le niveau 30. */
export const LEVEL_BANDS: [number, number][] = [[1, 10], [10, 20], [20, 30], [30, 40], [40, 50], [50, 999]]

export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length === 0 ? 0 : s.length % 2 ? (s[m] as number) : ((s[m - 1] as number) + (s[m] as number)) / 2
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)

export function summarize(runs: SeedRun[], o: Pick<SimOptions, 'prompts' | 'horizon' | 'player'>): Summary {
  const levels = MILESTONES.map(level => {
    const hits = runs.map(r => r.records.find(x => x.level >= level)?.index ?? null)
    const got = hits.filter((x): x is number => x !== null)
    // médiane honnête : si la moitié des graines n'y arrive pas, la médiane n'est pas atteinte
    const all = hits.map(x => x ?? Infinity)
    const med = median(all)
    return { level, median: Number.isFinite(med) ? med : null, min: got.length ? Math.min(...got) : null, max: got.length === runs.length ? Math.max(...got) : null, reached: got.length }
  })
  const head = runs.flatMap(r => r.records.slice(0, o.prompts))
  const ends = runs.map(r => r.records[Math.min(o.prompts, r.records.length) - 1]?.level ?? 1)
  const bosses = head.filter(x => x.boss)
  return {
    player: o.player.label,
    seeds: runs.length,
    prompts: o.prompts,
    horizon: o.horizon,
    levels,
    levelAt: { median: median(ends), min: Math.min(...ends), max: Math.max(...ends) },
    koRate: mean(head.map(x => (x.ko > 0 ? 1 : 0))),
    koPerPrompt: mean(head.map(x => x.ko)),
    goldPerPrompt: mean(head.map(x => x.gold)),
    xpPerPrompt: mean(head.map(x => x.xp)),
    bossWon: bosses.filter(x => x.win).length,
    bossLost: head.length - bosses.filter(x => x.win).length,
    bossWinRate: mean(head.map(x => (x.win ? 1 : 0))),
    meanMult: mean(head.map(x => x.mult)),
    hpStartPct: mean(head.map(x => x.hpStart / x.hpMax)),
    hpLowPct: mean(head.map(x => x.hpLow / x.hpMax)),
    potionsDrunkPerPrompt: mean(head.map(x => x.potionsDrunk)),
    itemsPerPrompt: mean(head.map(x => x.items)),
    koByLevel: LEVEL_BANDS.map(([from, to]) => {
      // le niveau au début du prompt : celui de la fin du prompt précédent
      const xs = runs.flatMap(r => r.records.filter((x, i) => {
        const lv = i === 0 ? 1 : (r.records[i - 1] as PromptRecord).level
        return lv >= from && lv < to
      }))
      return { from, to, koRate: mean(xs.map(x => (x.ko > 0 ? 1 : 0))), prompts: xs.length }
    }),
  }
}

const pct = (v: number) => `${(Math.round(v * 1000) / 10).toString().replace('.', ',')} %`
const num = (v: number, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toString().replace('.', ',')

/** Le résumé en lignes de texte, en français. */
export function summaryText(s: Summary): string[] {
  const lv = s.levels.map(l =>
    l.median !== null
      ? `  niveau ${l.level} : ${l.median} prompts (de ${l.min} à ${l.max ?? `>${s.horizon}`})`
      : `  niveau ${l.level} : pas atteint en ${s.horizon} prompts${l.reached ? ` (${l.reached}/${s.seeds} graines y arrivent, la 1re en ${l.min})` : ''}`,
  )
  return [
    `Joueur : ${s.player} · ${s.seeds} graine(s) · ${s.prompts} prompts (paliers sur ${s.horizon})`,
    'Prompts pour atteindre :',
    ...lv,
    `Niveau après ${s.prompts} prompts : ${s.levelAt.median} (de ${s.levelAt.min} à ${s.levelAt.max})`,
    `KO : ${pct(s.koRate)} des prompts (${num(s.koPerPrompt, 2)} par prompt)`,
    `Or moyen par prompt : ${num(s.goldPerPrompt)} · XP moyenne : ${num(s.xpPerPrompt)}`,
    `Boss : ${s.bossWon} gagnés, ${s.bossLost} perdus (${pct(s.bossWinRate)} gagnés ; perdu = prompt coupé)`,
    `Difficulté moyenne ×${num(s.meanMult, 2)} · PV en début de prompt ${pct(s.hpStartPct)} du max · PV au plus bas ${pct(s.hpLowPct)}`,
    `Potions bues par prompt : ${num(s.potionsDrunkPerPrompt, 2)} · pièces gagnées par prompt : ${num(s.itemsPerPrompt, 2)}`,
    `KO par tranche de niveau (sur ${s.horizon} prompts) : ${s.koByLevel.filter(b => b.prompts > 0).map(b => `${b.from}-${b.to > 100 ? '+' : b.to - 1} ${pct(b.koRate)}`).join(' · ')}`,
  ]
}
