// Le suivi d'une vraie partie, prompt par prompt, rangé par taille de requête. Ne modifie rien, n'envoie rien.
//   node tools/suivi.mjs            la partie en cours
// Deux sources, sur cet ordinateur seulement : le carnet du jeu (une ligne par prompt) et les
// conversations de Claude Code, dont on ne lit que l'heure et les compteurs de tokens.
// La taille d'une requête : tous les tokens que Claude a relus pendant le prompt, étape après étape
// (cache compris). Les bornes viennent de 500 vrais prompts : un quart sont petits, un tiers environ sont gros.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const SIZES = [['petite', 500_000], ['moyenne', 2_000_000], ['grosse', Infinity]]
const home = join(homedir(), '.claude')
const find = (o, k) => (o && typeof o === 'object' ? (k in o ? o[k] : Object.values(o).map(v => find(v, k)).find(v => v !== undefined)) : undefined)

/** La partie en cours : le numéro du prompt repart en arrière à chaque nouvelle partie. */
export function current(book) {
  let from = 0
  book.forEach((x, i) => { if (i > 0 && x.prompt < book[i - 1].prompt) from = i })
  return book.slice(from)
}

/** Les prompts des conversations touchées depuis `since` : début, fin, tokens relus et écrits. */
function prompts(since) {
  const out = []
  const seen = new Set()
  const root = join(home, 'projects')
  for (const d of readdirSync(root)) {
    const dir = join(root, d)
    if (!statSync(dir).isDirectory()) continue
    for (const f of readdirSync(dir)) {
      if (!f.endsWith('.jsonl') || statSync(join(dir, f)).mtimeMs < since) continue
      let cur
      for (const l of readFileSync(join(dir, f), 'utf8').split('\n')) {
        let o
        try { o = JSON.parse(l) } catch { continue }
        const at = Date.parse(o.timestamp ?? '')
        if (o.isSidechain || !at) continue
        const c = o.message?.content
        if (o.type === 'user') {
          if (o.isMeta || (Array.isArray(c) && c.some(b => b.type === 'tool_result'))) continue
          const text = typeof c === 'string' ? c : (c ?? []).map(b => b.text ?? '').join('')
          // une interruption termine le prompt, une commande n'en est pas un
          if (/^\[Request interrupted/.test(text)) { if (cur) cur.end = at; continue }
          if (/<command-name>|<local-command/.test(text)) continue
          out.push((cur = { start: at, end: at, input: 0, output: 0 }))
        } else if (o.type === 'assistant' && cur) {
          cur.end = at
          const u = o.message?.usage
          if (!u || seen.has(o.message.id)) continue
          seen.add(o.message.id)
          cur.input += (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0)
          cur.output += u.output_tokens ?? 0
        }
      }
    }
  }
  return out
}

const k = n => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace('.', ',')} M` : `${Math.round(n / 1000)} k`)
const dir = join(home, 'plugins', 'store')
for (const f of existsSync(dir) ? readdirSync(dir).filter(x => x.startsWith('vibe-sorcery_') && x.endsWith('.json')) : []) {
  const book = find(JSON.parse(readFileSync(join(dir, f), 'utf8')), 'logbook')
  if (!Array.isArray(book) || !book.length) continue
  const game = current(book)
  const real = prompts(game[0].at - 6 * 3_600_000)
  const lines = game.map(x => {
    // le prompt qui venait de finir quand le butin est tombé (le duel dure encore un peu après la réponse)
    const p = real.filter(r => r.start < x.at && Math.abs(x.at - r.end) < 60_000).sort((a, b) => Math.abs(x.at - a.end) - Math.abs(x.at - b.end))[0]
    const size = p?.input ? SIZES.find(([, max]) => p.input < max)[0] : 'inconnue'
    return { ...x, input: p?.input ?? 0, output: p?.output ?? 0, minutes: p ? (p.end - p.start) / 60_000 : 0, size }
  })
  const last = game.at(-1)
  console.log(`Partie en cours : prompt ${last.prompt}, niveau ${last.level}, ${last.purse} or, ${last.potions} potions, équipement : ${last.gear || 'aucun'}\n`)
  for (const x of lines)
    console.log(`#${x.prompt} ${x.size.padEnd(8)} · ${k(x.input)} relus${x.tokens ? ` (${k(x.tokens)} au départ)` : ''}, ${k(x.output)} écrits, ${x.minutes.toFixed(0)} min${x.actions === undefined ? '' : `, ${x.actions} actions`} · ×${x.mult} · niv ${x.level} · ${x.win ? 'victoire' : 'retraite'}${x.ko ? ` · ${x.ko} KO` : ''} · +${x.gold} or, +${x.xp} XP · ${x.hp}/${x.max} PV · ${x.potions} potions`)
  console.log('')
  for (const s of [...SIZES.map(x => x[0]), 'inconnue']) {
    const g = lines.filter(x => x.size === s)
    if (!g.length) continue
    const mean = q => g.reduce((n, x) => n + x[q], 0) / g.length
    console.log(`${s.padEnd(8)} : ${g.length} prompts · KO dans ${Math.round((100 * g.filter(x => x.ko > 0).length) / g.length)} % · ${mean('ko').toFixed(2)} KO, ${mean('gold').toFixed(0)} or, ${mean('xp').toFixed(0)} XP par prompt · difficulté ×${mean('mult').toFixed(2)}`)
  }
}
