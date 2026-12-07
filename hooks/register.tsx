import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Difficulty, EventKind, Item, Progress, Quest, Tab } from '../types'
import {
  BAG_MAX,
  buyChest,
  buyOffer,
  buyPotion,
  forge,
  forgeCost,
  PRICES,
  rerollShop,
  shopNow,
  shopOffers,
  BASES,
  NEUTRAL,
  NEW_SAVE,
  SPELLS,
  difficulty,
  duelMove,
  finishBoss,
  summonBoss,
  buildEvent,
  finalize,
  fr,
  freshRun,
  addItem,
  baseById,
  equip,
  heroMax,
  hurtHero,
  isWorn,
  itemName,
  itemStat,
  kindFor,
  logLine,
  ownedSpells,
  pushLog,
  readSave,
  rarityOdds,
  rarityOf,
  pctText,
  restHeal,
  REST,
  sell,
  SETS,
  setCounts,
  SLOTS,
  slotName,
  spellById,
  spellPool,
  stats,
  unequip,
  wornItems,
  xpNeeded,
} from './game'
import type { Buy, SetId } from './game'
import { biomeName, eventSeconds, sceneAlt, sceneSvg } from './scene'

const PANE = 'vibe-sorcery'
const TITLE = 'Vibe Sorcery'
const SAVE_KEY = 'save'

const INITIAL: Quest = {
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
  nonce: 0,
  tab: 'combat',
  pick: 0,
  log: [],
}

// Change the tag when Quest's fields change: it declines what an older version stored.
const quest = atom({ plugin: 'vibe-sorcery', key: 'quest' } as const, INITIAL, { shape: 'rpg-6' })

/** Saves the progress with the hero's current HP. */
async function save($: EngineInterface): Promise<void> {
  const q = await read($, quest)
  await $.store.set(SAVE_KEY, { ...q.prog, hp: q.heroHp })
}

// ── The animation queue: each action plays at least its own duration ─────────

type Action =
  | { kind: 'start'; diff: Difficulty }
  | { kind: 'event'; ev: EventKind; tool: string; label: string }
  | { kind: 'boss' }
  | { kind: 'end'; win: boolean }
  | { kind: 'settle' }
  | { kind: 'dismiss' }

let queue: Action[] = []
let busyUntil = 0
let timerArmed = false
let pumping = false
let bossShown = false
let bossChars = 0
/** Moves the streamed answer has earned: each one makes the next duel move come sooner. */
let haste = 0
/** Bumped to stop the duel loop: a tick from an older fight does nothing. */
let duelGen = 0

function enqueue($: EngineInterface, a: Action): void {
  if (a.kind === 'boss') {
    if (bossShown) return
    bossShown = true
  }
  queue.push(a)
  void pump($)
}

async function pump($: EngineInterface): Promise<void> {
  // One action at a time: a second call while one is applying waits for its timer.
  if (timerArmed || pumping) return
  pumping = true
  try {
    const now = await $.clock.now()
    if (now < busyUntil) {
      arm($, busyUntil - now)
      return
    }
    let a = queue.shift()
    // "settle" (back to walking) only plays when nothing else waits behind it.
    while (a && a.kind === 'settle' && queue.length > 0) a = queue.shift()
    if (!a) return
    const ms = await apply($, a, now)
    busyUntil = now + ms
    if (queue.length > 0) arm($, ms)
  } finally {
    pumping = false
  }
}

function arm($: EngineInterface, ms: number): void {
  timerArmed = true
  $.clock.after(Math.max(16, ms), () => {
    timerArmed = false
    void pump($)
  })
}

async function apply($: EngineInterface, a: Action, now: number): Promise<number> {
  switch (a.kind) {
    case 'start': {
      // A new prompt: same map, same hero, new fight. Nothing is reset.
      // HP do not refill: a short rest gives back 20 % of the max, potions do the rest.
      await update($, quest, q => {
        const rest = restHeal(q)
        return {
          ...q,
          phase: q.phase === 'loot' ? ('walk' as const) : q.phase,
          boss: null,
          tab: 'combat' as const,
          log: pushLog(q.log, `▶ Prompt #${q.prog.prompts + 1} · difficulté ×${fr(a.diff.mult)} (${a.diff.main})${rest > 0 ? ` · repos +${rest} PV` : ''}`),
          run: freshRun(q.prog.prompts + 1),
          diff: a.diff,
          heroHp: q.heroHp + rest,
          at: now,
          nonce: q.nonce + 1,
        }
      })
      await save($)
      return 0
    }
    case 'event': {
      // the dragon is up: the scene stays on the duel, the event only counts
      if ((await read($, quest)).boss) {
        await update($, quest, q => {
          if (!q.boss) return q
          const ev = buildEvent(q, a.ev, a.tool, a.label, now, 1)
          const hit = hurtHero(q, ev.hurt)
          const got = ev.item ? addItem({ ...q.prog, potions: hit.potions + (ev.potion ? 1 : 0) }, ev.item) : undefined
          const kept = got?.kept ? got.prog.bag[got.prog.bag.length - 1] : undefined
          return {
            ...q,
            prog: got ? got.prog : { ...q.prog, potions: hit.potions + (ev.potion ? 1 : 0) },
            heroHp: hit.heroHp,
            run: {
              ...q.run,
              gold: q.run.gold + ev.gold,
              xp: q.run.xp + ev.xp,
              kills: q.run.kills + ev.kills,
              chests: q.run.chests + (ev.kind === 'chest' ? 1 : 0),
              shrines: q.run.shrines + (ev.kind === 'shrine' ? 1 : 0),
              thoughts: q.run.thoughts + (ev.kind === 'thought' ? 1 : 0),
              potions: q.run.potions + (ev.potion ? 1 : 0),
              events: q.run.events + 1,
              ko: q.run.ko + hit.ko,
              found: kept ? [...q.run.found, kept] : q.run.found,
              sold: q.run.sold + (got?.gold ?? 0),
            },
            log: pushLog(q.log, `${logLine(ev)} · pendant le duel`),
            steps: q.steps + 1,
          }
        })
        await save($)
        return 0
      }
      const backlog = queue.filter(x => x.kind === 'event').length
      const speed = backlog >= 3 ? 0.5 : backlog >= 1 ? 0.75 : 1
      let ms = 0
      await update($, quest, q => {
        const ev = buildEvent(q, a.ev, a.tool, a.label, now, speed)
        ms = Math.round(eventSeconds(ev) * 1000)
        const hit = hurtHero(q, ev.hurt)
        const potions = hit.potions + (ev.potion ? 1 : 0)
        // a chest may hold a piece of equipment: in the bag at once (worn if its slot is empty)
        const got = ev.item ? addItem({ ...q.prog, potions }, ev.item) : undefined
        const nextProg = got ? got.prog : { ...q.prog, potions }
        const kept = got?.kept ? nextProg.bag[nextProg.bag.length - 1] : undefined
        const run = {
          ...q.run,
          gold: q.run.gold + ev.gold,
          xp: q.run.xp + ev.xp,
          kills: q.run.kills + ev.kills,
          chests: q.run.chests + (ev.kind === 'chest' ? 1 : 0),
          shrines: q.run.shrines + (ev.kind === 'shrine' ? 1 : 0),
          thoughts: q.run.thoughts + (ev.kind === 'thought' ? 1 : 0),
          potions: q.run.potions + (ev.potion ? 1 : 0),
          events: q.run.events + 1,
          ko: q.run.ko + hit.ko,
          found: kept ? [...q.run.found, kept] : q.run.found,
          sold: q.run.sold + (got?.gold ?? 0),
        }
        return {
          ...q,
          phase: 'event' as const,
          ev,
          run,
          log: pushLog(q.log, logLine(ev) + (got && !got.kept ? ` · sac plein, vendu +${got.gold} or` : '') + (hit.ko ? ' · KO !' : '')),
          prog: nextProg,
          heroHp: hit.heroHp,
          at: now,
          steps: q.steps + 1,
          nonce: q.nonce + 1,
        }
      })
      await save($)
      queue.push({ kind: 'settle' })
      return ms
    }
    case 'dismiss':
      // the text was a preamble, not the answer: the dragon leaves, the road comes back
      duelGen += 1
      await update($, quest, q =>
        q.phase === 'boss' && q.boss ? { ...q, phase: 'walk' as const, boss: null, log: pushLog(q.log, '🐉 Le dragon se retire : Claude n’a pas fini'), at: now } : q,
      )
      return 0
    case 'settle':
      await update($, quest, q => (q.phase === 'event' ? { ...q, phase: q.boss ? ('boss' as const) : ('walk' as const), ev: null, at: now } : q))
      return 0
    case 'boss': {
      await update($, quest, q => {
        if (q.boss) return { ...q, phase: 'boss' as const, ev: null, at: now }
        const boss = summonBoss(q, now)
        return {
          ...q,
          phase: 'boss' as const,
          ev: null,
          boss,
          log: pushLog(q.log, `🐉 Le dragon de la réponse apparaît (${boss.max} PV)`),
          at: now,
          nonce: q.nonce + 1,
        }
      })
      startDuel($)
      // the loot waits for at least one full exchange: a spell, then a breath on the shield
      return INTRO_MS + 2 * MOVE_MS
    }
    case 'end': {
      duelGen += 1
      await update($, quest, q => {
        // the final blow and the fall play in the dragon's lair, under the victory panel
        const boss = q.boss && q.phase === 'boss' ? (a.win ? finishBoss(q.boss, q) : { ...q.boss, move: 'intro' as const }) : null
        const done = finalize(q, a.win, now)
        return {
          ...q,
          phase: 'loot' as const,
          ev: null,
          boss,
          prog: done.prog,
          loot: done.loot,
          tab: 'butin' as const,
          log: pushLog(q.log, a.win ? `🏆 Victoire ! +${done.loot.gold} or, +${done.loot.xp} XP` : `🏳 Retraite · +${done.loot.gold} or`),
          run: { ...q.run, gold: 0, xp: 0 },
          at: now,
          nonce: q.nonce + 1,
        }
      })
      await save($)
      return LOOT_MS
    }
  }
}

// ── The duel: a clock drives it, move after move, while the dragon is up ────

/** The dragon's entrance, one move of the duel, the same move when the answer hurries it. */
const INTRO_MS = 1200
const MOVE_MS = 1300
const HASTE_MS = 750
/** The final blow, the fall and the victory panel. */
const LOOT_MS = 4200
/** Streamed characters that earn one hurried move. */
const CHARS_PER_HASTE = 300

function startDuel($: EngineInterface): void {
  duelGen += 1
  const gen = duelGen
  $.clock.after(INTRO_MS, () => void duelTick($, gen))
}

/** One move: the hero casts after the entrance and after each breath, the dragon after each spell. */
async function duelTick($: EngineInterface, gen: number): Promise<void> {
  if (gen !== duelGen) return
  const now = await $.clock.now()
  let up = false
  let breathed = false
  await update($, quest, q => {
    if (q.phase !== 'boss' || !q.boss) return q
    up = true
    const move = q.boss.move === 'hero' ? ('dragon' as const) : ('hero' as const)
    breathed = move === 'dragon'
    return duelMove(q, move, now)
  })
  if (!up || gen !== duelGen) return
  if (breathed) await save($)
  const fast = haste > 0
  if (fast) haste -= 1
  $.clock.after(fast ? HASTE_MS : MOVE_MS, () => void duelTick($, gen))
}

/** The plan step in progress, from an update_plan / TodoWrite call's arguments. */
function planLabel(e: unknown): string {
  const o = (typeof e === 'object' && e !== null ? e : {}) as Record<string, unknown>
  const items = Array.isArray(o.items) ? o.items : Array.isArray(o.todos) ? o.todos : []
  for (const it of items) {
    if (typeof it !== 'object' || it === null) continue
    const r = it as Record<string, unknown>
    if (r.status === 'in_progress' && typeof r.content === 'string') return r.content
  }
  if (o.advance === true) return 'Étape suivante'
  return 'Le plan avance'
}

// ── Hooks ────────────────────────────────────────────────────────────────────

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'sorcery', description: 'Ouvre le panneau de Vibe Sorcery et affiche la progression du mage' })
    // Load the save; a reload keeps the scene but never a fight whose queue was lost.
    const stored = readSave(await $.store.get(SAVE_KEY))
    const now = await $.clock.now()
    await update($, quest, q => {
      const prog = stored && stored.prompts >= q.prog.prompts ? stored : q.prog
      const stale = q.phase === 'event' || q.phase === 'boss'
      return {
        ...q,
        prog,
        phase: stale ? ('walk' as const) : q.phase,
        ev: stale ? null : q.ev,
        boss: stale ? null : q.boss,
        // the saved HP win over a fresh engine's full bar: wounds carry over between sessions too
        heroHp: stored && prog === stored ? (stored.hp > 0 ? Math.min(stored.hp, heroMax(prog)) : heroMax(prog)) : Math.min(q.heroHp, heroMax(prog)) || heroMax(prog),
        at: now,
      }
    })
    void $.ui.open({ id: PANE, title: TITLE })

    return next(e)
  })

  on('command.run', { command: 'sorcery' }, async $ => {
    await $.ui.open({ id: PANE, title: TITLE })
    const q = await read($, quest)
    const p = q.prog
    const gear = wornItems(p).map(it => `${itemName(it)} (${rarityOf(it.rarity).name})`).join(', ') || 'aucun'
    const pool = spellPool(p)
      .map(x => `${x.spell.name} ${x.chance} %`)
      .join(' · ')
    return {
      text: `${p.hero === 'claude' ? 'Claude' : 'Le sorcier'} · niveau ${p.level} (${p.xp} XP) · ${p.gold} or · ${p.potions} potions · ${p.bosses} dragons vaincus en ${p.prompts} prompts\nÉquipement porté : ${gear} · ${p.bag.length}/${BAG_MAX} dans le sac\nSorts : ${pool}\nDifficulté actuelle ×${fr(q.diff.mult)} (${q.diff.main})\nPersonnage : change-le avec le bouton « Jouer Claude » ou « Jouer le sorcier » du panneau, à côté du niveau.`,
    }
  })

  // Each prompt sends the mage into battle on the same, endless map.
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      bossShown = false
      bossChars = 0
      haste = 0
      duelGen += 1
      let diff = NEUTRAL
      try {
        const u = await $.session.usage()
        const week = u.rateLimits.find(r => r.kind === 'seven_day')?.percentUsed
        diff = difficulty({ week, context: u.context.percent, tokens: u.context.tokens })
      } catch {
        // no usage figures here: neutral difficulty
      }
      enqueue($, { kind: 'start', diff })
    }

    return next(e)
  })

  // Thinking brings a crystal; a long answer without tools summons the dragon.
  on('turn.step', async function* ($, e, next) {
    if (e.agentId !== undefined) return yield* next(e)
    let text = 0
    let sawTool = false
    let thought = false
    let summoned = false
    let wrapUp = false
    for await (const c of next(e)) {
      if (c.kind === 'tool') {
        sawTool = true
        if (/wrap_up/.test(c.name)) wrapUp = true
      } else if (c.kind === 'thinking' && !thought) {
        thought = true
        // a crystal only when the road is clear, so thinking never delays the loot screen
        if (!bossShown && !queue.some(x => x.kind !== 'settle')) enqueue($, { kind: 'event', ev: 'thought', tool: '', label: 'réflexion' })
      } else if (c.kind === 'text' && !sawTool) {
        text += c.text.length
        if (!bossShown && text > 400) {
          summoned = true
          enqueue($, { kind: 'boss' })
        }
        // the answer streaming on hurries the duel, it never skips a move
        if (bossShown) {
          bossChars += c.text.length
          while (bossChars >= CHARS_PER_HASTE) {
            bossChars -= CHARS_PER_HASTE
            haste = Math.min(4, haste + 1)
          }
        }
      }
      yield c
    }
    // the long text came before tools: it was not the answer, so the dragon goes back
    // (a step that also wraps up keeps it: the answer comes right after)
    if (summoned && sawTool && !wrapUp) {
      bossShown = false
      bossChars = 0
      haste = 0
      if (queue.some(x => x.kind === 'boss')) queue = queue.filter(x => x.kind !== 'boss')
      else enqueue($, { kind: 'dismiss' })
    }
  })

  // Each tool call is something on the road: a monster, a chest, or a plan shrine.
  on('tool.call', async ($, e, next) => {
    if (e.agentId === undefined) {
      if (/wrap_up/.test(e.tool)) enqueue($, { kind: 'boss' })
      else {
        const kind = kindFor(e.tool)
        enqueue($, { kind: 'event', ev: kind, tool: e.tool, label: kind === 'shrine' ? planLabel(e) : e.tool })
      }
    }

    return next(e)
  })

  // The end of a prompt: the loot screen (partial loot if the turn was cut short).
  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      if (e.reason === 'answer' && !bossShown) enqueue($, { kind: 'boss' })
      enqueue($, { kind: 'end', win: e.reason === 'answer' })
    }

    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const q = await read($, quest)
    if (e.surface === 'terminal') {
      const { Box, Text } = $.ui.resolve(e)
      const c = q.phase === 'boss' ? q.boss?.cast : q.ev?.casts[q.ev.casts.length - 1]
      return (
        <Box flexDirection="column">
          <Text bold>
            Niv. {q.prog.level} · PV {q.heroHp}/{heroMax(q.prog)} · {q.prog.gold + q.run.gold} or · {q.prog.potions} potions · {wornItems(q.prog).length}/4 équipés
          </Text>
          <Text>{sceneAlt(q)}</Text>
          {c !== undefined && (
            <Text dimColor>
              sort ({c.chance} %) : {spellById(c.spell).code}
            </Text>
          )}
          <Text dimColor>
            Difficulté ×{fr(q.diff.mult)} : {q.diff.main}
          </Text>
        </Box>
      )
    }

    // Like a DS: the game on top, the info below, in the surface's own readable text.
    const { Box, Text, Button, Svg, Progress } = $.ui.resolve(e)
    const p = q.prog
    const max = heroMax(p)
    const d = q.diff
    const diffColor = d.mult < 1 ? 'green' : d.mult < 1.4 ? 'yellow' : 'red'
    const setTab = (tab: Tab) => () => update($, quest, x => ({ ...x, tab }))
    const keep = async (fn: (x: Quest) => Quest) => {
      const next = await update($, quest, fn)
      await save($)
    }
    // a purchase: pay, log it, show what was bought (max HP may change with a forged piece)
    const shop = (fn: (pr: Progress) => Buy, line: (b: Buy) => string) =>
      keep(x => {
        const b = fn(x.prog)
        if (!b.ok) return { ...x, log: pushLog(x.log, `🏪 Pas possible : ${b.why}`) }
        return { ...x, prog: b.prog, pick: b.item?.uid ?? x.pick, heroHp: Math.min(x.heroHp, heroMax(b.prog)), log: pushLog(x.log, line(b)) }
      })
    const TABS: [Tab, string][] = [
      ['combat', '⚔ Combat'],
      ['butin', '🎁 Butin'],
      ['inventaire', '🎒 Inventaire'],
      ['grimoire', '📖 Grimoire'],
      ['boutique', '🏪 Boutique'],
    ]

    // one piece of equipment, framed in its rarity's colour
    const card = (it: Item, key: string) => {
      const b = baseById(it.base)
      const r = rarityOf(it.rarity)
      const sp = spellById(b?.spell ?? '')
      return (
        <Box key={key} flexDirection="column" borderStyle="round" borderColor={r.color} paddingX="sm">
          <Text weight="bold" color={r.color}>
            {r.mark} {b?.icon} {itemName(it)} · {r.name}
          </Text>
          <Text>
            {b ? `${slotName(b.slot)} · set ${SETS[b.set].name} · ` : ''}
            {itemStat(it).text}
          </Text>
          <Text>
            Débloque : {sp.name}
            {isWorn(p, it.uid) ? ' · porté' : ''}
          </Text>
          <Text mono>{sp.code}</Text>
        </Box>
      )
    }

    let body
    if (q.tab === 'combat') {
      const ev = q.ev
      const b = q.boss
      const c = q.phase === 'boss' ? b?.cast : q.phase === 'event' ? ev?.casts[ev.casts.length - 1] : undefined
      const now =
        q.phase === 'boss' && b
          ? `🐉 Dragon de la réponse · ${Math.round(b.hp)}/${b.max} PV`
          : q.phase === 'event' && ev
            ? logLine(ev)
            : q.phase === 'loot'
              ? 'Prompt terminé : le butin est dans l’onglet Butin.'
              : q.run.prompt === 0
                ? 'Envoie un message à Claude pour lancer le premier combat.'
                : `Le mage marche · ${biomeName(q)} · ${q.steps} rencontres`
      body = (
        <Box flexDirection="column" gap="sm">
          <Text weight="semibold">{now}</Text>
          {q.phase === 'boss' && b && <Progress label="Dragon" value={b.hp} max={b.max} valueText={`${Math.round(b.hp)} PV`} color="red" />}
          {c !== undefined && (
            <Box flexDirection="column">
              <Text color="cyan">
                {spellById(c.spell).name} · {c.chance} % de chance{c.damage > 0 ? ` · ${c.damage} dégâts` : ''}
              </Text>
              <Text mono>{spellById(c.spell).code}</Text>
            </Box>
          )}
          <Text size="footnote" dimColor>
            JOURNAL
          </Text>
          {q.log.length === 0 ? (
            <Text dimColor>Rien encore : chaque action de Claude s’inscrira ici.</Text>
          ) : (
            [...q.log].reverse().map((line, i) => (
              <Text key={`log-${q.log.length - i}`} dimColor={i > 0} wrap="truncate-end">
                {line}
              </Text>
            ))
          )}
        </Box>
      )
    } else if (q.tab === 'butin') {
      const l = q.loot
      body = !l ? (
        <Text dimColor>Le premier butin arrive à la fin du premier prompt.</Text>
      ) : (
        <Box flexDirection="column" gap="sm">
          <Text size="heading" weight="bold" color={l.win ? 'yellow' : undefined}>
            {l.win ? `Butin du prompt #${l.prompt}` : `Retraite · butin partiel du prompt #${l.prompt}`}
          </Text>
          <Text>
            🪙 +{l.gold} or · ✨ +{l.xp} XP · 🧪 +{l.potions} potion{l.potions > 1 ? 's' : ''} · ⚔ {l.kills} monstre{l.kills > 1 ? 's' : ''}
          </Text>
          {l.levelUp && (
            <Text weight="bold" color="cyan">
              Niveau {l.level} ! PV max et dégâts en hausse.
            </Text>
          )}
          {l.items.length > 0 && (
            <Text size="footnote" dimColor>
              ÉQUIPEMENT TROUVÉ
            </Text>
          )}
          {l.items.map(it => card(it, `loot-${it.uid}`))}
          {l.sold > 0 && <Text dimColor>Sac plein : objets vendus, +{l.sold} or.</Text>}
          {l.items.length === 0 && (
            <Text dimColor>{l.win ? `Pas d’équipement cette fois : garanti d’ici ${Math.max(1, 3 - p.pity)} prompt(s).` : 'Pas d’équipement du dragon sans le vaincre.'}</Text>
          )}
          {l.ko > 0 && <Text color="red">KO ×{l.ko} pendant le prompt : −40 % d’or et pas d’équipement du dragon. Garde des potions !</Text>}
          <Text size="footnote" dimColor>
            Difficulté ×{fr(l.diff.mult)} = 0,8 + 0,8×semaine {fr(l.diff.week, 2)} + 0,6×contexte {fr(l.diff.context, 2)} + 0,4×entrée {fr(l.diff.input, 2)}
            {l.diff.light ? ' − 0,1 (contexte léger)' : ''}
          </Text>
          <Box flexDirection="row" flexWrap="wrap" gap="sm">
            <Button key="go-inv" onPress={setTab('inventaire')}>
              Voir l’inventaire
            </Button>
            <Button key="go-grim" onPress={setTab('grimoire')}>
              Voir le grimoire
            </Button>
          </Box>
        </Box>
      )
    } else if (q.tab === 'inventaire') {
      const st = stats(p)
      const sets = setCounts(p)
      const picked = p.bag.find(x => x.uid === q.pick)
      const pickedBase = picked ? baseById(picked.base) : undefined
      const pickedWorn = picked ? isWorn(p, picked.uid) : false
      const current = pickedBase ? p.bag.find(x => x.uid === p.worn[pickedBase.slot]) : undefined
      const spare = p.bag.filter(x => !isWorn(p, x.uid))
      const commons = spare.filter(x => x.rarity === 'commun')
      const pick = (uid: number) => () => update($, quest, x => ({ ...x, pick: x.pick === uid ? 0 : uid }))
      // changing equipment changes max HP: the hero keeps what he has, up to the new max
      const wear = (fn: (pr: Progress) => Progress, line: string) =>
        keep(x => {
          const prog = fn(x.prog)
          return { ...x, prog, heroHp: Math.min(x.heroHp, heroMax(prog)), log: pushLog(x.log, line) }
        })
      const pct = (v: number) => Math.round(v * 100)
      body = (
        <Box flexDirection="column" gap="sm">
          <Box flexDirection="row" flexWrap="wrap" gap="sm" alignItems="center">
            <Text>
              🧪 {p.potions} potion{p.potions > 1 ? 's' : ''}
            </Text>
            {p.potions > 0 && q.heroHp < max && (
              <Button
                key="drink"
                variant="primary"
                onPress={() =>
                  keep(x => {
                    const m = heroMax(x.prog)
                    if (x.prog.potions <= 0 || x.heroHp >= m) return x
                    return { ...x, heroHp: Math.min(m, x.heroHp + Math.round(m * 0.5)), prog: { ...x.prog, potions: x.prog.potions - 1 }, log: pushLog(x.log, '🧪 Potion bue · +50 % PV') }
                  })
                }
              >
                Boire une potion (+50 % PV)
              </Button>
            )}
          </Box>
          <Text size="footnote" dimColor>
            Les PV ne remontent plus tout seuls : +{Math.round(REST * 100)} % de repos au début de chaque prompt, +15 aux sanctuaires, +6 aux cristaux. Une potion rend 50 % des PV, et le mage en boit une tout seul sous 30 %. Un KO coûte 40 % de l’or du prompt et l’équipement du dragon.
          </Text>
          <Text size="footnote" dimColor>
            ÉQUIPÉ · cliquer pour voir ou changer
          </Text>
          <Box flexDirection="row" flexWrap="wrap" gap="sm">
            {SLOTS.map(sl => {
              const it = p.bag.find(x => x.uid === p.worn[sl.id])
              return it ? (
                <Button key={`slot-${sl.id}`} variant={q.pick === it.uid ? 'primary' : 'secondary'} onPress={pick(it.uid)}>
                  {sl.icon} {rarityOf(it.rarity).mark} {itemName(it)}
                </Button>
              ) : (
                <Text key={`slot-${sl.id}`} dimColor>
                  {sl.icon} {sl.name} : vide
                </Text>
              )
            })}
          </Box>
          {picked && pickedBase && (
            <Box flexDirection="column" gap="sm">
              {card(picked, `pick-${picked.uid}`)}
              {!pickedWorn && current && (
                <Text dimColor>
                  À la place de : {itemName(current)} ({rarityOf(current.rarity).name}) · {itemStat(current).text}
                </Text>
              )}
              <Box flexDirection="row" flexWrap="wrap" gap="sm">
                {!pickedWorn && (
                  <Button key="equip" variant="primary" onPress={() => wear(pr => equip(pr, picked.uid), `🛡 ${itemName(picked)} équipé`)}>
                    Équiper
                  </Button>
                )}
                {!pickedWorn && (
                  <Button
                    key="sell"
                    onPress={() =>
                      keep(x => {
                        const r = sell(x.prog, [picked.uid])
                        return { ...x, prog: r.prog, pick: 0, log: pushLog(x.log, `🪙 ${itemName(picked)} vendu · +${r.gold} or`) }
                      })
                    }
                  >
                    Vendre (+{rarityOf(picked.rarity).price} or)
                  </Button>
                )}
                {(() => {
                  const c = forgeCost(picked)
                  if (!c) return null
                  return p.gold >= c.price ? (
                    <Button key="forge" onPress={() => shop(pr => forge(pr, picked.uid), b => `🔨 ${itemName(picked)} forgé en ${rarityOf(b.item?.rarity ?? 'rare').name}`)}>
                      Forger en {rarityOf(c.to).name} ({c.price} or)
                    </Button>
                  ) : (
                    <Text key="forge" dimColor>
                      🔨 Forge en {rarityOf(c.to).name} : {c.price} or
                    </Text>
                  )
                })()}
                {pickedWorn && (
                  <Button key="unequip" onPress={() => wear(pr => unequip(pr, picked.uid), `🎒 ${itemName(picked)} rangé dans le sac`)}>
                    Retirer
                  </Button>
                )}
              </Box>
            </Box>
          )}
          <Text size="footnote" dimColor>
            BONUS DE L’ÉQUIPEMENT
          </Text>
          <Text>
            ⚔ +{pct(st.dmg)} % dégâts · ❤ +{st.pv} PV max · 🍀 +{pct(st.luck)} % chance · ✨ +{pct(st.xp)} % XP{st.gold > 0 ? ` · 🪙 +${pct(st.gold)} % or` : ''}
            {st.armor > 0 ? ` · 🛡 −${pct(st.armor)} % de dégâts subis` : ''}
          </Text>
          {(Object.keys(SETS) as SetId[])
            .filter(id => sets[id] > 0)
            .map(id => (
              <Text key={`set-${id}`} color={sets[id] >= 2 ? 'green' : undefined} dimColor={sets[id] < 2}>
                ◆ Set {SETS[id].name} {sets[id]}/4 · 2 pièces : {SETS[id].two}
                {sets[id] >= 2 ? ' ✓' : ''} · 4 pièces : {SETS[id].four}
                {sets[id] >= 4 ? ' ✓' : ''}
              </Text>
            ))}
          {Object.values(sets).every(n => n < 2) && <Text dimColor>Porte 2 pièces du même set (Compilateur, Lambda ou Async) pour un bonus.</Text>}
          <Text size="footnote" dimColor>
            SAC ({p.bag.length}/{BAG_MAX}) · cliquer pour voir
          </Text>
          {spare.length === 0 ? (
            <Text dimColor>Rien en réserve : les coffres et le dragon donnent de l’équipement.</Text>
          ) : (
            <Box flexDirection="row" flexWrap="wrap" gap="sm">
              {spare.map(it => (
                <Button key={`item-${it.uid}`} variant={q.pick === it.uid ? 'primary' : 'secondary'} onPress={pick(it.uid)}>
                  {rarityOf(it.rarity).mark} {baseById(it.base)?.icon} {itemName(it)}
                </Button>
              ))}
            </Box>
          )}
          {commons.length > 1 && (
            <Button
              key="sell-commons"
              dimColor
              onPress={() =>
                keep(x => {
                  const r = sell(
                    x.prog,
                    x.prog.bag.filter(it => it.rarity === 'commun').map(it => it.uid),
                  )
                  return { ...x, prog: r.prog, pick: 0, log: pushLog(x.log, `🪙 Objets communs vendus · +${r.gold} or`) }
                })
              }
            >
              Vendre les {commons.length} objets communs du sac (+{commons.length * rarityOf('commun').price} or)
            </Button>
          )}
          <Text size="footnote" dimColor>
            {p.bosses} dragon{p.bosses > 1 ? 's' : ''} vaincu{p.bosses > 1 ? 's' : ''} · {p.kills} monstres · {p.prompts} prompts · {p.gold} or au total
          </Text>
        </Box>
      )
    } else if (q.tab === 'boutique') {
      const offers = shopOffers(p)
      const sh = shopNow(p)
      const bought = p.bag.find(x => x.uid === q.pick)
      const full = p.bag.length >= BAG_MAX
      // a button when it can be paid, otherwise what is missing
      const buy = (key: string, price: number, label: string, onPress: () => unknown, blocked = '') =>
        blocked || p.gold < price ? (
          <Text key={key} dimColor>
            {label} · {blocked || `il manque ${price - p.gold} or`}
          </Text>
        ) : (
          <Button key={key} onPress={onPress}>
            {label}
          </Button>
        )
      body = (
        <Box flexDirection="column" gap="sm">
          <Text weight="semibold">
            🪙 {p.gold} or à dépenser
            {q.run.gold > 0 ? ` (+${q.run.gold} or du combat en cours, versés à la fin du prompt)` : ''}
          </Text>
          <Text size="footnote" dimColor>
            L’ÉTAL DU MARCHAND · un nouvel étal à chaque prompt · sac {p.bag.length}/{BAG_MAX}
          </Text>
          <Text>
            Chances par objet de l’étal :{' '}
            {rarityOdds()
              .map(o => `${rarityOf(o.id).mark} ${rarityOf(o.id).name} ${pctText(o.pct)}`)
              .join(' · ')}
          </Text>
          {offers.map((o, i) =>
            o.sold ? (
              <Text key={`offer-${i}`} dimColor>
                ✔ Vendu : {itemName(o.item)} ({rarityOf(o.item.rarity).name})
              </Text>
            ) : (
              <Box key={`offer-${i}`} flexDirection="column" gap="xs">
                {card(o.item, `offer-card-${i}`)}
                <Text size="footnote" dimColor>
                  {rarityOf(o.item.rarity).name} : sorti avec {pctText(rarityOdds().find(x => x.id === o.item.rarity)?.pct ?? 0)} de chance
                </Text>
                {buy(`buy-${i}`, o.price, `Acheter (${o.price} or)`, () => shop(pr => buyOffer(pr, i), b => `🏪 Acheté : ${itemName(o.item)} (${rarityOf(o.item.rarity).name}) · −${o.price} or${b.item && isWorn(b.prog, b.item.uid) ? ', équipé' : ''}`), full ? 'le sac est plein' : '')}
              </Box>
            ),
          )}
          <Box flexDirection="row" flexWrap="wrap" gap="sm">
            {buy('reroll', PRICES.reroll, `🔄 Nouvel étal (${PRICES.reroll} or)`, () => shop(rerollShop, () => `🏪 Nouvel étal · −${PRICES.reroll} or`))}
            {buy('buy-chest', PRICES.chest, `🎁 Coffre mystère (${PRICES.chest} or)`, () => shop(buyChest, b => `🎁 Coffre mystère : ${b.item ? `${itemName(b.item)} (${rarityOf(b.item.rarity).name})` : '?'} · −${PRICES.chest} or`), full ? 'le sac est plein' : '')}
            {buy('buy-potion', PRICES.potion, `🧪 Potion (${PRICES.potion} or)`, () => shop(buyPotion, () => `🧪 Potion achetée · −${PRICES.potion} or`))}
          </Box>
          <Text size="footnote" dimColor>
            Coffre mystère{stats(p).luck > 0 ? ` (avec ta chance +${Math.round(stats(p).luck * 100)} %)` : ''} :{' '}
            {rarityOdds(stats(p).luck)
              .map(o => `${rarityOf(o.id).mark} ${pctText(o.pct)}`)
              .join(' · ')}
          </Text>
          {bought && (
            <Box flexDirection="column" gap="xs">
              <Text size="footnote" dimColor>
                OBJET SÉLECTIONNÉ
              </Text>
              {card(bought, `bought-${bought.uid}`)}
              <Button key="go-inv-shop" onPress={setTab('inventaire')}>
                L’équiper dans l’inventaire
              </Button>
            </Box>
          )}
          <Text size="footnote" dimColor>
            🔨 La forge est dans l’inventaire : choisis un objet pour le monter d’une rareté. {sh.roll > 0 ? `Étals rachetés ce prompt : ${sh.roll}.` : ''}
          </Text>
        </Box>
      )
    } else {
      const pool = spellPool(p)
      const owned = ownedSpells(p)
      body = (
        <Box flexDirection="column" gap="sm">
          <Text size="footnote" dimColor>
            Chaque coup tire un sort au hasard selon ces chances. Chaque pièce portée apporte son sort. Mets un sort au repos pour qu’il ne sorte plus.
          </Text>
          {SPELLS.map(sp => {
            const has = owned.some(o => o.id === sp.id)
            if (!has) {
              const by = BASES.filter(b => b.spell === sp.id).map(b => b.name)
              return (
                <Text key={`sp-${sp.id}`} dimColor>
                  🔒 {p.bag.some(it => baseById(it.base)?.spell === sp.id) ? `${sp.name} · équipe` : 'Sort inconnu · se débloque avec'} : {by.join(' ou ')}
                </Text>
              )
            }
            const resting = p.off.includes(sp.id)
            const chance = pool.find(x => x.spell.id === sp.id)?.chance ?? 0
            return (
              <Box key={`sp-${sp.id}`} flexDirection="row" flexWrap="wrap" gap="sm" alignItems="center" justifyContent="space-between">
                <Box flexDirection="column" flexShrink={1} flexGrow={1} minWidth={180}>
                  <Text weight="semibold" dimColor={resting}>
                    {sp.name} · {resting ? 'au repos' : `${chance} %`} · puissance ×{fr(sp.power)}
                  </Text>
                  <Text mono dimColor={resting} wrap="truncate-end">
                    {sp.code}
                  </Text>
                </Box>
                <Button
                  key={`toggle-${sp.id}`}
                  dimColor={!resting}
                  onPress={() =>
                    keep(x => {
                      const off = x.prog.off.includes(sp.id) ? x.prog.off.filter(o => o !== sp.id) : [...x.prog.off, sp.id]
                      const awake = ownedSpells(x.prog).filter(o => !off.includes(o.id))
                      if (awake.length === 0) return x
                      return { ...x, prog: { ...x.prog, off } }
                    })
                  }
                >
                  {resting ? 'Réveiller' : 'Au repos'}
                </Button>
              </Box>
            )
          })}
        </Box>
      )
    }

    return (
      <Box flexDirection="column" gap="md">
        <Svg source={sceneSvg(q)} alt={sceneAlt(q)} isInteractive />
        <Box flexDirection="column" gap="sm" paddingX="md">
          <Box flexDirection="row" flexWrap="wrap" columnGap="md" justifyContent="space-between" alignItems="center">
            <Text size="heading" weight="bold">
              Niveau {p.level}
            </Text>
            {/* the playable character: the sorcerer or Claude, kept in the save */}
            <Button key={p.hero === 'claude' ? 'hero-sorcier' : 'hero-claude'} onPress={() => keep(x => ({ ...x, prog: { ...x.prog, hero: x.prog.hero === 'claude' ? 'sorcier' : 'claude' } }))}>
              {p.hero === 'claude' ? '🧙 Jouer le sorcier' : '🟧 Jouer Claude'}
            </Button>
            <Text weight="semibold">
              🪙 {p.gold + q.run.gold} or · 🧪 {p.potions} · 🎒 {p.bag.length}/{BAG_MAX}
            </Text>
          </Box>
          <Progress label="PV" value={Math.max(0, q.heroHp)} max={max} valueText={`${Math.max(0, q.heroHp)}/${max}`} color="red" />
          <Progress label="XP" value={Math.min(p.xp, xpNeeded(p.level))} max={xpNeeded(p.level)} valueText={`${p.xp}/${xpNeeded(p.level)}`} color="magenta" />
          <Text>
            <Text weight="bold" color={diffColor}>
              Difficulté ×{fr(d.mult)}
            </Text>
            <Text> : {d.main}</Text>
          </Text>
          <Box flexDirection="row" flexWrap="wrap" gap="sm">
            {TABS.map(([id, label]) => (
              <Button key={`tab-${id}`} variant={q.tab === id ? 'primary' : 'secondary'} onPress={setTab(id)}>
                {label}
              </Button>
            ))}
          </Box>
          <Box flexDirection="column" borderStyle="round" paddingX="md" paddingY="sm">
            {body}
          </Box>
        </Box>
      </Box>
    )
  })
}
