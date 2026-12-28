# Vibe Sorcery

*[English version](README.md)*

La magie du vibe coding, en jeu. Vibe Sorcery est un petit RPG en pixel art qui s'affiche dans un panneau à côté de Claude Code. Pendant que Claude travaille, ton héros avance sur la route : chaque action de Claude fait surgir des monstres ou des coffres, et chaque réponse se termine par un duel contre le wyrm de fin de tour.

> **Pas de jeu dans le terminal.** Vibe Sorcery se joue sur ordinateur : dans l'app de bureau Claude et dans VS Code. Dans le terminal, le panneau ne s'ouvre pas et tes prompts ne touchent pas à ta partie. Sur téléphone, le jeu ne s'affiche pas.

<p align="center">
  <img src="docs/sort.svg" alt="Le mage crie Cataclysme Lune : la lune vient au-dessus de lui, puis s'écrase sur les slimes" width="49%">
  <img src="docs/combat.svg" alt="Dans le Flux de code, le Glitch ouvre le ciel et regarde le mage" width="49%">
</p>
<p align="center">
  <img src="docs/dragon.svg" alt="Le duel contre le wyrm de fin de tour, au château" width="49%">
  <img src="docs/marche.svg" alt="Le mage traverse la jungle avec deux familiers pendant que Claude cherche sur le web" width="49%">
</p>
<p align="center">
  <img src="docs/butin.svg" alt="Le coup de grâce et l'écran de victoire en fin de prompt" width="49%">
  <img src="docs/ville.svg" alt="Claude te pose une question : le mage attend en ville" width="49%">
</p>

## Installation

Dans un terminal, à l'invite de Claude Code :

```
/plugin install vibe-sorcery --marketplace Hearly0/vibe-sorcery
```

Répondre `y` pour ajouter la source, puis appuyer sur Entrée pour choisir la portée.

Depuis un shell :

```bash
claude plugin install vibe-sorcery --marketplace Hearly0/vibe-sorcery
```

Dans l'app de bureau, où `/plugin` n'est pas disponible : cliquer sur **+** à côté de la zone de saisie, puis **Plugins**, **Add marketplace** avec `Hearly0/vibe-sorcery`, puis **Add plugin**.

Le panneau s'ouvre tout seul au début de chaque session. La commande `/sorcery` le rouvre et affiche ta progression.

## Langue

Le jeu est en anglais, et en français quand ton ordinateur est réglé en français. Il lit la langue du système (`LC_ALL`, `LC_MESSAGES`, `LANG`) ; quand elles sont vides, comme souvent dans l'app de bureau, il demande sa langue à macOS avec `defaults read -g AppleLanguages`. Cette commande ne fait que lire ton réglage de langue.

Pour la choisir toi-même, ouvre l'onglet **Réglages** du panneau : Automatique (celle de l'ordinateur), Français ou English. Le choix est gardé pour toutes les sessions. `/sorcery fr`, `/sorcery en` et `/sorcery auto` font la même chose depuis le prompt.

## Comment ça marche

| Quand Claude… | Dans le jeu |
| --- | --- |
| utilise un outil | une horde de monstres, une espèce par famille d'outils (19 en tout) |
| lit un fichier ou une page | un coffre |
| avance dans son plan | un sanctuaire qui soigne |
| réfléchit | un cristal de pensée |
| écrit sa réponse | le wyrm de fin de tour, le boss du prompt |

Ton héros se bat tout seul, avec des sorts écrits en lignes de code. À toi de choisir son équipement, ses améliorations et tes achats.

## Deux héros

Joue **le sorcier** ou **Claude**, la petite créature orange du logo de Claude Code. Pour changer, ouvre l'onglet **Réglages** et choisis ton héros ; ton équipement le suit.

<p align="center">
  <img src="docs/personnages.svg" alt="Le sorcier puis Claude, sans équipement puis avec les sets Compilateur, Arcanes et Async" width="100%">
</p>

## Progresser

- **Équipement** : les coffres et le wyrm donnent des pièces d'arme, de tête, de corps et de bijou. Chacune donne des stats et change la tenue du héros. Réunis les pièces d'un même set pour un bonus.
- **Sorts** : chaque école de magie lance ses sorts dans un vrai langage (le feu en Bash, la glace en SQL, la foudre en Python, le temps en Git). Le héros en apprend de nouveaux avec les niveaux, ou plus tôt grâce aux pages de grimoire trouvées dans les coffres et aux sanctuaires. Les trois plus puissants sont criés et secouent toute la scène.
- **Niveaux** : à chaque niveau, choisis une amélioration parmi trois.
- **Boutique et forge** : dépense ton or en équipement et en potions, ou forge une pièce de +1 à +5.
- **Santé** : les PV ne remontent pas tout seuls. Les sanctuaires et les potions soignent le héros, et le feu de camp aussi : une fois le butin d'un prompt lu, le héros s'assoit près d'un feu jusqu'à ton prochain message, et récupère des PV quand il commence.
- **Le wyrm** : plus tu fais de dégâts pendant le duel, meilleur est le butin. Le jeu garde ton record.

Ta progression est sauvegardée d'une session à l'autre. Pour recommencer au niveau 1, tape `/sorcery reset` ; `/sorcery restaurer` reprend l'ancienne partie.

## La difficulté suit ta façon d'utiliser Claude

Les monstres et le wyrm sont bien plus forts quand le contexte est chargé, que la conversation s'allonge ou que ta limite d'utilisation approche. En échange, l'or et l'XP gagnés grimpent plus vite encore, et le butin est plus rare. À côté de la difficulté, le panneau affiche les tokens en entrée de ta conversation : c'est le chiffre sur lequel tu as le plus de prise. Laisser Claude se battre ne suffit pas : sans meilleur équipement, nouveaux sorts et bonnes améliorations, le mage finit KO.

## Sous le jeu

Des onglets pour suivre la partie, qui s'ouvrent un par un quand tu en as besoin : le combat en cours, le butin du dernier prompt, l'inventaire, le grimoire de tes sorts, la boutique, l'Encyclopédie (toutes les règles et les chiffres), le Livre des requêtes (tes statistiques) et les Réglages (mettre l'aventure en pause, les potions automatiques, masquer la scène, ouvrir le panneau au démarrage, la langue). Au-dessus, les barres de PV et d'XP, chacune dans un cadre de sa couleur.

## Où ça s'affiche

Le jeu se joue dans l'app de bureau Claude et dans VS Code. Il ne se joue pas dans le terminal : là, tes prompts ne touchent pas à ta partie.

Les règles détaillées, avec tous les chiffres, sont dans [docs/REGLES.md](docs/REGLES.md). Ce qui change à chaque version est dans les [notes de version](CHANGELOG.md).

## Licence

MIT pour le code. Les icônes de l'écran du bas viennent du [1-Bit Pack](https://kenney.nl/assets/1-bit-pack) de Kenney ([kenney.nl](https://www.kenney.nl)), sous licence [CC0](https://creativecommons.org/publicdomain/zero/1.0/) : merci à lui.
