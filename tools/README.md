# Outils : le simulateur d'équilibrage

Joue des centaines de prompts fictifs avec le **vrai moteur** du jeu (`hooks/game.ts`) et sort un rapport : niveau, or, PV et KO prompt après prompt, et combien de prompts il faut pour atteindre les niveaux 10, 20, 30 et 50.

## Lancer

Node 22.18 ou plus (il lit le TypeScript tel quel), rien à installer :

```bash
node tools/simulate.mjs
```

Par défaut : 200 prompts, graines 1 à 5, les deux joueurs (sensé et passif) comparés, paliers de niveau cherchés sur 1000 prompts. Le résumé s'affiche dans le terminal ; le rapport est écrit dans `tools/out/rapport.html` (les données brutes dans `tools/out/resultats.json`). Le dossier `tools/out/` n'est pas suivi par git.

Options utiles :

```bash
node tools/simulate.mjs --prompts 500 --seeds 10 --player sense
```

| Option | Effet |
|---|---|
| `--prompts N` | prompts des courbes et des moyennes (200) |
| `--horizon N` | prompts joués pour les paliers de niveau (1000) |
| `--seeds 1,2,3` ou `--seeds 10` | graines (1 à 5) ; même graine, même résultat |
| `--player sense,passif` | joueur(s) : `sense`, `passif`, ou les deux |
| `--week N` | prompts par semaine d'usage (150) |
| `--weekfill N` | jauge hebdo atteinte en fin de semaine, en % (85) ; 30 = usage léger |
| `--interrupt P` | part des prompts coupés avant la réponse (0,04) |
| `--crystals P` | part des réflexions qui donnent un cristal de pensée (0,35) |
| `--no-autopotion` | le héros ne boit pas ses potions seul |
| `--out DOSSIER` | où écrire le rapport (`tools/out`) |

Pour comparer un réglage : lancer une fois, changer une constante dans `hooks/game.ts`, relancer avec `--out tools/out/apres`, ouvrir les deux rapports.

## Suivre l'équilibrage d'une version à l'autre

Après chaque changement de stats, de prix, de monstres ou de butin :

```bash
node tools/balance.mjs --label "1.8 · ce qui change"
```

La mesure (10 graines, toujours les mêmes prompts, les trois joueurs) s'ajoute à `tools/balance/mesures.json`, et la page `tools/out/equilibrage.html` se redessine avec l'avant et l'après. Un nom déjà pris est remplacé. `--page` redessine sans mesurer. Les fourchettes visées, une série par joueur, sont dans `tools/balance/cibles.json`.

- **La base est le joueur `moyen`** : il regarde le jeu un prompt sur six et l'oublie 20 prompts sur 60. `sense` et `passif` donnent les deux extrêmes.
- Une nouvelle façon de dépenser l'or doit être ajoutée à `moyen` et à `sense` (`sim/player.ts`), sinon la courbe ne bouge pas.
- Si le simulateur lui-même change, remesurer aussi les anciennes versions (`git archive <tag>`, puis y copier `tools/`), sinon elles ne se comparent plus.

## Comment c'est fait

| Fichier | Rôle |
|---|---|
| `sim/profile.ts` | **Le profil d'un prompt** : étapes, outils, durée, effort, réponse, et l'usage (semaine, contexte, tokens) qui monte au fil de la semaine et des sessions. Ne connaît pas les règles du jeu. |
| `sim/engine.ts` | **L'appel au moteur** : joue un prompt avec les fonctions de `game.ts` (`difficulty`, `restHeal`, `buildEvent`, `hurtHero`, `addItem`, `summonBoss`, `duelMove`, `finalize`), dans l'ordre où le mod les appelle. |
| `sim/player.ts` | **Le joueur** : ce que le moteur ne décide pas (améliorations, équipement, boutique). `sense` joue bien, `passif` prend la 1re amélioration et ne touche à rien. |
| `sim/run.ts` | La boucle sur les graines et les prompts, et le résumé chiffré. |
| `sim/report.ts` | Le rapport HTML (SVG en ligne, aucun lien externe, mode sombre). |
| `simulate.ts`, `simulate.mjs` | La commande ; `ts-resolve.mjs` laisse Node lire les imports sans extension du mod. |

Tests : `tests/simulate.test.ts` (lancés avec les autres par `claude plugin test .`), dont un **test de parité** qui joue le même prompt dans le vrai mod et dans le simulateur et compare la sauvegarde.

## Ce qui n'est pas un résultat

- **Les boss perdus** : le wyrm ne se perd pas au combat. Il est gagné quand Claude répond, perdu quand le prompt est coupé. Le taux vient donc de `--interrupt`, pas des règles.
- **Les choix du joueur** pèsent beaucoup (KO, vitesse des niveaux) : chaque résultat dit avec quel joueur il a été obtenu.
- **Les cristaux de pensée** soignent 4 % des PV max, mais le mod n'en donne que quand aucune animation n'attend. Le simulateur en donne pour 35 % des réflexions (`--crystals`), une estimation : avec 1 (à chaque réflexion), les KO sont environ 3 fois moins nombreux. À mesurer en vrai.
- Approximation : le renvoi du dragon quand un long texte précède des outils n'est pas simulé.

## Points d'extension (chantiers 1.5 et 1.6)

`hooks/register.tsx` n'a pas été touché : sa fonction `apply()` est **recopiée** (la colle, pas les formules) dans `sim/engine.ts`. Après chaque fusion qui change `apply()`, `duelTick()` ou les hooks, mettre `engine.ts` à jour ; le test de parité casse si les deux divergent sur un prompt simple.

- **Sorts** : rien à faire si les nouveaux sorts sont dans `SPELLS` / `BASES` (le moteur les tire lui-même). Un nouvel effet hors de `buildEvent` / `duelMove` se branche dans `engine.ts`.
- **Biomes** : si `buildEvent` prend un biome (ou le lit du `Quest`), le passer dans `takeEvent` ; si le biome dépend du prompt, l'ajouter au profil (`profile.ts`).
- **Ville** : les nouveaux achats et services sont des décisions du joueur : les ajouter à `sense` dans `player.ts` (et un joueur plus avare ou plus dépensier si utile). Une nouvelle phase entre deux prompts se joue dans `simulateSeed` (`run.ts`), après `player.between`.
- **Rythme (réapparition, effort)** : l'effort pèse sur la difficulté et les outils longs ramènent des vagues (`WAVES` dans `engine.ts` : Bash relevé dans de vraies sessions, le reste estimé). Une nouvelle règle de KO ou de réapparition dans `hurtHero` est prise d'office.
- **Nouvelles mesures** : ajouter le champ à `PromptRecord` (`engine.ts`), sa moyenne à `summarize` (`run.ts`) et, si besoin, une courbe à `CHARTS` (`report.ts`).

## Les aperçus du README

`node tools/apercus.mjs` redessine les images animées du README (`docs/*.svg` en français, `docs/*-en.svg` en anglais) avec le vrai code de la scène, en boucle. À relancer après un changement de dessin ou de texte.

`node tools/galerie.mjs` écrit `tools/out/galerie.html` : une page qui joue à la demande chaque monstre, chaque sort crié et les pages de grimoire, hors du jeu.
