# Release notes · Notes de version

## 1.7.0 · The bestiary · Le bestiaire

- **Six new monsters, one for each family of Claude's tools**: the Portal Imp for connectors (Drive, Calendar, Gmail…), the Puppet for computer use, the Mimic Grimoire for skills. The golem keeps only the tools that match nothing.
- **Six nouveaux monstres, un par famille d'outils de Claude** : le Diablotin de portail pour les connecteurs (Drive, Agenda, Gmail…), la Marionnette pour l'ordinateur piloté, le Grimoire mimique pour les compétences. Le golem ne garde que les outils qui ne correspondent à rien.
- **Bash read by its command**: `git` brings the Branch Hydra, a test run (`npm test`, `pytest`, `vitest`…) the Flaky Test that flickers in and out of sight, and `rm` the rm -rf Reaper: rare, alone, it hits hard and pays well. Every other command stays a slime.
- **Bash lu selon sa commande** : `git` amène l'Hydre des branches, un lancement de tests (`npm test`, `pytest`, `vitest`…) le Test instable qui clignote, là puis pas là, et `rm` la Faucheuse rm -rf : rare, seule, elle frappe fort et rapporte gros. Toutes les autres commandes restent des slimes.
- These six come out in every biome, and a swarm that comes back during a long tool is the same monster. All of them are in the Encyclopedia and the rules.
- Ces six sortent dans tous les biomes, et la horde qui revient pendant un outil long est le même monstre. Tous ont leur fiche dans l'Encyclopédie et dans les règles.
- **The forge now goes from +1 to +5**: a small bonus per level, and the rarity no longer changes. A better rarity has to be found or bought. Pieces already forged keep their rarity. The merchant no longer sells legendary gear: it comes from chests and the wyrm.
- **La forge va maintenant de +1 à +5** : un petit bonus par niveau, et la rareté ne change plus. Une meilleure rareté se trouve ou s'achète. Les pièces déjà forgées gardent leur rareté. Le marchand ne vend plus de légendaires : elles viennent des coffres et du wyrm.
- **Damage to the wyrm makes the loot**: a big counter climbs with every spell of the duel, and gold, XP and the piece's rarity climb with it. Weapon, spells and upgrades now count against the wyrm too.
- **Les dégâts au wyrm font le butin** : un gros compteur grimpe à chaque sort du duel, et l'or, l'XP et la rareté de la pièce montent avec lui. L'arme, les sorts et les améliorations comptent maintenant aussi contre le wyrm.
- **A wyrm that moves**: it flies in and lands in front of the hero, turns its head from heavy blows, opens its jaws to breathe fire, and falls to the ground when beaten.
- **Un wyrm qui bouge** : il arrive en volant et se pose devant le héros, détourne la tête sur les gros coups, ouvre la gueule pour cracher du feu, et s'écroule au sol quand il est vaincu.
- **Monsters that act**: the slime, the bat, the ghost, the bug and the golem now move, take the blow, come at the hero and each die their own way.
- **Des monstres qui agissent** : le slime, la chauve-souris, le fantôme, l'insecte et le golem bougent, encaissent, attaquent le héros et meurent chacun à leur façon.
- **Familiars: your subagents fight beside the mage.** When Claude sends a subagent, or a session beside this one, a small spirit joins the mage and stays until that work is done, even over several prompts. It throws its light at the monsters, picks up coins on the road and brings back a little loot at the end.
- **Les familiers : tes sous-agents se battent aux côtés du mage.** Quand Claude lance un sous-agent, ou une session à côté, un petit esprit rejoint le mage et reste jusqu'à la fin de ce travail, même sur plusieurs prompts. Il lance sa lumière sur les monstres, ramasse des pièces en route et rapporte un petit butin à la fin.
- **Six monsters redrawn**, each with its own entrance, attack and death: the Glitch is now a giant crack full of eyes that darkens the sky and grabs the mage, and comes alone; the Merge Conflict is two goblins tearing one file apart; the Portal Imp charges with its fork and is pulled back into its portal; the Pop-up is a real ad; the Gargoyle is a statue that wakes; the Deprecated Knight an empty, rusty armor.
- **Six monstres redessinés**, chacun avec son arrivée, son attaque et sa mort : le Glitch est maintenant une fissure géante pleine d'yeux qui éteint le ciel et saisit le mage, et il vient seul ; le Conflit de fusion, deux gobelins qui s'arrachent un fichier ; le Diablotin charge avec sa fourche et se fait ravaler par son portail ; le Pop-up est une vraie pub ; la Gargouille, une statue qui se réveille ; le Chevalier obsolète, une armure rouillée et vide.
- **Fairer fights**: more HP at every level, monsters that hit less hard as the difficulty climbs, and swarms of a long command that bite less as they pay less. The difficulty's gold and XP bonus comes down a little with the danger.
- **Des combats plus justes** : plus de PV à chaque niveau, des monstres qui frappent moins fort quand la difficulté monte, et les hordes d'une longue commande mordent moins à mesure qu'elles rapportent moins. Le bonus d'or et d'XP de la difficulté baisse un peu avec le danger.
- **A simpler start**: a new game shows three tabs instead of eight. The others open when they are of use, and the game says so. The skin is now chosen in the Settings.
- **Un début plus simple** : une nouvelle partie montre trois onglets au lieu de huit. Les autres s'ouvrent quand ils servent, et le jeu l'annonce. Le skin se choisit maintenant dans les Réglages.
- **Start over**: `/sorcery reset` starts a new game, and `/sorcery restore` takes the old one back.
- **Recommencer** : `/sorcery reset` lance une nouvelle partie, et `/sorcery restaurer` reprend l'ancienne.
- **The three strongest spells shake the scene**: Firestorm swells a second sun over the hero's head and hurls it at the swarm, Hard Reset stops a giant clock and runs it backwards, and Forbidden Purge gathers the light into an orb, crushes it, then strikes. All three hit in impact frames, with no life bar or name in the way, and one big damage total at the end.
- **Les trois sorts les plus puissants secouent la scène** : Cataclysme fait gonfler un second soleil au-dessus du mage, qui le jette sur la horde, Temps zéro arrête une horloge géante et la fait tourner à l'envers, et Purge interdite aspire la lumière dans une orbe, l'écrase, puis frappe. Les trois frappent en impact frames, sans barre de vie ni nom par-dessus, avec un seul gros total de dégâts à la fin.
- **Firestorm follows the sky**: under the moon it becomes Moonfall, an ice spell: a white moon leaves the sky, comes over the hero, and he throws it. Under the sun it stays fire. Where neither shows (the Code Flux, the wyrm's lair), one or the other at random.
- **Cataclysme suit le ciel** : sous la lune, il devient Cataclysme Lune, un sort de glace : une lune toute blanche se détache du ciel, vient au-dessus du mage, et il la jette. Sous le soleil, c'est Cataclysme Soleil, un sort de feu. Là où on ne voit ni l'un ni l'autre (flux de code, antre du wyrm), c'est au hasard.
- **New French names**: Tempête de feu is now Cataclysme, and Retour arrière is Temps zéro. The English names stay.
- **Deux nouveaux noms** : Tempête de feu devient Cataclysme et Retour arrière devient Temps zéro, plus courts à crier.
- **A bigger game screen**: the scene now fills the width of the pane, up to 40% of the room the game shares with the chat. It used to stay small however wide the pane was.
- **Un écran de jeu plus grand** : la scène remplit maintenant la largeur du panneau, jusqu'à 40 % de la place que le jeu partage avec le chat. Avant, elle restait petite même dans un grand panneau.
- **Grimoire pages, better paced**: every spell could be learned by level 7. A spell's pages now turn up only from 3 levels before its own, and those of Forbidden Purge from level 18. They are rarer, but shrines can give them too. Spells already learned are kept. A page found now shows in the scene, in the journal and in the loot.
- **Des pages de grimoire mieux dosées** : on pouvait connaître tous les sorts dès le niveau 7. Les pages d'un sort n'apparaissent plus que 3 niveaux avant le sien, et celles de la Purge interdite dès le niveau 18. Elles sont plus rares, mais les sanctuaires en donnent aussi. Les sorts déjà appris sont gardés. Une page trouvée se voit maintenant dans la scène, dans le journal et dans le butin.
- **Chest, shrine and thought crystal redrawn**: the chest opens on its gold, the shrine is a red gate whose lanterns light with the plan, the crystal cracks and bursts.
- **Coffre, sanctuaire et cristal de pensée redessinés** : le coffre s'ouvre sur son or, le sanctuaire est un portail rouge dont les lanternes s'allument avec le plan, le cristal se fend et éclate.
- **On a computer only**: the game is no longer drawn on a phone. A session followed from the phone still counts.
- **Sur ordinateur seulement** : le jeu ne s'affiche plus sur téléphone. Une session suivie depuis le téléphone compte toujours.
- **Damage record**: the game keeps your best duel, and says so on the spot when you beat it. It is in the Book of requests.
- **Record de dégâts** : le jeu garde ton meilleur duel et l'annonce sur le moment quand tu le bats. Il est dans le Livre des requêtes.
- **Spells in a speech bubble**: the hero says his line of code in a bubble over his head, instead of a banner across the top.
- **Les sorts dans une bulle** : le héros dit sa ligne de code dans une bulle au-dessus de sa tête, au lieu d'un bandeau en haut.
- **The three strongest spells are shouted**: Firestorm, Hard Reset and Forbidden Purge slam their name on the ground beat by beat, in thick outlined letters, like a special move in an anime; then the spell leaves.
- **Les trois sorts les plus puissants sont criés** : Cataclysme, Temps zéro et Purge interdite claquent leur nom en géant, syllabe par syllabe, avec de gros contours, comme une technique d'animé ; puis le sort part.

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
