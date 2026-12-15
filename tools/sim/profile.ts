// Le profil d'un prompt fictif : ce que Claude fait pendant un prompt, vu par le mod.
// Rien ici ne connaît les règles du jeu : seulement le travail de Claude (étapes, outils,
// durée, effort) et la mesure d'usage (semaine, contexte) que le mod lit au début du prompt.
//
// POINT D'EXTENSION : un chantier qui lit autre chose du prompt (l'effort pour « rythme »,
// la durée pour la réapparition…) ajoute son champ à PromptProfile et le remplit dans
// makeProfiles ; l'adaptateur (engine.ts) le transmet au moteur.

import type { Rng } from './rng'

export type Effort = 'low' | 'medium' | 'high'
export type PromptKind = 'question' | 'tache' | 'chantier'

/**
 * Une étape de Claude : peut-être une réflexion, puis zéro, un ou plusieurs appels d'outils.
 * `crystal` : cette réflexion donne un cristal de pensée (le mod n'en donne que quand la route est libre).
 */
export type Step = { thinking: boolean; crystal: boolean; tools: string[] }

export type PromptProfile = {
  /** Numéro du prompt dans la simulation, à partir de 1. */
  index: number
  kind: PromptKind
  steps: Step[]
  /** Longueur de la réponse finale (caractères) : elle règle la durée du duel. */
  answerChars: number
  /** Durée du prompt en secondes (étapes et réponse). */
  seconds: number
  /** L'effort de raisonnement demandé. Pas encore lu par le moteur (chantier « rythme »). */
  effort: Effort
  /** Ce que $.session.usage() donnerait au début du prompt : en %, et les tokens en entrée. */
  usage: { week: number; context: number; tokens: number }
  /** L'utilisateur a coupé le prompt avant la réponse : pas de boss, retraite. */
  interrupted: boolean
  /** Fin à la façon de l'app : wrap_up appelle le dragon avant la réponse. */
  wrapUp: boolean
  /** Première invite d'une nouvelle session (le contexte repart de presque rien). */
  newSession: boolean
}

export type ProfileOptions = {
  /** Part de chaque sorte de prompt. */
  mix: Record<PromptKind, number>
  /** Prompts par semaine d'usage : la jauge hebdo repart de 0 après eux. */
  promptsPerWeek: number
  /** Jauge hebdo atteinte en fin de semaine (en %), pour un mélange moyen. */
  weekFill: number
  /** Fenêtre de contexte, en tokens. */
  window: number
  /** Contexte au début d'une session (prompt système, outils), en % de la fenêtre. */
  contextStart: number
  /** Tokens ajoutés au contexte par étape (bornes). */
  tokensPerStep: [number, number]
  /** Au-delà de ce %, le contexte est compacté. */
  compactAt: number
  /** Après compactage, le contexte retombe à ce %. */
  compactTo: number
  /** Chance qu'un prompt ouvre une nouvelle session. */
  newSessionRate: number
  /** Chance qu'un prompt soit coupé avant la réponse. */
  interruptRate: number
  /** Chance qu'une tâche à plusieurs étapes finisse par wrap_up (l'app de bureau). */
  wrapUpRate: number
  /**
   * Part des réflexions qui donnent un cristal (+4 % des PV max). Le mod n'en donne que si aucune
   * animation n'attend : souvent, celles des outils de l'étape d'avant jouent encore. Estimation,
   * à mesurer en vrai : avec 1 (un cristal par réflexion) les KO sont environ 3 fois moins nombreux.
   */
  crystalRate: number
}

export const DEFAULT_PROFILE: ProfileOptions = {
  mix: { question: 25, tache: 55, chantier: 20 },
  promptsPerWeek: 150,
  weekFill: 85,
  window: 200_000,
  contextStart: 10,
  tokensPerStep: [1500, 5000],
  compactAt: 85,
  compactTo: 22,
  newSessionRate: 0.12,
  interruptRate: 0.04,
  wrapUpRate: 0.6,
  crystalRate: 0.35,
}

/** Ce que fait chaque sorte de prompt : étapes, outils par étape, réponse, effort. */
const SHAPES: Record<PromptKind, { steps: [number, number]; tools: [number, number]; answer: [number, number]; effort: Record<Effort, number> }> = {
  question: { steps: [1, 3], tools: [0, 2], answer: [600, 2500], effort: { low: 60, medium: 35, high: 5 } },
  tache: { steps: [4, 14], tools: [1, 2], answer: [900, 2500], effort: { low: 15, medium: 60, high: 25 } },
  chantier: { steps: [15, 45], tools: [1, 3], answer: [1500, 4000], effort: { low: 5, medium: 40, high: 55 } },
}

/** Les outils et leur fréquence : leur nom décide de l'événement (monstre, coffre, sanctuaire). */
const TOOLS: Record<string, number> = {
  Read: 22,
  Bash: 22,
  Edit: 16,
  Grep: 7,
  Glob: 3,
  Write: 4,
  WebSearch: 2,
  WebFetch: 1,
  mcp__Claude_Browser__navigate: 1,
  Agent: 2,
  ToolSearch: 1,
  mcp__github__get_pull_request: 2,
}

/** La chance de réfléchir à une étape, selon l'effort. */
const THINKING: Record<Effort, number> = { low: 0.2, medium: 0.5, high: 0.8 }

/** Étapes moyennes d'un prompt, pour régler la jauge hebdo. */
function meanSteps(o: ProfileOptions): number {
  const total = Object.values(o.mix).reduce((a, b) => a + b, 0)
  return (Object.keys(SHAPES) as PromptKind[]).reduce((n, k) => n + ((SHAPES[k].steps[0] + SHAPES[k].steps[1]) / 2) * (o.mix[k] / total), 0)
}

/** Fabrique `n` prompts à la suite : semaine et contexte montent, puis repartent. */
export function makeProfiles(n: number, rng: Rng, o: ProfileOptions = DEFAULT_PROFILE): PromptProfile[] {
  const out: PromptProfile[] = []
  const perStep = o.weekFill / o.promptsPerWeek / meanSteps(o)
  let week = 0
  let context = o.contextStart
  for (let i = 1; i <= n; i++) {
    if (i > 1 && (i - 1) % o.promptsPerWeek === 0) week = 0
    const newSession = i === 1 || rng.chance(o.newSessionRate)
    if (newSession) context = o.contextStart + rng.next() * 3
    const kind = rng.pick(o.mix)
    const sh = SHAPES[kind]
    const effort = rng.pick(sh.effort)
    const nSteps = rng.int(sh.steps[0], sh.steps[1])
    const plan = kind !== 'question'
    const steps: Step[] = []
    for (let s = 0; s < nSteps; s++) {
      const tools: string[] = []
      // une tâche ouvre son plan, puis le fait avancer de temps en temps : des sanctuaires
      if (plan && (s === 0 || rng.chance(0.1))) tools.push('mcp__ccd_turn__update_plan')
      const k = rng.int(sh.tools[0], sh.tools[1])
      for (let t = 0; t < k; t++) tools.push(rng.pick(TOOLS))
      const thinking = rng.chance(THINKING[effort])
      steps.push({ thinking, crystal: thinking && rng.chance(o.crystalRate), tools })
    }
    const interrupted = rng.chance(o.interruptRate)
    // un prompt coupé l'est quelque part au milieu de son travail
    if (interrupted) steps.splice(rng.int(1, steps.length))
    const wrapUp = !interrupted && plan && rng.chance(o.wrapUpRate)
    const answerChars = rng.int(sh.answer[0], sh.answer[1])
    const seconds = Math.round(steps.reduce(s => s + 6 + rng.next() * 24, 0) + answerChars / 250)
    out.push({
      index: i,
      kind,
      steps,
      answerChars,
      seconds,
      effort,
      usage: { week: Math.round(Math.min(100, week) * 10) / 10, context: Math.round(context * 10) / 10, tokens: Math.round((context / 100) * o.window) },
      interrupted,
      wrapUp,
      newSession,
    })
    // ce prompt a coûté : la semaine monte avec ses étapes, le contexte avec ses tokens
    week += steps.length * perStep * (0.7 + 0.6 * rng.next())
    for (let s = 0; s < steps.length; s++) context += (rng.int(o.tokensPerStep[0], o.tokensPerStep[1]) / o.window) * 100
    if (context > o.compactAt) context = o.compactTo + rng.next() * 5
  }
  return out
}
