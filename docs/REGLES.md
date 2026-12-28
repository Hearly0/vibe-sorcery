# Règles détaillées

*[English version](RULES.md)*

Le détail des règles et des chiffres du jeu, pour les curieux et pour le développement. Dans le jeu, tout est aussi dans l'onglet Encyclopédie. Pour découvrir le jeu, voir le [README](../README.fr.md).

## Rencontres et combats

| Action de Claude | Sur la carte |
| --- | --- |
| un outil (Bash, Edit, recherche, web, connecteur, sous-agent…) | une horde de monstres, selon l'outil (voir plus bas) |
| une lecture de fichier ou de page | un coffre (or, parfois une potion, un équipement ou une page de grimoire) |
| une étape du plan (`update_plan`, `TodoWrite`) | un sanctuaire qui soigne (+10 % des PV max), parfois une page de grimoire |
| une réflexion | un cristal de pensée (+4 % des PV max, un peu d'XP) |
| la réponse qui s'écrit | le wyrm de fin de tour (le boss) |

Chaque prompt est une bataille. Les monstres arrivent en hordes : plusieurs petits monstres qui se partagent les PV d'un seul (5 chauves-souris de 5 PV plutôt qu'une de 25). Le mage attaque avec des sorts tirés au hasard, chacun avec son pourcentage de chance (tirage pondéré). Certains sorts touchent plusieurs monstres d'un coup : le Brasier en chaîne et l'Avalanche en touchent deux, la Requête de givre et le Cataclysme trois, le Temps zéro et la Purge interdite toute la horde. Chaque horde mord une première fois en arrivant, puis les survivants ripostent après chaque sort.

## Les monstres des outils

Chaque famille d'outils de Claude a son monstre (depuis la 1.7). Pour Bash, c'est la commande qui compte : une ligne comme `cd app && git status` est lue commande par commande, sans le texte entre guillemets ni le contenu des heredocs. Si une ligne en mélange plusieurs, `rm` passe avant les tests, et les tests avant git.

| Ce que fait Claude | Monstre | PV | Attaque | Or | Horde |
| --- | --- | --- | --- | --- | --- |
| une commande du terminal (Bash), hors cas ci-dessous ; l'envoi d'un sous-agent ou d'une session | Slime | 18 | 4 | 2 | 2 à 4 |
| une commande `git` | Hydre des branches | 42 | 7 | 5 | 1 à 2 |
| un lancement de tests (`npm test`, `pytest`, `vitest`, `jest`, `playwright test`, `go test`…) | Test instable (volant, clignote) | 16 | 3 | 1 | 3 à 5 |
| un `rm` (ou `rm -rf`) | Faucheuse rm -rf (volante) | 46 | 8 | 6 | 1 |
| une recherche (Grep, Glob…) | Chauve-souris (volante) | 14 | 3 | 1 | 3 à 5 |
| une modification de fichier (Edit, Write) | Bug | 26 | 5 | 3 | 2 à 3 |
| le web et le navigateur (dont le scraping de Firecrawl) | Fantôme (volant) | 32 | 6 | 4 | 1 à 3 |
| un connecteur (les autres outils MCP : Drive, Agenda, Gmail…) | Diablotin de portail | 24 | 5 | 3 | 2 à 3 |
| l'ordinateur piloté (captures, clics) | Marionnette | 28 | 5 | 3 | 1 à 3 |
| une compétence (Skill) | Grimoire mimique | 30 | 6 | 4 | 1 à 2 |
| tout le reste | Golem | 46 | 8 | 6 | 1 à 2 |

Les six nouveaux (de l'hydre au grimoire) sortent dans tous les biomes : aucun biome ne prend leur place. Leurs chiffres restent dans la gamme des cinq monstres d'origine ; la Faucheuse, rare, est en haut de la gamme et arrive seule. Pendant un outil long, la horde qui revient est le même monstre (un long `npm test` ramène des tests instables).

## Recommencer

- `/sorcery reset` : recommencer au niveau 1. Le jeu demande de confirmer (`/sorcery reset oui`) et garde l'ancienne partie de côté.
- `/sorcery restaurer` : reprendre la partie mise de côté. Les deux parties échangent leur place, rien n'est perdu.

Aucune commande ne donne de niveau, d'or ou d'objet : tout se gagne en jouant.

## Familiers

Quand Claude lance un sous-agent ou une session à côté, un familier rejoint le mage (depuis la 1.7). Il reste jusqu'à la fin de ce travail, même si le prompt se termine avant. Trois au plus sont dessinés, les autres sont comptés.

- **Sa lumière** : une par combat, avant le premier sort, pour 30 % de la puissance du mage. Elle blesse, elle n'achève jamais. Chaque outil de son sous-agent la recharge (3 en réserve au plus) ; celle d'une session revient toutes les trois étapes de la route.
- **En route** : hors combat, il ramasse une pièce tous les deux outils, 5 au plus.
- **Son retour** : 2 or, plus 1 tous les deux outils de son sous-agent (12 au plus), plus les pièces ramassées. Pour une session, une minute compte comme un outil. Le bonus d'or du mage s'applique, sauf aux pièces ramassées.
- **Travail interrompu ou en erreur** : sa lumière s'éteint, il ne rapporte rien.

## Biomes

Le décor suit ce que fait Claude (depuis la 1.6) :

| Ce que fait Claude | Biome |
| --- | --- |
| il modifie des fichiers (Edit, Write, MultiEdit, NotebookEdit, apply_patch…) | **Flux de code** : fond noir, bouts de code qui défilent, chiffres et accolades qui s'envolent |
| il cherche ou lit sur le web (WebSearch, WebFetch, navigateur, outils de recherche web comme firecrawl) | **Jungle** : canopée de nuit, lianes, lucioles |
| il établit un plan (mode plan, ou un plan posé avec `update_plan` / `TodoWrite` dont aucune étape n'est encore faite) | **Château** : tours, remparts, torches et bannières |
| le duel contre le wyrm de fin de tour | le **Château**, sous le ciel rouge de l'antre |
| tout le reste (Bash, lectures, Grep, Glob…) | le décor par défaut : plaine, forêt, désert ou toundra, qui changent tous les trois prompts |

Le décor ne change pas à chaque petit outil. Depuis le décor par défaut, la première action d'un biome thématique y emmène tout de suite. Un biome thématique tient ensuite au moins 3 actions et 6 secondes ; passé ce délai, une action d'un autre biome thématique y emmène tout de suite. Pour revenir au décor par défaut, il faut 3 actions ordinaires d'affilée (ou 30 secondes sans action du biome) : une boucle « Edit, Bash, Edit » reste dans le Flux de code. Faire avancer un plan déjà posé, réfléchir et `wrap_up` ne comptent pas. Le passage d'un biome à l'autre se fait en fondu (1,2 s). Le duel arrive au château d'un coup, comme l'antre avant lui ; si le dragon repart (son texte n'était pas la réponse), la route reprend dans le biome où elle était. Au feu de camp, le héros retrouve le décor par défaut, sans fondu.

Dans un biome thématique, 2 hordes sur 3 sont ses propres monstres ; la troisième est le monstre habituel de l'outil. La horde est tirée dans le biome où se trouve le héros avant le changement : le premier Edit amène encore des bugs, les monstres du Flux de code arrivent à partir de la horde suivante. Les plus petits sortent le plus souvent (50 %, 33 %, 17 %).

| Biome | Monstre | PV | Attaque | Or | Horde |
| --- | --- | --- | --- | --- | --- |
| Flux de code | Glitch (volant) | 26 | 5 | 3 | 1 |
| Flux de code | Conflit de fusion (deux gobelins) | 15 | 3 | 1 | 1 à 2 |
| Flux de code | Boucle infinie | 40 | 7 | 5 | 1 à 2 |
| Jungle | Pop-up (volant) | 14 | 3 | 1 | 3 à 5 |
| Jungle | Liane 404 | 22 | 4 | 2 | 2 à 4 |
| Jungle | Araignée d'indexation | 32 | 6 | 4 | 1 à 3 |
| Château | Gargouille | 30 | 6 | 4 | 1 à 3 |
| Château | Chevalier obsolète | 46 | 8 | 6 | 1 à 2 |

Leurs chiffres restent dans la gamme des cinq monstres habituels (de la chauve-souris au golem) et grandissent de la même façon avec le niveau et la difficulté. Ils ont leur icône dans le journal et leur fiche dans l'Encyclopédie (page Monstres).

Si la scène est masquée (Réglages), le biome change quand même : les monstres en dépendent, et l'onglet Combat dit où marche le héros.

## Personnages et objets

Pour changer de héros, ouvrir l'onglet **Réglages** du panneau et choisir son skin ; l'équipement porté le suit. Le choix est gardé dans la sauvegarde.

Chaque objet a son propre petit dessin (chapeau, couronne, capuche, bâton, baguette, sceptre, cape, amulette, orbe, grimoire…), accroché au bon endroit du héros : la tête, la main, le dos ou le cou. Le même dessin sert sur les deux personnages. Les pièces de corps habillent le héros de leur couleur : la robe du sorcier, la tunique de Claude.

## PV et potions

Les PV ne remontent plus tout seuls entre deux prompts, même d'une session à l'autre. Le mage récupère :

- 20 % de ses PV max en se reposant au début de chaque prompt : une fois le butin lu, il s'assoit près d'un feu de camp jusqu'au message suivant, et le cadre du feu dit combien de PV le repos rendra ;
- 10 % de ses PV max à chaque sanctuaire et 4 % à chaque cristal de pensée ;
- 50 % de ses PV max avec une potion. Il en boit une tout seul quand il passe sous 30 % (sauf si les potions automatiques sont coupées dans Réglages), et l'inventaire permet d'en boire une quand on veut.

Ces règles sont aussi dans l'onglet Encyclopédie, page PV et potions.

Si ses PV tombent à zéro, c'est le KO : il se relève avec 40 % de ses PV, mais le prompt rapporte 60 % d'or et 50 % d'XP en moins, et le dragon ne lâche pas d'équipement. Les coffres donnent parfois une potion, et la boutique en vend. Avec l'équipement du départ, même une session légère use le mage : il faut des potions, puis de meilleures pièces.

## Niveaux et améliorations

À chaque niveau gagné, un cadre apparaît au-dessus des onglets : **choisis 1 amélioration parmi 3**, tirées au hasard. Elles se cumulent jusqu'à leur maximum et restent pour toujours.

| Amélioration | Effet par choix | Max |
| --- | --- | --- |
| Puissance | +10 % de dégâts | 5 |
| Vitalité | +15 PV max | 5 |
| Chance | +10 % de chance (meilleures raretés) | 5 |
| Avarice | +15 % d'or | 5 |
| Savoir | +15 % d'XP | 5 |
| Roi de pierre | −8 % de dégâts subis (60 % au plus, équipement compris) | 4 |
| Sommeil profond | +10 % de PV au repos de chaque prompt | 3 |
| Portée | +1 cible pour chaque sort | 1 |
| Alchimie | +15 % de soin par potion | 3 |

Chaque niveau demande un peu plus d'XP que le précédent : 100 pour passer au niveau 2, environ 800 au niveau 5, 2 000 au niveau 10.

Si plusieurs niveaux arrivent d'un coup, les choix s'empilent. Une partie commencée avant cette version reçoit un choix par niveau déjà gagné. Le détail est dans l'Encyclopédie, page Niveaux.

## L'écran du bas

Comme sur une console à deux écrans, le jeu est en haut et les infos en bas, avec jusqu'à huit onglets cliquables (au-dessus, les barres de PV et d'XP, chacune dans un cadre de sa couleur).

Une nouvelle partie commence avec trois onglets : Combat, Grimoire et Réglages. Les autres s'ouvrent quand ils servent, avec une annonce, et restent ouverts : Butin à la fin du premier prompt, Inventaire à la première pièce trouvée (ou si les potions automatiques sont coupées), Boutique dès 20 or, Encyclopédie au niveau 2, Livre des requêtes au niveau 3. Au niveau 3, tout est ouvert.


- **Combat** : l'action en cours, l'icône et la ligne de code du sort lancé, et le journal des derniers combats.
- **Butin** : à la fin de chaque prompt, l'or, l'XP, les potions et l'équipement gagnés, avec la formule de difficulté du prompt.
- **Inventaire** : les quatre emplacements portés (tête, bijou, corps, arme), les bonus de l'équipement et des sets juste dessous, puis tout l'équipement en liste (les pièces portées sont marquées « porté »). « Voir » ouvre la fiche d'une pièce juste en dessous, pour l'équiper, la retirer, la vendre ou la forger. On y boit aussi une potion.
- **Grimoire** : les sorts connus, chacun avec son icône, son nom, son école, sa chance d'être tiré et ses dégâts (du plus faible au plus fort coup) ; puis les sorts à apprendre, avec le niveau qui les donne et les pages déjà trouvées, et le nombre de pages de grimoire trouvées. La ligne de code est dans l'Encyclopédie. Tous les sorts connus sont dans le tirage.
- **Boutique** : dépenser l'or gagné (voir plus bas).
- **Encyclopédie** : tous les détails, page par page : les sorts (nom, école et langage, ligne de code, puissance, nombre de monstres touchés, comment l'apprendre), les objets, les raretés et les sets, les monstres et ce qui les fait apparaître, les règles des PV et des potions, et les améliorations de niveau.
- **Livre des requêtes** : les compteurs de la partie. Chaque action de Claude (un outil qu'il utilise) fait apparaître quelque chose sur la carte, donc hordes affrontées + coffres + sanctuaires = actions de Claude. Le livre compte aussi les monstres vaincus, les prompts, les dragons vaincus ou enfuis, les cristaux de pensée, les potions bues, l'or gagné et dépensé, les KO, et les pièces trouvées, vendues et forgées. Ces compteurs démarrent avec la version 2 (une ancienne partie garde ses prompts, monstres et dragons).
- **Réglages** : choisir le skin du héros, mettre l'aventure en pause (tes messages à Claude ne lancent alors aucun combat et ne changent rien à la partie ; le héros attend au feu de camp) les potions automatiques (coupées, le héros garde ses potions sous 30 % et tombe KO à 0 PV), masquer la scène (seul l'écran du bas reste), ouvrir ou non le panneau au démarrage (`/sorcery` l'ouvre toujours ; le jeu continue panneau fermé) et la langue du jeu (Automatique, Français, English). Tout est gardé pour toutes les sessions.

Les icônes de l'écran du bas viennent du [1-Bit Pack](https://kenney.nl/assets/1-bit-pack) de Kenney ([kenney.nl](https://www.kenney.nl)), sous licence [CC0](https://creativecommons.org/publicdomain/zero/1.0/) (domaine public) : merci à lui. Certaines sont recolorées pour coller au jeu et entourées d'un contour sombre.

## Équipement et sorts

Le mage a quatre emplacements : arme, tête, corps et bijou. Les coffres et le dragon donnent de l'équipement, rangé dans un sac de 20 places. Une pièce trouvée est portée tout de suite si son emplacement est vide ; sinon elle attend dans le sac, et l'inventaire permet de l'équiper à la place de l'ancienne ou de la vendre.

Chaque pièce a une rareté qui multiplie son bonus. La chance indique à quelle fréquence une pièce sort dans cette rareté dans un coffre (le dragon fait un peu mieux, et l'étal du marchand n'a jamais de légendaire) ; la chance des pièces de tête rend les raretés au-dessus de Commun plus fréquentes :

| Rareté | Chance | Bonus | Prix de vente |
| --- | --- | --- | --- |
| Commun | 65 % | ×1 | 5 or |
| Rare | 26 % | ×1,4 | 15 or |
| Épique | 8 % | ×1,9 | 40 or |
| Légendaire | 1 % | ×2,6 | 100 or |

Le bonus dépend de l'emplacement : l'arme donne des dégâts (+25 % en commun), la tête de la chance pour l'or et le butin (+10 %), le corps des PV max (+30), le bijou de l'XP (+10 %). Depuis la version 1.5, l'équipement ne donne plus de sorts : seulement ces stats et les bonus de set.

| Set | Arme | Tête | Corps | Bijou |
| --- | --- | --- | --- | --- |
| Compilateur | Bâton runique | Capuche du guetteur | Cape du gardien | Grimoire typé |
| Arcanes | Baguette sans nom | Chapeau étoilé | Robe currifiée | Orbe éternel |
| Async | Sceptre async | Couronne du jugement | Manteau du vent | Amulette du serment |

| Set | 2 pièces | 4 pièces |
| --- | --- | --- |
| Compilateur | +20 PV max | les monstres frappent 30 % moins fort |
| Arcanes | +15 % de dégâts | les sorts rares sortent deux fois plus souvent |
| Async | +25 % d'or | chaque sort touche un monstre de plus |

La tenue du mage change à l'écran selon ce qu'il porte. La progression (niveau, PV, or, potions, sac, équipement porté, pages de grimoire, compteurs du Livre des requêtes) est sauvegardée d'une session à l'autre ; une sauvegarde de la version 1 est reprise telle quelle, ses pièces devenant rares.

## Sorts

Chaque école de magie lance ses sorts dans un vrai langage de code : le feu en Bash, la glace en SQL, la foudre en Python, le temps en Git. Le sort interdit est une commande shell qu'aucun développeur ne lance de bon cœur.

| Sort | École | Code | Puissance | Poids | Touche | S'apprend |
| --- | --- | --- | --- | --- | --- | --- |
| Signal de feu | Feu · Bash | `kill -9 $(pgrep slime)` | ×1 | 50 | 1 | niveau 1 |
| Éclair d'arrêt | Foudre · Python | `raise StopIteration` | ×0,8 | 30 | 1 | niveau 1 |
| Brasier en chaîne | Feu · Bash | `pgrep mob \| head -2 \| xargs kill -9` | ×1,5 | 28 | 2 | niveau 2, ou 1 page |
| Coup de tonnerre | Foudre · Python | `del mobs[0]` | ×1,9 | 24 | 1 | niveau 4, ou 2 pages |
| Requête de givre | Glace · SQL | `UPDATE mobs SET speed = 0;` | ×2,2 | 20 | 3 | niveau 6, ou 2 pages |
| Avalanche | Glace · SQL | `DELETE FROM mobs LIMIT 2;` | ×2,7 | 15 | 2 | niveau 8, ou 3 pages |
| Cataclysme | Feu ou glace · Bash ou SQL | `killall -9 slime bat bug` | ×3,2 | 11 | 3 | niveau 11, ou 3 pages |
| Temps zéro | Temps · Git | `git reset --hard HEAD~1` | ×3,8 | 8 | toute la horde | niveau 14, ou 4 pages |
| Purge interdite | Interdit · shell | `rm -rf ./horde/*` | ×5 | 5 | toute la horde | 5 pages seulement |

- **Tirage** : chaque coup tire un sort connu, au hasard, selon son poids. Plus un sort est puissant, plus il est rare. Un sort à une cible passe le surplus de dégâts au monstre suivant.
- **Niveaux** : un sort s'apprend dès que le mage atteint son niveau. Le mage connaît 2 sorts au niveau 1, 6 au niveau 8 et 8 au niveau 14.
- **Pages de grimoire** : un coffre sur vingt (5 %) contient une page, et un sanctuaire sur vingt-cinq (4 %) aussi. Les pages d'un sort n'apparaissent que 3 niveaux avant le sien : elles donnent un peu d'avance, jamais tout le grimoire d'un coup. Celles de la Purge interdite, qui ne s'apprend qu'ainsi, apparaissent dès le niveau 18. Quand toutes ses pages sont trouvées, le sort est appris. Les pages déjà trouvées restent acquises. Le journal note chaque page (« page de grimoire : Avalanche 2/3 »).
- **Cataclysme** suit le ciel : **Cataclysme Soleil** (feu, Bash) sous le soleil, **Cataclysme Lune** (glace, SQL : `DROP TABLE mobs;`) sous la lune, une chance sur deux là où on ne voit ni l'un ni l'autre (flux de code, antre du wyrm). Dégâts et chances identiques.
- **Temps zéro** (Git) : annule la dernière attaque des monstres, comme si elle n'avait jamais eu lieu. Lancé en premier, il annule la morsure de l'arrivée. Contre le dragon, il soigne les PV de son dernier souffle.
- **Purge interdite** : touche toute la horde, mais coûte au mage 4 % de ses PV max à chaque fois (contre le dragon aussi).
- **Dégâts** : (8 + 2 × niveau) × (1 + bonus de dégâts) × puissance du sort, puis ±15 % au hasard. Les bonus de dégâts viennent de l'arme, du set Arcanes et de l'amélioration Puissance. Le grimoire montre le plus faible et le plus fort coup possible de chaque sort. Au niveau 1, sans arme, le Signal de feu fait 9 à 11 dégâts.
- **Anciennes parties** : une sauvegarde d'avant la version 1.5 garde les sorts que ses pièces donnaient (toutes celles du sac, portées ou non) : elle reçoit toutes leurs pages. Son niveau ne change pas.

## Boutique et forge

L'or gagné pendant un prompt arrive dans la bourse à la fin du prompt, et se dépense dans l'onglet Boutique :

- **L'étal du marchand** : trois pièces d'équipement à vendre, un nouvel étal à chaque prompt. Une pièce coûte quatre fois son prix de vente (20 or en commun, 60 en rare, 160 en épique). Il ne vend jamais de légendaire : elles viennent des coffres et du dragon. La boutique affiche la chance de chaque rareté (66 % Commun, 26 % Rare, 8,1 % Épique) et celle de chaque pièce de l'étal.
- **Nouvel étal** (15 or) : remplace les trois pièces sans attendre le prompt suivant.
- **Coffre mystère** (50 or) : une pièce au hasard. La chance des pièces de tête améliore ses raretés, et la boutique affiche les % obtenus.
- **Potion** (25 or).
- **La forge**, dans l'inventaire : choisir une pièce et la monter de +1 à +5. Chaque niveau ajoute un petit bonus : +1,5 % de dégâts pour une arme, +0,7 % de chance pour une tête, +2 PV max pour un corps, +0,7 % d'XP pour un bijou. La rareté ne change jamais, et une pièce +5 reste sous la même pièce d'une rareté au-dessus : pour avoir plus, il faut trouver ou acheter une meilleure rareté (une légendaire se trouve, elle ne s'achète pas à l'étal). Prix des cinq niveaux : 10/20/30/40/50 or en commun, 30/60/90/120/150 en rare, 80/160/240/320/400 en épique, 200/400/600/800/1000 en légendaire.

## La ville

Quand Claude attend une réponse de ta part, le héros fait étape en ville : l'aventure se fige (plus de monstre, le duel contre le wyrm attend), et la scène montre une rue de nuit avec ses maisons, ses lanternes, l'étal du marchand et l'auberge. Dès que tu réponds, il reprend la route là où il l'avait laissée.

- **Ce qui l'envoie en ville** : une question de Claude (l'outil AskUserQuestion, ou un plan à approuver avec ExitPlanMode) et une demande d'autorisation (la fenêtre de permission d'un outil). Il en sort quand la question a sa réponse, quand l'outil autorisé se lance, ou quand Claude repart (nouvelle étape, autre outil, fin du prompt). Une question ou une autorisation qui ne passe pas par ces signaux (par exemple une simple question écrite dans la réponse finale) ne l'envoie pas en ville : Claude a fini, le héros va au feu de camp.
- **L'auberge** (onglet Combat, en ville seulement) : une nuit remet les PV au max. Le prix suit les PV qui manquent : 40 or depuis 0 PV, 5 or au minimum.
- **Le repos gratuit** : en ville, le héros récupère 5 % de ses PV max toutes les 15 secondes, jusqu'à 50 % de plus par séjour.
- **Le marchand et l'armurerie** : pendant un prompt, sur la route, on ne peut ni acheter, ni vendre, ni forger, ni changer d'équipement (l'onglet Boutique et l'inventaire disent pourquoi). Ils ouvrent en ville et entre deux prompts (au feu de camp). Boire une potion reste possible partout.
- **La pause des Réglages passe avant** : aventure en pause, le héros reste au feu de camp même si Claude pose une question, et la boutique reste ouverte.

La ville ne touche pas à la sauvegarde : elle dure le temps de l'attente, et une ancienne partie se charge comme avant.

## Difficulté

    Difficulté = 1 + 1 × semaine + 0,8 × contexte + 0,5 × entrée − 0,1 si contexte léger

- semaine : part de la limite d'utilisation hebdomadaire déjà consommée (0 à 1)
- contexte : remplissage de la fenêtre de contexte (0 à 1)
- entrée : tokens envoyés à chaque requête, rapportés à 200 000 (0 à 1)
- contexte léger : moins de 25 % de la fenêtre utilisée

Le résultat est borné entre ×0,8 et ×3. Il est mesuré au début de chaque prompt. À côté de la difficulté, le panneau affiche les tokens en entrée de la conversation (par exemple « 45k tokens en entrée ») : c'est le chiffre sur lequel le joueur a le plus de prise. Une session fraîche tourne autour de ×1 ; une semaine à moitié consommée avec un contexte chargé approche ×2.

- **Plus dur** : les PV des monstres sont multipliés par la difficulté, et leur attaque par difficulté^0,35 (depuis la 1.7 ; ^0,7 avant). À ×2, une horde dure plus longtemps et frappe plus fort : elle coûte environ deux fois plus de PV qu'à ×1. Le dragon a 120 PV × difficulté, et ses trois premiers souffles retirent chacun 5 % des PV max × difficulté.
- **Plus rentable** : l'or et l'XP de chaque rencontre et du dragon sont multipliés par difficulté^1,2 (×2 rapporte ×2,3). Au-dessus de ×1, le butin est aussi plus rare (+50 % de chance par point).
- **Les dégâts au wyrm font le butin** : chaque sort du duel fait monter un compteur de dégâts, coup de grâce compris. L'or, l'XP et la rareté de la pièce suivent ce chiffre. Un duel ordinaire (dix sorts normaux de ce niveau, sans bonus) donne 15 or, 25 XP et +50 % de chance pour la pièce, avant la difficulté et les bonus. Deux fois plus de dégâts donnent deux fois plus, jusqu'à 5 fois pour l'or et l'XP et +200 % pour la chance. Il faut donc plus de dégâts à haut niveau pour le même butin. La barre du wyrm résiste jusqu'à la fin de la réponse, mais le compteur compte tout.
- **Le record de dégâts** : le meilleur total d'un duel gagné est gardé dans la sauvegarde et affiché dans le Livre des requêtes. Une retraite ne compte pas.

Les monstres grandissent avec le niveau du mage plus vite que le niveau seul ne le rend fort : +40 % de PV et +45 % d'attaque par niveau. Le mage, sans équipement, a 60 PV, plus 14 par niveau. Une horde demande 2 à 4 sorts. Pour avancer sans KO, il faut de meilleures pièces (forge, boutique, butin du dragon), des sorts plus puissants (niveaux et pages de grimoire) et de bonnes améliorations.

## Rythme des combats et effort de Claude

**Les hordes reviennent pendant un outil qui dure.** Tant que Claude reste dans le même état (une longue commande Bash, un sous-agent qui travaille…), une nouvelle horde du même outil arrive toutes les 4 secondes. Au plus 5 hordes par état, la première comprise : après la 5e, le mage marche jusqu'à la prochaine action de Claude. Chaque horde qui revient rapporte moins d'or et d'XP :

| Horde | 1 (celle de l'outil) | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- |
| Or et XP | 100 % | 50 % | 35 % | 20 % | 10 % |

Une commande de 2 minutes rapporte donc au plus 2,15 hordes, pas 30. Une horde qui rapporte moins mord moins, dans la même proportion : les cinq hordes d'une longue commande blessent ensemble comme 2,15 hordes. Elles ne comptent pas comme des actions de Claude dans le Livre des requêtes (le journal les marque « vague 2/5 »…). Rien ne revient pour une lecture (coffre), une étape du plan (sanctuaire), une question posée à la personne (`AskUserQuestion`, plan à valider), pendant le duel contre le wyrm, ni quand l'aventure est en pause (même mise en pause au milieu d'une commande). Masquer la scène n'y change rien : les hordes se battent et comptent, seul le dessin est caché.

**L'effort de Claude compte dans la difficulté.** Le jeu lit l'effort de chaque étape de Claude et l'affiche en petit à côté de la difficulté (« effort élevé »). Il se compte toujours à partir de la difficulté mesurée au début du prompt, jamais en plus du précédent :

| Effort | Difficulté | Récompenses |
| --- | --- | --- |
| bas (`low`) | −10 % | or et XP suivent la difficulté : environ −15 % |
| moyen (`medium`) | inchangée | −5 % d'or |
| élevé (`high`) | inchangée | inchangées |
| très élevé (`xhigh`) | +10 % | environ +15 % d'or et d'XP, butin plus rare au-dessus de ×1 |
| max (`max`) | +20 % | environ +31 % d'or et d'XP, butin plus rare au-dessus de ×1 |

L'effort joue sur les hordes, les coffres, le wyrm et le bonus de victoire, comme le reste de la difficulté. Il n'est pas re-borné : un effort max au plafond peut dépasser ×3. Sans effort donné (modèle sans effort), la difficulté reste celle mesurée et rien ne s'affiche.

## Langue

Le jeu est en anglais, et en français quand l'ordinateur est réglé en français : il lit `LC_ALL`, `LC_MESSAGES` et `LANG`, puis, quand elles sont vides, `defaults read -g AppleLanguages` sur macOS. L'onglet Réglages la choisit (Automatique, Français, English) et garde ce choix pour toutes les sessions ; `/sorcery fr`, `/sorcery en` et `/sorcery auto` font la même chose. Les sauvegardes ne contiennent que des identifiants, jamais de texte : la langue n'y change rien.
