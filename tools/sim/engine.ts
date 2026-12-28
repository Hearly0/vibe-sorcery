// L'appel au moteur : joue un prompt fictif avec les vraies fonctions de hooks/game.ts.
//
// Les formules (monstres, dégâts, butin, XP, niveaux, difficulté) sont toutes celles de game.ts.
// Ce fichier ne recopie que la « colle » de hooks/register.tsx, la fonction apply() : dans quel
// ordre le mod appelle ces fonctions et comment il cumule le prompt en cours (Run).
// À RESYNCHRONISER après fusion si apply() change (start, event, boss, duel, end) :
//   startPrompt  ↔ apply() case 'start'
//   takeEvent    ↔ apply() case 'event' (les deux branches : sur la route, pendant le duel)
//   duel         ↔ case 'boss' + duelTick() (un coup toutes les 1,3 s, 0,75 s quand la réponse presse)
//   endPrompt    ↔ apply() case 'end'
// Le test « parité » de tests/simulate.test.ts joue un prompt dans le vrai mod et ici, et compare.

import { foeFor, rnd, duelMove, finalize, freshRun, heroMax, hurtHero, kindFor, NEUTRAL, NEW_SAVE, restHeal, setAutoPotion, summonBoss, buildEvent, addItem, takePage, difficulty } from '../../hooks/game'
import { payEvent, respawns, withEffort } from '../../hooks/rhythm'
import type { Difficulty, EventKind, Loot, Quest } from '../../types'
import type { PromptProfile } from './profile'

/** Les durées du duel dans register.tsx (en ms) : l'entrée, un coup, un coup pressé, les caractères qui pressent un coup. */
export const DUEL = { intro: 2300, move: 1300, haste: 750, bossMin: 2300 + 2 * 1300, charsPerHaste: 300, maxHaste: 4 }
/** Vitesse d'affichage d'une réponse (caractères par seconde) : elle règle combien de coups dure le duel. */
export const STREAM_CPS = 250

/** Un héros neuf, comme le premier lancement du mod ; `nonce` varie les tirages du moteur d'une graine à l'autre. */
export function newQuest(nonce = 0): Quest {
  return {
    phase: 'walk',
    prog: NEW_SAVE,
    run: freshRun(0),
    ev: null,
    boss: null,
    loot: null,
    diff: NEUTRAL,
    heroHp: heroMax(NEW_SAVE),
    at: 0,
    steps: 0,
    nonce,
    tab: 'combat',
    pick: 0,
    log: [],
    page: 'sorts',
  }
}

/** case 'start' : nouvelle manche, repos de 20 % (plus Sommeil profond), la difficulté mesurée. */
export function startPrompt(q: Quest, diff: Difficulty, now: number): { q: Quest; rest: number } {
  const rest = restHeal(q)
  return {
    rest,
    q: { ...q, phase: 'walk', boss: null, run: freshRun(q.prog.prompts + 1), diff, heroHp: q.heroHp + rest, at: now, nonce: q.nonce + 1 },
  }
}

/**
 * La commande d'un Bash fictif : 12 % de git, 12 % de tests, 4 % de rm (proportions relevées dans de
 * vraies sessions), le reste ordinaire. Tirée du nonce, à part du hasard du profil : les prompts ne changent pas.
 */
function bashCommand(nonce: number): string {
  const r = rnd(nonce * 7 + 3)
  return r < 0.12 ? 'git status' : r < 0.24 ? 'npm test' : r < 0.28 ? 'rm -r build' : 'ls'
}

/**
 * Les vagues qui reviennent pendant un outil long (toutes les 4 s, 4 au plus après la première).
 * Pour chaque outil, la chance de durer plus de 4, 8, 12 puis 16 secondes. Bash : relevé dans de vraies
 * sessions. Les autres, trop rares pour être relevés, sont des estimations.
 */
const WAVES: Record<string, readonly number[]> = {
  Bash: [0.23, 0.145, 0.094, 0.064],
  Agent: [0.9, 0.85, 0.8, 0.75],
  WebSearch: [0.6, 0.35, 0.25, 0.2],
  WebFetch: [0.5, 0.25, 0.1, 0.05],
  mcp: [0.25, 0.12, 0.06, 0.04],
  autre: [0.05, 0.02, 0.01, 0],
}
function extraWaves(tool: string, nonce: number): number {
  const r = rnd(nonce * 11 + 5)
  return (WAVES[tool] ?? WAVES[tool.startsWith('mcp__') ? 'mcp' : 'autre'] ?? []).filter(p => r < p).length
}

/** case 'event' : un monstre, un coffre, un sanctuaire ou un cristal ; cumulé dans le Run. */
export function takeEvent(q: Quest, kind: EventKind, tool: string, now: number, input?: unknown, horde = 1): Quest {
  const duel = q.boss !== null
  const ev = payEvent(buildEvent(q, kind, tool, tool, now, 1, kind === 'foe' ? foeFor(tool, input) : undefined), horde, q.diff, rnd(q.nonce * 3 + 11))
  const hit = hurtHero(q, ev.hurt)
  const potions = hit.potions + (ev.potion ? 1 : 0)
  const got = ev.item ? addItem({ ...q.prog, potions }, ev.item) : undefined
  const prog = takePage(got ? got.prog : { ...q.prog, potions }, ev.page)
  const kept = got?.kept ? prog.bag[prog.bag.length - 1] : undefined
  const run = {
    ...q.run,
    gold: q.run.gold + ev.gold,
    xp: q.run.xp + ev.xp,
    kills: q.run.kills + ev.kills,
    chests: q.run.chests + (ev.kind === 'chest' ? 1 : 0),
    shrines: q.run.shrines + (ev.kind === 'shrine' ? 1 : 0),
    thoughts: q.run.thoughts + (ev.kind === 'thought' ? 1 : 0),
    potions: q.run.potions + (ev.potion ? 1 : 0),
    events: q.run.events + (horde > 1 ? 0 : 1),
    ko: q.run.ko + hit.ko,
    found: kept ? [...q.run.found, kept] : q.run.found,
    sold: q.run.sold + (got?.gold ?? 0),
    ...(ev.page ? { pages: [...(q.run.pages ?? []), ev.page] } : {}),
  }
  // pendant le duel, le mod ne fait pas avancer le nonce (register.tsx, première branche de 'event')
  return { ...q, prog, heroHp: hit.heroHp, run, steps: q.steps + 1, ...(duel ? {} : { phase: 'event' as const, ev, at: now, nonce: q.nonce + 1 }) }
}

/** case 'boss' : le wyrm arrive. */
export function summon(q: Quest, now: number): Quest {
  if (q.boss) return q
  return { ...q, phase: 'boss', ev: null, boss: summonBoss(q, now), at: now, nonce: q.nonce + 1 }
}

/** Combien de coups le duel dure pour une réponse de `chars` caractères (horloge de register.tsx). */
export function duelMoves(chars: number, cps = STREAM_CPS): number {
  // le butin attend au moins l'entrée et un échange ; sinon, le temps que la réponse s'affiche
  const end = Math.max(DUEL.bossMin, (chars / cps) * 1000)
  let haste = 0
  let earned = 0
  let t = DUEL.intro
  let moves = 0
  // la fin du prompt passe avant le coup prévu au même instant (vérifié par le test de parité)
  while (t < end) {
    moves += 1
    // les caractères déjà affichés pressent les coups suivants (au plus 4 d'avance)
    const shown = Math.floor(Math.min(chars, (t / 1000) * cps) / DUEL.charsPerHaste)
    haste = Math.min(DUEL.maxHaste, haste + shown - earned)
    earned = shown
    if (haste > 0) {
      haste -= 1
      t += DUEL.haste
    } else t += DUEL.move
  }
  return moves
}

/** duelTick() : le héros lance un sort, le wyrm souffle, et ainsi de suite. */
export function duel(q: Quest, moves: number, now: number): Quest {
  let x = q
  for (let i = 0; i < moves && x.boss; i++) x = duelMove(x, x.boss.move === 'hero' ? 'dragon' : 'hero', now + i)
  return x
}

/** case 'end' : le butin ; l'or et l'XP du prompt passent dans la sauvegarde. */
export function endPrompt(q: Quest, win: boolean, now: number): { q: Quest; loot: Loot } {
  const done = finalize(q, win, now)
  return { loot: done.loot, q: { ...q, phase: 'loot', ev: null, boss: null, prog: done.prog, loot: done.loot, run: { ...q.run, gold: 0, xp: 0 }, at: now, nonce: q.nonce + 1 } }
}

/** Ce que la simulation retient d'un prompt. */
export type PromptRecord = {
  index: number
  kind: string
  mult: number
  /** PV en début de prompt (après le repos) et en fin, et le max. */
  hpStart: number
  hpEnd: number
  hpMax: number
  /** PV les plus bas atteints pendant le prompt (après chaque événement et chaque souffle). */
  hpLow: number
  ko: number
  win: boolean
  boss: boolean
  gold: number
  xp: number
  kills: number
  events: number
  potionsDrunk: number
  potionsFound: number
  items: number
  level: number
  goldTotal: number
  potions: number
}

export type PlayOptions = { autoPotion: boolean; cps: number }
export const DEFAULT_PLAY: PlayOptions = { autoPotion: true, cps: STREAM_CPS }

/**
 * Joue un prompt fictif en entier, dans l'ordre où le mod reçoit ses hooks :
 * turn.start → (réflexion, outils)… → wrap_up ou réponse → duel → turn.complete.
 */
export function playPrompt(q0: Quest, p: PromptProfile, clock: number, o: PlayOptions = DEFAULT_PLAY): { q: Quest; record: PromptRecord } {
  setAutoPotion(o.autoPotion)
  let now = clock
  const diff = withEffort(difficulty(p.usage), p.effort)
  let q = startPrompt(q0, diff, now).q
  const hpStart = q.heroHp
  const potBefore = q.prog.potions
  let hpLow = q.heroHp
  const low = () => {
    hpLow = Math.min(hpLow, q.heroHp)
  }
  for (const step of p.steps) {
    // un cristal à la première réflexion d'une étape, si la route est libre et le wyrm pas là
    if (step.crystal && !q.boss) {
      q = takeEvent(q, 'thought', '', (now += 1000))
      low()
    }
    for (const tool of step.tools) {
      if (/wrap_up/.test(tool)) q = summon(q, (now += 1000))
      else {
        const kind = kindFor(tool)
        const input = tool === 'Bash' ? { command: bashCommand(q.nonce) } : undefined
        const waves = respawns(tool, kind) && !q.boss ? extraWaves(tool, q.nonce) : 0
        q = takeEvent(q, kind, tool, (now += 3000), input)
        for (let w = 2; w <= waves + 1; w++) {
          low()
          q = takeEvent(q, kind, tool, (now += 4000), input, w)
        }
      }
      low()
    }
  }
  if (p.wrapUp) q = summon(q, (now += 1000))
  let win = false
  if (!p.interrupted) {
    // turn.complete (réponse) : le wyrm vient s'il n'est pas déjà là, le duel dure le temps de la réponse
    q = summon(q, (now += 1000))
    const moves = duelMoves(p.answerChars, o.cps)
    for (let i = 0; i < moves && q.boss; i++) {
      q = duel(q, 1, (now += DUEL.move))
      low()
    }
    win = true
  }
  const run = q.run
  const end = endPrompt(q, win, (now += 1000))
  q = end.q
  const prog = q.prog
  return {
    q,
    record: {
      index: p.index,
      kind: p.kind,
      mult: diff.mult,
      hpStart,
      hpEnd: q.heroHp,
      hpMax: heroMax(prog),
      hpLow,
      ko: run.ko,
      win,
      boss: !p.interrupted,
      gold: end.loot.gold,
      xp: end.loot.xp,
      kills: run.kills,
      events: run.events,
      potionsDrunk: Math.max(0, potBefore + run.potions - prog.potions),
      potionsFound: run.potions,
      items: end.loot.items.length,
      level: prog.level,
      goldTotal: prog.gold,
      potions: prog.potions,
    },
  }
}
