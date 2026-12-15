import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Difficulty, Effort, EventKind, Foe, Item, LangState, Page, Progress, Quest, Settings, Slot, Tab } from '../types'
import {
  ARMOR_CAP,
  PERKS,
  choosePerk,
  perkById,
  perkOffer,
  potionHeal,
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
  diffLabel,
  freshRun,
  addItem,
  baseById,
  equip,
  heroMax,
  hurtHero,
  setAutoPotion,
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
  rnd,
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
import { heroPower, takePage } from './game'
import { areaText, damageRange, effectText, learnText, pagesOf, schoolText, unknownSpells, unlockText } from './spells'
import { beatEnd, beatReset, beatSpawn, beatStart, CALM, hordeMark, MAX_HORDES, payEvent, payText, readEffort, respawnDue, RESPAWN_MS, withEffort } from './rhythm'
import type { Beat } from './rhythm'
import { foeIcon, iconById, itemIcon, miscIcon, slotIcon, spellIcon } from './icons'
import type { Misc } from './icons'
import { biomeName, eventSeconds, gaugeSvg, heroPortraitSvg, SKINS, sceneAlt, sceneSvg, townAlt, townSvg } from './scene'
import { claudeMoves, endRoad, enterTown, innHeal, innPrice, inTown, isQuestionTool, leaveTown, NO_TOWN, startRoad, townNote, townRest, townRestNote, tradeLock, TOWN_REST } from './town'
import type { Town } from './town'
import { dec, L, lang, langOfLocale, pc, plural, setLang } from './i18n'
import type { Lang } from './i18n'
import { ALL_BIOME_FOES, biomeFoeSources, biomeVote, enterBiome, stepBiome } from './biomes'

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

// ── The language: English, or French when the computer is in French ─────────
// Found once at the start of the session (and kept through a reload), or set with `/sorcery en|fr`.
const langState = atom({ plugin: 'vibe-sorcery', key: 'lang' } as const, { lang: 'en', from: 'default' } as LangState)

/** The computer's language: the locale variables first, then macOS's own setting (the app often runs without them). */
async function detectLang($: EngineInterface): Promise<LangState> {
  const vars = [await $.env.get('LC_ALL'), await $.env.get('LC_MESSAGES'), await $.env.get('LANG')]
  for (const v of vars) {
    const l = langOfLocale(v)
    if (l) return { lang: l, from: 'env' }
  }
  try {
    // prints a list such as ( "fr-FR", "en-US" ): the first one is the system's language
    const r = await $.process.run(['defaults', 'read', '-g', 'AppleLanguages'], { timeoutMs: 3000 })
    if (r.exitCode === 0) {
      const first = r.stdout
        .split('\n')
        .map(s => s.trim())
        .find(s => s !== '' && s !== '(' && s !== ')')
      const l = langOfLocale(first)
      if (l) return { lang: l, from: 'macos' }
    }
  } catch {
    // not a Mac, or no way to run it here: English
  }
  return { lang: 'en', from: 'default' }
}

/** The language chosen in the Settings tab (or with /sorcery en|fr|auto), kept for every session: 'en', 'fr' or 'auto'. */
const LANG_KEY = 'lang'
type LangChoice = Lang | 'auto'

/** The language to play in: the one chosen, else the computer's (a choice made in an older version with /sorcery stays for its session). */
async function startLang($: EngineInterface, had: LangState): Promise<LangState> {
  const pref = await $.store.get(LANG_KEY)
  if (pref === 'en' || pref === 'fr') return { lang: pref, from: 'settings' }
  if (pref === undefined && had.from === 'command') return had
  return detectLang($)
}

// ── The pause: prompt Claude without sending the hero on an adventure ───────
// Kept in the store for every session; the atom redraws the pane when it changes.
const PAUSE_KEY = 'paused'
const pauseState = atom({ plugin: 'vibe-sorcery', key: 'pause' } as const, false)
/** This session plays no game: the terminal (the pane is not drawn there). */
let offHere = false
/** The prompt underway started while the adventure was paused (or here in the terminal): it brings nothing on the map. */
let skipTurn = false

/** Reads the pause from the store (another session may have changed it) and updates the pane. */
async function readPause($: EngineInterface): Promise<boolean> {
  const paused = (await $.store.get(PAUSE_KEY)) === true
  if ((await read($, pauseState)) !== paused) await update($, pauseState, () => paused)
  return paused
}

async function setPause($: EngineInterface, paused: boolean): Promise<void> {
  await $.store.set(PAUSE_KEY, paused)
  await update($, pauseState, () => paused)
}

// ── The other settings: one object in the store, an atom to redraw the pane ──
const SETTINGS_KEY = 'settings'
const DEFAULT_SETTINGS: Settings = { scene: true, autoPotion: true, autoOpen: true }
const settingsState = atom({ plugin: 'vibe-sorcery', key: 'settings' } as const, DEFAULT_SETTINGS)

/** Reads the settings from the store (another session may have changed them) and updates the pane. */
async function readSettings($: EngineInterface): Promise<Settings> {
  const raw = await $.store.get(SETTINGS_KEY)
  const o = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const flag = (k: keyof Settings) => (typeof o[k] === 'boolean' ? (o[k] as boolean) : DEFAULT_SETTINGS[k])
  const s: Settings = { scene: flag('scene'), autoPotion: flag('autoPotion'), autoOpen: flag('autoOpen') }
  setAutoPotion(s.autoPotion)
  const had = await read($, settingsState)
  if (had.scene !== s.scene || had.autoPotion !== s.autoPotion || had.autoOpen !== s.autoOpen) await update($, settingsState, () => s)
  return s
}

async function setSetting($: EngineInterface, patch: Partial<Settings>): Promise<void> {
  const s = { ...(await readSettings($)), ...patch }
  await $.store.set(SETTINGS_KEY, s)
  setAutoPotion(s.autoPotion)
  await update($, settingsState, () => s)
}

// ── The town (1.6): while Claude waits on the player, the hero stops in town ──
// The rules are in town.ts; here, the atom that redraws the pane and what the engine's signals do.
const townState = atom({ plugin: 'vibe-sorcery', key: 'town' } as const, NO_TOWN)
/** The hero is in town: the animation queue and the duel hold still until he leaves. */
let townHold = false
/** Bumped when the hero enters or leaves town: a rest tick from an older stay does nothing. */
let restGen = 0

/** Moves the hero to or from town; leaving, the adventure goes on where it stopped. Never throws: Claude is never held up. */
async function moveTown($: EngineInterface, fn: (t: Town, now: number) => Town): Promise<void> {
  try {
    const now = await $.clock.now()
    const before = await read($, townState)
    const after = fn(before, now)
    if (after === before) return
    await update($, townState, () => after)
    const was = inTown(before)
    townHold = inTown(after)
    if (townHold && !was) {
      restGen += 1
      restLater($, restGen)
      await update($, quest, q => ({ ...q, log: pushLog(q.log, after.kind === 'permission' ? L('In town: Claude waits for your permission', 'En ville : Claude attend ton autorisation') : L('In town: Claude waits for your answer', 'En ville : Claude attend ta réponse'), 'shop') }))
    } else if (was && !townHold) {
      restGen += 1
      // the action that was playing gets back the time it had left, then the queue plays on
      busyUntil = now + Math.max(0, busyUntil - before.since)
      await update($, quest, q => ({ ...q, log: pushLog(q.log, L('Back on the road', 'De retour sur la route'), 'play') }))
      void pump($)
    }
  } catch {
    // the town is a bonus: whatever fails here, Claude goes on
  }
}

/** The free rest: a few HP every so often while the hero stays in town. */
function restLater($: EngineInterface, gen: number): void {
  $.clock.after(TOWN_REST.everyMs, async () => {
    if (gen !== restGen) return
    await sync($)
    const now = await $.clock.now()
    const q = await read($, quest)
    const r = townRest(await read($, townState), q.prog, q.heroHp, now)
    if (r.gain > 0) {
      await update($, townState, () => r.town)
      await update($, quest, x => ({ ...x, heroHp: Math.min(heroMax(x.prog), x.heroHp + r.gain) }))
      await save($)
    }
    if (gen === restGen) restLater($, gen)
  })
}

/** Sets the language now and for the next sessions. */
async function chooseLang($: EngineInterface, choice: LangChoice): Promise<LangState> {
  const ls: LangState = choice === 'auto' ? await detectLang($) : { lang: choice, from: 'settings' }
  await $.store.set(LANG_KEY, choice)
  setLang(ls.lang)
  await update($, langState, () => ls)
  return ls
}

/** Where the language came from, for `/sorcery`. */
function langSource(s: LangState): string {
  const where = {
    env: L('system locale', 'langue du système'),
    macos: L('macOS setting', 'réglage macOS'),
    default: L('default', 'par défaut'),
    command: '/sorcery',
    settings: L('Settings tab', 'onglet Réglages'),
  }[s.from]
  return `${L('Language', 'Langue')}: ${s.lang} (${where})`
}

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
  | { kind: 'event'; ev: EventKind; tool: string; label: string; vote?: ReturnType<typeof biomeVote>; horde?: number }
  | { kind: 'boss' }
  | { kind: 'end'; win: boolean }
  | { kind: 'settle' }
  | { kind: 'dismiss' }
  | { kind: 'camp' }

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
  if (timerArmed || pumping || townHold) return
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
        // the effort of the last step known counts from the start (rhythm.ts)
        const diff = withEffort(a.diff, effortNow)
        return {
          ...q,
          phase: q.phase === 'loot' || q.phase === 'camp' ? ('walk' as const) : q.phase,
          boss: null,
          tab: 'combat' as const,
          log: pushLog(q.log, L(`Prompt #${q.prog.prompts + 1} · difficulty ×${dec(diff.mult)} (${diffLabel(diff)})${rest > 0 ? ` · rest +${rest} HP` : ''}`, `Prompt #${q.prog.prompts + 1} · difficulté ×${dec(diff.mult)} (${diffLabel(diff)})${rest > 0 ? ` · repos +${rest} PV` : ''}`), 'play'),
          run: freshRun(q.prog.prompts + 1),
          diff,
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
          const ev = payEvent(buildEvent(q, a.ev, a.tool, a.label, now, 1), a.horde ?? 1, q.diff, rnd(q.nonce * 3 + 11))
          const hit = hurtHero(q, ev.hurt)
          const got = ev.item ? addItem({ ...q.prog, potions: hit.potions + (ev.potion ? 1 : 0) }, ev.item) : undefined
          const kept = got?.kept ? got.prog.bag[got.prog.bag.length - 1] : undefined
          return {
            ...q,
            prog: takePage(got ? got.prog : { ...q.prog, potions: hit.potions + (ev.potion ? 1 : 0) }, ev.page),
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
              events: q.run.events + ((a.horde ?? 1) > 1 ? 0 : 1),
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
        // a swarm that came back while the tool lasts pays less (rhythm.ts)
        const horde = a.horde ?? 1
        const ev = payEvent(buildEvent(q, a.ev, a.tool, a.label, now, speed), horde, q.diff, rnd(q.nonce * 3 + 11))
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
          // a swarm that came back is not another action of Claude's
          events: q.run.events + (horde > 1 ? 0 : 1),
          ko: q.run.ko + hit.ko,
          found: kept ? [...q.run.found, kept] : q.run.found,
          sold: q.run.sold + (got?.gold ?? 0),
        }
        return {
          ...q,
          phase: 'event' as const,
          ev,
          run,
          log: pushLog(q.log, logLine(ev) + hordeMark(horde) + (got && !got.kept ? ` · sac plein, vendu +${got.gold} or` : '') + (hit.ko ? ' · KO !' : ''), logIcon(ev)),
          prog: takePage(nextProg, ev.page),
          heroHp: hit.heroHp,
          at: now,
          steps: q.steps + 1,
          nonce: q.nonce + 1,
          // the road follows what Claude does (biomes.ts); this swarm came from the biome it leaves
          biome: stepBiome(q.biome, a.vote, now),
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
          log: pushLog(q.log, L(`The End-Turn Wyrm appears (${boss.max} HP)`, `Le wyrm de fin de tour apparaît (${boss.max} PV)`), 'dragon'),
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
          log: pushLog(q.log, a.win ? L(`Victory! +${done.loot.gold} gold, +${done.loot.xp} XP`, `Victoire ! +${done.loot.gold} or, +${done.loot.xp} XP`) : L(`Retreat · +${done.loot.gold} gold`, `Retraite · +${done.loot.gold} or`), a.win ? 'trophy' : 'flag'),
          run: { ...q.run, gold: 0, xp: 0 },
          at: now,
          nonce: q.nonce + 1,
        }
      })
      await save($)
      // once the victory panel is read, the hero sits by a campfire until the next prompt
      queue.push({ kind: 'camp' })
      return LOOT_MS
    }
    case 'camp':
      await update($, quest, q => (q.phase === 'loot' ? { ...q, phase: 'camp' as const, boss: null, at: now, biome: enterBiome(q.biome, 'default', now, false) } : q))
      return 0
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
  // in town the duel waits, move for move, for the hero to come back
  if (townHold) return void $.clock.after(MOVE_MS, () => void duelTick($, gen))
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

// ── The rhythm: a tool that lasts brings its swarm back (rhythm.ts) ──────────

/** What Claude is doing right now, as far as the swarms go. */
let beat: Beat = CALM
/** Claude's effort on the last step, a level (undefined: none given). */
let effortNow: Effort | undefined

/** A tool call starts: a new state, and a clock that brings its swarm back while it lasts. */
function beatOn($: EngineInterface, tool: string, label: string, kind: EventKind): void {
  beat = beatStart(beat, tool, label, kind)
  const gen = beat.gen
  if (beat.on) $.clock.after(RESPAWN_MS, () => void respawnTick($, gen))
}

/** Every 4 s while the same state lasts: one more swarm, unless something stands in the way. */
async function respawnTick($: EngineInterface, gen: number): Promise<void> {
  if (gen !== beat.gen) return
  const q = await read($, quest)
  const paused = await read($, pauseState)
  const due = respawnDue(beat, {
    boss: bossShown || q.boss !== null,
    // in town (a question, a permission) the road waits: no swarm comes back
    paused: paused || townHold,
    skip: skipTurn,
    queued: queue.some(x => x.kind === 'event' || x.kind === 'boss'),
  })
  if (gen !== beat.gen) return
  if (due) {
    beat = beatSpawn(beat)
    enqueue($, { kind: 'event', ev: 'foe', tool: beat.tool, label: beat.label, horde: beat.hordes })
  }
  if (beat.live > 0 && beat.hordes < MAX_HORDES) $.clock.after(RESPAWN_MS, () => void respawnTick($, gen))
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
  if (o.advance === true) return L('Next step', 'Étape suivante')
  return L('The plan moves on', 'Le plan avance')
}

// ── Hooks ────────────────────────────────────────────────────────────────────

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    // the language first: every text after this is drawn in it (a choice made with /sorcery stays)
    const had = await read($, langState)
    const ls = await startLang($, had)
    setLang(ls.lang)
    if (ls.lang !== had.lang || ls.from !== had.from) await update($, langState, () => ls)
    await $.command.register({
      name: 'sorcery',
      description: L('Opens the Vibe Sorcery pane and shows the mage’s progress (/sorcery en or fr: language)', 'Ouvre le panneau de Vibe Sorcery et affiche la progression du mage (/sorcery en ou fr : langue)'),
    })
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
    await readPause($)
    // a new session (or a reload) never starts in town
    townHold = false
    await update($, townState, () => NO_TOWN)
    const set = await readSettings($)
    // the game is played in the app's pane only: the terminal gets none of it
    offHere = e.surface === 'terminal'
    // the pane opens by itself unless turned off in Settings; /sorcery always opens it, and the game runs either way
    if (!offHere && set.autoOpen) void $.ui.open({ id: PANE, title: TITLE })

    return next(e)
  })

  on('command.run', { command: 'sorcery' }, async ($, e) => {
    // /sorcery en or /sorcery fr: the language for this session; /sorcery auto: the computer's again
    const arg = e.args.trim().toLowerCase()
    if (arg === 'en' || arg === 'fr' || arg === 'auto') await chooseLang($, arg)
    if (offHere) return { text: L('Vibe Sorcery plays in the Claude app (desktop or mobile), not in the terminal.', 'Vibe Sorcery se joue dans l’app Claude (bureau ou mobile), pas dans le terminal.') }
    await $.ui.open({ id: PANE, title: TITLE })
    const paused = await readPause($)
    const q = await read($, quest)
    const ls = await read($, langState)
    setLang(ls.lang)
    const p = q.prog
    const gear = wornItems(p).map(it => `${itemName(it)} (${rarityOf(it.rarity).name})`).join(', ') || L('none', 'aucun')
    const pool = spellPool(p)
      .map(x => `${x.spell.name} ${pc(x.chance)}`)
      .join(' · ')
    const bk = book(q)
    const perks = Object.entries(p.perks).map(([id, n]) => `${perkById(id)?.name ?? id} ×${n}`).join(', ') || L('none', 'aucune')
    const skin = SKINS.find(x => x.id === p.hero)?.label ?? p.hero
    const lines =
      lang() === 'fr'
        ? [
            `${skin} · niveau ${p.level} (${p.xp} XP) · ${p.gold} or · ${p.potions} potions · ${p.bosses} dragons vaincus en ${p.prompts} prompts`,
            `Équipement porté : ${gear} · ${p.bag.length}/${BAG_MAX} dans le sac`,
            `Sorts : ${pool}`,
            `Améliorations : ${perks}${p.pending > 0 ? ` · ${p.pending} à choisir dans le panneau` : ''}`,
            `Livre des requêtes : ${bk.actions} actions de Claude, ${bk.swarms} hordes, ${bk.kills} monstres vaincus, ${bk.drunk} potions bues`,
            `Difficulté actuelle ×${dec(q.diff.mult)} (${diffLabel(q.diff)})${paused ? ' · aventure en pause (onglet Réglages)' : ''}`,
            `Skin : ${skin}, à changer avec le bouton « Skin » du panneau, à côté du niveau.`,
            `${langSource(ls)} · à changer dans l’onglet Réglages du panneau (ou /sorcery en, fr, auto).`,
          ]
        : [
            `${skin} · level ${p.level} (${p.xp} XP) · ${p.gold} gold · ${p.potions} potions · ${p.bosses} dragons defeated in ${p.prompts} prompts`,
            `Worn gear: ${gear} · ${p.bag.length}/${BAG_MAX} in the bag`,
            `Spells: ${pool}`,
            `Upgrades: ${perks}${p.pending > 0 ? ` · ${p.pending} to choose in the pane` : ''}`,
            `Book of requests: ${bk.actions} Claude actions, ${bk.swarms} swarms, ${bk.kills} monsters defeated, ${bk.drunk} potions drunk`,
            `Current difficulty ×${dec(q.diff.mult)} (${diffLabel(q.diff)})${paused ? ' · adventure paused (Settings tab)' : ''}`,
            `Skin: ${skin}, change it with the “Skin” button in the pane, next to the level.`,
            `${langSource(ls)} · change it in the pane’s Settings tab (or /sorcery en, fr, auto).`,
          ]
    return { text: lines.join('\n') }
  })

  // Each prompt sends the mage into battle on the same, endless map.
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      skipTurn = offHere || (await readPause($))
      await readSettings($)
      // on the road for this prompt, unless the adventure is paused (the camp, never the town)
      await moveTown($, () => (skipTurn ? endRoad() : startRoad()))
    }
    if (e.agentId === undefined) beat = beatReset(beat)
    if (e.agentId === undefined && !skipTurn) {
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
    if (e.agentId !== undefined || skipTurn) return yield* next(e)
    await moveTown($, claudeMoves)
    // Claude's effort on this step weighs on the difficulty (rhythm.ts), rebuilt from the measured one;
    // a prompt's start still waiting in the queue reads effortNow when it plays
    const effort = readEffort(e.effort)
    if (effort !== effortNow) {
      effortNow = effort
      await update($, quest, q => ({ ...q, diff: withEffort(q.diff, effort) }))
    }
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
        if (!bossShown && !queue.some(x => x.kind !== 'settle')) enqueue($, { kind: 'event', ev: 'thought', tool: '', label: L('thinking', 'réflexion') })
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
    const main = e.agentId === undefined && !skipTurn
    // a question to the player: the hero waits in town until it is answered (no monster for it)
    if (main && isQuestionTool(e.tool)) {
      await moveTown($, (t, now) => enterTown(t, 'ask', 'question', now))
      try {
        return await next(e)
      } finally {
        await moveTown($, t => leaveTown(t, 'ask'))
      }
    }
    if (main) {
      await moveTown($, claudeMoves)
      if (/wrap_up/.test(e.tool)) enqueue($, { kind: 'boss' })
      else {
        const kind = kindFor(e.tool)
        const label = kind === 'shrine' ? planLabel(e) : e.tool
        enqueue($, { kind: 'event', ev: kind, tool: e.tool, label, vote: biomeVote(e.tool, e) })
        // while it runs, its swarm comes back every 4 s (rhythm.ts)
        beatOn($, e.tool, label, kind)
      }
    }
    try {
      return await next(e)
    } finally {
      if (main && !/wrap_up/.test(e.tool)) beat = beatEnd(beat)
    }
  })

  // The end of a prompt: the loot screen (partial loot if the turn was cut short).
  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) beat = beatReset(beat)
    // the prompt is over: out of town, off the road
    if (e.agentId === undefined) await moveTown($, () => endRoad())
    if (e.agentId === undefined && !skipTurn) {
      if (e.reason === 'answer' && !bossShown) enqueue($, { kind: 'boss' })
      enqueue($, { kind: 'end', win: e.reason === 'answer' })
    }

    return next(e)
  })

  // The town's other signals: a permission dialog opens; a tool allowed to run means Claude goes on.
  // (The engine's `session.state` would say it too, but the Claude Code of the tests, 2.1.327, does not know it yet.)
  on('classic.PermissionRequest', async ($, e, next) => {
    // a question tool's own dialog may come this way too: it stays a question
    await moveTown($, (t, now) => enterTown(t, 'permission', isQuestionTool(e.tool_name) ? 'question' : 'permission', now))
    return next(e)
  })
  on('tool.run', async ($, e, next) => {
    await moveTown($, claudeMoves)
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    // reading the language subscribes the pane: a change of language redraws it
    const langNow = await read($, langState)
    setLang(langNow.lang)
    const q = await read($, quest)
    const paused = await read($, pauseState)
    const set = await read($, settingsState)
    const town = await read($, townState)
    // on the road during a prompt: no buying, selling, forging nor change of gear (town.ts)
    const lock = tradeLock(town)
    // the game lives in the app's pane: the terminal only says where to find it
    if (e.surface === 'terminal') {
      const { Text } = $.ui.resolve(e)
      return <Text dimColor>{L('Vibe Sorcery plays in the Claude app (desktop or mobile), not in the terminal.', 'Vibe Sorcery se joue dans l’app Claude (bureau ou mobile), pas dans le terminal.')}</Text>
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
    // buying, selling and changing gear: refused if the hero set out on the road meanwhile
    const trade = async (fn: (x: Quest) => Quest) => {
      if (!tradeLock(await read($, townState))) await keep(fn)
    }
    // a purchase: pay, log it, show what was bought (max HP may change with a forged piece)
    const shop = (fn: (pr: Progress) => Buy, line: (b: Buy) => string, icon: Misc) =>
      trade(x => {
        const b = fn(x.prog)
        if (!b.ok) return { ...x, log: pushLog(x.log, L(`Not possible: ${b.why}`, `Pas possible : ${b.why}`), 'nope') }
        return { ...x, prog: b.prog, pick: b.item?.uid ?? x.pick, heroHp: Math.min(x.heroHp, heroMax(b.prog)), log: pushLog(x.log, line(b), icon) }
      })
    const offer = p.pending > 0 ? perkOffer(p) : []
    const TABS: [Tab, string, Misc][] = [
      ['combat', L('Fight', 'Combat'), 'sword'],
      ['butin', L('Loot', 'Butin'), 'chest'],
      ['inventaire', L('Inventory', 'Inventaire'), 'bag'],
      ['grimoire', 'Grimoire', 'book'],
      ['boutique', L('Shop', 'Boutique'), 'shop'],
      ['encyclopedie', L('Encyclopedia', 'Encyclopédie'), 'ency'],
      ['livre', L('Book of requests', 'Livre des requêtes'), 'scroll'],
      ['reglages', L('Settings', 'Réglages'), 'gear'],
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
    // a bar drawn as a framed gauge: the figure above, the fill inside a thin border of its colour.
    // A phone draws each Svg in its own web view: there, the surface's own bar.
    const meter = (key: string, label: string, value: number, top: number, color: string) => (
      <Box key={key} flexDirection="column" gap="xs" flexGrow={1} flexShrink={1} minWidth={0} width={150}>
        {rich ? (
          <>
            <Text>
              {label} <Text dimColor>{`${value}/${top}`}</Text>
            </Text>
            <Svg source={gaugeSvg(top > 0 ? value / top : 0, color)} alt={`${label} ${value}/${top}`} height={12} />
          </>
        ) : (
          <Progress label={label} value={Math.min(value, top)} max={top} valueText={`${value}/${top}`} color={color} />
        )}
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
              {isWorn(p, it.uid) ? L(' · worn', ' · porté') : ''}
            </Text>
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
          ? ['dragon', L(`End-Turn Wyrm · ${Math.round(b.hp)}/${b.max} HP`, `Wyrm de fin de tour · ${Math.round(b.hp)}/${b.max} PV`)]
          : q.phase === 'event' && ev
            ? [logIcon(ev), logLine(ev)]
            : q.phase === 'loot'
              ? ['chest', L('Prompt done: the loot is in the Loot tab.', 'Prompt terminé : le butin est dans l’onglet Butin.')]
              : paused && (q.phase === 'camp' || q.phase === 'walk')
                ? ['fire', L('Adventure paused: your messages start no fight. Resume it in Settings.', 'Aventure en pause : tes messages ne lancent aucun combat. Reprends-la dans Réglages.')]
                : q.phase === 'camp'
                  ? ['fire', L('Campfire: the mage rests until your next message.', 'Feu de camp : le mage se repose jusqu’à ton prochain message.')]
              : q.run.prompt === 0
                ? ['bubble', L('Send Claude a message to start the first fight.', 'Envoie un message à Claude pour lancer le premier combat.')]
                : ['play', L(`The mage walks on · ${biomeName(q)} · ${plural(q.steps, 'encounter', 'encounters', 'rencontre', 'rencontres')}`, `Le mage marche · ${biomeName(q)} · ${plural(q.steps, 'encounter', 'encounters', 'rencontre', 'rencontres')}`)]
      body = (
        <Box flexDirection="column" gap="sm">
          {chip('now', nowIcon, now, undefined, true)}
          {q.phase === 'boss' && b && <Progress label="Dragon" value={b.hp} max={b.max} valueText={L(`${Math.round(b.hp)} HP`, `${Math.round(b.hp)} PV`)} color="red" />}
          {c !== undefined && (
            <Box flexDirection="row" gap="sm" alignItems="center">
              {icon(spellIcon(c.spell), L('spell cast', 'sort lancé'), 28)}
              <Box flexDirection="column" flexShrink={1} minWidth={0}>
                <Text mono wrap="truncate-end">
                  {spellById(c.spell).code}
                </Text>
                <Text color="cyan">
                  {L(`${pc(c.chance)} chance${c.damage > 0 ? ` · ${c.damage} damage` : ''}`, `${pc(c.chance)} de chance${c.damage > 0 ? ` · ${c.damage} dégâts` : ''}`)}
                </Text>
              </Box>
            </Box>
          )}
          {heading(L('LOG', 'JOURNAL'))}
          {q.log.length === 0 ? (
            <Text dimColor>{L('Nothing yet: each of Claude’s actions will show up here.', 'Rien encore : chaque action de Claude s’inscrira ici.')}</Text>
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
        <Text dimColor>{L('The first loot comes at the end of the first prompt.', 'Le premier butin arrive à la fin du premier prompt.')}</Text>
      ) : (
        <Box flexDirection="column" gap="sm">
          <Text size="heading" weight="bold" color={l.win ? 'yellow' : undefined}>
            {l.win ? L(`Loot of prompt #${l.prompt}`, `Butin du prompt #${l.prompt}`) : L(`Retreat · partial loot of prompt #${l.prompt}`, `Retraite · butin partiel du prompt #${l.prompt}`)}
          </Text>
          {chips('loot-chips', [
            chip('l-gold', 'coin', L(`+${l.gold} gold`, `+${l.gold} or`)),
            chip('l-xp', 'xp', `+${l.xp} XP`),
            chip('l-pot', 'potion', `+${plural(l.potions, 'potion', 'potions', 'potion', 'potions')}`),
            chip('l-kills', 'skull', plural(l.kills, 'monster', 'monsters', 'monstre', 'monstres')),
          ])}
          {l.levelUp && chip('l-up', 'up', L(`Level ${l.level}! More max HP and damage.${p.pending > 0 ? ' Choose your upgrade at the top, above the tabs.' : ''}`, `Niveau ${l.level} ! PV max et dégâts en hausse.${p.pending > 0 ? ' Choisis ton amélioration en haut, au-dessus des onglets.' : ''}`), 'cyan', true)}
          {l.items.length > 0 && heading(L('GEAR FOUND', 'ÉQUIPEMENT TROUVÉ'))}
          {l.items.map(it => card(it, `loot-${it.uid}`))}
          {l.sold > 0 && <Text dimColor>{L(`Bag full: items sold, +${l.sold} gold.`, `Sac plein : objets vendus, +${l.sold} or.`)}</Text>}
          {l.items.length === 0 && (
            <Text dimColor>{l.win ? L(`No gear this time: guaranteed within ${plural(Math.max(1, 3 - p.pity), 'prompt', 'prompts', 'prompt', 'prompts')}.`, `Pas d’équipement cette fois : garanti d’ici ${Math.max(1, 3 - p.pity)} prompt(s).`) : L('No gear from the dragon without defeating it.', 'Pas d’équipement du dragon sans le vaincre.')}</Text>
          )}
          {l.ko > 0 && chip('l-ko', 'ko', L(`KO ×${l.ko} during the prompt: −${pc(pct(KO_GOLD))} gold, −${pc(pct(KO_XP))} XP and no gear from the dragon. Keep potions!`, `KO ×${l.ko} pendant le prompt : −${pc(pct(KO_GOLD))} d’or, −${pc(pct(KO_XP))} d’XP et pas d’équipement du dragon. Garde des potions !`), 'red')}
          <Text size="footnote" dimColor>
            {L(
              `Difficulty ×${dec(l.diff.mult)} = ${dec(DIFF.base)} + ${dec(DIFF.week)}×week ${dec(l.diff.week, 2)} + ${dec(DIFF.context)}×context ${dec(l.diff.context, 2)} + ${dec(DIFF.input)}×input ${dec(l.diff.input, 2)}${l.diff.light ? ` − ${dec(DIFF.light)} (light context)` : ''} · gold and XP ×${dec(reward(l.diff.mult))}`,
              `Difficulté ×${dec(l.diff.mult)} = ${dec(DIFF.base)} + ${dec(DIFF.week)}×semaine ${dec(l.diff.week, 2)} + ${dec(DIFF.context)}×contexte ${dec(l.diff.context, 2)} + ${dec(DIFF.input)}×entrée ${dec(l.diff.input, 2)}${l.diff.light ? ` − ${dec(DIFF.light)} (contexte léger)` : ''} · or et XP ×${dec(reward(l.diff.mult))}`,
            )}
          </Text>
          <Box flexDirection="row" flexWrap="wrap" gap="sm">
            {iconButton('go-inv', 'bag', L('Open the inventory', 'Voir l’inventaire'), setTab('inventaire'))}
            {iconButton('go-livre', 'scroll', L('Book of requests', 'Livre des requêtes'), setTab('livre'))}
          </Box>
        </Box>
      )
    } else if (q.tab === 'inventaire') {
      const st = stats(p)
      const sets = setCounts(p)
      // the piece opened in the list: its detail opens right under its row
      const picked = p.bag.find(x => x.uid === Math.abs(q.pick))
      const pickedBase = picked ? baseById(picked.base) : undefined
      const pickedWorn = picked ? isWorn(p, picked.uid) : false
      const current = pickedBase ? p.bag.find(x => x.uid === p.worn[pickedBase.slot]) : undefined
      const commons = p.bag.filter(x => x.rarity === 'commun' && !isWorn(p, x.uid))
      const pick = (id: number) => () => update($, quest, x => ({ ...x, pick: x.pick === id ? 0 : id }))
      // changing equipment changes max HP: the hero keeps what he has, up to the new max
      const wear = (fn: (pr: Progress) => Progress, text: string, icon: Misc) =>
        trade(x => {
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
                {L('Instead of', 'À la place de')} : {itemName(was)} ({rarityOf(was.rarity).name}) · {itemStat(was).text}
              </Text>
            )}
            {lock ? chip(`locked-${it.uid}`, 'key', L('On the road: change gear in town or between prompts.', 'En route : change d’équipement en ville ou entre deux prompts.'), 'gray') : <Box flexDirection="row" flexWrap="wrap" gap="sm" alignItems="center">
              {!worn && (
                <Button key={`equip-${it.uid}`} variant="primary" onPress={() => wear(pr => equip(pr, it.uid), L(`${itemName(it)} equipped`, `${itemName(it)} équipé`), 'shield')}>
                  {L('Equip', 'Équiper')}
                </Button>
              )}
              {worn && (
                <Button key={`unequip-${it.uid}`} onPress={() => wear(pr => unequip(pr, it.uid), L(`${itemName(it)} put back in the bag`, `${itemName(it)} rangé dans le sac`), 'bag')}>
                  {L('Remove', 'Retirer')}
                </Button>
              )}
              {!worn &&
                iconButton(`sell-${it.uid}`, 'coin', L(`Sell (+${rarityOf(it.rarity).price} gold)`, `Vendre (+${rarityOf(it.rarity).price} or)`), () =>
                  trade(x => {
                    const r = sell(x.prog, [it.uid])
                    return { ...x, prog: r.prog, pick: 0, log: pushLog(x.log, L(`${itemName(it)} sold · +${r.gold} gold`, `${itemName(it)} vendu · +${r.gold} or`), 'coin') }
                  }),
                )}
              {c &&
                (p.gold >= c.price
                  ? iconButton(`forge-${it.uid}-${it.rarity}`, 'hammer', L(`Forge to ${rarityOf(c.to).name} (${c.price} gold)`, `Forger en ${rarityOf(c.to).name} (${c.price} or)`), () =>
                      shop(pr => forge(pr, it.uid), b => L(`${itemName(it)} forged to ${rarityOf(b.item?.rarity ?? 'rare').name}`, `${itemName(it)} forgé en ${rarityOf(b.item?.rarity ?? 'rare').name}`), 'hammer'),
                    )
                  : chip(`forge-${it.uid}`, 'hammer', L(`Forge to ${rarityOf(c.to).name}: ${c.price} gold`, `Forge en ${rarityOf(c.to).name} : ${c.price} or`), undefined))}
            </Box>}
          </Box>
        )
      }
      // one slot of the character sheet: what is worn there, or an empty frame
      const slot = (s: Slot) => {
        const it = p.bag.find(x => x.uid === p.worn[s])
        const r = it ? rarityOf(it.rarity) : undefined
        return (
          // width 0 + flexGrow: the two tiles of a row share it equally, whatever the pane's width
          <Box key={`cell-${s}`} flexDirection="row" alignItems="center" gap="sm" width={0} flexGrow={1} flexShrink={1} minWidth={0} borderStyle="round" borderColor={r?.color ?? 'gray'} borderDimColor={!it} paddingX="sm" paddingY="xs">
            {icon(it ? itemIcon(it.base) : slotIcon(s), it ? itemName(it) : L(`${slotName(s)} empty`, `${slotName(s)} vide`), 32)}
            <Box flexDirection="column" alignItems="flex-start" gap="xs" flexGrow={1} flexShrink={1} minWidth={0}>
              <Text size="footnote" dimColor wrap="truncate-end">
                {slotName(s).toUpperCase()}
              </Text>
              {/* no button here: every piece, worn or not, opens from the list below */}
              <Text size="footnote" color={r?.color} dimColor={!it} wrap="truncate-end">
                {it ? itemName(it) : L('empty', 'vide')}
              </Text>
            </Box>
          </Box>
        )
      }
      body = (
        <Box flexDirection="column" gap="sm">
          <Box flexDirection="row" flexWrap="wrap" gap="sm" alignItems="center">
            {chip('pots', 'potion', plural(p.potions, 'potion', 'potions', 'potion', 'potions'))}
            {p.potions > 0 && q.heroHp < max && (
              <Button
                key={`drink-${p.potions}`}
                variant="primary"
                onPress={() =>
                  keep(x => {
                    const m = heroMax(x.prog)
                    if (x.prog.potions <= 0 || x.heroHp >= m) return x
                    return { ...x, heroHp: Math.min(m, x.heroHp + Math.round(m * potionHeal(x.prog))), prog: { ...x.prog, potions: x.prog.potions - 1 }, log: pushLog(x.log, L('Potion drunk', 'Potion bue'), 'potion') }
                  })
                }
              >
                {L('Drink a potion', 'Boire une potion')}
              </Button>
            )}
          </Box>
          {heading(L('WORN GEAR', 'ÉQUIPEMENT PORTÉ'))}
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
          {heading(L('BONUSES FROM GEAR AND UPGRADES', 'BONUS DE L’ÉQUIPEMENT ET DES AMÉLIORATIONS'))}
          {chips('bonus', [
            chip('b-dmg', 'sword', L(`+${pc(pct(st.dmg))} damage`, `+${pc(pct(st.dmg))} dégâts`)),
            chip('b-pv', 'heart', L(`+${st.pv} max HP`, `+${st.pv} PV max`)),
            chip('b-luck', 'clover', L(`+${pc(pct(st.luck))} luck`, `+${pc(pct(st.luck))} chance`)),
            chip('b-xp', 'xp', `+${pc(pct(st.xp))} XP`),
            ...(st.gold > 0 ? [chip('b-gold', 'coin', L(`+${pc(pct(st.gold))} gold`, `+${pc(pct(st.gold))} or`))] : []),
            ...(st.armor > 0 ? [chip('b-armor', 'shield', L(`−${pc(pct(st.armor))} damage taken`, `−${pc(pct(st.armor))} de dégâts subis`))] : []),
          ])}
          {(Object.keys(SETS) as SetId[])
            .filter(id => sets[id] >= 2)
            .map(id => chip(`set-${id}`, 'crystal', `Set ${SETS[id].name} ${sets[id]}/4${L(':', ' :')} ${SETS[id].two}${sets[id] >= 4 ? ` · ${SETS[id].four}` : ''}`, 'green'))}
          {Object.values(sets).every(n => n < 2) && <Text dimColor>{L('No set bonus: wear 2 pieces of the same set.', 'Aucun bonus de set : porte 2 pièces du même set.')}</Text>}
          {Object.keys(p.perks).length > 0 ? (
            chips(
              'perks',
              PERKS.filter(x => (p.perks[x.id] ?? 0) > 0).map(x => chip(`perk-have-${x.id}`, x.icon, `${x.name} ×${p.perks[x.id]}`, 'cyan')),
            )
          ) : (
            <Text dimColor>{L('No upgrades yet: at each level, you choose one of 3.', 'Aucune amélioration : à chaque niveau, tu en choisis une parmi 3.')}</Text>
          )}
          {heading(L(`ALL GEAR (${p.bag.length}/${BAG_MAX})`, `TOUT L’ÉQUIPEMENT (${p.bag.length}/${BAG_MAX})`))}
          {p.bag.length === 0 ? (
            <Text dimColor>{L('Nothing yet: chests and the dragon give gear.', 'Rien encore : les coffres et le dragon donnent de l’équipement.')}</Text>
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
                        {worn ? L(' · worn', ' · porté') : ''}
                      </Text>
                    </Box>
                    <Button key={`item-${it.uid}-${open ? 'open' : 'shut'}`} variant={open ? 'primary' : 'secondary'} onPress={pick(it.uid)}>
                      {open ? L('Close', 'Fermer') : L('View', 'Voir')}
                    </Button>
                  </Box>
                  {open && detail(it)}
                </Box>
              )
            })
          )}
          {commons.length > 1 && !lock && (
            // a short button, the explanation beside it wraps: nothing overflows a narrow pane
            <Box key="sell-commons-row" flexDirection="row" flexWrap="wrap" columnGap="sm" rowGap="xs" alignItems="center">
              {ic('coin')}
              <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
                <Text size="footnote" dimColor>
                  {L(`${commons.length} common items not worn`, `${commons.length} objets communs non portés`)}
                </Text>
              </Box>
              <Button
                key={`sell-commons-${commons.length}`}
                dimColor
                onPress={() =>
                  trade(x => {
                    const r = sell(
                      x.prog,
                      x.prog.bag.filter(it => it.rarity === 'commun' && !isWorn(x.prog, it.uid)).map(it => it.uid),
                    )
                    return { ...x, prog: r.prog, pick: 0, log: pushLog(x.log, L(`Common items sold · +${r.gold} gold`, `Objets communs vendus · +${r.gold} or`), 'coin') }
                  })
                }
              >
                {L(`Sell all (+${commons.length * rarityOf('commun').price} gold)`, `Tout vendre (+${commons.length * rarityOf('commun').price} or)`)}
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
        lock || blocked || p.gold < price ? chip(key, id, `${label} · ${lock ? L('closed on the road', 'fermé en route') : blocked || L(`${price - p.gold} gold short`, `il manque ${price - p.gold} or`)}`, 'gray') : iconButton(key, id, label, onPress)
      body = (
        <Box flexDirection="column" gap="sm">
          {chip('purse', 'coin', L(`${p.gold} gold to spend${q.run.gold > 0 ? ` (+${q.run.gold} gold from the fight underway, paid at the end of the prompt)` : ''}`, `${p.gold} or à dépenser${q.run.gold > 0 ? ` (+${q.run.gold} or du combat en cours, versés à la fin du prompt)` : ''}`), undefined, true)}
          {heading(L(`THE MERCHANT’S STALL · a new stall each prompt · bag ${p.bag.length}/${BAG_MAX}`, `L’ÉTAL DU MARCHAND · un nouvel étal à chaque prompt · sac ${p.bag.length}/${BAG_MAX}`))}
          <Text>
            {L('Odds per item:', 'Chances par objet :')}{' '}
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
                {L('Sold', 'Vendu')} : {itemName(o.item)} ({rarityOf(o.item.rarity).name})
              </Text>
            ) : (
              <Box key={`offer-${i}`} flexDirection="column" gap="xs">
                {card(o.item, `offer-card-${i}`)}
                {buy(
                  `buy-${i}-${sh.roll}`,
                  'shop',
                  o.price,
                  L(`Buy (${o.price} gold)`, `Acheter (${o.price} or)`),
                  () =>
                    shop(
                      pr => buyOffer(pr, i),
                      b => {
                        const worn = b.item !== undefined && isWorn(b.prog, b.item.uid)
                        return L(
                          `Bought: ${itemName(o.item)} (${rarityOf(o.item.rarity).name}) · −${o.price} gold${worn ? ', equipped' : ''}`,
                          `Acheté : ${itemName(o.item)} (${rarityOf(o.item.rarity).name}) · −${o.price} or${worn ? ', équipé' : ''}`,
                        )
                      },
                      'shop',
                    ),
                  full ? L('the bag is full', 'le sac est plein') : '',
                )}
              </Box>
            ),
          )}
          <Box flexDirection="row" flexWrap="wrap" gap="sm">
            {buy(`reroll-${sh.roll}`, 'dice', PRICES.reroll, L(`New stall (${PRICES.reroll} gold)`, `Nouvel étal (${PRICES.reroll} or)`), () => shop(rerollShop, () => L(`New stall · −${PRICES.reroll} gold`, `Nouvel étal · −${PRICES.reroll} or`), 'dice'))}
            {buy(
              `buy-chest-${p.uid}`,
              'chest',
              PRICES.chest,
              L(`Mystery chest (${PRICES.chest} gold)`, `Coffre mystère (${PRICES.chest} or)`),
              () =>
                shop(
                  buyChest,
                  b => {
                    const got = b.item ? `${itemName(b.item)} (${rarityOf(b.item.rarity).name})` : '?'
                    return L(`Mystery chest: ${got} · −${PRICES.chest} gold`, `Coffre mystère : ${got} · −${PRICES.chest} or`)
                  },
                  'chest',
                ),
              full ? L('the bag is full', 'le sac est plein') : '',
            )}
            {buy(`buy-potion-${p.potions}`, 'potion', PRICES.potion, L(`Potion (${PRICES.potion} gold)`, `Potion (${PRICES.potion} or)`), () => shop(buyPotion, () => L(`Potion bought · −${PRICES.potion} gold`, `Potion achetée · −${PRICES.potion} or`), 'potion'))}
          </Box>
          <Text size="footnote" dimColor>
            {L(
              `Mystery chest${stats(p).luck > 0 ? ` (with your luck +${pc(pct(stats(p).luck))})` : ''}:`,
              `Coffre mystère${stats(p).luck > 0 ? ` (avec ta chance +${pc(pct(stats(p).luck))})` : ''} :`,
            )}{' '}
            {rarityOdds(stats(p).luck)
              .map(o => `${rarityOf(o.id).name} ${pctText(o.pct)}`)
              .join(' · ')}
          </Text>
          {bought && (
            <Box flexDirection="column" gap="xs">
              {heading(L('SELECTED ITEM', 'OBJET SÉLECTIONNÉ'))}
              {card(bought, `bought-${bought.uid}`)}
              {iconButton('go-inv-shop', 'bag', L('Equip it in the inventory', 'L’équiper dans l’inventaire'), setTab('inventaire'))}
            </Box>
          )}
          {chip('forge-note', 'hammer', L(`The forge is in the inventory: open an item to raise it one rarity.${sh.roll > 0 ? ` Stalls rerolled this prompt: ${sh.roll}.` : ''}`, `La forge est dans l’inventaire : ouvre un objet pour le monter d’une rareté.${sh.roll > 0 ? ` Étals rachetés ce prompt : ${sh.roll}.` : ''}`), 'gray')}
        </Box>
      )
    } else if (q.tab === 'grimoire') {
      const pool = spellPool(p)
      const owned = ownedSpells(p)
      const locked = unknownSpells(p.level, p.pages)
      const power = heroPower(p)
      const found = (p.pages ?? []).length
      body = (
        <Box flexDirection="column" gap="sm">
          <Text size="footnote" dimColor>
            {L(
              'Each strike draws a known spell by these odds. New spells come with levels, or sooner with the grimoire pages found in chests. Damage grows with the level, the weapon and the upgrades.',
              'Chaque coup tire un sort connu selon ces chances. Les nouveaux sorts viennent avec les niveaux, ou plus tôt avec les pages de grimoire trouvées dans les coffres. Les dégâts montent avec le niveau, l’arme et les améliorations.',
            )}
          </Text>
          {heading(L(`KNOWN SPELLS · ${owned.length}`, `SORTS CONNUS · ${owned.length}`))}
          {owned.map(sp => {
            const chance = pool.find(x => x.spell.id === sp.id)?.chance ?? 0
            const [lo, hi] = damageRange(power, sp)
            return (
              <Box key={`sp-${sp.id}`} flexDirection="row" gap="sm" alignItems="center">
                {icon(spellIcon(sp.id), sp.name, 28)}
                <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
                  <Text weight="semibold" wrap="truncate-end">
                    {sp.name}
                  </Text>
                  <Text color="cyan">{L(`${pc(chance)} chance · ${lo}–${hi} damage`, `${pc(chance)} de chance · ${lo} à ${hi} dégâts`)}</Text>
                  <Text size="footnote" dimColor>
                    {schoolText(sp)}
                  </Text>
                </Box>
              </Box>
            )
          })}
          {locked.length > 0 && heading(L(`TO LEARN · ${locked.length} spell${locked.length > 1 ? 's' : ''} still unknown`, `À APPRENDRE · ${locked.length} sort${locked.length > 1 ? 's' : ''} encore inconnu${locked.length > 1 ? 's' : ''}`))}
          {locked.map(sp => (
            <Box key={`lk-${sp.id}`} flexDirection="row" gap="sm" alignItems="center">
              {icon(spellIcon(sp.id), sp.name, 28, true)}
              <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
                <Text dimColor wrap="truncate-end">
                  {sp.name} · {schoolText(sp)}
                </Text>
                <Text color={pagesOf(p.pages, sp.id) > 0 ? 'yellow' : 'gray'}>{unlockText(sp, p.pages)}</Text>
              </Box>
            </Box>
          ))}
          <Box flexDirection="row" flexWrap="wrap" gap="sm" alignItems="center">
            {chip('pages', 'scroll', plural(found, 'grimoire page found', 'grimoire pages found', 'page de grimoire trouvée', 'pages de grimoire trouvées'), 'gray')}
            <Button key="go-ency-sorts" dimColor onPress={() => update($, quest, x => ({ ...x, tab: 'encyclopedie' as const, page: 'sorts' as const }))}>
              {L('Open the Encyclopedia', 'Voir l’Encyclopédie')}
            </Button>
          </Box>
        </Box>
      )
    } else if (q.tab === 'encyclopedie') {
      const PAGES: [Page, string][] = [
        ['sorts', L('Spells', 'Sorts')],
        ['objets', L('Items', 'Objets')],
        ['raretes', L('Rarities and sets', 'Raretés et sets')],
        ['monstres', L('Monsters', 'Monstres')],
        ['pv', L('HP and potions', 'PV et potions')],
        ['niveaux', L('Levels', 'Niveaux')],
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
              {L(
                'Each school of magic casts in a real language: fire in Bash, ice in SQL, lightning in Python, time in Git. Power multiplies the mage’s damage (level × weapon × upgrades, ±15% at random); weight says how often the spell comes out of the draw (the grimoire’s odds come from it). Spells come with levels or grimoire pages, never from equipment.',
                'Chaque école de magie lance ses sorts dans un vrai langage : le feu en Bash, la glace en SQL, la foudre en Python, le temps en Git. La puissance multiplie les dégâts du mage (niveau × arme × améliorations, ±15 % au hasard) ; le poids dit à quelle fréquence le sort sort du tirage (les chances du grimoire en viennent). Les sorts viennent des niveaux ou des pages de grimoire, jamais de l’équipement.',
              )}
            </Text>
            {SPELLS.map(sp =>
              entry(
                `ency-sp-${sp.id}`,
                icon(spellIcon(sp.id), sp.name, 28, true),
                sp.name,
                [
                  schoolText(sp),
                  L(`Power ×${dec(sp.power)} · weight ${sp.weight} · hits ${areaText(sp.area)}`, `Puissance ×${dec(sp.power)} · poids ${sp.weight} · touche ${areaText(sp.area)}`),
                  learnText(sp),
                  ...(effectText(sp) ? [effectText(sp)] : []),
                ],
                sp.code,
              ),
            )}
          </Box>
        )
      } else if (q.page === 'objets') {
        page = (
          <Box flexDirection="column" gap="sm">
            <Text size="footnote" dimColor>
              {L(
                `The slot gives the bonus (as a common): weapon +${SLOT_BONUS.arme}% damage, head +${SLOT_BONUS.tete}% luck (gold and loot), body +${SLOT_BONUS.corps} max HP, jewel +${SLOT_BONUS.bijou}% XP. Rarity multiplies it. Equipment gives no spell: only these stats and the set bonuses.`,
                `L’emplacement donne le bonus (en commun) : arme +${SLOT_BONUS.arme} % de dégâts, tête +${SLOT_BONUS.tete} % de chance (or et butin), corps +${SLOT_BONUS.corps} PV max, bijou +${SLOT_BONUS.bijou} % d’XP. La rareté le multiplie. L’équipement ne donne aucun sort : seulement ces stats et les bonus de set.`,
              )}
            </Text>
            {SLOTS.map(sl => (
              <Box key={`ency-slot-${sl.id}`} flexDirection="column" gap="xs">
                {heading(sl.name.toUpperCase())}
                {BASES.filter(b => b.slot === sl.id).map(b => entry(`ency-it-${b.id}`, icon(itemIcon(b.id), b.name, 28, true), b.name, [`Set ${SETS[b.set].name} · ${itemStat({ uid: 0, base: b.id, rarity: 'commun' }).text}`]))}
              </Box>
            ))}
          </Box>
        )
      } else if (q.page === 'raretes') {
        page = (
          <Box flexDirection="column" gap="sm">
            {heading(L('RARITIES · odds (chests, shop) · bonus · price', 'RARETÉS · chance de sortir (coffres, boutique) · bonus · prix'))}
            {RARITIES.map(r => {
              const odds = rarityOdds().find(o => o.id === r.id)?.pct ?? 0
              return (
                <Text key={`ency-r-${r.id}`} color={r.color}>
                  {L(
                    `${r.name} · ${pctText(odds)} · bonus ×${dec(r.mult)} · sells ${r.price} gold · buys ${buyPrice(r.id)} gold`,
                    `${r.name} · ${pctText(odds)} · bonus ×${dec(r.mult)} · vente ${r.price} or · achat ${buyPrice(r.id)} or`,
                  )}
                </Text>
              )
            })}
            <Text size="footnote" dimColor>
              {L(
                `Luck (head pieces) makes the rarities above Common more frequent, and so does a difficulty above ×1 (+${pc(pct(DIFF_LUCK))} luck per point). The dragon does a bit better than a chest. The forge raises a piece one rarity: ${RARITIES.slice(1)
                  .map(r => `${r.name} ${r.price * 3} gold`)
                  .join(', ')}.`,
                `La chance (pièces de tête) rend les raretés au-dessus de Commun plus fréquentes, et la difficulté aussi au-dessus de ×1 (+${pc(pct(DIFF_LUCK))} de chance par point). Le dragon fait un peu mieux qu’un coffre. La forge monte une pièce d’une rareté : ${RARITIES.slice(1)
                  .map(r => `${r.name} ${r.price * 3} or`)
                  .join(', ')}.`,
              )}
            </Text>
            {heading(L('SETS · bonus with 2 and 4 pieces worn', 'SETS · bonus à 2 et à 4 pièces portées'))}
            {(Object.keys(SETS) as SetId[]).map(id =>
              entry(
                `ency-set-${id}`,
                ic('crystal', 20),
                `${SETS[id].name}${setCounts(p)[id] > 0 ? L(` · ${setCounts(p)[id]}/4 worn`, ` · ${setCounts(p)[id]}/4 portées`) : ''}`,
                [
                  L(`2 pieces: ${SETS[id].two} · 4 pieces: ${SETS[id].four}`, `2 pièces : ${SETS[id].two} · 4 pièces : ${SETS[id].four}`),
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
            <Text>
              {L(
                'At each level gained, choose 1 upgrade out of 3 drawn at random. They stack up to their maximum and stay forever.',
                'À chaque niveau gagné, choisis 1 amélioration parmi 3 tirées au hasard. Elles se cumulent jusqu’à leur maximum et restent pour toujours.',
              )}
            </Text>
            {PERKS.map(x => entry(`ency-perk-${x.id}`, ic(x.icon, 20), `${x.name} (${p.perks[x.id] ?? 0}/${x.max})`, [x.text]))}
            <Text size="footnote" dimColor>
              {L(
                `Damage taken never drops by more than ${pc(Math.round(ARMOR_CAP * 100))}, gear included.`,
                `Les dégâts subis ne baissent jamais de plus de ${pc(Math.round(ARMOR_CAP * 100))}, équipement compris.`,
              )}
            </Text>
          </Box>
        )
      } else if (q.page === 'monstres') {
        const FROM: Record<Foe, string> = {
          slime: L('terminal commands (Bash)', 'les commandes du terminal (Bash)'),
          bat: L('searches (Grep, Glob…)', 'les recherches (Grep, Glob…)'),
          bug: L('file edits (Edit, Write)', 'les modifications de fichiers (Edit, Write)'),
          ghost: L('the web and the browser', 'le web et le navigateur'),
          golem: L('every other tool', 'tous les autres outils'),
          ...biomeFoeSources(),
        }
        const FOES: Foe[] = ['slime', 'bat', 'bug', 'ghost', 'golem', ...ALL_BIOME_FOES]
        page = (
          <Box flexDirection="column" gap="sm">
            <Text size="footnote" dimColor>
              {L(
                'Each tool Claude uses brings up a swarm. Its monsters share the HP of a single one; they grow with the mage’s level and the difficulty.',
                'Chaque outil que Claude utilise fait surgir une horde. Ses monstres se partagent les PV d’un seul ; ils grandissent avec le niveau du mage et la difficulté.',
              )}
            </Text>
            {FOES.map(f => {
              const s = FOE_STATS[f]
              const [lo, hi] = SWARM[f]
              return entry(`ency-foe-${f}`, icon(foeIcon(f), foeName(f), 28, true), foeName(f, 2), [
                L(`Come from ${FROM[f]}`, `Viennent de ${FROM[f]}`),
                L(
                  `Swarms of ${lo} to ${hi} · ${Math.round(s.hp * FOE_HP * (1 + GROW_HP * (p.level - 1)))} HP in all at your level (×1) · ${s.gold} gold`,
                  `Hordes de ${lo} à ${hi} · ${Math.round(s.hp * FOE_HP * (1 + GROW_HP * (p.level - 1)))} PV en tout à ton niveau (×1) · ${s.gold} or`,
                ),
              ])
            })}
            {heading(L('ALSO ON THE ROAD', 'SUR LA ROUTE AUSSI'))}
            {entry('ency-chest', icon(miscIcon('chest'), L('chest', 'coffre'), 28, true), L('Chest', 'Coffre'), [L('A file or page read: gold, sometimes a potion or a piece', 'Une lecture de fichier ou de page : de l’or, parfois une potion ou une pièce')])}
            {entry('ency-shrine', icon(miscIcon('shrine'), L('shrine', 'sanctuaire'), 28, true), L('Shrine', 'Sanctuaire'), [L(`A plan step: +${pc(pct(SHRINE_HEAL))} of max HP, a little XP`, `Une étape du plan : +${pc(pct(SHRINE_HEAL))} des PV max, un peu d’XP`)])}
            {entry('ency-crystal', icon(miscIcon('crystal'), L('crystal', 'cristal'), 28, true), L('Thought crystal', 'Cristal de pensée'), [L(`When Claude thinks: +${pc(pct(THOUGHT_HEAL))} of max HP, a little XP`, `Quand Claude réfléchit : +${pc(pct(THOUGHT_HEAL))} des PV max, un peu d’XP`)])}
            {entry('ency-dragon', icon(miscIcon('dragon'), 'dragon', 28, true), L('End-Turn Wyrm', 'Wyrm de fin de tour'), [
              L(
                `The answer being written: 120 HP × difficulty; its first ${BREATHS_THAT_HURT} breaths each take ${pc(pct(BREATH))} of your max HP × difficulty`,
                `La réponse qui s’écrit : 120 PV × difficulté ; ses ${BREATHS_THAT_HURT} premiers souffles retirent chacun ${pc(pct(BREATH))} de tes PV max × difficulté`,
              ),
              L('Defeating it gives gold, XP and often a piece (at least one every 3 prompts)', 'Le vaincre donne de l’or, de l’XP et souvent une pièce (au moins une tous les 3 prompts)'),
            ])}
          </Box>
        )
      } else {
        page = (
          <Box flexDirection="column" gap="sm">
            {entry('ency-hp', icon(miscIcon('heart'), L('HP', 'PV'), 28, true), L('HP don’t come back by themselves', 'Les PV ne remontent pas tout seuls'), [
              L(
                `+${pc(Math.round((REST + 0.1 * (p.perks.regen ?? 0)) * 100))} of max HP from resting at the start of each prompt`,
                `+${pc(Math.round((REST + 0.1 * (p.perks.regen ?? 0)) * 100))} des PV max de repos au début de chaque prompt`,
              ),
              L(`+${pc(pct(SHRINE_HEAL))} at shrines, +${pc(pct(THOUGHT_HEAL))} at thought crystals`, `+${pc(pct(SHRINE_HEAL))} aux sanctuaires, +${pc(pct(THOUGHT_HEAL))} aux cristaux de pensée`),
              L('HP carry over from one session to the next', 'Les PV restent d’une session à l’autre'),
            ])}
            {entry('ency-potion', icon(miscIcon('potion'), 'potion', 28, true), 'Potion', [
              L(`Restores ${pc(Math.round(potionHeal(p) * 100))} of max HP`, `Rend ${pc(Math.round(potionHeal(p) * 100))} des PV max`),
              set.autoPotion
                ? L('The mage drinks one alone below 30% HP (Settings)', 'Le mage en boit une tout seul sous 30 % de ses PV (Réglages)')
                : L('Automatic potions are off: drink them from the Inventory', 'Potions automatiques coupées : à boire depuis l’Inventaire'),
              L(`Chests sometimes give some; the shop sells them (${PRICES.potion} gold)`, `Les coffres en donnent parfois ; la boutique en vend (${PRICES.potion} or)`),
            ])}
            {entry('ency-ko', icon(miscIcon('ko'), 'KO', 28, true), 'KO', [
              L('At 0 HP, the mage gets back up with 40% HP', 'À 0 PV, le mage se relève avec 40 % de ses PV'),
              L(
                `The prompt then brings ${pc(pct(KO_GOLD))} less gold and ${pc(pct(KO_XP))} less XP, and the dragon drops no piece`,
                `Le prompt rapporte alors ${pc(pct(KO_GOLD))} d’or et ${pc(pct(KO_XP))} d’XP en moins, et le dragon ne lâche pas de pièce`,
              ),
            ])}
            {entry('ency-diff', icon(miscIcon('dice'), L('difficulty', 'difficulté'), 28, true), L('Difficulty', 'Difficulté'), [
              L(
                `${dec(DIFF.base)} + ${dec(DIFF.week)} × week + ${dec(DIFF.context)} × context + ${dec(DIFF.input)} × input − ${dec(DIFF.light)} if the context is light, between ×${dec(DIFF.min)} and ×${dec(DIFF.max)}`,
                `${dec(DIFF.base)} + ${dec(DIFF.week)} × semaine + ${dec(DIFF.context)} × contexte + ${dec(DIFF.input)} × entrée − ${dec(DIFF.light)} si contexte léger, bornée entre ×${dec(DIFF.min)} et ×${dec(DIFF.max)}`,
              ),
              L(
                `It multiplies the monsters’ HP, and their attack by difficulty^${dec(ATK_POW)}: at ×2 a swarm costs about three times as much HP. The dragon is stronger too`,
                `Elle multiplie les PV des monstres, et leur attaque par difficulté^${dec(ATK_POW)} : à ×2 une horde coûte environ trois fois plus de PV. Le dragon aussi est plus fort`,
              ),
              L(
                `In return, gold and XP are multiplied by difficulty^${dec(REWARD_POW)} (×2 pays ×${dec(reward(2))}), and above ×1 the loot is rarer (+${pc(pct(DIFF_LUCK))} luck per point)`,
                `En échange, l’or et l’XP sont multipliés par difficulté^${dec(REWARD_POW)} (×2 rapporte ×${dec(reward(2))}), et au-dessus de ×1 le butin est plus rare (+${pc(pct(DIFF_LUCK))} de chance par point)`,
              ),
              L(
                'Without better gear or better spells, a high difficulty leads to a KO: forge, buy, pick your upgrades well',
                'Sans meilleur équipement ni meilleurs sorts, une difficulté haute mène au KO : forge, achète, choisis bien tes améliorations',
              ),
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
            {L('Icons: 1-Bit Pack by Kenney (kenney.nl), public domain CC0.', 'Icônes : 1-Bit Pack de Kenney (kenney.nl), domaine public CC0.')}
          </Text>
        </Box>
      )
    } else if (q.tab === 'reglages') {
      // the language: each one written in itself, the current choice lit up
      const chosen: LangChoice = langNow.from === 'settings' || langNow.from === 'command' ? langNow.lang : 'auto'
      const pickLang = (choice: LangChoice, label: string) => (
        <Button key={`lang-${choice}-${chosen === choice ? 'on' : 'off'}`} variant={chosen === choice ? 'primary' : 'secondary'} onPress={() => chooseLang($, choice)}>
          {label}
        </Button>
      )
      body = (
        <Box flexDirection="column" gap="sm">
          {heading(L('ADVENTURE', 'AVENTURE'))}
          <Box flexDirection="row" flexWrap="wrap" gap="sm" alignItems="center">
            <Button key={`pause-${paused ? 'on' : 'off'}`} variant={paused ? 'primary' : 'secondary'} onPress={() => setPause($, !paused)}>
              {paused ? L('Resume the adventure', 'Reprendre l’aventure') : L('Pause the adventure', 'Mettre l’aventure en pause')}
            </Button>
          </Box>
          <Text size="footnote" dimColor>
            {paused
              ? L('Paused: your messages to Claude start no fight and change nothing in the game. The fight underway, if any, ends normally.', 'En pause : tes messages à Claude ne lancent aucun combat et ne changent rien au jeu. Un combat déjà commencé se termine normalement.')
              : L('Pause it to prompt Claude without sending the hero on an adventure. Kept for every session.', 'Mets-la en pause pour écrire à Claude sans lancer l’aventure. Gardé pour toutes les sessions.')}
          </Text>
          <Box flexDirection="row" flexWrap="wrap" gap="sm" alignItems="center">
            <Button key={`autopot-${set.autoPotion ? 'on' : 'off'}`} variant={set.autoPotion ? 'secondary' : 'primary'} onPress={() => setSetting($, { autoPotion: !set.autoPotion })}>
              {set.autoPotion ? L('Turn off automatic potions', 'Couper les potions automatiques') : L('Turn on automatic potions', 'Remettre les potions automatiques')}
            </Button>
          </Box>
          <Text size="footnote" dimColor>
            {set.autoPotion
              ? L('Below 30% HP, the mage drinks a potion alone. Turn it off to keep your potions: you drink them yourself from the Inventory.', 'Sous 30 % de PV, le mage boit une potion tout seul. Coupe-les pour garder tes potions : tu les bois toi-même depuis l’Inventaire.')
              : L('Automatic potions off: the mage keeps them. At 0 HP he is knocked out (less gold and XP, no piece from the dragon) and gets back up at 40%.', 'Potions automatiques coupées : le mage les garde. À 0 PV il est KO (moins d’or et d’XP, pas de pièce du dragon) et se relève à 40 %.')}
          </Text>
          {heading(L('DISPLAY', 'AFFICHAGE'))}
          <Box flexDirection="row" flexWrap="wrap" gap="sm" alignItems="center">
            <Button key={`scene-${set.scene ? 'on' : 'off'}`} variant={set.scene ? 'secondary' : 'primary'} onPress={() => setSetting($, { scene: !set.scene })}>
              {set.scene ? L('Hide the scene', 'Masquer la scène') : L('Show the scene', 'Afficher la scène')}
            </Button>
          </Box>
          <Text size="footnote" dimColor>
            {set.scene
              ? L('Hide the pixel art scene to keep only this screen: a smaller pane, the same game.', 'Masque la scène en pixel art pour ne garder que cet écran : un panneau plus discret, le même jeu.')
              : L('Scene hidden: the game goes on, the Fight tab tells what happens.', 'Scène masquée : le jeu continue, l’onglet Combat raconte ce qui se passe.')}
          </Text>
          <Box flexDirection="row" flexWrap="wrap" gap="sm" alignItems="center">
            <Button key={`autoopen-${set.autoOpen ? 'on' : 'off'}`} variant={set.autoOpen ? 'secondary' : 'primary'} onPress={() => setSetting($, { autoOpen: !set.autoOpen })}>
              {set.autoOpen ? L('Don’t open the pane at startup', 'Ne plus ouvrir le panneau au démarrage') : L('Open the pane at startup', 'Ouvrir le panneau au démarrage')}
            </Button>
          </Box>
          <Text size="footnote" dimColor>
            {set.autoOpen
              ? L('The pane opens with each new session.', 'Le panneau s’ouvre à chaque nouvelle session.')
              : L('The pane stays closed at startup: type /sorcery to open it. The game goes on even with the pane closed.', 'Le panneau reste fermé au démarrage : tape /sorcery pour l’ouvrir. Le jeu continue même panneau fermé.')}
          </Text>
          {heading(L('LANGUAGE', 'LANGUE'))}
          <Box flexDirection="row" flexWrap="wrap" gap="sm">
            {pickLang('auto', L('Automatic (the computer’s)', 'Automatique (celle de l’ordinateur)'))}
            {pickLang('fr', 'Français')}
            {pickLang('en', 'English')}
          </Box>
          <Text size="footnote" dimColor>
            {L(
              `Now: ${langNow.lang === 'fr' ? 'French' : 'English'}${chosen === 'auto' ? ', from the computer' : ''}. The choice is kept for every session.`,
              `En ce moment : ${langNow.lang === 'fr' ? 'français' : 'anglais'}${chosen === 'auto' ? ', d’après l’ordinateur' : ''}. Le choix est gardé pour toutes les sessions.`,
            )}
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
          <Text weight="semibold">{L('Each of Claude’s actions becomes something on the map.', 'Chaque action de Claude devient quelque chose sur la carte.')}</Text>
          <Text size="footnote" dimColor>
            {L(
              'An action is a tool Claude uses: a command, a search, a file edit… Each one brings up a swarm of monsters the mage fights. A read becomes a chest, a plan step a shrine. So: swarms fought + chests + shrines = Claude’s actions.',
              'Une action, c’est un outil que Claude utilise : une commande, une recherche, une modification de fichier… Chacune fait surgir une horde de monstres que le mage combat. Une lecture devient un coffre, une étape du plan un sanctuaire. Donc : hordes affrontées + coffres + sanctuaires = actions de Claude.',
            )}
          </Text>
          <Box flexDirection="row" flexWrap="wrap" gap="sm">
            {stat('bk-actions', 'gear', bk.actions, L('Claude actions', 'actions de Claude'), 'cyan')}
            {stat('bk-swarms', 'sword', bk.swarms, L('swarms fought', 'hordes affrontées'))}
            {stat('bk-kills', 'skull', bk.kills, L('monsters defeated', 'monstres vaincus'))}
            {stat('bk-prompts', 'bubble', bk.prompts, L('prompts (your messages)', 'prompts (tes messages)'))}
            {stat('bk-bosses', 'dragon', bk.bosses, L('dragons defeated', 'dragons vaincus'), 'yellow')}
            {stat('bk-retreats', 'flag', bk.retreats, L('dragons fled', 'dragons enfuis'))}
            {stat('bk-chests', 'chest', bk.chests, L('chests opened (reads)', 'coffres ouverts (lectures)'))}
            {stat('bk-shrines', 'shrine', bk.shrines, L('shrines (plan steps)', 'sanctuaires (étapes du plan)'))}
            {stat('bk-thoughts', 'crystal', bk.thoughts, L('thought crystals', 'cristaux de pensée'))}
            {stat('bk-drunk', 'potion', bk.drunk, L('potions drunk', 'potions bues'))}
            {stat('bk-gold', 'coin', bk.gold, L('gold earned', 'or gagné'), 'yellow')}
            {stat('bk-spent', 'shop', bk.spent, L('gold spent', 'or dépensé'))}
            {stat('bk-ko', 'ko', bk.ko, 'KO', 'red')}
            {stat('bk-items', 'bag', bk.items, L('pieces found or bought', 'pièces trouvées ou achetées'))}
            {stat('bk-sold', 'coin', bk.sold, L('pieces sold', 'pièces vendues'))}
            {stat('bk-forged', 'hammer', bk.forged, L('pieces forged', 'pièces forgées'))}
          </Box>
          <Text size="footnote" dimColor>
            {bk.live ? L('The prompt underway is already counted. ', 'Le prompt en cours est déjà compté. ') : ''}
            {bk.since > 0
              ? L(
                  `Prompts, monsters and dragons count from the start; the other counters from prompt #${bk.since} (version 2 of the game).`,
                  `Prompts, monstres et dragons comptent depuis le début ; les autres compteurs depuis le prompt #${bk.since} (la version 2 du jeu).`,
                )
              : ''}
          </Text>
        </Box>
      )
    }

    // in town: the inn and the way to the merchant, above the fight's log
    if (inTown(town) && q.tab === 'combat') {
      const price = innPrice(p, q.heroHp)
      body = (
        <Box flexDirection="column" gap="sm">
          <Box key="town" flexDirection="column" gap="sm" borderStyle="round" borderColor="yellow" paddingX="sm" paddingY="xs">
            {chip('town-note', 'shop', townNote(town), 'yellow', true)}
            <Box flexDirection="row" flexWrap="wrap" gap="sm" alignItems="center">
              {price === 0
                ? chip('inn-full', 'heart', L('HP full: nothing to heal at the inn', 'PV au max : rien à soigner à l’auberge'), 'gray')
                : p.gold < price
                  ? chip('inn-poor', 'heart', L(`Inn: ${price} gold to heal fully · ${price - p.gold} gold short`, `Auberge : ${price} or pour tout soigner · il manque ${price - p.gold} or`), 'gray')
                  : iconButton(`inn-${q.heroHp}-${p.gold}`, 'heart', L(`Heal at the inn (${price} gold)`, `Se soigner à l’auberge (${price} or)`), () =>
                      keep(x => {
                        const r = innHeal(town, x.prog, x.heroHp)
                        if (!r.ok) return { ...x, log: pushLog(x.log, L(`Not possible: ${r.why}`, `Pas possible : ${r.why}`), 'nope') }
                        return { ...x, prog: r.prog, heroHp: r.heroHp, log: pushLog(x.log, L(`Night at the inn: HP full · −${r.price} gold`, `Nuit à l’auberge : PV au max · −${r.price} or`), 'heart') }
                      }),
                    )}
              {iconButton('town-shop', 'shop', L('Merchant', 'Marchand'), setTab('boutique'))}
              {iconButton('town-inv', 'bag', L('Armory', 'Armurerie'), setTab('inventaire'))}
            </Box>
            <Text size="footnote" dimColor>
              {townRestNote(town)}
            </Text>
          </Box>
          {body}
        </Box>
      )
    }
    // on the road: the shop and the inventory say why their buttons are shut
    if (lock && (q.tab === 'boutique' || q.tab === 'inventaire')) {
      body = (
        <Box flexDirection="column" gap="sm">
          {chip('trade-lock', 'key', lock, 'yellow')}
          {body}
        </Box>
      )
    }

    const skin = SKINS.find(x => x.id === p.hero) ?? SKINS[0]
    const gear = looks(p)
    return (
      <Box flexDirection="column" gap="md">
        {/* the scene can be hidden in Settings: the screen below tells the same story in words */}
        {set.scene ? inTown(town) ? <Svg source={townSvg(q, town)} alt={townAlt(q, town)} isInteractive /> : <Svg source={sceneSvg(q, paused)} alt={sceneAlt(q, paused)} isInteractive /> : null}
        <Box flexDirection="column" gap="sm" paddingX="md">
          <Box flexDirection="row" flexWrap="wrap" columnGap="md" rowGap="xs" justifyContent="space-between" alignItems="center">
            <Box flexDirection="row" gap="sm" alignItems="center">
              <Text size="heading" weight="bold">
                {L('Level', 'Niveau')} {p.level}
              </Text>
              {/* one button for every playable skin: it opens the chooser below */}
              {iconButton(`skin-${q.skins ? 'open' : 'shut'}`, 'person', 'Skin', () => update($, quest, x => ({ ...x, skins: !x.skins })), q.skins ? 'primary' : 'secondary')}
            </Box>
            {chips('purse-top', [
              chip('top-gold', 'coin', L(`${p.gold + q.run.gold} gold`, `${p.gold + q.run.gold} or`), undefined, true),
              chip('top-pots', 'potion', `${p.potions}`, undefined, true),
              chip('top-bag', 'bag', `${p.bag.length}/${BAG_MAX}`, undefined, true),
            ])}
          </Box>
          {q.skins && (
            <Box flexDirection="column" gap="xs" borderStyle="round" borderColor="cyan" paddingX="sm" paddingY="xs">
              <Text size="footnote" dimColor>
                {L(`Skin: ${skin?.label ?? ''} · your gear follows on every skin`, `Skin : ${skin?.label ?? ''} · l’équipement suit sur chaque skin`)}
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
                        {L('playing', 'en jeu')}
                      </Text>
                    ) : (
                      <Button key={`skin-pick-${s.id}-${p.hero}`} onPress={() => keep(x => ({ ...x, skins: false, prog: { ...x.prog, hero: s.id } }))}>
                        {L('Play', 'Jouer')}
                      </Button>
                    )}
                  </Box>
                )
              })}
            </Box>
          )}
          {/* HP and XP side by side (one above the other on a narrow pane): the figure, then the bar in its own frame */}
          <Box key="bars" flexDirection="row" flexWrap="wrap" columnGap="md" rowGap="sm">
            {meter('bar-hp', L('HP', 'PV'), Math.max(0, q.heroHp), max, '#e0505a')}
            {meter('bar-xp', 'XP', p.xp, xpNeeded(p.level), '#c84aa8')}
          </Box>
          <Text>
            <Text weight="bold" color={diffColor}>
              {L('Difficulty', 'Difficulté')} ×{dec(d.mult)}
            </Text>
            <Text>{L(`: ${diffLabel(d)} · ${payText(d, reward(d.mult))}`, ` : ${diffLabel(d)} · ${payText(d, reward(d.mult))}`)}</Text>
          </Text>
          {offer.length > 0 && (
            <Box flexDirection="column" gap="sm" borderStyle="round" borderColor="cyan" paddingX="md" paddingY="sm">
              {chip('perk-title', 'up', L(`Level ${p.level}! Choose an upgrade (1 of 3)${p.pending > 1 ? ` · ${p.pending} choices left` : ''}`, `Niveau ${p.level} ! Choisis une amélioration (1 parmi 3)${p.pending > 1 ? ` · encore ${p.pending} choix` : ''}`), 'cyan', true)}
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
                          return { ...y, prog: c.prog, heroHp: Math.min(heroMax(c.prog), y.heroHp + Math.max(0, gain)), log: pushLog(y.log, L(`${x.name} chosen: ${x.text}`, `${x.name} choisi : ${x.text}`), 'up') }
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
