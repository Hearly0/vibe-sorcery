# Detailed rules

*[Version française](REGLES.md)*

The game's rules and numbers in detail, for the curious and for development. In the game, everything is also in the Encyclopedia tab. To discover the game, see the [README](../README.md).

## Encounters and fights

| Claude's action | On the map |
| --- | --- |
| a tool (Bash, Edit, search, web…) | a swarm of monsters (slimes, bugs, bats, ghosts, golems) |
| a file or page read | a chest (gold, sometimes a potion or a piece of gear) |
| a plan step (`update_plan`, `TodoWrite`) | a shrine that heals (+10% of max HP) |
| thinking | a thought crystal (+4% of max HP, a little XP) |
| the answer being written | the End-Turn Wyrm (the boss) |

Each prompt is a battle. Monsters come in swarms: several small monsters sharing the HP of a single one (5 bats of 5 HP rather than one of 25). The mage attacks with spells drawn at random, each with its own chance (a weighted draw). Some spells hit several monsters at once: Burning Loop burns two, Frozen List and Async Rain three, Fatal Match and Ouroboros the whole swarm. Each swarm bites once as it arrives, then the survivors strike back after each spell.

## Heroes and items

To change hero, click **Skin** next to the level in the pane, then pick a skin; the worn gear follows. The choice is kept in the save.

Each item has its own little drawing (hat, crown, hood, staff, wand, scepter, cape, amulet, orb, grimoire…), hung in the right place on the hero: the head, the hand, the back or the neck. The same drawing works on both heroes. Body pieces dress the hero in their colour: the sorcerer's robe, Claude's tunic.

## HP and potions

HP no longer come back by themselves between prompts, even from one session to the next. The mage recovers:

- 20% of max HP by resting at the start of each prompt: once the loot is read, the hero sits by a campfire until the next message, and the fire's frame says how many HP the rest will give back;
- 10% of max HP at each shrine and 4% at each thought crystal;
- 50% of max HP with a potion. The mage drinks one alone when falling below 30% (unless automatic potions are off in Settings), and the inventory lets you drink one whenever you want.

These rules are also in the Encyclopedia tab, on the HP and potions page.

If HP drop to zero, it's a KO: the mage gets back up with 40% HP, but the prompt brings 60% less gold and 50% less XP, and the dragon drops no gear. Chests sometimes give a potion, and the shop sells them. With the starting gear, even a light session wears the mage down: you need potions, then better pieces.

## Levels and upgrades

At each level gained, a frame appears above the tabs: **choose 1 upgrade out of 3**, drawn at random. They stack up to their maximum and stay forever.

| Upgrade | Effect per pick | Max |
| --- | --- | --- |
| Power | +10% damage | 5 |
| Vitality | +15 max HP | 5 |
| Luck | +10% luck (better rarities) | 5 |
| Greed | +15% gold | 5 |
| Knowledge | +15% XP | 5 |
| Stoneking | −8% damage taken (60% at most, gear included) | 4 |
| Deep Sleep | +10% HP from the rest at each prompt | 3 |
| Reach | +1 target for every spell | 1 |
| Alchemy | +15% healing per potion | 3 |

Each level needs a bit more XP than the one before: 100 to reach level 2, about 800 at level 5, 2,000 at level 10.

If several levels come at once, the picks stack up. A game started before upgrades existed gets one pick per level already gained. The details are in the Encyclopedia, on the Levels page.

## The bottom screen

As on a two-screen console, the game is on top and the info below, with eight clickable tabs (above them, the HP and XP bars, each in a frame of its colour):

- **Fight**: what is happening, the icon and code line of the spell cast, and the log of the last fights.
- **Loot**: at the end of each prompt, the gold, XP, potions and gear won, with the prompt's difficulty formula.
- **Inventory**: the four worn slots (head, jewel, body, weapon), the bonuses from gear and sets just below, then all the gear as a list (worn pieces are marked "worn"). "View" opens a piece's card right below it, to equip, remove, sell or forge it. You can also drink a potion there.
- **Grimoire**: the unlocked spells, each with its icon, its name and its chance to be drawn (the code line is in the Encyclopedia). Every unlocked spell is in the draw: to change spells, you change gear.
- **Shop**: spend the gold you won (see below).
- **Encyclopedia**: every detail, page by page: spells (name, power, how many monsters they hit, the piece that gives them), items, rarities and sets, monsters and what brings them, the HP and potion rules, and the level upgrades.
- **Book of requests**: the game's counters. Each of Claude's actions (a tool it uses) brings something onto the map, so swarms fought + chests + shrines = Claude's actions. The book also counts monsters defeated, prompts, dragons defeated or fled, thought crystals, potions drunk, gold earned and spent, KOs, and pieces found, sold and forged. These counters start with version 2 (an older game keeps its prompts, monsters and dragons).
- **Settings**: pause the adventure (your messages to Claude then start no fight and change nothing in the game; the hero waits by the campfire) automatic potions (off, the hero keeps his potions below 30% and is knocked out at 0 HP), hide the scene (only the screen below stays), open the pane at startup or not (`/sorcery` always opens it; the game goes on with the pane closed) and the game's language (Automatic, Français, English). All are kept for every session.

The bottom screen's icons come from Kenney's [1-Bit Pack](https://kenney.nl/assets/1-bit-pack) ([kenney.nl](https://www.kenney.nl)), under the [CC0](https://creativecommons.org/publicdomain/zero/1.0/) license (public domain): thanks to him. Some are recoloured to fit the game and outlined in a dark edge. On mobile, long lists leave the small icons out.

## Gear and spells

The mage has four slots: weapon, head, body and jewel. Chests and the dragon give gear, kept in a 20-slot bag. A piece found is worn at once if its slot is empty; otherwise it waits in the bag, and the inventory lets you equip it in place of the old one or sell it.

Each piece has a rarity that multiplies its bonus. The chance says how often a piece comes out in that rarity, for chests and the shop (the dragon does a bit better); luck from head pieces makes the rarities above Common more frequent:

| Rarity | Chance | Bonus | Sell price |
| --- | --- | --- | --- |
| Common | 65% | ×1 | 5 gold |
| Rare | 26% | ×1.4 | 15 gold |
| Epic | 8% | ×1.9 | 40 gold |
| Legendary | 1% | ×2.6 | 100 gold |

The bonus depends on the slot: the weapon gives damage (+25% as a common), the head luck for gold and loot (+10%), the body max HP (+30), the jewel XP (+10%). Each worn piece also brings a spell:

| Set | Weapon | Head | Body | Jewel |
| --- | --- | --- | --- | --- |
| Compiler | Runic Staff | Watcher's Hood | Warden's Cloak | Typed Grimoire |
| Arcana | Nameless Wand | Starry Hat | Curried Robe | Eternal Orb |
| Async | Async Scepter | Crown of Judgement | Windwalker Coat | Oath Amulet |

| Set | 2 pieces | 4 pieces |
| --- | --- | --- |
| Compiler | +20 max HP | monsters hit 30% softer |
| Arcana | +15% damage | rare spells come out twice as often |
| Async | +25% gold | each spell hits one more monster |

| Spell | Code | Comes from |
| --- | --- | --- |
| Spark, Echo Shot | `hp -= 1`, `print("pew")` | (starting) |
| Burning Loop | `for m in mobs: m.hp -= 3` | Staff, Coat |
| Conditional Bolt | `if foe.hp > 0: foe.hp = 0` | Hood, Hat |
| Frozen List | `[m.freeze() for m in mobs if m.hot]` | Cape, Robe |
| Unity Beam | `reduce(lambda a, b: a \| b, runes)` | Grimoire, Wand |
| Async Rain | `await gather(*map(meteor, mobs))` | Scepter, Amulet |
| Fatal Match | `match foe: case Bug(hp=h) if h > 0: smite(h)` | Crown |
| Ouroboros | `Y(λf.λn. n<2 ? n : f(n-1)+f(n-2))` | Orb |

The more powerful a spell, the rarer it is. The mage's outfit changes on screen with what they wear. Progress (level, HP, gold, potions, bag, worn gear, Book of requests counters) is saved from one session to the next; a version 1 save carries over as is, its pieces becoming rare.

## Shop and forge

Gold won during a prompt reaches the purse at the end of the prompt, and is spent in the Shop tab:

- **The merchant's stall**: three pieces of gear for sale, a new stall each prompt. A piece costs four times its sell price (20 gold as a common, 60 as rare, 160 as epic, 400 as legendary). The shop shows each rarity's chance (65% Common, 26% Rare, 8% Epic, 1% Legendary) and each stall piece's.
- **New stall** (15 gold): replaces the three pieces without waiting for the next prompt.
- **Mystery chest** (50 gold): a random piece. Luck from head pieces improves its rarities, and the shop shows the odds you get.
- **Potion** (25 gold).
- **The forge**, in the inventory: pick a piece and raise it one rarity, which raises its bonus (45 gold to rare, 120 to epic, 300 to legendary).

## Difficulty

    Difficulty = 1 + 1 × week + 0.8 × context + 0.5 × input − 0.1 if the context is light

- week: share of the weekly usage limit already used (0 to 1)
- context: how full the context window is (0 to 1)
- input: tokens sent with each request, over 200,000 (0 to 1)
- light context: less than 25% of the window used

The result stays between ×0.8 and ×3. It is measured at the start of each prompt. Next to the difficulty, the pane shows the conversation's input tokens (for example "45k input tokens"): that is the number the player controls most. A fresh session runs around ×1; a week half used with a full context gets close to ×2.

- **Harder**: monsters' HP are multiplied by the difficulty, and their attack by difficulty^0.7. At ×2, a swarm lasts longer and hits harder: it costs about three times as much HP as at ×1. The dragon has 120 HP × difficulty, and its first three breaths each take 5% of max HP × difficulty.
- **More rewarding**: the gold and XP of each encounter and of the dragon are multiplied by difficulty^1.5 (×2 pays ×2.8). Above ×1, the loot is also rarer (+50% luck per point).

Monsters grow with the mage's level faster than the level alone makes the mage strong: +40% HP and +55% attack per level. A swarm takes 2 to 4 spells. To move on without a KO, you need better pieces (forge, shop, the dragon's loot), their more powerful spells and good upgrades. With the starting gear, a ×1.5 difficulty leads to a KO almost every prompt.

## Fight rhythm and Claude's effort

**Swarms come back while a tool lasts.** As long as Claude stays in the same state (a long Bash command, a subagent at work…), a new swarm of the same tool comes every 4 seconds. At most 5 swarms per state, the first one included: after the 5th, the mage walks on until Claude's next action. Each swarm that comes back pays less gold and XP:

| Swarm | 1 (the tool's own) | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- |
| Gold and XP | 100% | 50% | 35% | 20% | 10% |

So a 2-minute command pays at most 2.15 swarms, not 30. Swarms that come back bite as hard as the first: staying long in one place wears the HP down. They do not count as Claude's actions in the Book of requests (the log marks them "wave 2/5"…). Nothing comes back for a read (chest), a plan step (shrine), a question to the person (`AskUserQuestion`, a plan to approve), during the duel with the wyrm, or while the adventure is paused (even when paused in the middle of a command). Hiding the scene changes nothing: the swarms fight and count, only the drawing is hidden.

**Claude's effort weighs on the difficulty.** The game reads the effort of each of Claude's steps and shows it small next to the difficulty ("high effort"). It always counts from the difficulty measured at the start of the prompt, never on top of the last one:

| Effort | Difficulty | Rewards |
| --- | --- | --- |
| `low` | −10% | gold and XP follow the difficulty: about −15% |
| `medium` | unchanged | −5% gold |
| `high` | unchanged | unchanged |
| `xhigh` (very high) | +10% | about +15% gold and XP, rarer loot above ×1 |
| `max` | +20% | about +31% gold and XP, rarer loot above ×1 |

Effort weighs on swarms, chests, the wyrm and the victory bonus, like the rest of the difficulty. It is not bounded again: max effort at the cap can go past ×3. With no effort given (a model without effort), the difficulty stays as measured and nothing is shown.

## Language

The game plays in English, and in French when the computer is set to French: it reads `LC_ALL`, `LC_MESSAGES` and `LANG`, then, when they are empty, macOS's `defaults read -g AppleLanguages`. The Settings tab chooses it (Automatic, Français, English) and keeps the choice for every session; `/sorcery en`, `/sorcery fr` and `/sorcery auto` do the same. Saves hold ids only, never text, so the language changes nothing in them.
