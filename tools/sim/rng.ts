// Tirages du simulateur : une graine fixe donne toujours la même suite (mulberry32).
// Le moteur du jeu a ses propres tirages (rnd(), graines tirées de l'état) : celui-ci ne sert
// qu'à fabriquer les prompts fictifs et les décisions qui ne sont pas dans le moteur.

export type Rng = {
  /** Un nombre dans [0, 1). */
  next(): number
  /** Un entier entre lo et hi, bornes comprises. */
  int(lo: number, hi: number): number
  /** Vrai avec la probabilité p. */
  chance(p: number): boolean
  /** Une clé tirée selon ses poids. */
  pick<K extends string>(weights: Record<K, number>): K
}

export function makeRng(seed: number): Rng {
  let a = (seed * 2654435761) >>> 0 || 1
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    chance: p => next() < p,
    pick<K extends string>(weights: Record<K, number>): K {
      const keys = Object.keys(weights) as K[]
      const total = keys.reduce((n, k) => n + weights[k], 0)
      let r = next() * total
      for (const k of keys) {
        r -= weights[k]
        if (r < 0) return k
      }
      return keys[keys.length - 1] as K
    },
  }
}
