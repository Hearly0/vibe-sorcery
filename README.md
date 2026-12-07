# mage-rpg

Un mini-RPG pixel art dans un panneau à côté de Claude Code. Pendant que Claude travaille, un mage-codeur marche sans fin sur une carte qui ne se réinitialise jamais. Chaque action de Claude devient une rencontre sur la route, et chaque réponse se termine par un combat contre un dragon.

<p align="center">
  <img src="docs/combat.svg" alt="Le mage lance un sort de code sur un bug" width="49%">
  <img src="docs/dragon.svg" alt="Le dragon de la réponse" width="49%">
</p>
<p align="center">
  <img src="docs/marche.svg" alt="Le mage marche sur la carte" width="49%">
  <img src="docs/butin.svg" alt="L'écran de victoire en fin de prompt" width="49%">
</p>

## Installation

Dans un terminal, à l'invite de Claude Code :

```
/plugin install mage-rpg --marketplace RunaYomozuni/mage-rpg
```

Répondre `y` pour ajouter la source, puis appuyer sur Entrée pour choisir la portée.

Depuis un shell :

```bash
claude plugin install mage-rpg --marketplace RunaYomozuni/mage-rpg
```

Dans l'app de bureau, où `/plugin` n'est pas disponible : cliquer sur **+** à côté de la zone de saisie, puis **Plugins**, **Add marketplace** avec `RunaYomozuni/mage-rpg`, puis **Add plugin**.

Le panneau s'ouvre tout seul au début de chaque session. La commande `/rpg` le rouvre et affiche la progression.

## Comment ça marche

| Action de Claude | Sur la carte |
| --- | --- |
| un outil (Bash, Edit, recherche, web…) | un monstre (slime, bug, chauve-souris, fantôme, golem) |
| une lecture de fichier ou de page | un coffre (or, parfois une potion) |
| une étape du plan (`update_plan`, `TodoWrite`) | un sanctuaire qui soigne (+15 PV) |
| une réflexion | un cristal de pensée (+6 PV, +2 XP) |
| la réponse qui s'écrit | le dragon de la réponse (le boss) |

Chaque prompt est une bataille. Le mage attaque avec des sorts tirés au hasard, chacun avec son pourcentage de chance (tirage pondéré). Si ses PV tombent à zéro, il se relève avec 40 % de ses PV mais perd une partie de l'or gagné. Une potion est bue automatiquement quand il passe sous 30 %.

## L'écran du bas

Comme sur une console à deux écrans, le jeu est en haut et les infos en bas, avec quatre onglets cliquables :

- **Combat** : l'action en cours, le sort lancé avec sa ligne de code, et le journal des derniers combats.
- **Butin** : à la fin de chaque prompt, l'or, l'XP, les potions et l'équipement gagnés, avec la formule de difficulté du prompt.
- **Inventaire** : boire une potion, inspecter chaque pièce d'équipement et voir le sort qu'elle débloque.
- **Grimoire** : tous les sorts débloqués avec leur chance. Un sort peut être mis au repos pour ne plus être tiré (au moins un reste toujours actif).

## Équipement et sorts

Chaque pièce d'équipement débloque un sort, une ligne de code de plus en plus avancée :

| Équipement | Sort débloqué |
| --- | --- |
| (de départ) | `hp -= 1`, `print("pew")` |
| Bâton | `for m in mobs: m.hp -= 3` |
| Chapeau | `if foe.hp > 0: foe.hp = 0` |
| Cape | `[m.freeze() for m in mobs if m.hot]` |
| Grimoire | `reduce(lambda a, b: a \| b, runes)` |
| Amulette | `await gather(*map(meteor, mobs))` |
| Couronne | `match foe: case Bug(hp=h) if h > 0: smite(h)` |
| Orbe | `Y(λf.λn. n<2 ? n : f(n-1)+f(n-2))` |

Plus un sort est puissant, plus il est rare. La progression (niveau, or, potions, équipement, sorts au repos) est sauvegardée d'une session à l'autre.

## Difficulté

    Difficulté = 0,8 + 0,8 × semaine + 0,6 × contexte + 0,4 × entrée − 0,1 si contexte léger

- semaine : part de la limite d'utilisation hebdomadaire déjà consommée (0 à 1)
- contexte : remplissage de la fenêtre de contexte (0 à 1)
- entrée : tokens envoyés à chaque requête, rapportés à 200 000 (0 à 1)
- contexte léger : moins de 25 % de la fenêtre utilisée

Le résultat est borné entre ×0,6 et ×2,5. Il est mesuré au début de chaque prompt et multiplie les PV et les attaques des monstres ainsi que les PV du dragon. Il réduit aussi la chance de trouver de l'équipement. Bien utiliser Claude (contexte léger, conversations courtes) rend donc le jeu plus facile.

## Où ça s'affiche

Le panneau dessiné s'affiche dans l'app de bureau Claude, sur mobile et dans VS Code. Dans un terminal, le panneau montre une version texte.

## Licence

MIT
