# Vibe Sorcery

*[Version française](README.fr.md)*

The magic of vibe coding, as a game. Vibe Sorcery is a small pixel-art RPG that lives in a pane next to Claude Code. While Claude works, your hero walks down the road: each of Claude's actions brings up monsters or chests, and each answer ends in a duel with the End-Turn Wyrm.

> **No game in the terminal.** Vibe Sorcery plays on a computer: in the Claude desktop app and in VS Code. In the terminal, the pane does not open and your prompts leave your game untouched. On a phone, the game is not shown.

<p align="center">
  <img src="docs/sort-en.svg" alt="The mage shouts Moonfall: the moon comes over his head, then crashes on the slimes" width="49%">
  <img src="docs/combat-en.svg" alt="In the Code Flux, the Glitch opens the sky and looks at the mage" width="49%">
</p>
<p align="center">
  <img src="docs/dragon-en.svg" alt="The duel with the End-Turn Wyrm at the castle" width="49%">
  <img src="docs/marche-en.svg" alt="The mage walks through the jungle with two familiars while Claude searches the web" width="49%">
</p>
<p align="center">
  <img src="docs/butin-en.svg" alt="The final blow and the victory screen at the end of a prompt" width="49%">
  <img src="docs/ville-en.svg" alt="Claude asks you something: the mage waits in town" width="49%">
</p>

## Install

In a terminal, at the Claude Code prompt:

```
/plugin install vibe-sorcery --marketplace Hearly0/vibe-sorcery
```

Answer `y` to add the source, then press Enter to pick the scope.

From a shell:

```bash
claude plugin install vibe-sorcery --marketplace Hearly0/vibe-sorcery
```

In the desktop app, where `/plugin` isn't available: click **+** next to the input box, then **Plugins**, **Add marketplace** with `Hearly0/vibe-sorcery`, then **Add plugin**.

The pane opens by itself at the start of each session. The `/sorcery` command opens it again and shows your progress.

## Language

The game plays in English, and in French when your computer is set to French. It reads the system locale (`LC_ALL`, `LC_MESSAGES`, `LANG`); when those are empty, as they often are in the desktop app, it asks macOS for its language with `defaults read -g AppleLanguages`. That command only reads your language setting.

To choose it yourself, open the **Settings** tab of the pane: Automatic (your computer's), Français or English. The choice is kept for every session. `/sorcery en`, `/sorcery fr` and `/sorcery auto` do the same from the prompt.

## How it works

| When Claude… | In the game |
| --- | --- |
| uses a tool | a swarm of monsters, one kind for each family of tools (19 in all) |
| reads a file or a page | a chest |
| moves on in its plan | a shrine that heals |
| thinks | a thought crystal |
| sends a subagent | a familiar that fights beside the hero |
| writes its answer | the End-Turn Wyrm, the prompt's boss |

Your hero fights on their own, with spells written as lines of code. You choose their gear, their upgrades and what to buy.

## Two heroes

Play **the sorcerer** or **Claude**, the little orange creature from the Claude Code logo. To switch, open the **Settings** tab and pick your hero; your gear follows.

<p align="center">
  <img src="docs/personnages.svg" alt="The sorcerer then Claude, without gear then with the Compiler, Arcana and Async sets" width="100%">
</p>

## Getting stronger

- **Gear**: chests and the wyrm drop weapon, head, body and jewel pieces. Each one gives stats and changes the hero's outfit. Collect the pieces of one set for a bonus.
- **Spells**: each school of magic casts in a real language (fire in Bash, ice in SQL, lightning in Python, time in Git). The hero learns new ones with levels, or sooner with the grimoire pages found in chests and at shrines. The three strongest are shouted out loud, and shake the whole scene.
- **Levels**: at each level, choose one upgrade out of three.
- **Shop and forge**: spend your gold on gear and potions, or forge a piece from +1 to +5.
- **Health**: HP don't come back by themselves. Shrines and potions heal the hero, and so does the campfire: once a prompt's loot is read, the hero sits by a fire until your next message, and gets HP back when it starts.
- **The wyrm**: the more damage you deal in the duel, the better the loot. The game keeps your record.

Your progress is saved from one session to the next. To start over from level 1, type `/sorcery reset`; `/sorcery restore` takes the old game back.

## The difficulty follows how you use Claude

Monsters and the wyrm get much stronger when the context is full, the conversation grows long or your usage limit gets close. In return, the gold and XP you earn rise even faster, and the loot is rarer. Next to the difficulty, the pane shows your conversation's input tokens: that is the number you control most. Letting Claude fight isn't enough: without better gear, new spells and good upgrades, the mage ends up knocked out.

## Under the game

Tabs to follow the game, opening one by one as you need them: the fight underway, the last prompt's loot, the inventory, the grimoire of your spells, the shop, the Encyclopedia (every rule and number), the Book of requests (your stats) and the Settings (pause the adventure, automatic potions, hide the scene, open the pane at startup, the language). Above them, the HP and XP bars, each in a frame of its colour.

## Where it shows

The game plays in the Claude desktop app and in VS Code. It is not played in the terminal: there, prompts leave your game untouched.

The detailed rules, with every number, are in [docs/RULES.md](docs/RULES.md). What changes in each version is in the [release notes](CHANGELOG.md).

## License

MIT for the code. The bottom screen's icons come from Kenney's [1-Bit Pack](https://kenney.nl/assets/1-bit-pack) ([kenney.nl](https://www.kenney.nl)), under the [CC0](https://creativecommons.org/publicdomain/zero/1.0/) license: thanks to him.
