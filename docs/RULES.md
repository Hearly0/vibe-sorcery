# Detailed rules

*[Version française](REGLES.md)*

The game's rules and numbers in detail, for the curious and for development. In the game, everything is also in the Encyclopedia tab. To discover the game, see the [README](../README.md).

## Encounters and fights

| Claude's action | On the map |
| --- | --- |
| a tool (Bash, Edit, search, web, connector, subagent…) | a swarm of monsters, by tool (see below) |
| a file or page read | a chest (gold, sometimes a potion, a piece of gear or a grimoire page) |
| a plan step (`update_plan`, `TodoWrite`) | a shrine that heals (+10% of max HP), sometimes a grimoire page |
| thinking | a thought crystal (+4% of max HP, a little XP) |
| the answer being written | the End-Turn Wyrm (the boss) |

Each prompt is a battle. Monsters come in swarms: several small monsters sharing the HP of a single one (5 bats of 5 HP rather than one of 25). The mage attacks with spells drawn at random, each with its own chance (a weighted draw). Some spells hit several monsters at once: Chain Blaze and Avalanche hit two, Frost Query and Firestorm three, Hard Reset and Forbidden Purge the whole swarm. Each swarm bites once as it arrives, then the survivors strike back after each spell.

## The tools' monsters

Each family of Claude's tools has its monster (since 1.7). For Bash, the command decides: a line such as `cd app && git status` is read command by command, leaving out quoted text and heredoc bodies. When a line mixes several, `rm` comes before tests, and tests before git.

| What Claude does | Monster | HP | Attack | Gold | Swarm |
| --- | --- | --- | --- | --- | --- |
| a terminal command (Bash), other than below; sending a subagent or a session | Slime | 18 | 4 | 2 | 2 to 4 |
| a `git` command | Branch Hydra | 42 | 7 | 5 | 1 to 2 |
| a test run (`npm test`, `pytest`, `vitest`, `jest`, `playwright test`, `go test`…) | Flaky Test (flying, flickers) | 16 | 3 | 1 | 3 to 5 |
| an `rm` (or `rm -rf`) | rm -rf Reaper (flying) | 46 | 8 | 6 | 1 |
| a search (Grep, Glob…) | Bat (flying) | 14 | 3 | 1 | 3 to 5 |
| a file edit (Edit, Write) | Bug | 26 | 5 | 3 | 2 to 3 |
| the web and the browser (Firecrawl's scrape included) | Ghost (flying) | 32 | 6 | 4 | 1 to 3 |
| a connector (the other MCP tools: Drive, Calendar, Gmail…) | Portal Imp | 24 | 5 | 3 | 2 to 3 |
| computer use (screenshots, clicks) | Puppet | 28 | 5 | 3 | 1 to 3 |
| a skill (Skill) | Mimic Grimoire | 30 | 6 | 4 | 1 to 2 |
| everything else | Golem | 46 | 8 | 6 | 1 to 2 |

The six new ones (from the hydra to the grimoire) come out in every biome: no biome takes their place. Their numbers stay in the range of the five original monsters; the Reaper, rare, sits at the top of it and comes alone. During a long tool, the swarm that comes back is the same monster (a long `npm test` brings back flaky tests).

## Starting over

- `/sorcery reset`: start over at level 1. The game asks to confirm (`/sorcery reset yes`) and keeps the old game aside.
- `/sorcery restore`: take back the game kept aside. The two games trade places, nothing is lost.

No command gives levels, gold or items: everything is earned by playing.

## Familiars

When Claude sends a subagent, or a session beside this one, a familiar joins the mage (since 1.7). It stays until that work is done, even if the prompt ends first. Three at most are drawn, the others are counted.

- **Its light**: one per fight, before the first spell, for 30% of the mage's power. It wounds and never finishes a monster. Each tool its subagent uses recharges it (3 held at most); a session's comes back every third step of the road.
- **On the road**: out of a fight, it picks up a coin every other tool, 5 at most.
- **Its return**: 2 gold, plus 1 for every two tools its subagent used (12 at most), plus the coins picked up. For a session, a minute counts as a tool. The mage's gold bonus applies, except to the coins picked up.
- **Work cut short or failed**: its light goes out, it brings nothing back.

## Biomes

The scenery follows what Claude does (since 1.6):

| What Claude does | Biome |
| --- | --- |
| it edits files (Edit, Write, MultiEdit, NotebookEdit, apply_patch…) | **Code Flux**: a black void, code going by, digits and braces flying up |
| it searches or reads the web (WebSearch, WebFetch, a browser, web search tools such as firecrawl) | **Jungle**: a night canopy, lianas, fireflies |
| it lays out a plan (plan mode, or a plan set with `update_plan` / `TodoWrite` with no step done yet) | **Castle**: towers, ramparts, torches and banners |
| the duel with the End-Turn Wyrm | the **Castle**, under the lair's red sky |
| everything else (Bash, reads, Grep, Glob…) | the default scenery: plains, forest, desert or tundra, turning every three prompts |

The scenery does not change at every small tool. From the default scenery, the first action of a themed biome takes the road there at once. A themed biome then holds at least 3 actions and 6 seconds; after that, an action of another themed biome takes the road there at once. Going back to the default scenery takes 3 ordinary actions in a row (or 30 seconds without an action of the biome's own): an "Edit, Bash, Edit" loop stays in the Code Flux. Moving a plan along, thinking and `wrap_up` do not count. Biomes crossfade into each other (1.2 s). The duel cuts straight to the castle, as the lair always did; if the dragon goes back (its text was not the answer), the road picks up in the biome it was in. At the campfire, the hero is back in the default scenery, without a fade.

In a themed biome, 2 swarms out of 3 are its own monsters; the third is the tool's usual monster. The swarm is rolled in the biome the hero is in before the switch: the first Edit still brings bugs, and the Code Flux's monsters come from the next swarm on. The smallest come out most often (50%, 33%, 17%).

| Biome | Monster | HP | Attack | Gold | Swarm |
| --- | --- | --- | --- | --- | --- |
| Code Flux | Glitch (flying) | 26 | 5 | 3 | 1 |
| Code Flux | Merge Conflict (two goblins) | 15 | 3 | 1 | 1 to 2 |
| Code Flux | Infinite Loop | 40 | 7 | 5 | 1 to 2 |
| Jungle | Pop-up (flying) | 14 | 3 | 1 | 3 to 5 |
| Jungle | 404 Vine | 22 | 4 | 2 | 2 to 4 |
| Jungle | Web Crawler | 32 | 6 | 4 | 1 to 3 |
| Castle | Gargoyle | 30 | 6 | 4 | 1 to 3 |
| Castle | Deprecated Knight | 46 | 8 | 6 | 1 to 2 |

Their numbers stay in the range of the five usual monsters (from the bat to the golem) and grow the same way with the level and the difficulty. They have their icon in the journal and their entry in the Encyclopedia (Monsters page).

With the scene hidden (Settings), the biome still changes: the monsters depend on it, and the Fight tab says where the hero walks.

## Heroes and items

To change hero, open the **Settings** tab of the pane and pick a skin; the worn gear follows. The choice is kept in the save.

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

As on a two-screen console, the game is on top and the info below, with up to eight clickable tabs (above them, the HP and XP bars, each in a frame of its colour).

A new game starts with three tabs: Fight, Grimoire and Settings. The others open when they are of use, with an announcement, and stay open: Loot at the end of the first prompt, Inventory with the first piece found (or if automatic potions are off), Shop from 20 gold, Encyclopedia at level 2, Book of requests at level 3. At level 3, everything is open.


- **Fight**: what is happening, the icon and code line of the spell cast, and the log of the last fights.
- **Loot**: at the end of each prompt, the gold, XP, potions and gear won, with the prompt's difficulty formula.
- **Inventory**: the four worn slots (head, jewel, body, weapon), the bonuses from gear and sets just below, then all the gear as a list (worn pieces are marked "worn"). "View" opens a piece's card right below it, to equip, remove, sell or forge it. You can also drink a potion there.
- **Grimoire**: the known spells, each with its icon, its name, its school, its chance to be drawn and its damage (from the weakest to the strongest hit); then the spells to learn, with the level that brings them and the pages already found, and how many grimoire pages were found. The code line is in the Encyclopedia. Every known spell is in the draw.
- **Shop**: spend the gold you won (see below).
- **Encyclopedia**: every detail, page by page: spells (name, school and language, code line, power, how many monsters they hit, how to learn them), items, rarities and sets, monsters and what brings them, the HP and potion rules, and the level upgrades.
- **Book of requests**: the game's counters. Each of Claude's actions (a tool it uses) brings something onto the map, so swarms fought + chests + shrines = Claude's actions. The book also counts monsters defeated, prompts, dragons defeated or fled, thought crystals, potions drunk, gold earned and spent, KOs, and pieces found, sold and forged. These counters start with version 2 (an older game keeps its prompts, monsters and dragons).
- **Settings**: pause the adventure (your messages to Claude then start no fight and change nothing in the game; the hero waits by the campfire), automatic potions (off, the hero keeps his potions below 30% and is knocked out at 0 HP), hide the scene (only the screen below stays), open the pane at startup or not (`/sorcery` always opens it; the game goes on with the pane closed) and the game's language (Automatic, Français, English). All are kept for every session.

The bottom screen's icons come from Kenney's [1-Bit Pack](https://kenney.nl/assets/1-bit-pack) ([kenney.nl](https://www.kenney.nl)), under the [CC0](https://creativecommons.org/publicdomain/zero/1.0/) license (public domain): thanks to him. Some are recoloured to fit the game and outlined in a dark edge.

## Gear and spells

The mage has four slots: weapon, head, body and jewel. Chests and the dragon give gear, kept in a 20-slot bag. A piece found is worn at once if its slot is empty; otherwise it waits in the bag, and the inventory lets you equip it in place of the old one or sell it.

Each piece has a rarity that multiplies its bonus. The chance says how often a piece comes out in that rarity in a chest (the dragon does a bit better, and the merchant's stall never has a legendary); luck from head pieces makes the rarities above Common more frequent:

| Rarity | Chance | Bonus | Sell price |
| --- | --- | --- | --- |
| Common | 65% | ×1 | 5 gold |
| Rare | 26% | ×1.4 | 15 gold |
| Epic | 8% | ×1.9 | 40 gold |
| Legendary | 1% | ×2.6 | 100 gold |

The bonus depends on the slot: the weapon gives damage (+25% as a common), the head luck for gold and loot (+10%), the body max HP (+30), the jewel XP (+10%). Since version 1.5, gear no longer gives spells: only these stats and the set bonuses.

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

The mage's outfit changes on screen with what they wear. Progress (level, HP, gold, potions, bag, worn gear, grimoire pages, Book of requests counters) is saved from one session to the next; a version 1 save carries over as is, its pieces becoming rare.

## Spells

Each school of magic casts in a real programming language: fire in Bash, ice in SQL, lightning in Python, time in Git. The forbidden spell is a shell command no developer runs lightly.

| Spell | School | Code | Power | Weight | Hits | Learned |
| --- | --- | --- | --- | --- | --- | --- |
| Fire Signal | Fire · Bash | `kill -9 $(pgrep slime)` | ×1 | 50 | 1 | level 1 |
| Stop Bolt | Lightning · Python | `raise StopIteration` | ×0.8 | 30 | 1 | level 1 |
| Chain Blaze | Fire · Bash | `pgrep mob \| head -2 \| xargs kill -9` | ×1.5 | 28 | 2 | level 2, or 1 page |
| Thunderclap | Lightning · Python | `del mobs[0]` | ×1.9 | 24 | 1 | level 4, or 2 pages |
| Frost Query | Ice · SQL | `UPDATE mobs SET speed = 0;` | ×2.2 | 20 | 3 | level 6, or 2 pages |
| Avalanche | Ice · SQL | `DELETE FROM mobs LIMIT 2;` | ×2.7 | 15 | 2 | level 8, or 3 pages |
| Firestorm | Fire or Ice · Bash or SQL | `killall -9 slime bat bug` | ×3.2 | 11 | 3 | level 11, or 3 pages |
| Hard Reset | Time · Git | `git reset --hard HEAD~1` | ×3.8 | 8 | the whole swarm | level 14, or 4 pages |
| Forbidden Purge | Forbidden · shell | `rm -rf ./horde/*` | ×5 | 5 | the whole swarm | 5 pages only |

- **The draw**: each strike draws a known spell at random, by its weight. The more powerful a spell, the rarer it is. A single-target spell passes its overflow damage to the next monster.
- **Levels**: a spell is learned as soon as the mage reaches its level. The mage knows 2 spells at level 1, 6 at level 8 and 8 at level 14.
- **Grimoire pages**: one chest in twenty (5%) holds a page, and one shrine in twenty-five (4%) too. A spell's pages only turn up from 3 levels before its own: they put the mage a little ahead, never the whole grimoire at once. Those of Forbidden Purge, which can only be learned that way, turn up from level 18. Once all of its pages are found, the spell is learned. Pages already found are kept. The log notes each page ("grimoire page: Avalanche 2/3").
- **Firestorm** follows the sky: it stays **Firestorm** (fire, Bash) under the sun and becomes **Moonfall** (ice, SQL: `DROP TABLE mobs;`) under the moon, one chance in two where neither shows (the Code Flux, the wyrm's lair). Same damage, same odds.
- **Hard Reset** (Git): undoes the monsters' last attack, as if it never happened. Cast first, it undoes the bite of their arrival. Against the dragon, it heals the HP of its last breath.
- **Forbidden Purge**: hits the whole swarm, but costs the mage 4% of their max HP each time (against the dragon too).
- **Damage**: (8 + 2 × level) × (1 + damage bonus) × the spell's power, then ±15% at random. Damage bonuses come from the weapon, the Arcana set and the Power upgrade. The grimoire shows each spell's weakest and strongest possible hit. At level 1 with no weapon, Fire Signal deals 9 to 11 damage.
- **Older games**: a save from before version 1.5 keeps the spells its pieces gave (every piece in the bag, worn or not): it gets all of their pages. Its level does not change.

## Shop and forge

Gold won during a prompt reaches the purse at the end of the prompt, and is spent in the Shop tab:

- **The merchant's stall**: three pieces of gear for sale, a new stall each prompt. A piece costs four times its sell price (20 gold as a common, 60 as rare, 160 as epic). He never sells a legendary piece: those come from chests and the dragon. The shop shows each rarity's chance (66% Common, 26% Rare, 8.1% Epic) and each stall piece's.
- **New stall** (15 gold): replaces the three pieces without waiting for the next prompt.
- **Mystery chest** (50 gold): a random piece. Luck from head pieces improves its rarities, and the shop shows the odds you get.
- **Potion** (25 gold).
- **The forge**, in the inventory: pick a piece and raise it from +1 to +5. Each level adds a little: +1.5% damage for a weapon, +0.7% luck for a head piece, +2 max HP for a body piece, +0.7% XP for a jewel. The rarity never changes, and a +5 piece stays below the same piece one rarity higher: for more, find or buy a better rarity (a legendary can only be found). Price of the five levels: 10/20/30/40/50 gold as a common, 30/60/90/120/150 as rare, 80/160/240/320/400 as epic, 200/400/600/800/1000 as legendary.

## The town

When Claude waits for your answer, the hero stops in town: the adventure holds still (no more monsters, the duel with the wyrm waits), and the scene shows a street at night with its houses, its lanterns, the merchant's stall and the inn. As soon as you answer, he takes the road again where he left it.

- **What sends him to town**: a question from Claude (the AskUserQuestion tool, or a plan to approve with ExitPlanMode) and a permission request (a tool's permission dialog). He leaves when the question is answered, when the allowed tool starts, or when Claude moves on (a new step, another tool, the end of the prompt). A question or a permission that does not go through these signals (say, a plain question written in the final answer) does not send him to town: Claude is done, the hero goes to the campfire.
- **The inn** (Fight tab, in town only): a night brings HP back to full. The price follows the HP missing: 40 gold from 0 HP, 5 gold at least.
- **The free rest**: in town, the hero gets back 5% of his max HP every 15 seconds, up to 50% more per stay.
- **The merchant and the armory**: during a prompt, on the road, there is no buying, selling, forging or change of gear (the Shop tab and the inventory say why). They open in town and between prompts (by the campfire). Drinking a potion works anywhere.
- **The pause in Settings comes first**: with the adventure paused, the hero stays by the campfire even when Claude asks a question, and the shop stays open.

The town never touches the save: it lasts as long as the wait, and an old game loads as before.

## Difficulty

    Difficulty = 1 + 1 × week + 0.8 × context + 0.5 × input − 0.1 if the context is light

- week: share of the weekly usage limit already used (0 to 1)
- context: how full the context window is (0 to 1)
- input: tokens sent with each request, over 200,000 (0 to 1)
- light context: less than 25% of the window used

The result stays between ×0.8 and ×3. It is measured at the start of each prompt. Next to the difficulty, the pane shows the conversation's input tokens (for example "45k input tokens"): that is the number the player controls most. A fresh session runs around ×1; a week half used with a full context gets close to ×2.

- **Harder**: monsters' HP are multiplied by the difficulty, and their attack by difficulty^0.35 (since 1.7; ^0.7 before). At ×2, a swarm lasts longer and hits harder: it costs about twice as much HP as at ×1. The dragon has 120 HP × difficulty, and its first three breaths each take 5% of max HP × difficulty.
- **More rewarding**: the gold and XP of each encounter and of the dragon are multiplied by difficulty^1.2 (×2 pays ×2.3). Above ×1, the loot is also rarer (+50% luck per point).
- **Damage to the wyrm makes the loot**: each spell of the duel adds to a damage counter, final blow included. Gold, XP and the piece's rarity follow that number. A usual duel (ten plain spells of this level, no bonus) gives 15 gold, 25 XP and +50% luck for the piece, before the difficulty and bonuses. Twice the damage gives twice as much, up to 5 times for gold and XP and +200% for luck. So a higher level needs more damage for the same loot. The wyrm's bar holds until the answer ends, but the counter counts everything.
- **The damage record**: the best total of a duel won is kept in the save and shown in the Book of requests. A retreat does not count.

Monsters grow with the mage's level faster than the level alone makes the mage strong: +40% HP and +45% attack per level. Without gear, the mage has 60 HP, plus 14 per level. A swarm takes 2 to 4 spells. To move on without a KO, you need better pieces (forge, shop, the dragon's loot), more powerful spells (levels and grimoire pages) and good upgrades.

## Fight rhythm and Claude's effort

**Swarms come back while a tool lasts.** As long as Claude stays in the same state (a long Bash command, a subagent at work…), a new swarm of the same tool comes every 4 seconds. At most 5 swarms per state, the first one included: after the 5th, the mage walks on until Claude's next action. Each swarm that comes back pays less gold and XP:

| Swarm | 1 (the tool's own) | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- |
| Gold and XP | 100% | 50% | 35% | 20% | 10% |

So a 2-minute command pays at most 2.15 swarms, not 30. A swarm that pays less bites less, by the same share: the five swarms of a long command wound together like 2.15 swarms. They do not count as Claude's actions in the Book of requests (the log marks them "wave 2/5"…). Nothing comes back for a read (chest), a plan step (shrine), a question to the person (`AskUserQuestion`, a plan to approve), during the duel with the wyrm, or while the adventure is paused (even when paused in the middle of a command). Hiding the scene changes nothing: the swarms fight and count, only the drawing is hidden.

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
