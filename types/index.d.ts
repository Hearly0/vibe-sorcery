// What the scene is showing right now.
export type Phase = 'walk' | 'event' | 'boss' | 'loot'
/** The tab shown on the bottom screen. */
export type Tab = 'combat' | 'butin' | 'inventaire' | 'grimoire' | 'boutique'
export type EventKind = 'foe' | 'chest' | 'shrine' | 'thought'
export type Foe = 'slime' | 'bat' | 'bug' | 'ghost' | 'golem'
export type Fx = 'orb' | 'fire' | 'bolt' | 'ice' | 'beam' | 'meteor' | 'void'

/** Where a piece of equipment is worn. */
export type Slot = 'arme' | 'tete' | 'corps' | 'bijou'
export type Rarity = 'commun' | 'rare' | 'epique' | 'legendaire'
/** One piece of equipment found on the road: `base` names its kind (see BASES in game.ts). */
export type Item = { uid: number; base: string; rarity: Rarity }
/** The uid worn in each slot, 0 when empty. */
export type Worn = { arme: number; tete: number; corps: number; bijou: number }

/**
 * One spell cast: which spell, its chance in the weighted draw, the damage done.
 * In a swarm fight, `targets` are the monsters it hit, `hits` the damage each took,
 * and `hurt` what the survivors struck back with.
 */
export type Cast = { spell: string; chance: number; damage: number; targets?: number[]; hits?: number[]; hurt?: number }

/** One monster of a swarm: its HP, and the cast that finished it (-1 if it fled). */
export type SwarmFoe = { max: number; dies: number }

/** Something that happens on the map: a swarm of monsters, a chest, a plan shrine, a thought crystal. */
export type MapEvent = {
  kind: EventKind
  foe: Foe
  /** Tool name or plan step text shown above it. */
  label: string
  casts: Cast[]
  /** Total HP of the swarm (what one big monster used to have). */
  foeHp: number
  foes: SwarmFoe[]
  /** How many of the swarm went down. */
  kills: number
  /** True when the whole swarm went down (otherwise the rest flee). */
  killed: boolean
  /** Damage the hero took during this event. */
  hurt: number
  gold: number
  xp: number
  potion: boolean
  /** Equipment found in a chest. */
  item: Item | null
  /** Clock time the event started, in ms. */
  at: number
  /** Animation speed factor (lower = faster when events pile up). */
  speed: number
}

/**
 * What the duel shows right now, one move per state write: the dragon comes in,
 * the hero casts at it, the dragon breathes and the shield takes it, the final blow.
 */
export type DuelMove = 'intro' | 'hero' | 'dragon' | 'fall'

/**
 * The dragon of the answer. `cast` is the hero's last spell at it; `breaths`
 * counts its fire breaths, `breath` what the last one cost the hero (0 = blocked).
 */
export type Boss = { hp: number; max: number; cast: Cast; casts: number; at: number; move: DuelMove; breaths: number; breath: number }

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

/** The merchant's stall: a new one each prompt; `roll` counts paid refreshes, `sold` the offers bought. */
export type Shop = { prompt: number; roll: number; sold: number[] }

/** The playable character: the sorcerer, or Claude (the Claude Code mascot). */
export type Hero = 'sorcier' | 'claude'

/** The save: survives sessions through $.store. */
export type Progress = {
  level: number
  xp: number
  gold: number
  potions: number
  /** Every piece of equipment owned, worn or not. */
  bag: Item[]
  worn: Worn
  /** The next item uid. */
  uid: number
  prompts: number
  kills: number
  bosses: number
  /** Prompts since the last equipment drop at the end of a prompt (guarantees one every 3). */
  pity: number
  /** Spells the player put to rest in the grimoire (left out of the draw). */
  off: string[]
  shop: Shop
  /** The hero's HP when saved (-1 = full): they no longer refill by themselves between prompts. */
  hp: number
  /** The character played (old saves: the sorcerer). */
  hero: Hero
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
  /** Equipment found in chests during this prompt. */
  found: Item[]
  /** Gold from items sold because the bag was full. */
  sold: number
}

export type Loot = {
  prompt: number
  win: boolean
  gold: number
  xp: number
  potions: number
  /** Every piece of equipment found during the prompt (chests and the dragon). */
  items: Item[]
  /** Gold from items sold because the bag was full. */
  sold: number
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
  /** Bottom screen: the open tab, the item uid being inspected (0 = none), the last lines of the journal. */
  tab: Tab
  pick: number
  log: string[]
}

declare module 'claude-code' {
  interface PluginState {
    'vibe-sorcery': { quest: Shaped<Quest> }
  }
}
