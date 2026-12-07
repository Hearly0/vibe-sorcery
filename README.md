# Vibe Sorcery

La magie du vibe coding, en jeu. Vibe Sorcery est un jeu compagnon pixel art qui s'affiche dans un panneau à côté de Claude Code. Pendant que Claude travaille, un mage-codeur marche sans fin sur une carte qui ne se réinitialise jamais. Chaque action de Claude devient une rencontre sur la route, et chaque réponse se termine par un combat contre un dragon.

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
/plugin install vibe-sorcery --marketplace RunaYomozuni/vibe-sorcery
```

Répondre `y` pour ajouter la source, puis appuyer sur Entrée pour choisir la portée.

Depuis un shell :

```bash
claude plugin install vibe-sorcery --marketplace RunaYomozuni/vibe-sorcery
```

Dans l'app de bureau, où `/plugin` n'est pas disponible : cliquer sur **+** à côté de la zone de saisie, puis **Plugins**, **Add marketplace** avec `RunaYomozuni/vibe-sorcery`, puis **Add plugin**.

Le panneau s'ouvre tout seul au début de chaque session. La commande `/sorcery` le rouvre et affiche la progression.

## Comment ça marche

| Action de Claude | Sur la carte |
| --- | --- |
| un outil (Bash, Edit, recherche, web…) | une horde de monstres (slimes, bugs, chauves-souris, fantômes, golems) |
| une lecture de fichier ou de page | un coffre (or, parfois une potion ou un équipement) |
| une étape du plan (`update_plan`, `TodoWrite`) | un sanctuaire qui soigne (+15 PV) |
| une réflexion | un cristal de pensée (+6 PV, +2 XP) |
| la réponse qui s'écrit | le dragon de la réponse (le boss) |

Chaque prompt est une bataille. Les monstres arrivent en hordes : plusieurs petits monstres qui se partagent les PV d'un seul (5 chauves-souris de 5 PV plutôt qu'une de 25). Le mage attaque avec des sorts tirés au hasard, chacun avec son pourcentage de chance (tirage pondéré). Certains sorts touchent plusieurs monstres d'un coup : la Boucle ardente en brûle deux, la Liste glaciale et la Pluie asynchrone trois, le Filtrage fatal et le Point fixe toute la horde. Chaque horde mord une première fois en arrivant, puis les survivants ripostent après chaque sort.

## Personnages

Deux héros jouables, au choix : **le sorcier** (le mage barbu, par défaut) et **Claude**, la petite créature orange du logo de Claude Code. Les deux marchent, lancent les mêmes sorts et portent le même équipement ; seul le dessin change.

<p align="center">
  <img src="docs/personnages.svg" alt="Le sorcier puis Claude, sans équipement puis avec les sets Compilateur, Lambda et Async" width="100%">
</p>

Pour changer de héros, cliquer sur **Jouer Claude** (ou **Jouer le sorcier**) à côté du niveau, dans le panneau. Le choix est gardé dans la sauvegarde.

Chaque objet a son propre petit dessin (chapeau, couronne, capuche, bâton, baguette, sceptre, cape, amulette, orbe, grimoire…), accroché au bon endroit du héros : la tête, la main, le dos ou le cou. Le même dessin sert sur les deux personnages. Les pièces de corps habillent le héros de leur couleur : la robe du sorcier, la tunique de Claude.

## PV et potions

Les PV ne remontent plus tout seuls entre deux prompts, même d'une session à l'autre. Le mage récupère :

- 20 % de ses PV max en se reposant au début de chaque prompt ;
- 15 PV à chaque sanctuaire et 6 PV à chaque cristal de pensée ;
- 50 % de ses PV max avec une potion. Il en boit une tout seul quand il passe sous 30 %, et l'inventaire permet d'en boire une quand on veut.

Ces règles sont aussi dans l'onglet Encyclopédie, page PV et potions.

Si ses PV tombent à zéro, c'est le KO : il se relève avec 40 % de ses PV, mais le prompt rapporte 40 % d'or en moins et le dragon ne lâche pas d'équipement. Les coffres donnent parfois une potion, et la boutique en vend. Dans une session légère, le mage tient sans potion ; dans une session chargée, il en faut environ une par prompt.

## Niveaux et améliorations

À chaque niveau gagné, un cadre apparaît au-dessus des onglets : **choisis 1 amélioration parmi 3**, tirées au hasard. Elles se cumulent jusqu'à leur maximum et restent pour toujours.

| Amélioration | Effet par choix | Max |
| --- | --- | --- |
| ⚔ Puissance | +10 % de dégâts | 5 |
| ❤ Vitalité | +15 PV max | 5 |
| 🍀 Chance | +10 % de chance (meilleures raretés) | 5 |
| 🪙 Avarice | +15 % d'or | 5 |
| ✨ Savoir | +15 % d'XP | 5 |
| 🛡 Peau de pierre | −8 % de dégâts subis (60 % au plus, équipement compris) | 4 |
| 💤 Sommeil profond | +10 % de PV au repos de chaque prompt | 3 |
| 🌀 Portée | +1 cible pour chaque sort | 1 |
| ⚗ Alchimie | +15 % de soin par potion | 3 |

Si plusieurs niveaux arrivent d'un coup, les choix s'empilent. Une partie commencée avant cette version reçoit un choix par niveau déjà gagné. Le détail est dans l'Encyclopédie, page Niveaux.

## L'écran du bas

Comme sur une console à deux écrans, le jeu est en haut et les infos en bas, avec sept onglets cliquables :

- **Combat** : l'action en cours, l'icône et la ligne de code du sort lancé, et le journal des derniers combats.
- **Butin** : à la fin de chaque prompt, l'or, l'XP, les potions et l'équipement gagnés, avec la formule de difficulté du prompt.
- **Inventaire** : une fiche de personnage avec les quatre emplacements (la tête en haut, le bijou à gauche, le corps au milieu, l'arme à droite), les bonus de l'équipement et des sets juste dessous, puis tout l'équipement en grille (les pièces portées sont cochées). Cliquer sur une pièce ouvre sa fiche pour l'équiper, la retirer, la vendre ou la forger. On y boit aussi une potion.
- **Grimoire** : les sorts débloqués, chacun avec son icône, sa ligne de code et sa chance d'être tiré. Un sort peut être mis au repos pour ne plus sortir (au moins un reste toujours actif).
- **Boutique** : dépenser l'or gagné (voir plus bas).
- **Encyclopédie** : tous les détails, page par page : les sorts (nom, puissance, nombre de monstres touchés, pièce qui le donne), les objets, les raretés et les sets, les monstres et ce qui les fait apparaître, les règles des PV et des potions, et les améliorations de niveau.
- **Livre des requêtes** : les compteurs de la partie. Chaque action de Claude (un outil qu'il utilise) fait apparaître quelque chose sur la carte, donc hordes affrontées + coffres + sanctuaires = actions de Claude. Le livre compte aussi les monstres vaincus, les prompts, les dragons vaincus ou enfuis, les cristaux de pensée, les potions bues, l'or gagné et dépensé, les KO, et les pièces trouvées, vendues et forgées. Ces compteurs démarrent avec la version 2 (une ancienne partie garde ses prompts, monstres et dragons).

Les icônes de l'écran du bas viennent du [1-Bit Pack](https://kenney.nl/assets/1-bit-pack) de Kenney ([kenney.nl](https://www.kenney.nl)), sous licence [CC0](https://creativecommons.org/publicdomain/zero/1.0/) (domaine public) : merci à lui. Certaines sont recolorées pour coller au jeu et entourées d'un contour sombre. Sur mobile, les longues listes montrent un symbole à la place de chaque icône.

## Équipement et sorts

Le mage a quatre emplacements : arme, tête, corps et bijou. Les coffres et le dragon donnent de l'équipement, rangé dans un sac de 20 places. Une pièce trouvée est portée tout de suite si son emplacement est vide ; sinon elle attend dans le sac, et l'inventaire permet de l'équiper à la place de l'ancienne ou de la vendre.

Chaque pièce a une rareté qui multiplie son bonus. La chance indique à quelle fréquence une pièce sort dans cette rareté, pour les coffres et la boutique (le dragon fait un peu mieux) ; la chance des pièces de tête rend les raretés au-dessus de Commun plus fréquentes :

| Rareté | Chance | Bonus | Prix de vente |
| --- | --- | --- | --- |
| ⚪ Commun | 65 % | ×1 | 5 or |
| 🔵 Rare | 26 % | ×1,4 | 15 or |
| 🟣 Épique | 8 % | ×1,9 | 40 or |
| 🟡 Légendaire | 1 % | ×2,6 | 100 or |

Le bonus dépend de l'emplacement : l'arme donne des dégâts (+10 % en commun), la tête de la chance pour l'or et le butin (+10 %), le corps des PV max (+12), le bijou de l'XP (+10 %). Chaque pièce portée apporte aussi un sort :

| Set | Arme | Tête | Corps | Bijou |
| --- | --- | --- | --- | --- |
| Compilateur | Bâton à accolades | Capuche du linter | Cape du compilateur | Grimoire typé |
| Lambda | Baguette lambda | Chapeau étoilé | Robe currifiée | Orbe du point fixe |
| Async | Sceptre async | Couronne du filtrage | Manteau non bloquant | Amulette promise |

| Set | 2 pièces | 4 pièces |
| --- | --- | --- |
| Compilateur | +20 PV max | les monstres frappent 30 % moins fort |
| Lambda | +15 % de dégâts | les sorts rares sortent deux fois plus souvent |
| Async | +25 % d'or | chaque sort touche un monstre de plus |

| Sort | Code | Vient de |
| --- | --- | --- |
| Étincelle, Print magique | `hp -= 1`, `print("pew")` | (de départ) |
| Boucle ardente | `for m in mobs: m.hp -= 3` | Bâton, Manteau |
| Foudre conditionnelle | `if foe.hp > 0: foe.hp = 0` | Capuche, Chapeau |
| Liste glaciale | `[m.freeze() for m in mobs if m.hot]` | Cape, Robe |
| Rayon réducteur | `reduce(lambda a, b: a \| b, runes)` | Grimoire, Baguette |
| Pluie asynchrone | `await gather(*map(meteor, mobs))` | Sceptre, Amulette |
| Filtrage fatal | `match foe: case Bug(hp=h) if h > 0: smite(h)` | Couronne |
| Point fixe | `Y(λf.λn. n<2 ? n : f(n-1)+f(n-2))` | Orbe |

Plus un sort est puissant, plus il est rare. La tenue du mage change à l'écran selon ce qu'il porte. La progression (niveau, PV, or, potions, sac, équipement porté, sorts au repos, compteurs du Livre des requêtes) est sauvegardée d'une session à l'autre ; une sauvegarde de la version 1 est reprise telle quelle, ses pièces devenant rares.

## Boutique et forge

L'or gagné pendant un prompt arrive dans la bourse à la fin du prompt, et se dépense dans l'onglet Boutique :

- **L'étal du marchand** : trois pièces d'équipement à vendre, un nouvel étal à chaque prompt. Une pièce coûte quatre fois son prix de vente (20 or en commun, 60 en rare, 160 en épique, 400 en légendaire). La boutique affiche la chance de chaque rareté (65 % Commun, 26 % Rare, 8 % Épique, 1 % Légendaire) et celle de chaque pièce de l'étal.
- **Nouvel étal** (15 or) : remplace les trois pièces sans attendre le prompt suivant.
- **Coffre mystère** (50 or) : une pièce au hasard. La chance des pièces de tête améliore ses raretés, et la boutique affiche les % obtenus.
- **Potion** (25 or).
- **La forge**, dans l'inventaire : choisir une pièce et la monter d'une rareté, ce qui augmente son bonus (45 or vers rare, 120 vers épique, 300 vers légendaire).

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

MIT pour le code. Les icônes de l'écran du bas sont de Kenney (www.kenney.nl), sous licence CC0.
