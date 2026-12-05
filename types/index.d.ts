// What the scene is showing right now.
export type Phase = 'walk' | 'event' | 'boss' | 'loot'
/** The tab shown on the bottom screen. */
export type Tab = 'combat' | 'butin' | 'inventaire' | 'grimoire'
export type EventKind = 'foe' | 'chest' | 'shrine' | 'thought'
export type Foe = 'slime' | 'bat' | 'bug' | 'ghost' | 'golem'
export type Fx = 'orb' | 'fire' | 'bolt' | 'ice' | 'beam' | 'meteor' | 'void'

/** One spell cast: which spell, its chance in the weighted draw, the damage done. */
export type Cast = { spell: string; chance: number; damage: number }

/** Something that happens on the map: a monster, a chest, a plan shrine, a thought crystal. */
export type MapEvent = {
  kind: EventKind
  foe: Foe
  /** Tool name or plan step text shown above it. */
  label: string
  casts: Cast[]
  foeHp: number
  /** True when the casts finished it (otherwise it flees). */
  killed: boolean
  /** Damage the hero took during this event. */
  hurt: number
  gold: number
  xp: number
  potion: boolean
  /** Clock time the event started, in ms. */
  at: number
  /** Animation speed factor (lower = faster when events pile up). */
  speed: number
}

export type Boss = { hp: number; max: number; cast: Cast; casts: number; at: number }

/** How hard the current prompt is, and why. */
export type Difficulty = {
  mult: number
  week: number
  context: number
  input: number
  light: boolean
  /** Short French text for the HUD, e.g. "contexte 62 %". */
  main: string
}

/** The save: survives sessions through $.store. */
export type Progress = {
  level: number
  xp: number
  gold: number
  potions: number
  gear: string[]
  prompts: number
  kills: number
  bosses: number
  /** Prompts since the last gear drop (guarantees one every 3). */
  pity: number
  /** Spells the player put to rest in the grimoire (left out of the draw). */
  off: string[]
}

/** What this prompt has gathered so far. */
export type Run = {
  prompt: number
  gold: number
  xp: number
  kills: number
  chests: number
  shrines: number
  thoughts: number
  potions: number
  events: number
  ko: number
}

export type Loot = {
  prompt: number
  win: boolean
  gold: number
  xp: number
  potions: number
  items: string[]
  spells: string[]
  levelUp: boolean
  level: number
  ko: number
  kills: number
  diff: Difficulty
  /** Clock time the loot screen opened. */
  at: number
}

export type Quest = {
  phase: Phase
  prog: Progress
  run: Run
  ev: MapEvent | null
  boss: Boss | null
  loot: Loot | null
  diff: Difficulty
  heroHp: number
  /** Clock time of the last state write; looping animations resume from it. */
  at: number
  /** Map events seen since the mod was installed; seeds the scenery. */
  steps: number
  nonce: number
  /** Bottom screen: the open tab, the gear piece being inspected, the last lines of the journal. */
  tab: Tab
  pick: string
  log: string[]
}

declare module 'claude-code' {
  interface PluginState {
    'mage-rpg': { quest: Shaped<Quest> }
  }
}
