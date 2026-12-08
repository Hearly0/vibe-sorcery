import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Difficulty, EventKind, Foe, Item, Page, Progress, Quest, Slot, Tab } from '../types'
import {
  ARMOR_CAP,
  PERKS,
  choosePerk,
  perkById,
  perkOffer,
  potionHeal,
  AREA,
  BAG_MAX,
  book,
  buyPrice,
  FOE_STATS,
  foeName,
  RARITIES,
  SWARM,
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
  BREATH,
  BREATHS_THAT_HURT,
  DIFF,
  DIFF_LUCK,
  ATK_POW,
  FOE_HP,
  GROW_HP,
  KO_GOLD,
  KO_XP,
  REWARD_POW,
  SLOT_BONUS,
  SHRINE_HEAL,
  THOUGHT_HEAL,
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
  logIcon,
  logLine,
  looks,
  ownedSpells,
  pushLog,
  readSave,
  reward,
  splitLog,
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
import { foeIcon, iconById, itemIcon, miscIcon, slotIcon, spellIcon } from './icons'
import type { Misc } from './icons'
import { biomeName, eventSeconds, heroPortraitSvg, SKINS, sceneAlt, sceneSvg } from './scene'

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
  page: 'sorts',
  skins: false,
}

// Change the tag when Quest's fields change: it declines what an older version stored.
const quest = atom({ plugin: 'vibe-sorcery', key: 'quest' } as const, INITIAL, { shape: 'rpg-9' })

// ── One hero for every open session ──────────────────────────────────────────
// The save is shared by every session, but each session holds its own copy of the progress.
// Before any change, a session takes what another one saved since (the gear chosen there,
// its gold, its level): a session left open in the background can no longer put back the
// old equipment when it saves.

/** The save as this session last read or wrote it (JSON text; undefined: none yet). */
let seen: string | undefined

/** Takes the save another session wrote since this one last read or wrote it. */
async function sync($: EngineInterface): Promise<void> {
  const value = await $.store.get(SAVE_KEY)
  const text = JSON.stringify(value ?? null)
  if (text === seen) return
  seen = text
  const stored = readSave(value)
  if (!stored) return
  await update($, quest, q => ({
    ...q,
    prog: stored,
    heroHp: stored.hp > 0 ? Math.min(stored.hp, heroMax(stored)) : heroMax(stored),
  }))
}

/** Saves the progress with the hero's current HP (every change runs `sync` first). */
async function save($: EngineInterface): Promise<void> {
  const q = await read($, quest)
  const data = { ...q.prog, hp: q.heroHp }
  await $.store.set(SAVE_KEY, data)
  seen = JSON.stringify(data)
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
  await sync($)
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
          log: pushLog(q.log, `Prompt #${q.prog.prompts + 1} · difficulté ×${fr(a.diff.mult)} (${a.diff.main})${rest > 0 ? ` · repos +${rest} PV` : ''}`, 'play'),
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
            log: pushLog(q.log, `${logLine(ev)} · pendant le duel`, logIcon(ev)),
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
          log: pushLog(q.log, logLine(ev) + (got && !got.kept ? ` · sac plein, vendu +${got.gold} or` : '') + (hit.ko ? ' · KO !' : ''), logIcon(ev)),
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
        q.phase === 'boss' && q.boss ? { ...q, phase: 'walk' as const, boss: null, log: pushLog(q.log, 'Le dragon se retire : Claude n’a pas fini', 'dragon'), at: now } : q,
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
          log: pushLog(q.log, `Le dragon de la réponse apparaît (${boss.max} PV)`, 'dragon'),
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
          log: pushLog(q.log, a.win ? `Victoire ! +${done.loot.gold} or, +${done.loot.xp} XP` : `Retraite · +${done.loot.gold} or`, a.win ? 'trophy' : 'flag'),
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
  await sync($)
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
    const raw = await $.store.get(SAVE_KEY)
    seen = JSON.stringify(raw ?? null)
    const stored = readSave(raw)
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
    const bk = book(q)
    return {
      text: `${p.hero === 'claude' ? 'Claude' : 'Le sorcier'} · niveau ${p.level} (${p.xp} XP) · ${p.gold} or · ${p.potions} potions · ${p.bosses} dragons vaincus en ${p.prompts} prompts\nÉquipement porté : ${gear} · ${p.bag.length}/${BAG_MAX} dans le sac\nSorts : ${pool}\nAméliorations : ${Object.entries(p.perks).map(([id, n]) => `${perkById(id)?.name ?? id} ×${n}`).join(', ') || 'aucune'}${p.pending > 0 ? ` · ${p.pending} à choisir dans le panneau` : ''}\nLivre des requêtes : ${bk.actions} actions de Claude, ${bk.swarms} hordes, ${bk.kills} monstres vaincus, ${bk.drunk} potions bues\nDifficulté actuelle ×${fr(q.diff.mult)} (${q.diff.main})\nSkin : ${SKINS.find(x => x.id === p.hero)?.label ?? p.hero}, à changer avec le bouton « Skin » du panneau, à côté du niveau.`,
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
            Difficulté ×{fr(q.diff.mult)} : {q.diff.main} · or et XP ×{fr(reward(q.diff.mult))}
          </Text>
        </Box>
      )
    }

    // Like a DS: the game on top, the info below, in the surface's own readable text.
    const { Box, Text, Button, Svg, Progress } = $.ui.resolve(e)
    const p = q.prog
    const max = heroMax(p)
    const d = q.diff
    const diffColor = d.mult < 1.2 ? 'green' : d.mult < 1.8 ? 'yellow' : 'red'
    const setTab = (tab: Tab) => () => update($, quest, x => ({ ...x, tab }))
    const keep = async (fn: (x: Quest) => Quest) => {
      await sync($)
      await update($, quest, fn)
      await save($)
    }
    // a purchase: pay, log it, show what was bought (max HP may change with a forged piece)
    const shop = (fn: (pr: Progress) => Buy, line: (b: Buy) => string, icon: Misc) =>
      keep(x => {
        const b = fn(x.prog)
        if (!b.ok) return { ...x, log: pushLog(x.log, `Pas possible : ${b.why}`, 'nope') }
        return { ...x, prog: b.prog, pick: b.item?.uid ?? x.pick, heroHp: Math.min(x.heroHp, heroMax(b.prog)), log: pushLog(x.log, line(b), icon) }
      })
    const offer = p.pending > 0 ? perkOffer(p) : []
    const TABS: [Tab, string, Misc][] = [
      ['combat', 'Combat', 'sword'],
      ['butin', 'Butin', 'chest'],
      ['inventaire', 'Inventaire', 'bag'],
      ['grimoire', 'Grimoire', 'book'],
      ['boutique', 'Boutique', 'shop'],
      ['encyclopedie', 'Encyclopédie', 'ency'],
      ['livre', 'Livre des requêtes', 'scroll'],
    ]

    // Pixel icons. Mobile draws each Svg in its own web view: there, small repeated icons are left out.
    const rich = e.surface !== 'mobile'
    const icon = (source: string, alt: string, size: number, small = false) =>
      small && !rich ? null : <Svg source={source} alt={alt} width={size} height={size} />
    // the small icons beside a text, a button or a stat: left out on a phone
    const ic = (id: string, size = 16) => {
      const src = iconById(id)
      return src ? icon(src, id, size, true) : null
    }
    const pct = (v: number) => Math.round(v * 100)
    const heading = (text: string) => (
      <Text size="footnote" dimColor>
        {text}
      </Text>
    )
    // an icon and its text, side by side; a row of them wraps on a narrow pane
    const chip = (key: string, id: string, text: string, color?: string, bold = false) => (
      <Box key={key} flexDirection="row" gap="xs" alignItems="center">
        {ic(id)}
        <Text color={color} weight={bold ? 'semibold' : undefined}>
          {text}
        </Text>
      </Box>
    )
    const chips = (key: string, items: JSX.Element[]) => (
      <Box key={key} flexDirection="row" flexWrap="wrap" columnGap="md" rowGap="xs" alignItems="center">
        {items}
      </Box>
    )
    // a Button holds only text: its icon goes beside it. Every key carries the state the press
    // changes, so the pressed button is a new one after the redraw and the pane never scrolls back to it.
    const iconButton = (key: string, id: string, label: string, onPress: () => unknown, variant?: 'primary' | 'secondary', dim?: boolean) => (
      <Box key={`${key}-box`} flexDirection="row" gap="xs" alignItems="center">
        {ic(id)}
        <Button key={key} variant={variant} dimColor={dim} onPress={onPress}>
          {label}
        </Button>
      </Box>
    )
    const line = (key: string, id: string, text: string, dim = false) => (
      <Box key={key} flexDirection="row" gap="xs" alignItems="center">
        {ic(id)}
        <Text dimColor={dim} wrap="truncate-end">
          {text}
        </Text>
      </Box>
    )

    // one piece of equipment, framed in its rarity's colour
    const card = (it: Item, key: string) => {
      const b = baseById(it.base)
      const r = rarityOf(it.rarity)
      const sp = spellById(b?.spell ?? '')
      return (
        <Box key={key} flexDirection="row" gap="sm" alignItems="center" borderStyle="round" borderColor={r.color} paddingX="sm" paddingY="xs">
          {icon(itemIcon(it.base), itemName(it), 40)}
          <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
            <Text weight="bold" color={r.color}>
              {itemName(it)} · {r.name}
            </Text>
            <Text>
              {b ? `${slotName(b.slot)} · set ${SETS[b.set].name} · ` : ''}
              {itemStat(it).text}
              {isWorn(p, it.uid) ? ' · porté' : ''}
            </Text>
            <Box flexDirection="row" gap="xs" alignItems="center">
              {icon(spellIcon(sp.id), 'sort', 18)}
              <Text mono wrap="truncate-end">
                {sp.code}
              </Text>
            </Box>
          </Box>
        </Box>
      )
    }

    let body
    if (q.tab === 'combat') {
      const ev = q.ev
      const b = q.boss
      const c = q.phase === 'boss' ? b?.cast : q.phase === 'event' ? ev?.casts[ev.casts.length - 1] : undefined
      const [nowIcon, now] =
        q.phase === 'boss' && b
          ? ['dragon', `Dragon de la réponse · ${Math.round(b.hp)}/${b.max} PV`]
          : q.phase === 'event' && ev
            ? [logIcon(ev), logLine(ev)]
            : q.phase === 'loot'
              ? ['chest', 'Prompt terminé : le butin est dans l’onglet Butin.']
              : q.run.prompt === 0
                ? ['bubble', 'Envoie un message à Claude pour lancer le premier combat.']
                : ['play', `Le mage marche · ${biomeName(q)} · ${q.steps} rencontres`]
      body = (
        <Box flexDirection="column" gap="sm">
          {chip('now', nowIcon, now, undefined, true)}
          {q.phase === 'boss' && b && <Progress label="Dragon" value={b.hp} max={b.max} valueText={`${Math.round(b.hp)} PV`} color="red" />}
          {c !== undefined && (
            <Box flexDirection="row" gap="sm" alignItems="center">
              {icon(spellIcon(c.spell), 'sort lancé', 28)}
              <Box flexDirection="column" flexShrink={1} minWidth={0}>
                <Text mono wrap="truncate-end">
                  {spellById(c.spell).code}
                </Text>
                <Text color="cyan">
                  {c.chance} % de chance{c.damage > 0 ? ` · ${c.damage} dégâts` : ''}
                </Text>
              </Box>
            </Box>
          )}
          {heading('JOURNAL')}
          {q.log.length === 0 ? (
            <Text dimColor>Rien encore : chaque action de Claude s’inscrira ici.</Text>
          ) : (
            [...q.log].reverse().map((l, i) => {
              const { icon: id, text } = splitLog(l)
              return line(`log-${q.log.length - i}`, id, text, i > 0)
            })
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
          {chips('loot-chips', [
            chip('l-gold', 'coin', `+${l.gold} or`),
            chip('l-xp', 'xp', `+${l.xp} XP`),
            chip('l-pot', 'potion', `+${l.potions} potion${l.potions > 1 ? 's' : ''}`),
            chip('l-kills', 'skull', `${l.kills} monstre${l.kills > 1 ? 's' : ''}`),
          ])}
          {l.levelUp && chip('l-up', 'up', `Niveau ${l.level} ! PV max et dégâts en hausse.${p.pending > 0 ? ' Choisis ton amélioration en haut, au-dessus des onglets.' : ''}`, 'cyan', true)}
          {l.items.length > 0 && heading('ÉQUIPEMENT TROUVÉ')}
          {l.items.map(it => card(it, `loot-${it.uid}`))}
          {l.sold > 0 && <Text dimColor>Sac plein : objets vendus, +{l.sold} or.</Text>}
          {l.items.length === 0 && (
            <Text dimColor>{l.win ? `Pas d’équipement cette fois : garanti d’ici ${Math.max(1, 3 - p.pity)} prompt(s).` : 'Pas d’équipement du dragon sans le vaincre.'}</Text>
          )}
          {l.ko > 0 && chip('l-ko', 'ko', `KO ×${l.ko} pendant le prompt : −${pct(KO_GOLD)} % d’or, −${pct(KO_XP)} % d’XP et pas d’équipement du dragon. Garde des potions !`, 'red')}
          <Text size="footnote" dimColor>
            Difficulté ×{fr(l.diff.mult)} = {fr(DIFF.base)} + {fr(DIFF.week)}×semaine {fr(l.diff.week, 2)} + {fr(DIFF.context)}×contexte {fr(l.diff.context, 2)} + {fr(DIFF.input)}×entrée {fr(l.diff.input, 2)}
            {l.diff.light ? ` − ${fr(DIFF.light)} (contexte léger)` : ''} · or et XP ×{fr(reward(l.diff.mult))}
          </Text>
          <Box flexDirection="row" flexWrap="wrap" gap="sm">
            {iconButton('go-inv', 'bag', 'Voir l’inventaire', setTab('inventaire'))}
            {iconButton('go-livre', 'scroll', 'Livre des requêtes', setTab('livre'))}
          </Box>
        </Box>
      )
    } else if (q.tab === 'inventaire') {
      const st = stats(p)
      const sets = setCounts(p)
      // a piece opened from its slot is kept negative, from the list positive: its detail opens right under what was pressed
      const picked = p.bag.find(x => x.uid === Math.abs(q.pick))
      const pickedBase = picked ? baseById(picked.base) : undefined
      const pickedWorn = picked ? isWorn(p, picked.uid) : false
      const current = pickedBase ? p.bag.find(x => x.uid === p.worn[pickedBase.slot]) : undefined
      const commons = p.bag.filter(x => x.rarity === 'commun' && !isWorn(p, x.uid))
      const pick = (id: number) => () => update($, quest, x => ({ ...x, pick: x.pick === id ? 0 : id }))
      // changing equipment changes max HP: the hero keeps what he has, up to the new max
      const wear = (fn: (pr: Progress) => Progress, text: string, icon: Misc) =>
        keep(x => {
          const prog = fn(x.prog)
          return { ...x, prog, heroHp: Math.min(x.heroHp, heroMax(prog)), log: pushLog(x.log, text, icon) }
        })
      // what can be done with the open piece, under the row or the slot it was opened from
      const detail = (it: Item) => {
        const base = baseById(it.base)
        const worn = isWorn(p, it.uid)
        const was = base ? p.bag.find(x => x.uid === p.worn[base.slot]) : undefined
        const c = forgeCost(it)
        return (
          <Box key={`detail-${it.uid}`} flexDirection="column" gap="sm" paddingY="xs">
            {card(it, `pick-${it.uid}`)}
            {!worn && was && (
              <Text dimColor>
                À la place de : {itemName(was)} ({rarityOf(was.rarity).name}) · {itemStat(was).text}
              </Text>
            )}
            <Box flexDirection="row" flexWrap="wrap" gap="sm" alignItems="center">
              {!worn && (
                <Button key={`equip-${it.uid}`} variant="primary" onPress={() => wear(pr => equip(pr, it.uid), `${itemName(it)} équipé`, 'shield')}>
                  Équiper
                </Button>
              )}
              {worn && (
                <Button key={`unequip-${it.uid}`} onPress={() => wear(pr => unequip(pr, it.uid), `${itemName(it)} rangé dans le sac`, 'bag')}>
                  Retirer
                </Button>
              )}
              {!worn &&
                iconButton(`sell-${it.uid}`, 'coin', `Vendre (+${rarityOf(it.rarity).price} or)`, () =>
                  keep(x => {
                    const r = sell(x.prog, [it.uid])
                    return { ...x, prog: r.prog, pick: 0, log: pushLog(x.log, `${itemName(it)} vendu · +${r.gold} or`, 'coin') }
                  }),
                )}
              {c &&
                (p.gold >= c.price
                  ? iconButton(`forge-${it.uid}-${it.rarity}`, 'hammer', `Forger en ${rarityOf(c.to).name} (${c.price} or)`, () =>
                      shop(pr => forge(pr, it.uid), b => `${itemName(it)} forgé en ${rarityOf(b.item?.rarity ?? 'rare').name}`, 'hammer'),
                    )
                  : chip(`forge-${it.uid}`, 'hammer', `Forge en ${rarityOf(c.to).name} : ${c.price} or`, undefined))}
            </Box>
          </Box>
        )
      }
      // one slot of the character sheet: what is worn there, or an empty frame
      const slot = (s: Slot) => {
        const it = p.bag.find(x => x.uid === p.worn[s])
        const r = it ? rarityOf(it.rarity) : undefined
        const open = it !== undefined && q.pick === -it.uid
        return (
          // width 0 + flexGrow: the two tiles of a row share it equally, whatever the pane's width
          <Box key={`cell-${s}`} flexDirection="row" alignItems="center" gap="sm" width={0} flexGrow={1} flexShrink={1} minWidth={0} borderStyle="round" borderColor={r?.color ?? 'gray'} borderDimColor={!it} paddingX="sm" paddingY="xs">
            {icon(it ? itemIcon(it.base) : slotIcon(s), it ? itemName(it) : `${slotName(s)} vide`, 32)}
            <Box flexDirection="column" alignItems="flex-start" gap="xs" flexGrow={1} flexShrink={1} minWidth={0}>
              <Text size="footnote" dimColor wrap="truncate-end">
                {slotName(s).toUpperCase()}
              </Text>
              {it ? (
                <Button key={`slot-${s}-${it.uid}-${open ? 'open' : 'shut'}`} variant={open ? 'primary' : 'secondary'} onPress={pick(-it.uid)}>
                  {open ? 'Fermer' : 'Voir'}
                </Button>
              ) : (
                <Text size="footnote" dimColor>
                  vide
                </Text>
              )}
            </Box>
          </Box>
        )
      }
      body = (
        <Box flexDirection="column" gap="sm">
          <Box flexDirection="row" flexWrap="wrap" gap="sm" alignItems="center">
            {chip('pots', 'potion', `${p.potions} potion${p.potions > 1 ? 's' : ''}`)}
            {p.potions > 0 && q.heroHp < max && (
              <Button
                key={`drink-${p.potions}`}
                variant="primary"
                onPress={() =>
                  keep(x => {
                    const m = heroMax(x.prog)
                    if (x.prog.potions <= 0 || x.heroHp >= m) return x
                    return { ...x, heroHp: Math.min(m, x.heroHp + Math.round(m * potionHeal(x.prog))), prog: { ...x.prog, potions: x.prog.potions - 1 }, log: pushLog(x.log, 'Potion bue', 'potion') }
                  })
                }
              >
                Boire une potion
              </Button>
            )}
          </Box>
          {heading('ÉQUIPEMENT PORTÉ')}
          {/* two rows of two compact tiles: they never wrap nor overflow a narrow pane */}
          <Box flexDirection="column" gap="sm">
            <Box flexDirection="row" gap="sm">
              {slot('tete')}
              {slot('bijou')}
            </Box>
            <Box flexDirection="row" gap="sm">
              {slot('corps')}
              {slot('arme')}
            </Box>
          </Box>
          {picked && q.pick < 0 && detail(picked)}
          {heading('BONUS DE L’ÉQUIPEMENT ET DES AMÉLIORATIONS')}
          {chips('bonus', [
            chip('b-dmg', 'sword', `+${pct(st.dmg)} % dégâts`),
            chip('b-pv', 'heart', `+${st.pv} PV max`),
            chip('b-luck', 'clover', `+${pct(st.luck)} % chance`),
            chip('b-xp', 'xp', `+${pct(st.xp)} % XP`),
            ...(st.gold > 0 ? [chip('b-gold', 'coin', `+${pct(st.gold)} % or`)] : []),
            ...(st.armor > 0 ? [chip('b-armor', 'shield', `−${pct(st.armor)} % de dégâts subis`)] : []),
          ])}
          {(Object.keys(SETS) as SetId[])
            .filter(id => sets[id] >= 2)
            .map(id => chip(`set-${id}`, 'crystal', `Set ${SETS[id].name} ${sets[id]}/4 : ${SETS[id].two}${sets[id] >= 4 ? ` · ${SETS[id].four}` : ''}`, 'green'))}
          {Object.values(sets).every(n => n < 2) && <Text dimColor>Aucun bonus de set : porte 2 pièces du même set.</Text>}
          {Object.keys(p.perks).length > 0 ? (
            chips(
              'perks',
              PERKS.filter(x => (p.perks[x.id] ?? 0) > 0).map(x => chip(`perk-have-${x.id}`, x.icon, `${x.name} ×${p.perks[x.id]}`, 'cyan')),
            )
          ) : (
            <Text dimColor>Aucune amélioration : à chaque niveau, tu en choisis une parmi 3.</Text>
          )}
          {heading(`TOUT L’ÉQUIPEMENT (${p.bag.length}/${BAG_MAX})`)}
          {p.bag.length === 0 ? (
            <Text dimColor>Rien encore : les coffres et le dragon donnent de l’équipement.</Text>
          ) : (
            p.bag.map(it => {
              const r = rarityOf(it.rarity)
              const worn = isWorn(p, it.uid)
              const open = q.pick === it.uid
              return (
                <Box key={`row-${it.uid}`} flexDirection="column">
                  <Box flexDirection="row" gap="sm" alignItems="center">
                    {icon(itemIcon(it.base), itemName(it), 24, true)}
                    <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
                      <Text color={r.color} weight="semibold" wrap="truncate-end">
                        {itemName(it)}
                      </Text>
                      <Text size="footnote" dimColor wrap="truncate-end">
                        {r.name}
                        {worn ? ' · porté' : ''}
                      </Text>
                    </Box>
                    {/* a worn piece opens from its slot above: no second button for it here */}
                    {!worn && (
                      <Button key={`item-${it.uid}-${open ? 'open' : 'shut'}`} variant={open ? 'primary' : 'secondary'} onPress={pick(it.uid)}>
                        {open ? 'Fermer' : 'Voir'}
                      </Button>
                    )}
                  </Box>
                  {open && !worn && detail(it)}
                </Box>
              )
            })
          )}
          {commons.length > 1 && (
            // a short button, the explanation beside it wraps: nothing overflows a narrow pane
            <Box key="sell-commons-row" flexDirection="row" flexWrap="wrap" columnGap="sm" rowGap="xs" alignItems="center">
              {ic('coin')}
              <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
                <Text size="footnote" dimColor>
                  {commons.length} objets communs non portés
                </Text>
              </Box>
              <Button
                key={`sell-commons-${commons.length}`}
                dimColor
                onPress={() =>
                  keep(x => {
                    const r = sell(
                      x.prog,
                      x.prog.bag.filter(it => it.rarity === 'commun' && !isWorn(x.prog, it.uid)).map(it => it.uid),
                    )
                    return { ...x, prog: r.prog, pick: 0, log: pushLog(x.log, `Objets communs vendus · +${r.gold} or`, 'coin') }
                  })
                }
              >
                {`Tout vendre (+${commons.length * rarityOf('commun').price} or)`}
              </Button>
            </Box>
          )}
        </Box>
      )
    } else if (q.tab === 'boutique') {
      const offers = shopOffers(p)
      const sh = shopNow(p)
      const bought = p.bag.find(x => x.uid === Math.abs(q.pick))
      const full = p.bag.length >= BAG_MAX
      // a button when it can be paid, otherwise what is missing
      const buy = (key: string, id: string, price: number, label: string, onPress: () => unknown, blocked = '') =>
        blocked || p.gold < price ? chip(key, id, `${label} · ${blocked || `il manque ${price - p.gold} or`}`, 'gray') : iconButton(key, id, label, onPress)
      body = (
        <Box flexDirection="column" gap="sm">
          {chip('purse', 'coin', `${p.gold} or à dépenser${q.run.gold > 0 ? ` (+${q.run.gold} or du combat en cours, versés à la fin du prompt)` : ''}`, undefined, true)}
          {heading(`L’ÉTAL DU MARCHAND · un nouvel étal à chaque prompt · sac ${p.bag.length}/${BAG_MAX}`)}
          <Text>
            Chances par objet :{' '}
            {rarityOdds().map((o, i) => (
              <Text key={`odds-${o.id}`} color={rarityOf(o.id).color}>
                {i > 0 ? ' · ' : ''}
                {rarityOf(o.id).name} {pctText(o.pct)}
              </Text>
            ))}
          </Text>
          {offers.map((o, i) =>
            o.sold ? (
              <Text key={`offer-${i}`} dimColor>
                Vendu : {itemName(o.item)} ({rarityOf(o.item.rarity).name})
              </Text>
            ) : (
              <Box key={`offer-${i}`} flexDirection="column" gap="xs">
                {card(o.item, `offer-card-${i}`)}
                {buy(`buy-${i}-${sh.roll}`, 'shop', o.price, `Acheter (${o.price} or)`, () => shop(pr => buyOffer(pr, i), b => `Acheté : ${itemName(o.item)} (${rarityOf(o.item.rarity).name}) · −${o.price} or${b.item && isWorn(b.prog, b.item.uid) ? ', équipé' : ''}`, 'shop'), full ? 'le sac est plein' : '')}
              </Box>
            ),
          )}
          <Box flexDirection="row" flexWrap="wrap" gap="sm">
            {buy(`reroll-${sh.roll}`, 'dice', PRICES.reroll, `Nouvel étal (${PRICES.reroll} or)`, () => shop(rerollShop, () => `Nouvel étal · −${PRICES.reroll} or`, 'dice'))}
            {buy(`buy-chest-${p.uid}`, 'chest', PRICES.chest, `Coffre mystère (${PRICES.chest} or)`, () => shop(buyChest, b => `Coffre mystère : ${b.item ? `${itemName(b.item)} (${rarityOf(b.item.rarity).name})` : '?'} · −${PRICES.chest} or`, 'chest'), full ? 'le sac est plein' : '')}
            {buy(`buy-potion-${p.potions}`, 'potion', PRICES.potion, `Potion (${PRICES.potion} or)`, () => shop(buyPotion, () => `Potion achetée · −${PRICES.potion} or`, 'potion'))}
          </Box>
          <Text size="footnote" dimColor>
            Coffre mystère{stats(p).luck > 0 ? ` (avec ta chance +${pct(stats(p).luck)} %)` : ''} :{' '}
            {rarityOdds(stats(p).luck)
              .map(o => `${rarityOf(o.id).name} ${pctText(o.pct)}`)
              .join(' · ')}
          </Text>
          {bought && (
            <Box flexDirection="column" gap="xs">
              {heading('OBJET SÉLECTIONNÉ')}
              {card(bought, `bought-${bought.uid}`)}
              {iconButton('go-inv-shop', 'bag', 'L’équiper dans l’inventaire', setTab('inventaire'))}
            </Box>
          )}
          {chip('forge-note', 'hammer', `La forge est dans l’inventaire : ouvre un objet pour le monter d’une rareté.${sh.roll > 0 ? ` Étals rachetés ce prompt : ${sh.roll}.` : ''}`, 'gray')}
        </Box>
      )
    } else if (q.tab === 'grimoire') {
      const pool = spellPool(p)
      const owned = ownedSpells(p)
      const locked = SPELLS.length - owned.length
      body = (
        <Box flexDirection="column" gap="sm">
          <Text size="footnote" dimColor>
            Chaque coup tire un sort selon ces chances. Pour en changer, change d’équipement.
          </Text>
          {owned.map(sp => {
            const chance = pool.find(x => x.spell.id === sp.id)?.chance ?? 0
            return (
              <Box key={`sp-${sp.id}`} flexDirection="row" gap="sm" alignItems="center">
                {icon(spellIcon(sp.id), 'sort', 28)}
                <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
                  <Text mono wrap="truncate-end">
                    {sp.code}
                  </Text>
                  <Text weight="semibold" color="cyan">
                    {`${chance} % de chance`}
                  </Text>
                </Box>
              </Box>
            )
          })}
          {locked > 0 && (
            <Box flexDirection="row" flexWrap="wrap" gap="sm" alignItems="center">
              {chip('locked', 'key', `${locked} sort${locked > 1 ? 's' : ''} encore inconnu${locked > 1 ? 's' : ''} : chaque pièce portée en apporte un.`, 'gray')}
              <Button key="go-ency-sorts" dimColor onPress={() => update($, quest, x => ({ ...x, tab: 'encyclopedie' as const, page: 'sorts' as const }))}>
                Voir l’Encyclopédie
              </Button>
            </Box>
          )}
        </Box>
      )
    } else if (q.tab === 'encyclopedie') {
      const PAGES: [Page, string][] = [
        ['sorts', 'Sorts'],
        ['objets', 'Objets'],
        ['raretes', 'Raretés et sets'],
        ['monstres', 'Monstres'],
        ['pv', 'PV et potions'],
        ['niveaux', 'Niveaux'],
      ]
      // one entry: an icon, a title, lines of detail
      const entry = (key: string, art: JSX.Element | null, title: string, lines: string[], code?: string) => (
        <Box key={key} flexDirection="row" gap="sm" alignItems="flex-start">
          {art}
          <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
            <Text weight="semibold">{title}</Text>
            {code !== undefined && <Text mono>{code}</Text>}
            {lines.map((l, i) => (
              <Text key={`${key}-${i}`} size="footnote" dimColor>
                {l}
              </Text>
            ))}
          </Box>
        </Box>
      )
      let page
      if (q.page === 'sorts') {
        page = (
          <Box flexDirection="column" gap="sm">
            <Text size="footnote" dimColor>
              La puissance multiplie les dégâts du mage ; le poids dit à quelle fréquence le sort sort du tirage (les chances du grimoire en viennent).
            </Text>
            {SPELLS.map(sp => {
              const by = BASES.filter(b => b.spell === sp.id).map(b => b.name)
              const area = AREA[sp.fx]
              return entry(
                `ency-sp-${sp.id}`,
                icon(spellIcon(sp.id), sp.name, 28, true),
                sp.name,
                [`Puissance ×${fr(sp.power)} · poids ${sp.weight} · touche ${area >= 99 ? 'toute la horde' : area > 1 ? `${area} monstres` : '1 monstre (le surplus passe au suivant)'}`, sp.starter ? 'Sort de départ' : `Donné par : ${by.join(', ')}`],
                sp.code,
              )
            })}
          </Box>
        )
      } else if (q.page === 'objets') {
        page = (
          <Box flexDirection="column" gap="sm">
            <Text size="footnote" dimColor>
              L’emplacement donne le bonus (en commun) : arme +{SLOT_BONUS.arme} % de dégâts, tête +{SLOT_BONUS.tete} % de chance (or et butin), corps +{SLOT_BONUS.corps} PV max, bijou +{SLOT_BONUS.bijou} % d’XP. La rareté le multiplie. Chaque pièce portée ajoute aussi son sort : les sorts des bonnes pièces tuent bien plus vite que ceux du départ.
            </Text>
            {SLOTS.map(sl => (
              <Box key={`ency-slot-${sl.id}`} flexDirection="column" gap="xs">
                {heading(sl.name.toUpperCase())}
                {BASES.filter(b => b.slot === sl.id).map(b => entry(`ency-it-${b.id}`, icon(itemIcon(b.id), b.name, 28, true), b.name, [`Set ${SETS[b.set].name} · sort : ${spellById(b.spell).name}`]))}
              </Box>
            ))}
          </Box>
        )
      } else if (q.page === 'raretes') {
        page = (
          <Box flexDirection="column" gap="sm">
            {heading('RARETÉS · chance de sortir (coffres, boutique) · bonus · prix')}
            {RARITIES.map(r => {
              const odds = rarityOdds().find(o => o.id === r.id)?.pct ?? 0
              return (
                <Text key={`ency-r-${r.id}`} color={r.color}>
                  {r.name} · {pctText(odds)} · bonus ×{fr(r.mult)} · vente {r.price} or · achat {buyPrice(r.id)} or
                </Text>
              )
            })}
            <Text size="footnote" dimColor>
              La chance (pièces de tête) rend les raretés au-dessus de Commun plus fréquentes, et la difficulté aussi au-dessus de ×1 (+{pct(DIFF_LUCK)} % de chance par point). Le dragon fait un peu mieux qu’un coffre. La forge monte une pièce d’une rareté : {RARITIES.slice(1)
                .map(r => `${r.name} ${r.price * 3} or`)
                .join(', ')}.
            </Text>
            {heading('SETS · bonus à 2 et à 4 pièces portées')}
            {(Object.keys(SETS) as SetId[]).map(id =>
              entry(
                `ency-set-${id}`,
                ic('crystal', 20),
                `${SETS[id].name}${setCounts(p)[id] > 0 ? ` · ${setCounts(p)[id]}/4 portées` : ''}`,
                [
                  `2 pièces : ${SETS[id].two} · 4 pièces : ${SETS[id].four}`,
                  BASES.filter(b => b.set === id)
                    .map(b => b.name)
                    .join(', '),
                ],
              ),
            )}
          </Box>
        )
      } else if (q.page === 'niveaux') {
        page = (
          <Box flexDirection="column" gap="sm">
            <Text>À chaque niveau gagné, choisis 1 amélioration parmi 3 tirées au hasard. Elles se cumulent jusqu’à leur maximum et restent pour toujours.</Text>
            {PERKS.map(x => entry(`ency-perk-${x.id}`, ic(x.icon, 20), `${x.name} (${p.perks[x.id] ?? 0}/${x.max})`, [x.text]))}
            <Text size="footnote" dimColor>
              Les dégâts subis ne baissent jamais de plus de {Math.round(ARMOR_CAP * 100)} %, équipement compris.
            </Text>
          </Box>
        )
      } else if (q.page === 'monstres') {
        const FROM: Record<Foe, string> = {
          slime: 'les commandes du terminal (Bash)',
          bat: 'les recherches (Grep, Glob…)',
          bug: 'les modifications de fichiers (Edit, Write)',
          ghost: 'le web et le navigateur',
          golem: 'tous les autres outils',
        }
        const FOES: Foe[] = ['slime', 'bat', 'bug', 'ghost', 'golem']
        page = (
          <Box flexDirection="column" gap="sm">
            <Text size="footnote" dimColor>
              Chaque outil que Claude utilise fait surgir une horde. Ses monstres se partagent les PV d’un seul ; ils grandissent avec le niveau du mage et la difficulté.
            </Text>
            {FOES.map(f => {
              const s = FOE_STATS[f]
              const [lo, hi] = SWARM[f]
              return entry(`ency-foe-${f}`, icon(foeIcon(f), foeName(f), 28, true), foeName(f, 2), [`Viennent de ${FROM[f]}`, `Hordes de ${lo} à ${hi} · ${Math.round(s.hp * FOE_HP * (1 + GROW_HP * (p.level - 1)))} PV en tout à ton niveau (×1) · ${s.gold} or`])
            })}
            {heading('SUR LA ROUTE AUSSI')}
            {entry('ency-chest', icon(miscIcon('chest'), 'coffre', 28, true), 'Coffre', ['Une lecture de fichier ou de page : de l’or, parfois une potion ou une pièce'])}
            {entry('ency-shrine', icon(miscIcon('shrine'), 'sanctuaire', 28, true), 'Sanctuaire', [`Une étape du plan : +${pct(SHRINE_HEAL)} % des PV max, un peu d’XP`])}
            {entry('ency-crystal', icon(miscIcon('crystal'), 'cristal', 28, true), 'Cristal de pensée', [`Quand Claude réfléchit : +${pct(THOUGHT_HEAL)} % des PV max, un peu d’XP`])}
            {entry('ency-dragon', icon(miscIcon('dragon'), 'dragon', 28, true), 'Dragon de la réponse', [`La réponse qui s’écrit : 120 PV × difficulté ; ses ${BREATHS_THAT_HURT} premiers souffles retirent chacun ${pct(BREATH)} % de tes PV max × difficulté`, 'Le vaincre donne de l’or, de l’XP et souvent une pièce (au moins une tous les 3 prompts)'])}
          </Box>
        )
      } else {
        page = (
          <Box flexDirection="column" gap="sm">
            {entry('ency-hp', icon(miscIcon('heart'), 'PV', 28, true), 'Les PV ne remontent pas tout seuls', [
              `+${Math.round((REST + 0.1 * (p.perks.regen ?? 0)) * 100)} % des PV max de repos au début de chaque prompt`,
              `+${pct(SHRINE_HEAL)} % aux sanctuaires, +${pct(THOUGHT_HEAL)} % aux cristaux de pensée`,
              'Les PV restent d’une session à l’autre',
            ])}
            {entry('ency-potion', icon(miscIcon('potion'), 'potion', 28, true), 'Potion', [
              `Rend ${Math.round(potionHeal(p) * 100)} % des PV max`,
              'Le mage en boit une tout seul sous 30 % de ses PV',
              `Les coffres en donnent parfois ; la boutique en vend (${PRICES.potion} or)`,
            ])}
            {entry('ency-ko', icon(miscIcon('ko'), 'KO', 28, true), 'KO', ['À 0 PV, le mage se relève avec 40 % de ses PV', `Le prompt rapporte alors ${pct(KO_GOLD)} % d’or et ${pct(KO_XP)} % d’XP en moins, et le dragon ne lâche pas de pièce`])}
            {entry('ency-diff', icon(miscIcon('dice'), 'difficulté', 28, true), 'Difficulté', [
              `${fr(DIFF.base)} + ${fr(DIFF.week)} × semaine + ${fr(DIFF.context)} × contexte + ${fr(DIFF.input)} × entrée − ${fr(DIFF.light)} si contexte léger, bornée entre ×${fr(DIFF.min)} et ×${fr(DIFF.max)}`,
              `Elle multiplie les PV des monstres, et leur attaque par difficulté^${fr(ATK_POW)} : à ×2 une horde coûte environ trois fois plus de PV. Le dragon aussi est plus fort`,
              `En échange, l’or et l’XP sont multipliés par difficulté^${fr(REWARD_POW)} (×2 rapporte ×${fr(reward(2))}), et au-dessus de ×1 le butin est plus rare (+${pct(DIFF_LUCK)} % de chance par point)`,
              'Sans meilleur équipement ni meilleurs sorts, une difficulté haute mène au KO : forge, achète, choisis bien tes améliorations',
            ])}
          </Box>
        )
      }
      body = (
        <Box flexDirection="column" gap="sm">
          <Box flexDirection="row" flexWrap="wrap" gap="xs">
            {PAGES.map(([id, label]) => (
              <Button key={`page-${id}-${q.page === id ? 'on' : 'off'}`} variant={q.page === id ? 'primary' : 'secondary'} onPress={() => update($, quest, x => ({ ...x, page: id }))}>
                {label}
              </Button>
            ))}
          </Box>
          {page}
          <Text size="footnote" dimColor>
            Icônes : 1-Bit Pack de Kenney (kenney.nl), domaine public CC0.
          </Text>
        </Box>
      )
    } else {
      const bk = book(q)
      const stat = (key: string, id: string, value: number, label: string, color?: string) => (
        <Box key={key} flexDirection="row" gap="sm" alignItems="center" minWidth={140} flexGrow={1} flexShrink={1} borderStyle="round" borderDimColor paddingX="sm" paddingY="xs">
          {ic(id, 24)}
          <Box flexDirection="column" flexShrink={1} minWidth={0}>
            <Text size="heading" weight="bold" color={color} tabular>
              {value}
            </Text>
            <Text size="footnote" dimColor>
              {label}
            </Text>
          </Box>
        </Box>
      )
      body = (
        <Box flexDirection="column" gap="sm">
          <Text weight="semibold">Chaque action de Claude devient quelque chose sur la carte.</Text>
          <Text size="footnote" dimColor>
            Une action, c’est un outil que Claude utilise : une commande, une recherche, une modification de fichier… Chacune fait surgir une horde de monstres que le mage combat. Une lecture devient un coffre, une étape du plan un sanctuaire. Donc : hordes affrontées + coffres + sanctuaires = actions de Claude.
          </Text>
          <Box flexDirection="row" flexWrap="wrap" gap="sm">
            {stat('bk-actions', 'gear', bk.actions, 'actions de Claude', 'cyan')}
            {stat('bk-swarms', 'sword', bk.swarms, 'hordes affrontées')}
            {stat('bk-kills', 'skull', bk.kills, 'monstres vaincus')}
            {stat('bk-prompts', 'bubble', bk.prompts, 'prompts (tes messages)')}
            {stat('bk-bosses', 'dragon', bk.bosses, 'dragons vaincus', 'yellow')}
            {stat('bk-retreats', 'flag', bk.retreats, 'dragons enfuis')}
            {stat('bk-chests', 'chest', bk.chests, 'coffres ouverts (lectures)')}
            {stat('bk-shrines', 'shrine', bk.shrines, 'sanctuaires (étapes du plan)')}
            {stat('bk-thoughts', 'crystal', bk.thoughts, 'cristaux de pensée')}
            {stat('bk-drunk', 'potion', bk.drunk, 'potions bues')}
            {stat('bk-gold', 'coin', bk.gold, 'or gagné', 'yellow')}
            {stat('bk-spent', 'shop', bk.spent, 'or dépensé')}
            {stat('bk-ko', 'ko', bk.ko, 'KO', 'red')}
            {stat('bk-items', 'bag', bk.items, 'pièces trouvées ou achetées')}
            {stat('bk-sold', 'coin', bk.sold, 'pièces vendues')}
            {stat('bk-forged', 'hammer', bk.forged, 'pièces forgées')}
          </Box>
          <Text size="footnote" dimColor>
            {bk.live ? 'Le prompt en cours est déjà compté. ' : ''}
            {bk.since > 0 ? `Prompts, monstres et dragons comptent depuis le début ; les autres compteurs depuis le prompt #${bk.since} (la version 2 du jeu).` : ''}
          </Text>
        </Box>
      )
    }

    const skin = SKINS.find(x => x.id === p.hero) ?? SKINS[0]
    const gear = looks(p)
    return (
      <Box flexDirection="column" gap="md">
        <Svg source={sceneSvg(q)} alt={sceneAlt(q)} isInteractive />
        <Box flexDirection="column" gap="sm" paddingX="md">
          <Box flexDirection="row" flexWrap="wrap" columnGap="md" rowGap="xs" justifyContent="space-between" alignItems="center">
            <Box flexDirection="row" gap="sm" alignItems="center">
              <Text size="heading" weight="bold">
                Niveau {p.level}
              </Text>
              {/* one button for every playable skin: it opens the chooser below */}
              {iconButton(`skin-${q.skins ? 'open' : 'shut'}`, 'person', 'Skin', () => update($, quest, x => ({ ...x, skins: !x.skins })), q.skins ? 'primary' : 'secondary')}
            </Box>
            {chips('purse-top', [
              chip('top-gold', 'coin', `${p.gold + q.run.gold} or`, undefined, true),
              chip('top-pots', 'potion', `${p.potions}`, undefined, true),
              chip('top-bag', 'bag', `${p.bag.length}/${BAG_MAX}`, undefined, true),
            ])}
          </Box>
          {q.skins && (
            <Box flexDirection="column" gap="xs" borderStyle="round" borderColor="cyan" paddingX="sm" paddingY="xs">
              <Text size="footnote" dimColor>
                Skin : {skin?.label} · l’équipement suit sur chaque skin
              </Text>
              {/* one compact row per skin, like the bag: a small portrait, the name, one short button */}
              {SKINS.map(s => {
                const playing = s.id === p.hero
                return (
                  <Box key={`skin-row-${s.id}`} flexDirection="row" gap="sm" alignItems="center">
                    <Svg source={heroPortraitSvg(s.id, gear, 2)} alt={s.label} height={36} />
                    <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
                      <Text weight="semibold" color={playing ? 'cyan' : undefined} wrap="truncate-end">
                        {s.label}
                      </Text>
                    </Box>
                    {playing ? (
                      <Text size="footnote" color="cyan">
                        en jeu
                      </Text>
                    ) : (
                      <Button key={`skin-pick-${s.id}-${p.hero}`} onPress={() => keep(x => ({ ...x, skins: false, prog: { ...x.prog, hero: s.id } }))}>
                        Jouer
                      </Button>
                    )}
                  </Box>
                )
              })}
            </Box>
          )}
          <Progress label="PV" value={Math.max(0, q.heroHp)} max={max} valueText={`${Math.max(0, q.heroHp)}/${max}`} color="red" />
          <Progress label="XP" value={Math.min(p.xp, xpNeeded(p.level))} max={xpNeeded(p.level)} valueText={`${p.xp}/${xpNeeded(p.level)}`} color="magenta" />
          <Text>
            <Text weight="bold" color={diffColor}>
              Difficulté ×{fr(d.mult)}
            </Text>
            <Text> : {d.main} · or et XP ×{fr(reward(d.mult))}</Text>
          </Text>
          {offer.length > 0 && (
            <Box flexDirection="column" gap="sm" borderStyle="round" borderColor="cyan" paddingX="md" paddingY="sm">
              {chip('perk-title', 'up', `Niveau ${p.level} ! Choisis une amélioration (1 parmi 3)${p.pending > 1 ? ` · encore ${p.pending} choix` : ''}`, 'cyan', true)}
              <Box flexDirection="row" flexWrap="wrap" gap="sm">
                {offer.map(x => (
                  <Box key={`perk-box-${x.id}`} flexDirection="column" gap="xs" minWidth={140} flexGrow={1} flexShrink={1}>
                    {iconButton(
                      `perk-${x.id}-${p.level}-${p.pending}`,
                      x.icon,
                      x.name,
                      () =>
                        keep(y => {
                          const c = choosePerk(y.prog, x.id)
                          if (!c.ok) return y
                          // more max HP comes with the HP: the new points are filled in
                          const gain = heroMax(c.prog) - heroMax(y.prog)
                          return { ...y, prog: c.prog, heroHp: Math.min(heroMax(c.prog), y.heroHp + Math.max(0, gain)), log: pushLog(y.log, `${x.name} choisi : ${x.text}`, 'up') }
                        }),
                      'primary',
                    )}
                    <Text size="footnote" dimColor>
                      {x.text} · {p.perks[x.id] ?? 0}/{x.max}
                    </Text>
                  </Box>
                ))}
              </Box>
            </Box>
          )}
          <Box flexDirection="row" flexWrap="wrap" gap="sm">
            {TABS.map(([id, label, art]) => iconButton(`tab-${id}-${q.tab === id ? 'on' : 'off'}`, art, label, setTab(id), q.tab === id ? 'primary' : 'secondary'))}
          </Box>
          <Box flexDirection="column" borderStyle="round" paddingX="md" paddingY="sm">
            {body}
          </Box>
        </Box>
      </Box>
    )
  })
}
