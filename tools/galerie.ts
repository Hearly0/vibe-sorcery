// Every monster, shouted spell and grimoire page, played on demand in one page, outside the game: nothing
// in the game itself may show what is above the player's level. Drawn by the game's own code.
// Run: node tools/galerie.mjs  → tools/out/galerie.html (in French, kept out of git)
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { homeOf } from '../hooks/biomes.ts'
import { buildEvent, finalize, foeName, FOE_STATS, freshRun, heroMax, NEUTRAL, NEW_SAVE, summonBoss } from '../hooks/game.ts'
import { setLang } from '../hooks/i18n.ts'
import { eventSeconds, sceneSvg, townSvg } from '../hooks/scene.ts'
import { SPELLS } from '../hooks/spells.ts'

setLang('fr')
const T = 5_000_000
const pages = SPELLS.flatMap(s => Array.from({ length: s.pages }, () => s.id))
const bag = (['baton', 'chapeau', 'robe', 'amulette'] as const).map((base, i) => ({ uid: i + 1, base, rarity: 'rare' as const }))
const worn = { arme: 1, tete: 2, corps: 3, bijou: 4 }
const shouted = SPELLS.filter(s => s.cry).map(s => s.id)

type Shot = { group: string; name: string; note: string; seconds: number; svg: string }
const shots: Shot[] = []

const quest = (level: number, nonce: number, biome: string, known: readonly string[]): any => {
  const prog = { ...NEW_SAVE, level, bag, worn, uid: 5, pages: known }
  return {
    phase: 'event', prog, run: freshRun(1), ev: null, boss: null, loot: null, diff: NEUTRAL, heroHp: heroMax(prog as any), at: T, steps: 1, nonce,
    tab: 'combat', pick: 0, log: [], page: 'sorts', biome: { id: biome, from: biome, at: 0, n: 1, quiet: 0, lastAt: T },
  }
}

/** The first fight, among many drawn at random, that shows what is wanted. */
function fight(level: number, foe: string, known: readonly string[], want: (ev: any) => boolean, mult = 1): { q: any; ev: any } | undefined {
  const biome = homeOf(foe as any) ?? 'default'
  for (let nonce = 1; nonce < 4000; nonce++) {
    const q = { ...quest(level, nonce, biome, known), diff: { ...NEUTRAL, mult } }
    const ev = buildEvent(q, 'foe', 'Bash', 'Bash', T, 1, foe as any)
    // in a themed biome the game draws one of its monsters at random: keep only the one asked for
    if (ev.foe === foe && want(ev)) return { q, ev }
  }
  return undefined
}
const plain = (ev: any) => ev.casts.every((c: any) => !shouted.includes(c.spell))

for (const foe of Object.keys(FOE_STATS)) {
  const home = homeOf(foe as any)
  const group = home === 'code' ? 'Flux de code' : home === 'jungle' ? 'Jungle' : home === 'castle' ? 'Château' : 'Plaines et outils'
  for (const [note, want] of [
    ['vaincu', (ev: any) => plain(ev) && ev.killed && ev.casts.length > 1 && ev.hurt > 0],
    ["s'enfuit", (ev: any) => plain(ev) && !ev.killed],
  ] as const) {
    // some only get away from a young hero, or when the difficulty is high
    const f = [9, 5, 3, 14, 20, 1].reduce<ReturnType<typeof fight>>((got, level) => got ?? fight(level, foe, [], want), undefined) ?? fight(5, foe, [], want, 2)
    if (!f) console.log('introuvable :', foe, note)
    if (f) shots.push({ group, name: foeName(foe as any), note, seconds: eventSeconds(f.ev), svg: sceneSvg({ ...f.q, ev: f.ev }) })
  }
}
for (const id of shouted) {
  const sp = SPELLS.find(s => s.id === id)
  const last = (ev: any) => ev.killed && ev.foes.length > 1 && ev.casts.length > 1 && ev.casts.at(-1).spell === id && plain({ casts: ev.casts.slice(0, -1) })
  const f = fight(16, 'slime', pages, last)
  // the cataclysm has two faces: every sky it can be cast under is here
  for (const form of sp?.faces ? (['sun', 'moon'] as const) : [undefined]) {
    const name = (form && sp?.faces?.[form].name) ?? sp?.name ?? id
    const casts = f?.ev.casts.map((c: any) => (c.spell === id ? { ...c, form } : c))
    for (const [biome, note] of (form === 'sun' ? [['code', 'flux de code']] : form ? [['default', 'plaines'], ['jungle', 'jungle'], ['castle', 'château'], ['code', 'flux de code']] : [['default', 'en combat']]) as [string, string][])
      if (f) shots.push({ group: 'Sorts criés', name, note, seconds: eventSeconds({ ...f.ev, casts }), svg: sceneSvg({ ...f.q, biome: { ...f.q.biome, id: biome, from: biome }, ev: { ...f.ev, casts } }) })
    const q = quest(16, 7, 'default', pages)
    const boss = { ...summonBoss(q, T - 1_000_000), move: 'hero', casts: 3, dealt: 900, cast: { spell: id, ...(form ? { form } : {}), chance: 5, damage: 310 } }
    shots.push({ group: 'Sorts criés', name, note: 'contre le wyrm', seconds: 4, svg: sceneSvg({ ...q, phase: 'boss', boss } as any) })
    // the final blow, on a day the record falls
    const fall = { ...boss, hp: 0, move: 'fall' }
    const done = finalize({ ...q, prog: { ...q.prog, best: 800 }, phase: 'boss', boss: fall } as any, true, T)
    shots.push({ group: 'Sorts criés', name, note: 'coup de grâce et record', seconds: 6.5, svg: sceneSvg({ ...q, phase: 'loot', boss: fall, loot: done.loot, prog: done.prog } as any) })
  }
}
for (const [kind, name] of [['chest', 'Coffre'], ['shrine', 'Sanctuaire']] as const)
  for (const done of [false, true])
    for (let nonce = 1; nonce < 4000; nonce++) {
      const spell = SPELLS.find(s => s.id === 'async')
      // two pages of Firestorm already found, then the third one
      const q = quest(6, nonce, 'default', done && spell ? ['async', 'async'] : [])
      const ev = buildEvent(q, kind, 'Read', 'Read', T, 1)
      if (!ev.page || (ev.page.n >= (SPELLS.find(s => s.id === ev.page?.spell)?.pages ?? 9)) !== done) continue
      shots.push({ group: 'Pages de grimoire', name, note: done ? 'dernière page' : 'une page', seconds: eventSeconds(ev), svg: sceneSvg({ ...q, ev }) })
      break
    }

// ordinary spells, one fight each
for (const sp of SPELLS.filter(x => !x.cry)) {
  const f = fight(16, 'slime', pages, ev => ev.killed && ev.foes.length > 1 && ev.casts.at(-1).spell === sp.id && plain(ev))
  if (f) shots.push({ group: 'Sorts ordinaires', name: sp.name, note: 'en combat', seconds: eventSeconds(f.ev), svg: sceneSvg({ ...f.q, ev: f.ev }) })
  else console.log('introuvable :', sp.id)
}
// what the road holds
const find = (name: string, note: string, kind: 'chest' | 'shrine' | 'thought', want: (ev: any) => boolean) => {
  for (let nonce = 1; nonce < 4000; nonce++) {
    const q = quest(6, nonce, 'default', [])
    const ev = buildEvent(q, kind, 'Read', kind === 'shrine' ? 'Écrire les tests' : 'Read', T, 1)
    if (!want(ev)) continue
    shots.push({ group: 'Trouvailles', name, note, seconds: eventSeconds(ev), svg: sceneSvg({ ...q, ev }) })
    return
  }
  console.log('introuvable :', name, note)
}
find('Coffre', 'or', 'chest', ev => !ev.page && !ev.potion && !ev.item)
find('Coffre', 'potion', 'chest', ev => !ev.page && ev.potion && !ev.item)
find('Coffre', 'équipement', 'chest', ev => !ev.page && !ev.potion && ev.item)
find('Sanctuaire', 'étape du plan', 'shrine', ev => !ev.page)
find('Cristal de pensée', 'réflexion', 'thought', () => true)
// the wyrm, from its arrival to the end
{
  const q = quest(9, 7, 'castle', [])
  const add = (note: string, seconds: number, extra: any) => shots.push({ group: 'Wyrm de fin de tour', name: 'Wyrm', note, seconds, svg: sceneSvg({ ...q, phase: 'boss', ...extra }) })
  const b = summonBoss(q, T)
  const cast = { spell: SPELLS[0]?.id, chance: 20, damage: 90 }
  add('arrivée', 3, { boss: { ...b, move: 'intro' } })
  const old = { ...b, at: T - 1_000_000, casts: 3, dealt: 400, cast }
  add('reçoit un sort', 1.6, { boss: { ...old, move: 'hero' } })
  add('souffle qui touche', 1.8, { boss: { ...old, move: 'dragon', breaths: 1, breath: 12 } })
  add('souffle bloqué', 1.8, { boss: { ...old, move: 'dragon', breaths: 1, breath: 0 } })
  for (const [note, win] of [['victoire', true], ['retraite', false]] as const) {
    const fall = { ...old, hp: win ? 0 : 200, casts: 6, dealt: 900, move: win ? 'fall' : 'hero' }
    const done = finalize({ ...q, phase: 'boss', boss: fall } as any, win, T)
    add(note, 4.4, { phase: 'loot', boss: fall, loot: done.loot, prog: done.prog })
  }
}
// familiars
for (const n of [1, 3]) {
  const mates = [0, 1, 2].slice(0, n).map(slot => ({ id: `m${slot}`, from: 'agent', slot, at: T - 5000 - slot * 900, acts: 4, light: 2, coins: 0 }))
  const name = n === 1 ? 'Un familier' : 'Trois familiers'
  const walk = { ...quest(9, 5, 'default', []), phase: 'walk', mates }
  shots.push({ group: 'Familiers', name, note: 'en marche', seconds: 6, svg: sceneSvg(walk) })
  for (let nonce = 1; nonce < 4000; nonce++) {
    const q = { ...quest(9, nonce, 'default', []), mates }
    const ev = buildEvent(q as any, 'foe', 'Bash', 'Bash', T, 1, 'slime')
    if (!ev.killed || (ev.helps?.length ?? 0) < n || ev.casts.length < 2 || !plain(ev)) continue
    shots.push({ group: 'Familiers', name, note: 'en combat', seconds: eventSeconds(ev), svg: sceneSvg({ ...q, ev } as any) })
    break
  }
  if (n === 1) {
    shots.push({ group: 'Familiers', name, note: 'arrive', seconds: 3, svg: sceneSvg({ ...walk, mates: mates.map(m => ({ ...m, at: T, acts: 0 })) } as any) })
    shots.push({ group: 'Familiers', name, note: 'repart avec son or', seconds: 3, svg: sceneSvg({ ...walk, mates: mates.map(m => ({ ...m, left: { at: T, ok: true, gold: 6 } })) } as any) })
  }
}
// places and quiet moments
for (const [id, name] of [['default', 'Plaines'], ['code', 'Flux de code'], ['jungle', 'Jungle'], ['castle', 'Château']] as const)
  shots.push({ group: 'Décors et pauses', name, note: 'en marche', seconds: 8, svg: sceneSvg({ ...quest(9, 5, id, []), phase: 'walk' }) })
shots.push({ group: 'Décors et pauses', name: 'Changement de décor', note: 'plaines vers jungle', seconds: 3, svg: sceneSvg({ ...quest(9, 5, 'jungle', []), phase: 'walk', biome: { id: 'jungle', from: 'default', at: T, n: 1, quiet: 0, lastAt: T } }) })
shots.push({ group: 'Décors et pauses', name: 'Feu de camp', note: 'entre deux prompts', seconds: 8, svg: sceneSvg({ ...quest(9, 5, 'default', []), phase: 'camp' }) })
for (const kind of ['question', 'permission'] as const)
  shots.push({ group: 'Décors et pauses', name: 'Ville', note: kind === 'question' ? 'Claude pose une question' : 'Claude attend une autorisation', seconds: 8, svg: townSvg({ ...quest(9, 5, 'default', []), phase: 'walk' }, { road: true, why: [kind === 'question' ? 'ask' : 'permission'], kind, since: T, rested: 0 } as any) })

const ORDER = ['Trouvailles', 'Pages de grimoire', 'Sorts criés', 'Sorts ordinaires', 'Wyrm de fin de tour', 'Familiers', 'Décors et pauses', 'Plaines et outils', 'Flux de code', 'Jungle', 'Château']
shots.sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group))
const json = JSON.stringify(shots).replace(/</g, '\\u003c')
const html = `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vibe Sorcery : la galerie</title>
<style>
body{margin:0;background:#12101c;color:#e9e4f5;font:15px/1.4 ui-monospace,Menlo,monospace}
main{max-width:960px;margin:0 auto;padding:12px}
#scene{background:#05020c;aspect-ratio:16/9;overflow:hidden;position:sticky;top:0;z-index:1}#scene svg{width:100%;height:100%;display:block}
.bar{display:flex;gap:8px;align-items:center;padding:10px 0;flex-wrap:wrap}.bar b{flex:1 1 200px}
h2{font-size:13px;font-weight:600;color:#b9a8e6;margin:18px 0 6px}
button{font:inherit;color:inherit;background:#241f38;border:2px solid #3a3258;padding:8px 10px;min-height:44px;cursor:pointer}
button:focus-visible{outline:2px solid #ffc23a}button[aria-pressed=true]{background:#5b21b6;border-color:#9a3df0}
.list{display:flex;flex-wrap:wrap;gap:6px}
</style>
<main><div id="scene"></div>
<div class="bar"><b id="what"></b><button id="again">Rejouer</button><button id="loop" aria-pressed="true">En boucle</button><button id="slow" aria-pressed="false">Ralenti</button></div>
<div id="lists"></div></main>
<script>
const shots=${json};
const $=id=>document.getElementById(id);let now=0,timer,looping=true,slow=false;
function play(i){now=i;clearTimeout(timer);const s=shots[i];$('scene').innerHTML=s.svg;$('what').textContent=s.name+' ('+s.note+')';
document.querySelectorAll('[data-i]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.i===i));
if(slow)document.getAnimations().forEach(a=>a.playbackRate=.25);
if(looping)timer=setTimeout(()=>play(i),(s.seconds+.6)*1000*(slow?4:1))}
let html='',group='';shots.forEach((s,i)=>{if(s.group!==group){html+=(group?'</div>':'')+'<h2>'+s.group+'</h2><div class="list">';group=s.group}html+='<button data-i="'+i+'">'+s.name+' · '+s.note+'</button>'});
$('lists').innerHTML=html+'</div>';
$('lists').onclick=e=>{const b=e.target.closest('[data-i]');if(b)play(+b.dataset.i)};
$('again').onclick=()=>play(now);
$('loop').onclick=e=>{looping=!looping;e.target.setAttribute('aria-pressed',looping);play(now)};
$('slow').onclick=e=>{slow=!slow;e.target.setAttribute('aria-pressed',slow);play(now)};
play(0);
</script></html>`
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'out')
mkdirSync(out, { recursive: true })
writeFileSync(path.join(out, 'galerie.html'), html)
console.log(`${shots.length} scènes, ${(html.length / 1e6).toFixed(1)} Mo : tools/out/galerie.html`)
for (const s of shots.filter(x => x.svg.length > 124_000)) console.log('trop lourd', s.name, s.svg.length)
console.log([...new Set(shots.map(s => `${s.group}: ${shots.filter(x => x.group === s.group).length}`))].join(' | '))
