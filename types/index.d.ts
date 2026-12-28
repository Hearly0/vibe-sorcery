// What the scene is showing right now.
export type Phase = 'walk' | 'event' | 'boss' | 'loot' | 'camp'
/** The tab shown on the bottom screen. */
export type Tab = 'combat' | 'butin' | 'inventaire' | 'grimoire' | 'boutique' | 'encyclopedie' | 'livre' | 'reglages'
/** The page open in the encyclopedia. */
export type Page = 'sorts' | 'objets' | 'raretes' | 'monstres' | 'pv' | 'niveaux'
export type EventKind = 'foe' | 'chest' | 'shrine' | 'thought'
export type Foe = 'slime' | 'bat' | 'bug' | 'ghost' | 'golem' | BiomeFoe | ToolFoe
/** The monsters of the three themed biomes (see hooks/biomes.ts). */
export type BiomeFoe = 'glitch' | 'conflict' | 'infloop' | 'popup' | 'vine' | 'crawler' | 'gargoyle' | 'knight'
/** The monsters of Claude's other tools (see hooks/tool-foes.ts): connectors, computer use, skills, and git, tests and rm in Bash. */
export type ToolFoe = 'imp' | 'puppet' | 'mimic' | 'hydra' | 'flaky' | 'reaper'
/** Where the road runs: the default scenery, or a biome that follows what Claude does. */
export type BiomeId = 'default' | 'code' | 'jungle' | 'castle'
/**
 * The biome the road is in: `from` the one it left at clock time `at` (for the crossfade),
 * `n` the votes since, `quiet` the votes in a row for another biome, `lastAt` the last vote of its own.
 */
export type BiomeTrack = { id: BiomeId; from: BiomeId; at: number; n: number; quiet: number; lastAt: number }
export type Fx = 'orb' | 'fire' | 'bolt' | 'ice' | 'beam' | 'meteor' | 'void'

/** Where a piece of equipment is worn. */
export type Slot = 'arme' | 'tete' | 'corps' | 'bijou'
export type Rarity = 'commun' | 'rare' | 'epique' | 'legendaire'
/** One piece of equipment found on the road: `base` names its kind (see BASES in game.ts), `plus` its forge level (none: never forged). */
export type Item = { uid: number; base: string; rarity: Rarity; plus?: number }
/** The uid worn in each slot, 0 when empty. */
export type Worn = { arme: number; tete: number; corps: number; bijou: number }

/**
 * One spell cast: which spell, its chance in the weighted draw, the damage done.
 * In a swarm fight, `targets` are the monsters it hit, `hits` the damage each took,
 * and `hurt` what the survivors struck back with (below 0 when a Git spell undid more than that).
 */
/** The two faces of the spell that takes its shape from the sky: the sun is fire, the moon is ice. */
export type SkyForm = 'sun' | 'moon'
export type Cast = { spell: string; form?: SkyForm; chance: number; damage: number; targets?: number[]; hits?: number[]; hurt?: number }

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
  /** The lights the familiars threw before the first spell (1.7): whose, at which monster, for how much. */
  helps?: { mate: string; target: number; damage: number }[]
  /** Damage the hero took during this event. */
  hurt: number
  gold: number
  xp: number
  potion: boolean
  /** Equipment found in a chest. */
  item: Item | null
  /** A grimoire page found in a chest: the spell it belongs to, and that spell's pages with it. */
  page?: { spell: string; n: number }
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
/** `dealt`: the full damage of every spell cast at it, before its resistance (absent on a duel begun in an older version). */
export type Boss = { hp: number; max: number; cast: Cast; casts: number; at: number; move: DuelMove; breaths: number; breath: number; dealt?: number }

/** How hard the current prompt is, and why. */
export type Difficulty = {
  mult: number
  week: number
  context: number
  input: number
  light: boolean
  /** What weighs most, as a code worded when drawn (diffMain): "context:62", "week:40", "light", "none"… */
  main: string
  /** The input tokens of the conversation, when measured (shown next to the difficulty). */
  tokens?: number
  /** Claude's effort on the last step (1.6), already counted in `mult` (rhythm.ts); absent when not given. */
  effort?: Effort
  /** The measured difficulty before the effort: `mult` is always rebuilt from it. */
  base?: number
}

/** How hard Claude thinks on a step, as the engine gives it (turn.step's `effort`). */
export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max'

/** The merchant's stall: a new one each prompt; `roll` counts paid refreshes, `sold` the offers bought. */
export type Shop = { prompt: number; roll: number; sold: number[] }

/** The playable character: the sorcerer, or Claude (the Claude Code mascot). */
export type Hero = 'sorcier' | 'claude'
/**
 * The counters of the "Livre des requêtes", added in V2 (older saves start them at 0).
 * They are rolled up at the end of each prompt from the Run, except the shop ones,
 * counted when the button is pressed. Potions drunk are derived: potBase + potFound + potBought − potions held.
 */
export type Counters = {
  /** The prompt number when counting started (0 for a new save). */
  since: number
  /** Claude's tool calls: each one is a swarm, a chest or a shrine on the map. */
  actions: number
  swarms: number
  chests: number
  shrines: number
  thoughts: number
  /** Gold won in fights and dragons (after a KO's penalty). */
  gold: number
  /** Gold spent at the shop and the forge. */
  spent: number
  ko: number
  /** Prompts cut short: the dragon got away. */
  retreats: number
  /** Pieces of equipment found (chests and dragons) or bought. */
  items: number
  /** Pieces sold, by hand or because the bag was full. */
  sold: number
  forged: number
  /** Potions held when counting started, found, and bought. */
  potBase: number
  potFound: number
  potBought: number
}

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
  shop: Shop
  /** The hero's HP when saved (-1 = full): they no longer refill by themselves between prompts. */
  hp: number
  /** The character played (old saves: the sorcerer). */
  hero: Hero
  /** The counters of the stats book. */
  count: Counters
  /** Level-up upgrades taken: perk id → stacks. */
  perks: Record<string, number>
  /** Level-up choices still waiting (one per level gained). */
  pending: number
  /** Grimoire pages found in chests, one entry per page: the id of its spell (1.5; older saves: read as []). */
  pages?: string[]
  /** The damage record: the most dealt to the wyrm in one duel won (1.7; older saves: none yet). */
  best?: number
  /** When this game was started over or taken back (restart.ts): two saves of different eras are never compared. */
  era?: number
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
  /** Grimoire pages found during this prompt, in chests and at shrines (1.7). */
  pages?: PageFound[]
}

/** A grimoire page found: its spell, and how many of that spell's pages the hero then has. */
export type PageFound = { spell: string; n: number }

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
  /** The duel won: all the damage dealt to the wyrm, and the gold and XP it paid (before a knock-out's cut), and the record it had to beat (0: none yet). Absent without one. */
  /** The grimoire pages found during the prompt, in chests and at shrines (1.7; absent: none). */
  pages?: PageFound[]
  wyrm?: { dealt: number; gold: number; xp: number; before: number }
  /** Clock time the loot screen opened. */
  at: number
}

/** A familiar: the spirit of a subagent, or of a session started beside this one (hooks/companion.ts). */
export type Mate = {
  id: string
  from: 'agent' | 'session'
  /** Its place beside the hero; past the ones drawn, it is only counted. */
  slot: number
  /** Clock time it came. */
  at: number
  /** The tools its subagent used. */
  acts: number
  /** The lights it can still throw. */
  light: number
  /** The coins it picked up, and when it took the last one. */
  coins: number
  pickAt?: number
  /** Its work ended: when, how, and what it brought back. */
  left?: { at: number; ok: boolean; gold: number }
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
  /** Each line `icon<TAB>text`: the icon an id the bottom screen draws (see splitLog). */
  log: string[]
  /** The page open in the encyclopedia. */
  page: Page
  /** The tabs just opened, until the player looks at them (hooks/tabs.ts). */
  fresh?: readonly Tab[]
  /** The biome the road is in (absent in a state from before 1.6: the default scenery). */
  biome?: BiomeTrack
  /** The familiars with the hero, one per subagent or session at work (1.7; absent: none). */
  mates?: readonly Mate[]
}

/** The town (1.6): why the hero waits there while Claude waits for the player. */
/**
 * What sent the hero to town, one per signal the engine gives (each leaves on its own):
 * `ask` a question tool underway, `permission` a permission dialog. `wait` is kept ready
 * for the engine's `session.state` (the session waiting on the person): the Claude Code
 * the tests run on (2.1.327) does not know that event yet, so nothing sends it today.
 */
export type TownWhy = 'ask' | 'permission' | 'wait'

/** What Claude waits for, as the scene and the panel tell it. */
export type TownKind = 'question' | 'permission'

export type Town = {
  /** A prompt is underway and the hero is out on the road (false between prompts, while paused, in the terminal). */
  road: boolean
  /** The signals keeping the hero in town; empty: he is not in town. */
  why: TownWhy[]
  /** What Claude waits for (the last signal wins). */
  kind: TownKind
  /** Clock time the hero came into town (0 when he is not there). */
  since: number
  /** HP the free rest has given during this stay. */
  rested: number
}

/** The language the game is drawn in, and where it came from (/sorcery en|fr sets `command`). */
export type LangState = { lang: 'en' | 'fr'; from: 'env' | 'macos' | 'default' | 'command' | 'settings' }
/** The player's settings, kept in the store for every session. */
export type Settings = { scene: boolean; autoPotion: boolean; autoOpen: boolean }

declare module 'claude-code' {
  interface PluginState {
    'vibe-sorcery': { quest: Shaped<Quest>; lang: LangState; pause: boolean; settings: Settings; town: Town }
  }
}
