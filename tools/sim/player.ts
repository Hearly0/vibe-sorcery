// Le joueur : ce que le moteur ne décide pas seul, joué entre deux prompts.
// Le moteur ne choisit pas les améliorations, ne remplace pas une pièce portée par une meilleure
// (addItem ne remplit qu'un emplacement vide) et n'achète rien. Ces choix pèsent sur les KO et
// les niveaux : chaque résultat dit avec quel joueur il a été obtenu.
//
// POINT D'EXTENSION : la ville (nouveaux achats, services) ajoute ses décisions ici, dans
// `sense` (et un joueur plus avare ou plus dépensier si besoin) ; les fonctions d'achat elles-mêmes
// restent celles de game.ts.

import { rnd, buyOffer, shopOffers, buyPotion, choosePerk, equip, forge, forgeCost, perkOffer, rarityOf, sell, baseById, isWorn, heroMax, PRICES, BAG_MAX } from '../../hooks/game'
import type { Item, Progress, Quest } from '../../types'

export type Player = { id: string; label: string; between(q: Quest): Quest }

/** Ordre des améliorations pour un joueur qui veut tenir debout puis progresser. */
const PERK_ORDER = ['puissance', 'vitalite', 'armure', 'savoir', 'regen', 'alchimie', 'chance', 'avarice', 'portee']

function takePerks(p: Progress, order: (offer: string[]) => string | undefined): Progress {
  let prog = p
  for (let guard = 0; prog.pending > 0 && guard < 50; guard++) {
    const offer = perkOffer(prog).map(x => x.id)
    const id = order(offer)
    if (!id) break
    const r = choosePerk(prog, id)
    if (!r.ok) break
    prog = r.prog
  }
  return prog
}

/** Garde les PV dans la borne quand le max change (une pièce retirée, comme le fait le panneau). */
function keepHp(q: Quest, prog: Progress): Quest {
  return { ...q, prog, heroHp: Math.min(q.heroHp, heroMax(prog)) }
}

/** Joueur passif : prend la première amélioration proposée, ne touche ni au sac ni à la boutique. */
export const passif: Player = {
  id: 'passif',
  label: 'passif (1re amélioration proposée, ni équipement ni boutique)',
  between: q => keepHp(q, takePerks(q.prog, offer => offer[0])),
}

/** La rareté d'abord, la forge départage (une pièce +5 reste sous la rareté suivante). */
const rank = (it: Item) => rarityOf(it.rarity).mult + 0.01 * (it.plus ?? 0)

/** Pour chaque emplacement, porte la pièce la plus rare du sac. */
function wearBest(p: Progress): Progress {
  let prog = p
  for (const it of p.bag) {
    const b = baseById(it.base)
    if (!b) continue
    const cur = prog.bag.find(x => x.uid === prog.worn[b.slot])
    if (!cur || rank(it) > rank(cur)) prog = equip(prog, it.uid)
  }
  return prog
}

/** Joueur sensé : améliorations dans un ordre fixe, meilleure pièce portée, vend le surplus, garde 3 potions, achète à l'étal, forge. */
export const sense: Player = {
  id: 'sense',
  label: 'sensé (améliorations au choix, meilleure pièce portée, revente, 3 potions, étal, forge)',
  between: q => {
    let prog = takePerks(q.prog, offer => PERK_ORDER.find(id => offer.includes(id)) ?? offer[0])
    prog = wearBest(prog)
    // le sac se remplit : on vend ce qui n'est pas porté, en gardant de la place pour le butin
    if (prog.bag.length >= BAG_MAX - 4) prog = sell(prog, prog.bag.filter(x => !isWorn(prog, x.uid)).map(x => x.uid)).prog
    // trois potions d'avance
    while (prog.potions < 3 && prog.gold >= PRICES.potion) prog = buyPotion(prog).prog
    // l'étal : une pièce d'une rareté au-dessus de celle portée, s'il reste de quoi acheter 2 potions après
    shopOffers(prog).forEach((o, i) => {
      const slot = baseById(o.item.base)?.slot
      const cur = slot && prog.bag.find(x => x.uid === prog.worn[slot])
      if (o.sold || (cur && rarityOf(o.item.rarity).mult <= rarityOf(cur.rarity).mult) || prog.gold - o.price < 2 * PRICES.potion) return
      prog = wearBest(buyOffer(prog, i).prog)
    })
    // la forge : la pièce portée la moins chère à monter, s'il reste de quoi acheter 2 potions après
    for (let guard = 0; guard < 8; guard++) {
      const worn = prog.bag.filter(x => isWorn(prog, x.uid))
      const next = worn.map(it => ({ it, c: forgeCost(it) })).filter(x => x.c && prog.gold - x.c.price >= 2 * PRICES.potion)
      next.sort((a, b) => (a.c?.price ?? 0) - (b.c?.price ?? 0))
      const pick = next[0]
      if (!pick) break
      prog = forge(prog, pick.it.uid).prog
    }
    return keepHp(q, prog)
  },
}

/**
 * Joueur moyen, la base de l'équilibrage : il regarde le jeu un prompt sur six environ, et l'oublie
 * complètement 20 prompts sur 60 (il travaille). Entre deux visites, ni amélioration, ni équipement, ni potion.
 * Une visite : ses améliorations, sa meilleure pièce, 2 potions, un achat à l'étal s'il est meilleur, un niveau de forge.
 */
export const moyen: Player = {
  id: 'moyen',
  label: 'moyen (regarde le jeu un prompt sur six, l’oublie par périodes)',
  between: q => {
    const n = q.prog.prompts
    if (n % 60 >= 40 || rnd(n * 3 + 1) >= 1 / 6) return q
    let prog = wearBest(takePerks(q.prog, offer => offer[Math.floor(rnd(n + 7) * offer.length)] ?? offer[0]))
    if (prog.bag.length >= BAG_MAX - 4) prog = sell(prog, prog.bag.filter(x => !isWorn(prog, x.uid)).map(x => x.uid)).prog
    while (prog.potions < 2 && prog.gold >= PRICES.potion) prog = buyPotion(prog).prog
    const i = shopOffers(prog).findIndex(o => {
      const slot = baseById(o.item.base)?.slot
      const cur = slot && prog.bag.find(x => x.uid === prog.worn[slot])
      return !o.sold && prog.gold >= o.price && (!cur || rarityOf(o.item.rarity).mult > rarityOf(cur.rarity).mult)
    })
    if (i >= 0) prog = wearBest(buyOffer(prog, i).prog)
    const worn = prog.bag.filter(x => isWorn(prog, x.uid)).map(it => ({ it, c: forgeCost(it) })).filter(x => x.c && prog.gold >= x.c.price)
    worn.sort((a, b) => (a.c?.price ?? 0) - (b.c?.price ?? 0))
    if (worn[0]) prog = forge(prog, worn[0].it.uid).prog
    return keepHp(q, prog)
  },
}

export const PLAYERS: Record<string, Player> = { passif, sense, moyen }
