// La commande : node tools/simulate.mjs [options] (voir tools/README.md).
// Lit les options, lance la simulation, écrit le rapport HTML et le JSON, affiche le résumé.

import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { DEFAULT_SIM, simulate, summarize, summaryText } from './sim/run'
import type { SimOptions } from './sim/run'
import { PLAYERS } from './sim/player'
import type { Player } from './sim/player'
import { DEFAULT_PROFILE } from './sim/profile'
import { reportHtml } from './sim/report'
import type { ReportPart } from './sim/report'

const HELP = `Simulateur d'équilibrage de Vibe Sorcery

  node tools/simulate.mjs [options]

  --prompts N      prompts des courbes et des moyennes (défaut ${DEFAULT_SIM.prompts})
  --horizon N      prompts joués pour les paliers de niveau 10/20/30/50 (défaut ${DEFAULT_SIM.horizon})
  --seeds 1,2,3    graines (défaut ${DEFAULT_SIM.seeds.join(',')}) ; --seeds 10 = graines 1 à 10
  --player LISTE   sense, passif, ou sense,passif pour les comparer (défaut sense,passif)
  --week N         prompts par semaine d'usage (défaut ${DEFAULT_PROFILE.promptsPerWeek})
  --weekfill N     jauge hebdo atteinte en fin de semaine, en % (défaut ${DEFAULT_PROFILE.weekFill}) : 30 = usage léger
  --interrupt P    part des prompts coupés avant la réponse (défaut ${DEFAULT_PROFILE.interruptRate})
  --crystals P     part des réflexions qui donnent un cristal de pensée (défaut ${DEFAULT_PROFILE.crystalRate})
  --no-autopotion  le héros ne boit pas ses potions seul (réglage du panneau)
  --out DOSSIER    où écrire rapport.html et resultats.json (défaut tools/out)
`

function parse(argv: string[]): { sim: SimOptions; players: Player[]; out: string } | undefined {
  const args = new Map<string, string>()
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] as string
    if (a === '-h' || a === '--help') return undefined
    if (!a.startsWith('--')) throw new Error(`option inconnue : ${a}`)
    const flag = a.slice(2)
    if (flag === 'no-autopotion') args.set(flag, '1')
    else args.set(flag, argv[++i] ?? '')
  }
  const int = (k: string, d: number) => {
    const v = args.get(k)
    if (v === undefined) return d
    const n = Number(v)
    if (!Number.isFinite(n) || n <= 0) throw new Error(`--${k} attend un nombre positif`)
    return n
  }
  const seedArg = args.get('seeds')
  const seeds = seedArg === undefined ? DEFAULT_SIM.seeds : seedArg.includes(',') ? seedArg.split(',').map(Number) : Array.from({ length: int('seeds', 1) }, (_, i) => i + 1)
  const players = (args.get('player') ?? 'sense,passif').split(',').map(id => {
    const p = PLAYERS[id.trim()]
    if (!p) throw new Error(`joueur inconnu : ${id} (sense ou passif)`)
    return p
  })
  const prompts = int('prompts', DEFAULT_SIM.prompts)
  const sim: SimOptions = {
    ...DEFAULT_SIM,
    prompts,
    horizon: Math.max(prompts, int('horizon', DEFAULT_SIM.horizon)),
    seeds,
    profile: { ...DEFAULT_PROFILE, promptsPerWeek: int('week', DEFAULT_PROFILE.promptsPerWeek), weekFill: int('weekfill', DEFAULT_PROFILE.weekFill), interruptRate: args.has('interrupt') ? Number(args.get('interrupt')) : DEFAULT_PROFILE.interruptRate, crystalRate: args.has('crystals') ? Number(args.get('crystals')) : DEFAULT_PROFILE.crystalRate },
    play: { ...DEFAULT_SIM.play, autoPotion: !args.has('no-autopotion') },
  }
  return { sim, players, out: args.get('out') ?? join('tools', 'out') }
}

function main(): void {
  const argv = process.argv.slice(2)
  const o = parse(argv)
  if (!o) {
    process.stdout.write(HELP)
    return
  }
  const t0 = Date.now()
  const parts: ReportPart[] = o.players.map(player => {
    const sim = { ...o.sim, player }
    const runs = simulate(sim)
    return { label: player.label, runs, summary: summarize(runs, sim) }
  })
  const pr = o.sim.profile
  const notes = [
    `Prompts fictifs : ${pr.mix.question} % de questions (1 à 3 étapes), ${pr.mix.tache} % de tâches (4 à 14 étapes), ${pr.mix.chantier} % de chantiers (15 à 45 étapes) ; les outils (Read, Bash, Edit, Grep…) décident des monstres, coffres et sanctuaires comme dans le mod.`,
    `Semaine : ${pr.promptsPerWeek} prompts, la jauge hebdo monte jusqu'à ~${pr.weekFill} % puis repart de 0. Contexte : fenêtre de ${pr.window / 1000}k tokens, ${pr.contextStart} % au début d'une session, +${pr.tokensPerStep[0] / 1000} à ${pr.tokensPerStep[1] / 1000}k par étape, compacté à ${pr.compactAt} %. Nouvelle session : ${Math.round(pr.newSessionRate * 100)} % des prompts.`,
    `Le boss ne se perd pas au combat : il est gagné quand Claude répond, perdu quand le prompt est coupé (${Math.round(pr.interruptRate * 100)} % des prompts ici). Son taux est donc une hypothèse du profil, pas un résultat d'équilibrage.`,
    `Le duel dure le temps d'afficher la réponse (${o.sim.play.cps} caractères/s), avec l'horloge du mod : un coup toutes les 1,3 s, 0,75 s quand la réponse presse. Seuls les 3 premiers souffles blessent.`,
    `Potions automatiques : ${o.sim.play.autoPotion ? 'oui' : 'non'}. L'effort (bas, moyen, élevé) est tiré pour chaque prompt mais pas encore lu par le moteur.`,
    `Cristaux de pensée : ${Math.round(pr.crystalRate * 100)} % des réflexions en donnent un (le mod n’en donne que quand la route est libre ; estimation). Avec un cristal à chaque réflexion, les KO sont environ 3 fois moins nombreux.`,
    'Approximation : le renvoi du dragon quand un long texte précède des outils n’est pas simulé.',
  ]
  const command = `node tools/simulate.mjs ${argv.join(' ')}`.trim()
  const outDir = resolve(o.out)
  mkdirSync(outDir, { recursive: true })
  const html = join(outDir, 'rapport.html')
  writeFileSync(html, reportHtml(parts, { command, notes }))
  const json = join(outDir, 'resultats.json')
  writeFileSync(json, JSON.stringify({ command, notes, parts: parts.map(p => ({ player: p.label, summary: p.summary, runs: p.runs })) }))
  for (const p of parts) process.stdout.write(summaryText(p.summary).join('\n') + '\n\n')
  process.stdout.write(`Rapport : ${html}\nDonnées : ${json}\n(${Date.now() - t0} ms)\n`)
}

try {
  main()
} catch (e) {
  process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n\n${HELP}`)
  process.exitCode = 1
}
