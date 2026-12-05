# mage-rpg

Un mini-RPG pixel art dans un panneau à côté de Claude Code. Un mage-codeur marche sans fin sur une carte qui ne se réinitialise jamais. Chaque action de Claude apparaît sur la route :

| Action de Claude | Sur la carte |
| --- | --- |
| un outil (Bash, Edit, recherche, web…) | un monstre (slime, bug, chauve-souris, fantôme, golem) |
| une lecture de fichier ou de page | un coffre (or, parfois une potion) |
| une étape du plan (`update_plan`, `TodoWrite`) | un sanctuaire qui soigne (+15 PV) |
| une réflexion | un cristal de pensée (+6 PV, +2 XP) |
| la réponse qui s'écrit | le dragon de la réponse (le boss) |

À la fin de chaque prompt, un écran de butin montre l'or, l'XP, les potions et l'équipement gagnés. Chaque pièce d'équipement débloque un nouveau sort, une ligne de code un peu plus avancée à chaque fois. Les sorts sont tirés au hasard, chacun avec son pourcentage de chance (tirage pondéré). La progression (niveau, or, potions, équipement) est sauvegardée d'une session à l'autre.

## Difficulté

    Difficulté = 0,8 + 0,8 × semaine + 0,6 × contexte + 0,4 × entrée − 0,1 si contexte léger

- semaine : part de la limite d'utilisation hebdomadaire déjà consommée (0 à 1)
- contexte : remplissage de la fenêtre de contexte (0 à 1)
- entrée : tokens envoyés à chaque requête, rapportés à 200 000 (0 à 1)
- contexte léger : moins de 25 % de la fenêtre utilisée

Le résultat est borné entre ×0,6 et ×2,5. Il est mesuré au début de chaque prompt et multiplie les PV et les attaques des monstres ainsi que les PV du dragon. Il réduit aussi la chance de trouver de l'équipement.

## Commande

`/rpg` ouvre le panneau et affiche la progression, l'équipement et les chances de chaque sort.
