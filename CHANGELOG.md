# Release notes · Notes de version

## 1.6.1

- **The scene no longer goes missing on the way to the jungle**: with a swarm on the road, the crossfade between two biomes made a drawing too heavy for the pane, which refused it. The same pixels are now written in about a third less space.
- **La scène ne disparaît plus en route vers la jungle** : avec une horde sur la route, le fondu entre deux biomes donnait un dessin trop lourd pour le panneau, qui le refusait. Les mêmes pixels tiennent maintenant dans environ un tiers de place en moins.

## 1.6.0 · Biomes, town and spells · Biomes, ville et sorts

This release also brings everything planned for 1.5. · Cette version apporte aussi tout ce qui était prévu pour la 1.5.

- **The End-Turn Wyrm**: the dragon of the answer gets its name, and gear and spells get new names too. Your save keeps its pieces.
- **Le wyrm de fin de tour** : le dragon de la réponse prend son nom, l'équipement et les sorts aussi. Ta sauvegarde garde ses pièces.
- **Spells in real code**: four schools, each in a real language (fire in Bash, ice in SQL, lightning in Python, time in Git), plus a forbidden `rm -rf`. Nine spells, learned by level or with grimoire pages found in chests. Gear no longer gives spells, only stats and set bonuses. An older save gets the pages of the spells it had.
- **Des sorts en vrai code** : quatre écoles, chacune dans un vrai langage (feu en Bash, glace en SQL, foudre en Python, temps en Git), plus un `rm -rf` interdit. Neuf sorts, appris par niveau ou avec les pages de grimoire trouvées dans les coffres. L'équipement ne donne plus de sorts, seulement ses stats et ses bonus de set. Une ancienne sauvegarde reçoit les pages des sorts qu'elle avait.
- **Three biomes that follow Claude**: Code Flux when it edits files, Jungle when it searches the web, Castle when it plans (and for the duel). Eight new monsters, from the Glitch to the Deprecated Knight.
- **Trois biomes qui suivent Claude** : le Flux de code quand il modifie des fichiers, la Jungle quand il cherche sur le web, le Château quand il planifie (et pour le duel). Huit nouveaux monstres, du Glitch au Chevalier déprécié.
- **The town**: when Claude asks you a question or waits for a permission, the hero stops in town. The adventure holds still, the inn brings HP back for gold, and the merchant opens. During a prompt, buying, selling and forging now wait for the town or the campfire.
- **La ville** : quand Claude te pose une question ou attend une autorisation, le héros fait étape en ville. L'aventure s'arrête, l'auberge rend les PV contre de l'or, et le marchand ouvre. Pendant un prompt, acheter, vendre et forger attendent la ville ou le feu de camp.
- **Fight rhythm**: during a long tool, a new swarm comes every 4 seconds (5 at most), each one paying less. Claude's effort weighs on the difficulty, from −10% (`low`) to +20% (`max`), shown next to it.
- **Rythme des combats** : pendant un outil long, une nouvelle horde arrive toutes les 4 secondes (5 au plus), chacune rapporte moins. L'effort de Claude pèse sur la difficulté, de −10 % (`low`) à +20 % (`max`), affiché à côté.
- README previews redrawn from the 1.6 game, in English and French.
- Les aperçus du README refaits avec le jeu 1.6, en anglais et en français.

## 1.4.0 · Campfire · Feu de camp

- **Campfire**: once a prompt's victory panel is read, the hero (the sorcerer or Claude) sits on a log by a crackling fire until your next message. Night falls, the land stops going by, and a frame says how many HP the rest will give back.
- **Feu de camp** : une fois le panneau de victoire lu, le héros (le sorcier ou Claude) s'assoit sur une bûche près d'un feu qui crépite jusqu'à ton prochain message. La nuit tombe, le paysage s'arrête de défiler, et un cadre dit combien de PV le repos rendra.
- **Input tokens next to the difficulty**, in place of the week: "×1.3 : 45k input tokens". The week still counts in the formula.
- **Les tokens en entrée à côté de la difficulté**, à la place de la semaine : « ×1,3 : 45k tokens en entrée ». La semaine compte toujours dans la formule.
- **HP and XP bars in a frame of their colour** (red, violet), side by side when the pane is wide; they no longer run past the pane's edge.
- **Barres de PV et d'XP dans un cadre de leur couleur** (rouge, violet), côte à côte quand le panneau est large ; elles ne dépassent plus du bord du panneau.
- **Settings tab**: pause the adventure to prompt Claude without starting a fight, and choose the language (Automatic, Français, English). Both are kept for every session; `/sorcery en|fr|auto` still works.
- **Onglet Réglages** : mets l'aventure en pause pour écrire à Claude sans lancer de combat, et choisis la langue (Automatique, Français, English). Les deux sont gardés pour toutes les sessions ; `/sorcery fr|en|auto` marche toujours.
- **Three more settings**: hide the scene (only the screen below stays), turn off automatic potions (the hero keeps them below 30% HP; you drink them from the Inventory), and don't open the pane at startup (`/sorcery` opens it, the game goes on either way). All kept for every session.
- **Trois réglages de plus** : masquer la scène (seul l'écran du bas reste), couper les potions automatiques (le héros les garde sous 30 % de PV ; tu les bois depuis l'Inventaire), et ne plus ouvrir le panneau au démarrage (`/sorcery` l'ouvre, le jeu continue de toute façon). Tous gardés pour toutes les sessions.
- **The scene speaks of the hero**, never to the player: "The mage is AFK by the fire", "The mage regens +18 HP". Hints for the player stay in the screen below.
- **La scène parle du héros**, jamais au joueur : « Le mage se repose au coin du feu », « Le mage récupère +18 PV ». Les conseils au joueur restent dans l'écran du bas.
- **No more terminal**: the game plays in the app (desktop, mobile, VS Code). In the terminal, the pane no longer opens and prompts leave the game untouched.
- **Fini le terminal** : le jeu se joue dans l'app (bureau, mobile, VS Code). Dans le terminal, le panneau ne s'ouvre plus et les prompts ne touchent pas à la partie.

## 1.3.1

- **Every upgrade checked in play**: a test measures each one before and after. Armor and gold bonuses were partly lost to rounding on small numbers (a swarm bites for 8 or 9 HP and drops 2 or 3 coins); they now round fairly on average.
- **Chaque amélioration vérifiée en jeu** : un test mesure chacune avant et après. L'armure et les bonus d'or étaient en partie perdus dans l'arrondi des petits nombres (une horde mord pour 8 ou 9 PV et lâche 2 ou 3 pièces) ; ils s'arrondissent maintenant de façon juste en moyenne.

## 1.3.0

- **The game is now in English**, and stays in French on a computer set to French. It reads the system language, then macOS's own setting when the desktop app runs without one. `/sorcery en`, `/sorcery fr` and `/sorcery auto` switch it for the session. Saves are untouched.
- **Le jeu passe en anglais**, et reste en français sur un ordinateur réglé en français. Il lit la langue du système, puis le réglage de macOS quand l'app de bureau n'en a pas. `/sorcery fr`, `/sorcery en` et `/sorcery auto` la changent le temps de la session. Les sauvegardes ne changent pas.
- README and rules in English, with the French versions kept: `README.fr.md`, `docs/REGLES.md`.

## 1.2.2

- **Inventaire** : l'équipement porté tient en deux lignes de deux cases compactes, qui ne débordent plus d'un panneau étroit. Chaque case montre le nom de la pièce portée, sans bouton : toutes les pièces s'ouvrent depuis la liste.

## 1.2.0

Pour l'avoir : `/plugin`, mets à jour Vibe Sorcery, puis `/reload-plugins`. Ta sauvegarde est gardée.

### Nouveautés
- **Bouton Skin** à côté du niveau : choisis le sorcier ou Claude, ton équipement suit.
- **Icônes pixel partout**, plus aucun emoji dans le panneau.

### Équilibrage
- **Combats bien plus durs.** Les monstres ont plus de PV : il faut 2 à 3 sorts pour en venir à bout. Ils frappent plus fort à chaque niveau, alors pour avancer sans tomber KO il faut un meilleur équipement, de nouveaux sorts et des améliorations.
- **Le multiplicateur de difficulté compte vraiment.** Une requête difficile fait bien plus mal et rapporte aussi plus : à une difficulté ×1,5, l'or et l'XP sont ×1,8 ; à ×2, ils sont ×2,8. Un KO coûte 60 % de l'or et 50 % de l'XP du prompt.
- **Les sorts ne peuvent plus être mis au repos.** Garder seulement le sort le plus fort le faisait sortir à 100 % : tous les sorts débloqués sont désormais dans le tirage.
- Les soins (repos, sanctuaires) se comptent en % des PV max.

### Corrections
- **L'équipement est gardé d'une session à l'autre.** Avec plusieurs sessions ouvertes, une session restée en arrière-plan pouvait remettre l'ancien équipement en sauvegardant. Chaque session reprend maintenant la dernière sauvegarde avant de la modifier.
- **Inventaire** : cliquer sur un objet ne fait plus sauter la vue quand on fait défiler. L'inventaire, le choix du skin et le bouton « Tout vendre » s'adaptent à un panneau étroit.
- Les projectiles de certains sorts restaient affichés après la mort des monstres : ils disparaissent maintenant à l'impact.
