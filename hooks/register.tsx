import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Difficulty, EventKind, Progress, Quest, Tab } from '../types'
import {
  GEAR,
  NEUTRAL,
  NEW_SAVE,
  SPELLS,
  difficulty,
  drawSpell,
  buildEvent,
  finalize,
  fr,
  freshRun,
  gearById,
  heroMax,
  heroPower,
  hurtHero,
  kindFor,
  logLine,
  ownedSpells,
  pushLog,
  readSave,
  rnd,
  spellById,
  spellPool,
  xpNeeded,
} from './game'
import { biomeName, eventSeconds, sceneAlt, sceneSvg } from './scene'

const PANE = 'mage-rpg'
const TITLE = 'Mage RPG'
const SAVE_KEY = 'save'

const INITIAL: Quest = {
  phase: 'walk',
  prog: NEW_SAVE,
  run: freshRun(0),
  ev: null,
  boss: null,
  loot: null,
  diff: NEUTRAL,
  heroHp: heroMax(1),
  at: 0,
  steps: 0,
  nonce: 0,
  tab: 'combat',
  pick: '',
  log: [],
}

// Change the tag when Quest's fields change: it declines what an older version stored.
const quest = atom({ plugin: 'mage-rpg', key: 'quest' } as const, INITIAL, { shape: 'rpg-2' })

async function save($: EngineInterface, prog: Progress): Promise<void> {
  await $.store.set(SAVE_KEY, prog)
}

// ── The animation queue: each action plays at least its own duration ─────────

type Action =
  | { kind: 'start'; diff: Difficulty }
  | { kind: 'event'; ev: EventKind; tool: string; label: string }
  | { kind: 'boss' }
  | { kind: 'end'; win: boolean }
  | { kind: 'settle' }

let queue: Action[] = []
let busyUntil = 0
let timerArmed = false
let pumping = false
let bossShown = false
let bossChars = 0
let bossHits = 0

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
      await update($, quest, q => ({
        ...q,
        phase: q.phase === 'loot' ? ('walk' as const) : q.phase,
        boss: null,
        tab: 'combat' as const,
        log: pushLog(q.log, `▶ Prompt #${q.prog.prompts + 1} · difficulté ×${fr(a.diff.mult)} (${a.diff.main})`),
        run: freshRun(q.prog.prompts + 1),
        diff: a.diff,
        heroHp: heroMax(q.prog.level),
        at: now,
        nonce: q.nonce + 1,
      }))
      return 0
    }
    case 'event': {
      const backlog = queue.filter(x => x.kind === 'event').length
      const speed = backlog >= 3 ? 0.5 : backlog >= 1 ? 0.75 : 1
      let ms = 0
      let prog: Progress | undefined
      await update($, quest, q => {
        const ev = buildEvent(q, a.ev, a.tool, a.label, now, speed)
        ms = Math.round(eventSeconds(ev) * 1000)
        const hit = hurtHero(q, ev.hurt)
        const potions = hit.potions + (ev.potion ? 1 : 0)
        if (potions !== q.prog.potions) prog = { ...q.prog, potions }
        const run = {
          ...q.run,
          gold: q.run.gold + ev.gold,
          xp: q.run.xp + ev.xp,
          kills: q.run.kills + (ev.kind === 'foe' && ev.killed ? 1 : 0),
          chests: q.run.chests + (ev.kind === 'chest' ? 1 : 0),
          shrines: q.run.shrines + (ev.kind === 'shrine' ? 1 : 0),
          thoughts: q.run.thoughts + (ev.kind === 'thought' ? 1 : 0),
          potions: q.run.potions + (ev.potion ? 1 : 0),
          events: q.run.events + 1,
          ko: q.run.ko + hit.ko,
        }
        return {
          ...q,
          phase: 'event' as const,
          ev,
          run,
          log: pushLog(q.log, logLine(ev) + (hit.ko ? ' · KO !' : '')),
          prog: { ...q.prog, potions },
          heroHp: hit.heroHp,
          at: now,
          steps: q.steps + 1,
          nonce: q.nonce + 1,
        }
      })
      if (prog) await save($, prog)
      queue.push({ kind: 'settle' })
      return ms
    }
    case 'settle':
      await update($, quest, q => (q.phase === 'event' ? { ...q, phase: q.boss ? ('boss' as const) : ('walk' as const), ev: null, at: now } : q))
      return 0
    case 'boss': {
      await update($, quest, q => {
        if (q.boss) return { ...q, phase: 'boss' as const, ev: null, at: now }
        const max = Math.round(120 * q.diff.mult)
        const d = drawSpell(q.prog.gear, rnd(q.nonce * 3 + 1), q.prog.off)
        const damage = Math.round(heroPower(q.prog.level) * d.spell.power)
        return {
          ...q,
          phase: 'boss' as const,
          ev: null,
          boss: { hp: max, max, cast: { spell: d.spell.id, chance: d.chance, damage }, casts: 0, at: now },
          log: pushLog(q.log, `🐉 Le dragon de la réponse apparaît (${max} PV)`),
          at: now,
          nonce: q.nonce + 1,
        }
      })
      queue.push({ kind: 'settle' })
      return 1900
    }
    case 'end': {
      let prog: Progress | undefined
      await update($, quest, q => {
        const done = finalize(q, a.win, now)
        prog = done.prog
        return {
          ...q,
          phase: 'loot' as const,
          ev: null,
          boss: null,
          prog: done.prog,
          loot: done.loot,
          tab: 'butin' as const,
          log: pushLog(q.log, a.win ? `🏆 Victoire ! +${done.loot.gold} or, +${done.loot.xp} XP` : `🏳 Retraite · +${done.loot.gold} or`),
          run: { ...q.run, gold: 0, xp: 0 },
          at: now,
          nonce: q.nonce + 1,
        }
      })
      if (prog) await save($, prog)
      return 4000
    }
  }
}

/** The answer streams on: each ~350 characters, the hero casts at the dragon and it breathes back. */
async function bossHit($: EngineInterface, n: number): Promise<void> {
  const now = await $.clock.now()
  let prog: Progress | undefined
  await update($, quest, q => {
    const b = q.boss
    if (q.phase !== 'boss' || !b) return q
    const d = drawSpell(q.prog.gear, rnd(q.nonce * 5 + n), q.prog.off)
    const damage = Math.max(1, Math.round(heroPower(q.prog.level) * d.spell.power * (0.85 + 0.3 * rnd(q.nonce + n))))
    const floor = Math.round(b.max * 0.05)
    const hp = Math.max(floor, b.hp - damage)
    // the dragon breathes back every other hit, and stops once it is down to its last 5 %
    const breath = b.hp > floor && n % 2 === 0 ? Math.round(3 * q.diff.mult) : 0
    const hit = hurtHero(q, breath)
    if (hit.potions !== q.prog.potions) prog = { ...q.prog, potions: hit.potions }
    return {
      ...q,
      boss: { ...b, hp, casts: b.casts + 1, cast: { spell: d.spell.id, chance: d.chance, damage } },
      heroHp: hit.heroHp,
      prog: { ...q.prog, potions: hit.potions },
      run: { ...q.run, ko: q.run.ko + hit.ko },
      at: now,
      nonce: q.nonce + 1,
    }
  })
  if (prog) await save($, prog)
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
    await $.command.register({ name: 'rpg', description: 'Ouvre le panneau du mage RPG et affiche sa progression' })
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
        heroHp: Math.min(q.heroHp, heroMax(prog.level)) || heroMax(prog.level),
        at: now,
      }
    })
    void $.ui.open({ id: PANE, title: TITLE })

    return next(e)
  })

  on('command.run', { command: 'rpg' }, async $ => {
    await $.ui.open({ id: PANE, title: TITLE })
    const q = await read($, quest)
    const p = q.prog
    const gear = p.gear.map(id => gearById(id)?.name ?? id).join(', ') || 'aucun'
    const pool = spellPool(p.gear)
      .map(x => `${x.spell.name} ${x.chance} %`)
      .join(' · ')
    return {
      text: `Niveau ${p.level} (${p.xp} XP) · ${p.gold} or · ${p.potions} potions · ${p.bosses} dragons vaincus en ${p.prompts} prompts\nÉquipement : ${gear}\nSorts : ${pool}\nDifficulté actuelle ×${fr(q.diff.mult)} (${q.diff.main})`,
    }
  })

  // Each prompt sends the mage into battle on the same, endless map.
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      bossShown = false
      bossChars = 0
      bossHits = 0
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
    for await (const c of next(e)) {
      if (c.kind === 'tool') {
        sawTool = true
      } else if (c.kind === 'thinking' && !thought) {
        thought = true
        // a crystal only when the road is clear, so thinking never delays the loot screen
        if (!queue.some(x => x.kind !== 'settle')) enqueue($, { kind: 'event', ev: 'thought', tool: '', label: 'réflexion' })
      } else if (c.kind === 'text' && !sawTool) {
        text += c.text.length
        if (!bossShown && text > 400) enqueue($, { kind: 'boss' })
        if (bossShown) {
          bossChars += c.text.length
          if (bossChars - bossHits * 350 > 350) {
            bossHits += 1
            void bossHit($, bossHits)
          }
        }
      }
      yield c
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
            Niv. {q.prog.level} · PV {q.heroHp}/{heroMax(q.prog.level)} · {q.prog.gold + q.run.gold} or · {q.prog.potions} potions · {q.prog.gear.length}/7 équipements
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
    const max = heroMax(p.level)
    const d = q.diff
    const diffColor = d.mult < 1 ? 'green' : d.mult < 1.4 ? 'yellow' : 'red'
    const setTab = (tab: Tab) => () => update($, quest, x => ({ ...x, tab }))
    const keep = async (fn: (x: Quest) => Quest) => {
      const next = await update($, quest, fn)
      await save($, next.prog)
    }
    const TABS: [Tab, string][] = [
      ['combat', '⚔ Combat'],
      ['butin', '🎁 Butin'],
      ['inventaire', '🎒 Inventaire'],
      ['grimoire', '📖 Grimoire'],
    ]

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
              Niveau {l.level} ! PV max {heroMax(l.level)}, sorts plus forts.
            </Text>
          )}
          {l.items.map(id => {
            const g = gearById(id)
            if (!g) return null
            const sp = spellById(g.spell)
            return (
              <Box key={`loot-${id}`} flexDirection="column" borderStyle="round" borderColor="yellow" paddingX="sm">
                <Text weight="bold" color="yellow">
                  {g.icon} {g.name}
                </Text>
                <Text>Nouveau sort : {sp.name}</Text>
                <Text mono>{sp.code}</Text>
              </Box>
            )
          })}
          {l.items.length === 0 && (
            <Text dimColor>{l.win ? `Pas d’équipement cette fois : garanti d’ici ${Math.max(1, 3 - p.pity)} prompt(s).` : 'Pas d’équipement sans vaincre le dragon.'}</Text>
          )}
          {l.ko > 0 && <Text color="red">KO ×{l.ko} pendant le prompt : −40 % d’or.</Text>}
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
      const picked = gearById(q.pick)
      const pickedSpell = picked ? spellById(picked.spell) : undefined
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
                    const m = heroMax(x.prog.level)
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
            ÉQUIPEMENT ({p.gear.length}/7) · cliquer pour inspecter
          </Text>
          <Box flexDirection="row" flexWrap="wrap" gap="sm">
            {GEAR.map(g =>
              p.gear.includes(g.id) ? (
                <Button key={`gear-${g.id}`} variant={q.pick === g.id ? 'primary' : 'secondary'} onPress={() => update($, quest, x => ({ ...x, pick: x.pick === g.id ? '' : g.id }))}>
                  {g.icon} {g.name}
                </Button>
              ) : (
                <Text key={`gear-${g.id}`} dimColor>
                  🔒 ???
                </Text>
              ),
            )}
          </Box>
          {picked && pickedSpell && (
            <Box flexDirection="column" borderStyle="round" paddingX="sm">
              <Text weight="bold">
                {picked.icon} {picked.name}
              </Text>
              <Text>
                Débloque : {pickedSpell.name} · puissance ×{fr(pickedSpell.power)} · {spellPool(p.gear, p.off).find(x => x.spell.id === pickedSpell.id)?.chance ?? 0} % de chance
              </Text>
              <Text mono>{pickedSpell.code}</Text>
            </Box>
          )}
          <Text size="footnote" dimColor>
            {p.bosses} dragon{p.bosses > 1 ? 's' : ''} vaincu{p.bosses > 1 ? 's' : ''} · {p.kills} monstres · {p.prompts} prompts · {p.gold} or au total
          </Text>
        </Box>
      )
    } else {
      const pool = spellPool(p.gear, p.off)
      const owned = ownedSpells(p.gear)
      body = (
        <Box flexDirection="column" gap="sm">
          <Text size="footnote" dimColor>
            Chaque coup tire un sort au hasard selon ces chances. Mets un sort au repos pour qu’il ne sorte plus.
          </Text>
          {SPELLS.map(sp => {
            const has = owned.some(o => o.id === sp.id)
            if (!has) {
              const by = GEAR.find(g => g.spell === sp.id)
              return (
                <Text key={`sp-${sp.id}`} dimColor>
                  🔒 Sort inconnu · se débloque avec : {by ? by.name : '?'}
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
                      const awake = ownedSpells(x.prog.gear).filter(o => !off.includes(o.id))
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
            <Text weight="semibold">
              🪙 {p.gold + q.run.gold} or · 🧪 {p.potions} · 🎒 {p.gear.length}/7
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
