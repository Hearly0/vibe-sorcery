// Un héros fabriqué au niveau voulu, pour les tests et les mesures. Le jeu n'y donne aucun accès.

import { addItem, BASES, baseById, choosePerk, equip, FORGE, heroMax, NEW_SAVE, perkOffer, rnd, SLOTS } from '../../hooks/game'
import { SPELLS } from '../../hooks/spells'
import type { Progress, Rarity } from '../../types'

/** What a hero of that level wears, more or less, once he has played his way there. */
const gearAt = (level: number): Rarity => (level < 8 ? 'commun' : level < 18 ? 'rare' : level < 35 ? 'epique' : 'legendaire')

/**
 * A made-up hero of level `n`, for the tests and the measures (never in the game): he goes through the real choices (one upgrade per level, the
 * pages of the spells he may know, a piece in each slot), so he is worth a real one.
 */
export function testHero(n: number, look: Progress['hero'] = 'sorcier'): Progress {
  let p: Progress = { ...NEW_SAVE, hero: look, potions: 10, gold: n * 200 }
  for (let level = 2; level <= n; level++) {
    p = { ...p, level, pending: p.pending + 1 }
    const offer = perkOffer(p)
    const pick = offer[Math.floor(rnd(level * 13 + 1) * offer.length)]
    p = pick ? choosePerk(p, pick.id).prog : { ...p, pending: 0 }
  }
  const rarity = gearAt(n)
  for (const slot of n < 3 ? [] : SLOTS) {
    const base = BASES.find(b => baseById(b.id)?.slot === slot.id)
    if (!base) continue
    const got = addItem(p, { uid: p.uid, base: base.id, rarity, ...(n >= 25 ? { plus: Math.min(FORGE.max, Math.floor((n - 15) / 10)) } : {}) })
    p = got.prog
    const last = p.bag[p.bag.length - 1]
    if (got.kept && last) p = equip(p, last.uid)
  }
  p = { ...p, pages: SPELLS.filter(s => (s.level ?? 1) <= n).flatMap(s => Array.from({ length: s.pages }, () => s.id)) }
  return { ...p, hp: heroMax(p) }
}
