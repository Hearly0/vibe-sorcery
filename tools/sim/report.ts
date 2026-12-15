// Le rapport : une page HTML autonome (SVG en ligne, aucun lien externe), en français.
// Une courbe par joueur : la médiane des graines en trait plein, chaque graine en trait fin.

import type { PromptRecord } from './engine'
import { median, summaryText } from './run'
import type { SeedRun, Summary } from './run'

export type ReportPart = { label: string; runs: SeedRun[]; summary: Summary }

/** Ce que le rapport rappelle des hypothèses (profil, approximations). */
export type ReportMeta = { command: string; notes: string[] }

type Series = { name: string; slot: number; median: number[]; seeds: number[][] }

const W = 680
const H = 230
const M = { l: 52, r: 96, t: 14, b: 30 }

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** Moyenne glissante sur `k` prompts (les premiers prompts prennent ce qu'il y a). */
function smooth(xs: number[], k: number): number[] {
  if (k <= 1) return xs
  return xs.map((_, i) => {
    const a = xs.slice(Math.max(0, i - k + 1), i + 1)
    return a.reduce((s, v) => s + v, 0) / a.length
  })
}

function niceMax(v: number): number {
  if (v <= 0) return 1
  const p = 10 ** Math.floor(Math.log10(v))
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p
  return 10 * p
}

const fmt = (v: number, d = 0) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString('fr-FR')

type ChartSpec = { id: string; title: string; note: string; unit: string; digits: number; pick: (r: PromptRecord) => number; cumul?: boolean; window?: number; shared?: true; min?: number; max?: number }

function seriesFor(parts: ReportPart[], spec: ChartSpec, n: number): Series[] {
  return parts.map((part, slot) => {
    const seeds = part.runs.map(run => {
      let acc = 0
      const raw = run.records.slice(0, n).map(r => (spec.cumul ? (acc += spec.pick(r)) : spec.pick(r)))
      return smooth(raw, spec.window ?? 1)
    })
    const med = Array.from({ length: n }, (_, i) => median(seeds.map(s => s[i] ?? 0)))
    return { name: part.label, slot: slot + 1, median: med, seeds }
  })
}

function chart(all: ReportPart[], spec: ChartSpec, n: number): string {
  // une mesure qui ne dépend que du profil (la difficulté) est la même pour tous les joueurs : une seule courbe
  const parts = spec.shared ? all.slice(0, 1) : all
  const series = seriesFor(parts, spec, n)
  const top = spec.max ?? niceMax(Math.max(...series.flatMap(s => s.seeds.flat())))
  const bottom = spec.min ?? 0
  const pw = W - M.l - M.r
  const ph = H - M.t - M.b
  const x = (i: number) => M.l + (n <= 1 ? 0 : (i / (n - 1)) * pw)
  const y = (v: number) => M.t + ph - ((v - bottom) / (top - bottom || 1)) * ph
  const path = (vs: number[]) => vs.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('')
  const ticks = Array.from({ length: 5 }, (_, k) => bottom + ((top - bottom) * k) / 4)
  const xt = [1, ...[50, 100, 150, 200, 300, 400, 500, 600, 800, 1000].filter(v => v < n), n].filter((v, i, a) => a.indexOf(v) === i)
  const grid = ticks.map(t => `<line class="grid" x1="${M.l}" x2="${M.l + pw}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}"/><text class="tick" x="${M.l - 6}" y="${(y(t) + 4).toFixed(1)}" text-anchor="end">${fmt(t, top - bottom < 5 ? 1 : 0)}</text>`).join('')
  const xticks = xt.map(v => `<text class="tick" x="${x(v - 1).toFixed(1)}" y="${H - 10}" text-anchor="middle">${v}</text>`).join('')
  const lines = series
    .map(s => {
      const thin = s.seeds.length > 1 ? s.seeds.map(v => `<path class="seed s${s.slot}" d="${path(v)}"/>`).join('') : ''
      return `${thin}<path class="med s${s.slot}" d="${path(s.median)}"/>`
    })
    .join('')
  // le nom de chaque courbe au bout de sa ligne, écartés s'ils se touchent
  const ends = series.map(s => ({ s, yy: y(s.median[n - 1] ?? 0) })).sort((a, b) => a.yy - b.yy)
  for (let i = 1; i < ends.length; i++) {
    const prev = ends[i - 1] as { yy: number }
    const cur = ends[i] as { yy: number }
    if (cur.yy - prev.yy < 14) cur.yy = prev.yy + 14
  }
  const labels = series.length > 1 ? ends.map(e => `<text class="end" x="${M.l + pw + 6}" y="${(e.yy + 4).toFixed(1)}">${esc(e.s.name.split(' ')[0] ?? '')} ${fmt(e.s.median[n - 1] ?? 0, spec.digits)}</text>`).join('') : ends.map(e => `<text class="end" x="${M.l + pw + 6}" y="${(e.yy + 4).toFixed(1)}">${fmt(e.s.median[n - 1] ?? 0, spec.digits)}</text>`).join('')
  const data = JSON.stringify({ n, unit: spec.unit, digits: spec.digits, series: series.map(s => ({ name: s.name.split(' ')[0], slot: s.slot, v: s.median.map(v => Math.round(v * 100) / 100) })), l: M.l, pw, t: M.t, ph })
  return `<figure class="chart" id="${spec.id}">
<figcaption><strong>${esc(spec.title)}</strong><span>${esc(spec.note)}</span></figcaption>
<div class="plot"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(spec.title)}">${grid}${xticks}${lines}${labels}<line class="cross" y1="${M.t}" y2="${M.t + ph}" x1="-10" x2="-10"/><rect class="hit" x="${M.l}" y="${M.t}" width="${pw}" height="${ph}"/></svg><div class="tip" hidden></div></div>
<script type="application/json">${data.replace(/</g, '\\u003c')}</script>
</figure>`
}

function table(parts: ReportPart[]): string {
  const row = (label: string, f: (s: Summary) => string) => `<tr><th>${esc(label)}</th>${parts.map(p => `<td>${esc(f(p.summary))}</td>`).join('')}</tr>`
  const pc = (v: number) => `${fmt(v * 100, 1)} %`
  const lv = (s: Summary, i: number) => {
    const l = s.levels[i]
    if (!l) return ''
    return l.median !== null ? `${l.median} (de ${l.min} à ${l.max ?? `>${s.horizon}`})` : `pas atteint en ${s.horizon}${l.reached ? ` (${l.reached}/${s.seeds})` : ''}`
  }
  const s0 = parts[0]?.summary
  return `<table class="sum"><thead><tr><th></th>${parts.map((p, i) => `<th><span class="key s${i + 1}"></span>${esc(p.label.split(' ')[0] ?? '')}</th>`).join('')}</tr></thead><tbody>
${(s0?.levels ?? []).map((l, i) => row(`Prompts pour le niveau ${l.level}`, s => lv(s, i))).join('\n')}
${row(`Niveau après ${s0?.prompts ?? 0} prompts`, s => `${s.levelAt.median} (de ${s.levelAt.min} à ${s.levelAt.max})`)}
${row('Prompts avec au moins un KO', s => pc(s.koRate))}
${row('KO par prompt', s => fmt(s.koPerPrompt, 2))}
${row('Or moyen par prompt', s => fmt(s.goldPerPrompt, 1))}
${row('XP moyenne par prompt', s => fmt(s.xpPerPrompt, 1))}
${row('Boss gagnés / perdus', s => `${s.bossWon} / ${s.bossLost} (${pc(s.bossWinRate)})`)}
${row('Difficulté moyenne', s => `×${fmt(s.meanMult, 2)}`)}
${row('PV en début de prompt', s => pc(s.hpStartPct))}
${row('PV au plus bas du prompt', s => pc(s.hpLowPct))}
${row('Potions bues par prompt', s => fmt(s.potionsDrunkPerPrompt, 2))}
${row('Pièces gagnées par prompt', s => fmt(s.itemsPerPrompt, 2))}
${(s0?.koByLevel ?? []).map((b, i) => row(`KO, niveaux ${b.from} à ${b.to > 100 ? '…' : b.to - 1} (sur ${s0?.horizon ?? 0} prompts)`, s => { const x = s.koByLevel[i]; return x && x.prompts > 0 ? `${pc(x.koRate)} (${x.prompts} prompts)` : '—' })).join('\n')}
</tbody></table>`
}

const SCRIPT = `
for (const fig of document.querySelectorAll('figure.chart')) {
  const d = JSON.parse(fig.querySelector('script[type="application/json"]').textContent)
  const svg = fig.querySelector('svg'), hit = fig.querySelector('.hit'), cross = fig.querySelector('.cross'), tip = fig.querySelector('.tip')
  const show = ev => {
    const box = svg.getBoundingClientRect(), k = box.width / ${W}
    const px = (ev.clientX - box.left) / k
    const i = Math.max(0, Math.min(d.n - 1, Math.round(((px - d.l) / d.pw) * (d.n - 1))))
    const cx = d.l + (d.n <= 1 ? 0 : (i / (d.n - 1)) * d.pw)
    cross.setAttribute('x1', cx); cross.setAttribute('x2', cx)
    tip.replaceChildren()
    const h = document.createElement('div'); h.className = 'th'; h.textContent = 'Prompt ' + (i + 1); tip.append(h)
    for (const s of d.series) {
      const r = document.createElement('div'); r.className = 'tr'
      const key = document.createElement('span'); key.className = 'key s' + s.slot
      const v = document.createElement('strong'); v.textContent = s.v[i].toLocaleString('fr-FR', { maximumFractionDigits: d.digits }) + (d.unit ? ' ' + d.unit : '')
      const n = document.createElement('span'); n.textContent = ' ' + s.name
      r.append(key, v, n); tip.append(r)
    }
    tip.hidden = false
    const left = cx * k + 12
    tip.style.left = (left + 160 > box.width ? cx * k - 172 : left) + 'px'
    tip.style.top = '8px'
  }
  hit.addEventListener('pointermove', show)
  hit.addEventListener('pointerleave', () => { tip.hidden = true; cross.setAttribute('x1', -10); cross.setAttribute('x2', -10) })
}`

const STYLE = `
.viz-root { color-scheme: light; --surface-1:#ffffff; --surface-2:#f6f6f4; --text-primary:#191919; --text-secondary:#666666; --grid:#e6e6e6; --series-1:#257de0; --series-2:#f47230; }
@media (prefers-color-scheme: dark) { :root:where(:not([data-theme="light"])) .viz-root { color-scheme: dark; --surface-1:#191919; --surface-2:#222222; --text-primary:#efefef; --text-secondary:#9c9c9c; --grid:#333333; --series-1:#338ced; --series-2:#e76624; } }
:root[data-theme="dark"] .viz-root { color-scheme: dark; --surface-1:#191919; --surface-2:#222222; --text-primary:#efefef; --text-secondary:#9c9c9c; --grid:#333333; --series-1:#338ced; --series-2:#e76624; }
body { margin:0; background:var(--surface-1); color:var(--text-primary); font:14px/1.45 -apple-system, system-ui, sans-serif; }
main { max-width: 1440px; margin: 0 auto; padding: 24px; }
h1 { font-size: 22px; margin: 0 0 4px; } h2 { font-size: 16px; margin: 28px 0 10px; }
.sub, figcaption span, .notes { color: var(--text-secondary); }
.grid-charts { display:grid; grid-template-columns: repeat(auto-fill, minmax(560px, 1fr)); gap: 20px; }
figure { margin:0; background:var(--surface-2); border-radius:8px; padding:12px 12px 4px; }
figcaption { display:flex; flex-direction:column; gap:2px; margin-bottom:4px; } figcaption span { font-size:12px; }
.plot { position:relative; } svg { width:100%; height:auto; display:block; }
.grid { stroke:var(--grid); stroke-width:1; } .tick { fill:var(--text-secondary); font-size:11px; font-variant-numeric: tabular-nums; }
.end { fill:var(--text-primary); font-size:11px; font-variant-numeric: tabular-nums; }
path { fill:none; stroke-linejoin:round; stroke-linecap:round; } .med { stroke-width:2; } .seed { stroke-width:1; opacity:.25; }
.s1 { stroke:var(--series-1); } .s2 { stroke:var(--series-2); }
.key { display:inline-block; width:10px; height:10px; border-radius:2px; margin-right:6px; vertical-align:-1px; }
.key.s1 { background:var(--series-1); } .key.s2 { background:var(--series-2); }
.cross { stroke:var(--text-secondary); stroke-width:1; } .hit { fill:transparent; cursor:crosshair; }
.tip { position:absolute; pointer-events:none; background:var(--surface-1); border:1px solid var(--grid); border-radius:6px; padding:6px 8px; font-size:12px; min-width:140px; box-shadow:0 2px 8px rgba(0,0,0,.12); }
.tip .th { color:var(--text-secondary); margin-bottom:2px; }
table.sum { border-collapse:collapse; font-variant-numeric: tabular-nums; } .sum th, .sum td { text-align:left; padding:5px 14px 5px 0; border-bottom:1px solid var(--grid); } .sum tbody th { font-weight:normal; color:var(--text-secondary); }
pre { background:var(--surface-2); padding:10px 12px; border-radius:6px; overflow:auto; font-size:12px; }
.legend { display:flex; gap:18px; margin: 8px 0 0; }
`

export const CHARTS: ChartSpec[] = [
  { id: 'niveau', title: 'Niveau du héros', note: 'en fin de prompt', unit: '', digits: 0, pick: r => r.level },
  { id: 'or', title: 'Or en poche', note: 'après les achats du joueur au prompt précédent', unit: 'or', digits: 0, pick: r => r.goldTotal },
  { id: 'or-prompt', title: 'Or gagné par prompt', note: 'moyenne glissante sur 10 prompts', unit: 'or', digits: 0, pick: r => r.gold, window: 10 },
  { id: 'pv-debut', title: 'PV en début de prompt (% du max)', note: 'après le repos ; moyenne glissante sur 10 prompts', unit: '%', digits: 0, pick: r => (100 * r.hpStart) / r.hpMax, window: 10, max: 100 },
  { id: 'pv-bas', title: 'PV au plus bas pendant le prompt (% du max)', note: 'potions comprises ; moyenne glissante sur 10 prompts', unit: '%', digits: 0, pick: r => (100 * r.hpLow) / r.hpMax, window: 10, max: 100 },
  { id: 'ko', title: 'KO cumulés', note: 'depuis le premier prompt', unit: 'KO', digits: 0, pick: r => r.ko, cumul: true },
  { id: 'diff', title: 'Difficulté (×)', note: 'mesurée au début du prompt, la même pour tous les joueurs ; moyenne glissante sur 10 prompts', unit: '', digits: 2, pick: r => r.mult, window: 10, min: 0.6, max: 3, shared: true },
]

export function reportHtml(parts: ReportPart[], meta: ReportMeta): string {
  const n = parts[0]?.summary.prompts ?? 0
  const legend = parts.length > 1 ? `<div class="legend">${parts.map((p, i) => `<span><span class="key s${i + 1}"></span>${esc(p.label)}</span>`).join('')}</div>` : `<p class="sub">Joueur : ${esc(parts[0]?.label ?? '')}</p>`
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Vibe Sorcery · simulation d'équilibrage</title><style>${STYLE}</style></head>
<body class="viz-root"><main>
<h1>Vibe Sorcery · simulation d'équilibrage</h1>
<p class="sub">${n} prompts fictifs joués avec le vrai moteur (hooks/game.ts) · ${parts[0]?.summary.seeds ?? 0} graine(s) : trait plein = médiane, traits fins = chaque graine.</p>
${legend}
<h2>Résumé</h2>
${table(parts)}
<h2>Courbes</h2>
<div class="grid-charts">${CHARTS.map(c => chart(parts, c, n)).join('\n')}</div>
<h2>Hypothèses</h2>
<ul class="notes">${meta.notes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
<h2>Résumé texte</h2>
<pre>${esc(parts.map(p => summaryText(p.summary).join('\n')).join('\n\n'))}</pre>
<p class="notes">Commande : <code>${esc(meta.command)}</code></p>
</main><script>${SCRIPT}</script></body></html>
`
}
