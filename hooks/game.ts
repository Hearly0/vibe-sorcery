import { dec, L, pc } from './i18n'
import { SHRINE_PAGE, addPage, basePower, drawFrom, faceOf, knownSpells, plainDamage, poolOf, readPages, rollPage, spellById, spellDamage } from './spells'
import type { Spell } from './spells'
import { BIOME_FOE_NAMES, BIOME_FOE_STATS, BIOME_SWARM, biomeFoe, SKY_LIGHT } from './biomes'
import { helpers, isSummon, LIGHT_DAMAGE } from './companion'
import { TOOL_FOE_NAMES, TOOL_FOE_STATS, TOOL_FOES, TOOL_SWARM, toolFoe } from './tool-foes'
import { effortName, effortPay } from './rhythm'
import type { Boss, Cast, Counters, Difficulty, EventKind, Foe, Fx, Item, Loot, MapEvent, Progress, Quest, Rarity, Run, Shop, Slot, SwarmFoe, Worn } from '../types'

// ── Random numbers: seeded, so a redraw never re-rolls ───────────────────────

export function rnd(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280
  return x - Math.floor(x)
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

// ── Spells: the tables and rules are in spells.ts ───────────────────────────

export { SPELLS, SCHOOLS, spellById } from './spells'
export type { School, Spell } from './spells'

/** How many monsters each kind of effect used to hit (1.4); each spell now has its own `area`. */
export const AREA: Record<Fx, number> = { orb: 1, bolt: 1, fire: 2, beam: 2, ice: 3, meteor: 3, void: 99 }

// ── Equipment: four slots, four rarities, three sets ─────────────────────────

export type SetId = 'compilateur' | 'lambda' | 'async'
/** A kind of equipment. `look` names its sprite in scene.ts (ITEM_ART): each piece has its own. */
export type Base = { id: string; name: string; slot: Slot; set: SetId; look: string[] }

export const SLOTS: { id: Slot; name: string }[] = [
  { id: 'arme', get name() { return L('Weapon', 'Arme') } },
  { id: 'tete', get name() { return L('Head', 'Tête') } },
  { id: 'corps', get name() { return L('Body', 'Corps') } },
  { id: 'bijou', get name() { return L('Jewel', 'Bijou') } },
]

export const SETS: Record<SetId, { name: string; two: string; four: string }> = {
  compilateur: {
    get name() { return L('Compiler', 'Compilateur') },
    get two() { return L('+20 max HP', '+20 PV max') },
    get four() { return L('monsters hit 30% softer', 'les monstres frappent 30 % moins fort') },
  },
  lambda: {
    get name() { return L('Arcana', 'Arcanes') },
    get two() { return L('+15% damage', '+15 % de dégâts') },
    get four() { return L('rare spells come out twice as often', 'les sorts rares sortent deux fois plus souvent') },
  },
  async: {
    name: 'Async',
    get two() { return L('+25% gold', '+25 % d’or') },
    get four() { return L('each spell hits one more monster', 'chaque sort touche un monstre de plus') },
  },
}

/** The first seven ids are the pieces of v1 (one of each), kept so old saves carry over. Since 1.5 they give stats only, no spell. */
export const BASES: Base[] = [
  { id: 'baton', get name() { return L('Runic Staff', 'Bâton runique') }, slot: 'arme', set: 'compilateur', look: ['baton'] },
  { id: 'capuche', get name() { return L('Watcher\'s Hood', 'Capuche du guetteur') }, slot: 'tete', set: 'compilateur', look: ['capuche'] },
  { id: 'cape', get name() { return L('Warden\'s Cloak', 'Cape du gardien') }, slot: 'corps', set: 'compilateur', look: ['cape'] },
  { id: 'grimoire', get name() { return L('Typed Grimoire', 'Grimoire typé') }, slot: 'bijou', set: 'compilateur', look: ['grimoire'] },
  { id: 'baguette', get name() { return L('Nameless Wand', 'Baguette sans nom') }, slot: 'arme', set: 'lambda', look: ['baguette'] },
  { id: 'chapeau', get name() { return L('Starry Hat', 'Chapeau étoilé') }, slot: 'tete', set: 'lambda', look: ['chapeau'] },
  { id: 'robe', get name() { return L('Curried Robe', 'Robe currifiée') }, slot: 'corps', set: 'lambda', look: ['robe'] },
  { id: 'orbe', get name() { return L('Eternal Orb', 'Orbe éternel') }, slot: 'bijou', set: 'lambda', look: ['orbe'] },
  { id: 'sceptre', get name() { return L('Async Scepter', 'Sceptre async') }, slot: 'arme', set: 'async', look: ['sceptre'] },
  { id: 'couronne', get name() { return L('Crown of Judgement', 'Couronne du jugement') }, slot: 'tete', set: 'async', look: ['couronne'] },
  { id: 'manteau', get name() { return L('Windwalker Coat', 'Manteau du vent') }, slot: 'corps', set: 'async', look: ['manteau'] },
  { id: 'amulette', get name() { return L('Oath Amulet', 'Amulette du serment') }, slot: 'bijou', set: 'async', look: ['amulette'] },
]

export const RARITIES: { id: Rarity; name: string; mult: number; weight: number; price: number; color: string }[] = [
  { id: 'commun', get name() { return L('Common', 'Commun') }, mult: 1, weight: 65, price: 5, color: 'gray' },
  { id: 'rare', get name() { return L('Rare', 'Rare') }, mult: 1.4, weight: 26, price: 15, color: 'cyan' },
  { id: 'epique', get name() { return L('Epic', 'Épique') }, mult: 1.9, weight: 8, price: 40, color: 'magenta' },
  { id: 'legendaire', get name() { return L('Legendary', 'Légendaire') }, mult: 2.6, weight: 1, price: 100, color: 'yellow' },
]

export const BAG_MAX = 20

export function baseById(id: string): Base | undefined {
  return BASES.find(b => b.id === id)
}
export function rarityOf(r: Rarity): (typeof RARITIES)[number] {
  return RARITIES.find(x => x.id === r) ?? (RARITIES[0] as (typeof RARITIES)[number])
}
export function slotName(s: Slot): string {
  return SLOTS.find(x => x.id === s)?.name ?? s
}

/** What a common piece adds, by slot (the rarity multiplies it): weapon % damage, head % luck, body HP, jewel % XP. */
export const SLOT_BONUS = { arme: 25, tete: 10, corps: 30, bijou: 10 } as const

/**
 * What each forge level adds, in points, whatever the rarity. Small on purpose: a piece forged
 * to the maximum stays below the same piece one rarity higher (checked in tests/pane.test.tsx).
 */
export const FORGE = { max: 5, arme: 1.5, tete: 0.7, corps: 2, bijou: 0.7 } as const

/** What one piece adds, by slot: weapon = damage, head = luck, body = HP, jewel = XP. */
export function itemStat(it: Item): { kind: 'dmg' | 'luck' | 'pv' | 'xp'; value: number; text: string } {
  const slot = baseById(it.base)?.slot ?? 'bijou'
  // one decimal at most: the small forge levels must all show
  const value = Math.round((Math.round(SLOT_BONUS[slot] * rarityOf(it.rarity).mult) + FORGE[slot] * (it.plus ?? 0)) * 10) / 10
  const v = Number.isInteger(value) ? `${value}` : dec(value)
  switch (slot) {
    case 'arme':
      return { kind: 'dmg', value, text: L(`+${v}% damage`, `+${v} % de dégâts`) }
    case 'tete':
      return { kind: 'luck', value, text: L(`+${v}% luck (gold, loot)`, `+${v} % de chance (or, butin)`) }
    case 'corps':
      return { kind: 'pv', value, text: L(`+${v} max HP`, `+${v} PV max`) }
    default:
      return { kind: 'xp', value, text: L(`+${v}% XP`, `+${v} % d’XP`) }
  }
}

/** A piece's name, with its forge level: "Runic Staff +2". */
export function itemName(it: Item): string {
  return (baseById(it.base)?.name ?? it.base) + (it.plus ? ` +${it.plus}` : '')
}

/** The items worn right now, slot by slot. */
export function wornItems(p: Pick<Progress, 'bag' | 'worn'>): Item[] {
  const out: Item[] = []
  for (const s of SLOTS) {
    const it = p.bag.find(x => x.uid === p.worn[s.id])
    if (it) out.push(it)
  }
  return out
}

export function isWorn(p: Pick<Progress, 'worn'>, uid: number): boolean {
  return uid > 0 && Object.values(p.worn).includes(uid)
}

/** How many pieces of each set are worn. */
export function setCounts(p: Pick<Progress, 'bag' | 'worn'>): Record<SetId, number> {
  const n: Record<SetId, number> = { compilateur: 0, lambda: 0, async: 0 }
  for (const it of wornItems(p)) {
    const b = baseById(it.base)
    if (b) n[b.set] += 1
  }
  return n
}

/** Everything the worn equipment adds, sets included. Fractions, except `pv`. */
export type Stats = { pv: number; dmg: number; luck: number; xp: number; gold: number; armor: number; rareTwice: boolean; area: number }

export function stats(p: Pick<Progress, 'bag' | 'worn'> & { perks?: Perks }): Stats {
  const s: Stats = { pv: 0, dmg: 0, luck: 0, xp: 0, gold: 0, armor: 0, rareTwice: false, area: 0 }
  for (const it of wornItems(p)) {
    const st = itemStat(it)
    if (st.kind === 'pv') s.pv += st.value
    else s[st.kind] += st.value / 100
  }
  const n = setCounts(p)
  if (n.compilateur >= 2) s.pv += 20
  if (n.compilateur >= 4) s.armor = 0.3
  if (n.lambda >= 2) s.dmg += 0.15
  if (n.lambda >= 4) s.rareTwice = true
  if (n.async >= 2) s.gold += 0.25
  if (n.async >= 4) s.area = 1
  // level-up upgrades
  const k = (id: string) => p.perks?.[id] ?? 0
  s.dmg += 0.1 * k('puissance')
  s.pv += 15 * k('vitalite')
  s.luck += 0.1 * k('chance')
  s.gold += 0.15 * k('avarice')
  s.xp += 0.15 * k('savoir')
  s.armor = Math.min(ARMOR_CAP, s.armor + 0.08 * k('armure'))
  s.area += k('portee')
  return s
}

// ── Level-up upgrades: at each level, choose 1 of 3 ──────────────────────────

export type Perks = Record<string, number>
/** `icon` is a pixel icon's id (miscIcon in icons.ts). */
export type Perk = { id: string; icon: string; name: string; text: string; max: number }
export const ARMOR_CAP = 0.6
export const PERKS: Perk[] = [
  { id: 'puissance', icon: 'sword', get name() { return L('Power', 'Puissance') }, get text() { return L('+10% damage', '+10 % de dégâts') }, max: 5 },
  { id: 'vitalite', icon: 'heart', get name() { return L('Vitality', 'Vitalité') }, get text() { return L('+15 max HP', '+15 PV max') }, max: 5 },
  { id: 'chance', icon: 'clover', get name() { return L('Luck', 'Chance') }, get text() { return L('+10% luck (better rarities)', '+10 % de chance (meilleures raretés)') }, max: 5 },
  { id: 'avarice', icon: 'coin', get name() { return L('Greed', 'Avarice') }, get text() { return L('+15% gold', '+15 % d’or') }, max: 5 },
  { id: 'savoir', icon: 'xp', get name() { return L('Knowledge', 'Savoir') }, get text() { return L('+15% XP', '+15 % d’XP') }, max: 5 },
  { id: 'armure', icon: 'shield', get name() { return L('Stoneking', 'Roi de pierre') }, get text() { return L('−8% damage taken', '−8 % de dégâts subis') }, max: 4 },
  { id: 'regen', icon: 'fire', get name() { return L('Deep Sleep', 'Sommeil profond') }, get text() { return L('+10% HP from the rest at each prompt', '+10 % de PV au repos de chaque prompt') }, max: 3 },
  { id: 'portee', icon: 'arrows', get name() { return L('Reach', 'Portée') }, get text() { return L('+1 target for every spell', '+1 cible pour chaque sort') }, max: 1 },
  { id: 'alchimie', icon: 'flask', get name() { return L('Alchemy', 'Alchimie') }, get text() { return L('+15% healing per potion', '+15 % de soin par potion') }, max: 3 },
]
export function perkById(id: string): Perk | undefined {
  return PERKS.find(x => x.id === id)
}
function stacks(p: { perks?: Perks }, id: string): number {
  return p.perks?.[id] ?? 0
}

/** The 3 upgrades offered for the next choice: fixed for a given level and choices taken, so it never changes under the player. */
export function perkOffer(p: Pick<Progress, 'level' | 'perks' | 'pending'>): Perk[] {
  const open = PERKS.filter(x => stacks(p, x.id) < x.max)
  const taken = Object.values(p.perks).reduce((a, b) => a + b, 0)
  const seed = (p.level - p.pending) * 31 + taken * 7 + 5
  const out: Perk[] = []
  for (let i = 0; i < 3 && open.length > 0; i++) {
    const j = Math.floor(rnd(seed + i * 13) * open.length)
    out.push(open.splice(j, 1)[0] as Perk)
  }
  return out
}

/** Takes one of the offered upgrades. */
export function choosePerk(p: Progress, id: string): { ok: boolean; prog: Progress } {
  if (p.pending <= 0 || !perkOffer(p).some(x => x.id === id)) return { ok: false, prog: p }
  const prog = { ...p, perks: { ...p.perks, [id]: stacks(p, id) + 1 }, pending: p.pending - 1 }
  // nothing left to offer: the remaining choices are dropped
  if (perkOffer(prog).length === 0) prog.pending = 0
  return { ok: true, prog }
}

/** What a potion heals, as a fraction of max HP. */
export function potionHeal(p: { perks?: Perks }): number {
  return 0.5 + 0.15 * stacks(p, 'alchimie')
}

/** The sprite features of the worn equipment (the ids the hero drawing knows). */
export function looks(p: Pick<Progress, 'bag' | 'worn'>): string[] {
  return wornItems(p).flatMap(it => baseById(it.base)?.look ?? [])
}

// ── Spells the hero knows: by level and grimoire pages (never from equipment) ─

/** What the spells need of the save: the level, the pages found, and the gear for the set bonuses. */
type Caster = Pick<Progress, 'level' | 'bag' | 'worn'> & { pages?: string[]; perks?: Perks }

/** The spells the hero can cast: learned by level, or with all of their grimoire pages. */
export function ownedSpells(p: Pick<Progress, 'level'> & { pages?: string[] }): Spell[] {
  return knownSpells(p.level, p.pages)
}

/** The spells in the draw, each with its % chance: every spell known. */
export function spellPool(p: Caster): { spell: Spell; chance: number }[] {
  return poolOf(ownedSpells(p), stats(p).rareTwice)
}

/** Weighted draw: r in [0, 1). Uses the same weights as the shown chances. */
export function drawSpell(p: Caster, r: number): { spell: Spell; chance: number } {
  return drawFrom(spellPool(p), r)
}

/** A chest's grimoire page goes into the save (at once, like a piece of equipment). */
export function takePage(p: Progress, page: MapEvent['page']): Progress {
  return page ? { ...p, pages: addPage(p.pages, page.spell) } : p
}

/** The hero's max HP without gear nor upgrades: a base, and what each level adds (his bag of HP must keep up with the bites, GROW_ATK). */
export const HP_BASE = 60
export const HP_LEVEL = 14

/** The hero's base damage: level, then weapon, Arcana set and Power upgrade (spells.ts, basePower). */
export function heroPower(p: Pick<Progress, 'level' | 'bag' | 'worn'> & { perks?: Perks }): number {
  return basePower(p.level, stats(p).dmg)
}
export function heroMax(p: Pick<Progress, 'level' | 'bag' | 'worn'> & { perks?: Perks }): number {
  return HP_BASE + p.level * HP_LEVEL + stats(p).pv
}
/** XP for the next level: it grows a bit faster than the level, so levels stay worth a few prompts each. */
export function xpNeeded(level: number): number {
  return Math.round(100 * level ** 1.3)
}

// ── Finding, wearing and selling equipment ───────────────────────────────────

/** The weight of each rarity: luck multiplies every rarity but the common one. The merchant never sells a legendary piece. */
function rarityWeights(luck: number, stall = false): number[] {
  return RARITIES.map(r => (r.id === 'commun' ? r.weight : stall && r.id === 'legendaire' ? 0 : r.weight * (1 + luck)))
}

/** The % chance of each rarity, as the shop shows it (the same weights as the draw); `stall`: at the merchant's. */
export function rarityOdds(luck = 0, stall = false): { id: Rarity; pct: number }[] {
  const w = rarityWeights(luck, stall)
  const total = w.reduce((a, b) => a + b, 0)
  return RARITIES.map((r, i) => ({ id: r.id, pct: ((w[i] ?? 0) / total) * 100 }))
}

/** "65%", "1.3%" ("65 %", "1,3 %" in French): one decimal under 10 %. */
export function pctText(v: number): string {
  return pc(v >= 10 ? `${Math.round(v)}` : dec(v))
}

/** Rolls a new piece: any of the 12 kinds, rarer with luck (`bonus` adds to it); `stall`: for sale at the merchant's, never legendary. */
export function rollItem(p: Progress, seed: number, bonus = 0, stall = false): Item {
  const base = BASES[Math.floor(rnd(seed) * BASES.length)] ?? (BASES[0] as Base)
  const weights = rarityWeights(stats(p).luck + bonus, stall)
  let pick = rnd(seed + 1) * weights.reduce((a, b) => a + b, 0)
  let rarity: Rarity = 'commun'
  for (let i = 0; i < RARITIES.length; i++) {
    pick -= weights[i] ?? 0
    if (pick < 0) {
      rarity = (RARITIES[i] as (typeof RARITIES)[number]).id
      break
    }
  }
  return { uid: p.uid, base: base.id, rarity }
}

/** Puts a found item in the bag (worn at once if its slot is empty); a full bag sells it. */
export function addItem(p: Progress, it: Item): { prog: Progress; kept: boolean; gold: number } {
  const item = { ...it, uid: p.uid }
  const b = baseById(item.base)
  if (!b) return { prog: p, kept: false, gold: 0 }
  if (p.bag.length >= BAG_MAX) {
    const gold = rarityOf(item.rarity).price
    return { prog: { ...p, uid: p.uid + 1, gold: p.gold + gold }, kept: false, gold }
  }
  const worn = p.worn[b.slot] === 0 ? { ...p.worn, [b.slot]: item.uid } : p.worn
  return { prog: { ...p, bag: [...p.bag, item], worn, uid: p.uid + 1 }, kept: true, gold: 0 }
}

export function equip(p: Progress, uid: number): Progress {
  const it = p.bag.find(x => x.uid === uid)
  const b = it && baseById(it.base)
  if (!b) return p
  return { ...p, worn: { ...p.worn, [b.slot]: uid } }
}

export function unequip(p: Progress, uid: number): Progress {
  const worn = { ...p.worn }
  for (const s of SLOTS) if (worn[s.id] === uid) worn[s.id] = 0
  return { ...p, worn }
}

/** Sells pieces that are not worn. */
export function sell(p: Progress, uids: readonly number[]): { prog: Progress; gold: number } {
  const gone = p.bag.filter(x => uids.includes(x.uid) && !isWorn(p, x.uid))
  const gold = gone.reduce((n, x) => n + rarityOf(x.rarity).price, 0)
  return { prog: { ...p, bag: p.bag.filter(x => !gone.includes(x)), gold: p.gold + gold, count: { ...p.count, sold: p.count.sold + gone.length } }, gold }
}

// ── The shop: spending gold ──────────────────────────────────────────────────

export const PRICES = { potion: 25, chest: 50, reroll: 15 }

/** A piece on the stall costs four times what it sells for. */
export function buyPrice(r: Rarity): number {
  return rarityOf(r).price * 4
}

/** The price of a forge level: twice the sell price for +1, four times for +2, up to ten times for +5. */
export function forgePrice(r: Rarity, to: number): number {
  return rarityOf(r).price * 2 * to
}

/** The forge's next level for a piece (+1 to +5); undefined at the maximum. It never changes the rarity. */
export function forgeCost(it: Item): { to: number; price: number } | undefined {
  const to = (it.plus ?? 0) + 1
  return to <= FORGE.max ? { to, price: forgePrice(it.rarity, to) } : undefined
}

/** The stall of the current prompt (a new prompt brings a new one). */
export function shopNow(p: Progress): Shop {
  return p.shop.prompt === p.prompts ? p.shop : { prompt: p.prompts, roll: 0, sold: [] }
}

/** Three pieces for sale, rolled from the prompt number: the same until bought or refreshed. */
export function shopOffers(p: Progress): { item: Item; price: number; sold: boolean }[] {
  const sh = shopNow(p)
  return [0, 1, 2].map(i => {
    // rolled at the plain odds (no luck), so the shown % is the real one and equipment does not change the stall
    const item = rollItem({ ...p, worn: NO_WORN, perks: {} }, 7001 + p.prompts * 97 + sh.roll * 13 + i * 5, 0, true)
    return { item: { ...item, uid: 0 }, price: buyPrice(item.rarity), sold: sh.sold.includes(i) }
  })
}

export type Buy = { prog: Progress; ok: boolean; why: string; item?: Item }

function pay(p: Progress, price: number): string {
  if (p.gold < price) return L(`${price - p.gold} gold short`, `il manque ${price - p.gold} or`)
  return ''
}

/** Buys a piece from the stall: it goes to the bag (worn at once if its slot is empty). */
export function buyOffer(p: Progress, i: number): Buy {
  const o = shopOffers(p)[i]
  const sh = shopNow(p)
  if (!o || o.sold) return { prog: p, ok: false, why: L('already sold', 'déjà vendu') }
  const why = pay(p, o.price) || (p.bag.length >= BAG_MAX ? L('the bag is full', 'le sac est plein') : '')
  if (why) return { prog: p, ok: false, why }
  const got = addItem({ ...p, gold: p.gold - o.price, shop: { ...sh, sold: [...sh.sold, i] }, count: spend(p.count, o.price, { items: 1 }) }, o.item)
  return { prog: got.prog, ok: true, why: '', item: got.prog.bag[got.prog.bag.length - 1] }
}

/** A mystery chest: any piece, any rarity (luck helps). */
export function buyChest(p: Progress): Buy {
  const why = pay(p, PRICES.chest) || (p.bag.length >= BAG_MAX ? L('the bag is full', 'le sac est plein') : '')
  if (why) return { prog: p, ok: false, why }
  const item = rollItem(p, 9001 + p.uid * 31 + p.prompts)
  const got = addItem({ ...p, gold: p.gold - PRICES.chest, count: spend(p.count, PRICES.chest, { items: 1 }) }, item)
  return { prog: got.prog, ok: true, why: '', item: got.prog.bag[got.prog.bag.length - 1] }
}

export function buyPotion(p: Progress): Buy {
  const why = pay(p, PRICES.potion)
  if (why) return { prog: p, ok: false, why }
  return { prog: { ...p, gold: p.gold - PRICES.potion, potions: p.potions + 1, count: spend(p.count, PRICES.potion, { potBought: 1 }) }, ok: true, why: '' }
}

/** Counts gold spent at the shop, and what it bought. */
function spend(c: Counters, price: number, add: Partial<Record<'items' | 'forged' | 'potBought', number>>): Counters {
  return { ...c, spent: c.spent + price, items: c.items + (add.items ?? 0), forged: c.forged + (add.forged ?? 0), potBought: c.potBought + (add.potBought ?? 0) }
}

/** A new stall for a few coins. */
export function rerollShop(p: Progress): Buy {
  const why = pay(p, PRICES.reroll)
  if (why) return { prog: p, ok: false, why }
  const sh = shopNow(p)
  return { prog: { ...p, gold: p.gold - PRICES.reroll, shop: { ...sh, roll: sh.roll + 1, sold: [] }, count: spend(p.count, PRICES.reroll, {}) }, ok: true, why: '' }
}

/** The forge: the same piece, one level higher (+1 to +5). A better rarity has to be found or bought. */
export function forge(p: Progress, uid: number): Buy {
  const it = p.bag.find(x => x.uid === uid)
  const c = it && forgeCost(it)
  if (!it || !c) return { prog: p, ok: false, why: L('already at the maximum', 'déjà au maximum') }
  const why = pay(p, c.price)
  if (why) return { prog: p, ok: false, why }
  const up = { ...it, plus: c.to }
  return { prog: { ...p, gold: p.gold - c.price, bag: p.bag.map(x => (x.uid === uid ? up : x)), count: spend(p.count, c.price, { forged: 1 }) }, ok: true, why: '', item: up }
}

// ── Difficulty ───────────────────────────────────────────────────────────────

export const NEUTRAL: Difficulty = { mult: 1, week: 0, context: 0, input: 0, light: false, main: 'unmeasured' }

/** The difficulty's terms: base, weights, the light-context bonus and the bounds. */
export const DIFF = { base: 1, week: 1, context: 0.8, input: 0.5, light: 0.1, min: 0.8, max: 3 }

/**
 * Difficulté = 1 + 1 × semaine + 0,8 × contexte + 0,5 × entrée − 0,1 si contexte léger
 *   semaine  : part de la limite hebdomadaire consommée (0 à 1)
 *   contexte : remplissage de la fenêtre de contexte (0 à 1)
 *   entrée   : tokens envoyés à chaque requête, rapportés à 200 000 (0 à 1)
 *   contexte léger : moins de 25 % de la fenêtre utilisée
 * Bornée entre ×0,8 et ×3. Exemples : session fraîche ≈ ×1 ; semaine 40 %, contexte 62 % ≈ ×1,9.
 * Elle rend les monstres et le dragon plus forts, et multiplie d'autant l'or et l'XP gagnés.
 */
export function difficulty(u: { week?: number; context?: number; tokens?: number }): Difficulty {
  const week = clamp((u.week ?? 0) / 100, 0, 1)
  const context = clamp((u.context ?? 0) / 100, 0, 1)
  const input = clamp((u.tokens ?? 0) / 200_000, 0, 1)
  const light = u.context !== undefined && u.context < 25
  const mult = Math.round(clamp(DIFF.base + DIFF.week * week + DIFF.context * context + DIFF.input * input - (light ? DIFF.light : 0), DIFF.min, DIFF.max) * 100) / 100
  const terms: [number, string][] = [
    [DIFF.week * week, `week:${Math.round(week * 100)}`],
    [DIFF.context * context, `context:${Math.round(context * 100)}`],
    [DIFF.input * input, `input:${Math.round((u.tokens ?? 0) / 1000)}`],
  ]
  terms.sort((a, b) => b[0] - a[0])
  const top = terms[0]
  let main = top && top[0] >= 0.05 ? top[1] : 'light'
  if (u.week === undefined && u.context === undefined && u.tokens === undefined) main = 'none'
  else if (light && mult < 1) main = `light:${Math.round(context * 100)}`
  return { mult, week, context, input, light, main, ...(u.tokens !== undefined ? { tokens: u.tokens } : {}) }
}

/** What is shown next to the difficulty: the input tokens (what the player controls most), or what weighs most when they are not measured. */
export function diffLabel(d: Pick<Difficulty, 'main' | 'tokens' | 'effort'>): string {
  // Claude's effort, when known, rides along in small (rhythm.ts)
  const effort = d.effort ? ` · ${effortName(d.effort)}` : ''
  if (d.tokens === undefined) return diffMain(d) + effort
  const n = d.tokens < 1000 ? `${d.tokens}` : d.tokens < 10_000 ? `${dec(Math.round(d.tokens / 100) / 10)}k` : `${Math.round(d.tokens / 1000)}k`
  return L(`${n} input tokens`, `${n} tokens en entrée`) + effort
}

/** What weighs most in the difficulty, worded in the current language (`main` is a code). */
export function diffMain(d: Pick<Difficulty, 'main'>): string {
  const [k, v = ''] = d.main.split(':')
  switch (k) {
    case 'unmeasured':
      return L('not measured yet', 'pas encore mesurée')
    case 'none':
      return L('no measure', 'pas de mesure')
    case 'light':
      return v ? L(`light context ${pc(v)}`, `contexte léger ${pc(v)}`) : L('light context', 'contexte léger')
    case 'week':
      return L(`week ${pc(v)}`, `semaine ${pc(v)}`)
    case 'context':
      return L(`context ${pc(v)}`, `contexte ${pc(v)}`)
    case 'input':
      return L(`input ${v}k`, `entrée ${v}k`)
    default:
      // a state from an older version kept its words
      return d.main
  }
}

// ── Map events ───────────────────────────────────────────────────────────────

export const FOE_STATS: Record<Foe, { hp: number; atk: number; gold: number }> = {
  slime: { hp: 18, atk: 4, gold: 2 },
  bat: { hp: 14, atk: 3, gold: 1 },
  bug: { hp: 26, atk: 5, gold: 3 },
  ghost: { hp: 32, atk: 6, gold: 4 },
  golem: { hp: 46, atk: 8, gold: 6 },
  ...BIOME_FOE_STATS,
  ...TOOL_FOE_STATS,
}

/** How many monsters a swarm of each kind holds (they share one monster's HP). */
export const SWARM: Record<Foe, [number, number]> = { bat: [3, 5], slime: [2, 4], bug: [2, 3], ghost: [1, 3], golem: [1, 2], ...BIOME_SWARM, ...TOOL_SWARM }

/** The monster a tool brings: one of Claude's other tools (tool-foes.ts: agents, connectors, git, tests, rm…), or a classic one. `input` is the call's arguments (Bash's command). */
export function foeFor(tool: string, input?: unknown): Foe {
  const own = toolFoe(tool, input)
  if (own) return own
  // sending someone to work brings a familiar on the mage's side: only a small swarm against him
  if (tool === 'Bash' || /terminal/.test(tool) || isSummon(tool)) return 'slime'
  if (/^(Grep|Glob|ToolSearch)$|search|find/i.test(tool)) return 'bat'
  if (/^(Edit|Write|NotebookEdit)$/.test(tool)) return 'bug'
  if (/Web|firecrawl|Browser|navigate|chrome/i.test(tool)) return 'ghost'
  return 'golem'
}

export function kindFor(tool: string): EventKind {
  if (/update_plan|TodoWrite/.test(tool)) return 'shrine'
  if (tool === 'Read' || /read_file|get_page_text|read_page/.test(tool)) return 'chest'
  return 'foe'
}

export function shortTool(tool: string): string {
  return tool.startsWith('mcp__') ? (tool.split('__').pop() ?? tool) : tool
}

/** Heals, as a share of max HP: a plan step's shrine, a thought's crystal. */
export const SHRINE_HEAL = 0.1
export const THOUGHT_HEAL = 0.04
/** How much stronger monsters get at each level of the hero: their HP, their attack. */
export const GROW_HP = 0.4
export const GROW_ATK = 0.45
/** All monster attacks, scaled; their HP, scaled (a swarm takes 2 to 4 spells, more with weak spells). */
export const ATK = 0.28
export const FOE_HP = 1.2
/** Spells the hero casts at a swarm before it flees. */
export const MAX_CASTS = 4
/** How hard the difficulty hits: monster HP and attack are each multiplied by mult^HP_POW and mult^ATK_POW. */
export const HP_POW = 1
export const ATK_POW = 0.35
/** What a knock-out costs: this share of the prompt's gold and of its XP. */
export const KO_GOLD = 0.6
export const KO_XP = 0.5
/** Rarity bonus a drop gets per point of difficulty above ×1. */
export const DIFF_LUCK = 0.5

/** What the difficulty does to the rewards: gold and XP are multiplied by mult^REWARD_POW. */
export function reward(mult: number): number {
  return Math.round(mult ** REWARD_POW * 100) / 100
}
/** Rewards grow faster than the difficulty: ×2 pays ×2.3. */
export const REWARD_POW = 1.2

/** Share of a monster's attack the swarm lands on arrival, before the first spell. */
export const AMBUSH = 0.4

/** Splits `total` HP into `n` parts that add up to it exactly. */
export function splitHp(total: number, n: number): number[] {
  const each = Math.floor(total / n)
  return Array.from({ length: n }, (_, i) => (i === 0 ? total - each * (n - 1) : each))
}

/** Builds what happens when the hero meets something on the map. Everything is rolled here; the scene only draws. */
/** `own` is the tool's monster, resolved from its arguments when it was called (foeFor); without it, from the name alone. */
export function buildEvent(q: Quest, kind: EventKind, tool: string, label: string, at: number, speed: number, own?: Foe): MapEvent {
  const seed = q.nonce * 7 + q.steps * 13
  const mult = q.diff.mult
  const p = q.prog
  const st = stats(p)
  const base: MapEvent = { kind, foe: 'slime', label, casts: [], foeHp: 0, foes: [], kills: 0, killed: true, hurt: 0, gold: 0, xp: 0, potion: false, item: null, at, speed }
  const max = heroMax(p)
  const luck = st.luck + DIFF_LUCK * Math.max(0, mult - 1)
  if (kind === 'shrine') {
    const page = rollPage(p.level, p.pages, rnd(seed + 7), rnd(seed + 8), SHRINE_PAGE)
    return { ...base, ...(page ? { page } : {}), hurt: -Math.round(max * SHRINE_HEAL), xp: Math.round(4 * reward(mult)) }
  }
  if (kind === 'thought') return { ...base, hurt: -Math.round(max * THOUGHT_HEAL), xp: Math.round(2 * reward(mult)) }
  if (kind === 'chest') {
    const d = drawSpell(p, rnd(seed))
    const cast: Cast = { spell: d.spell.id, chance: d.chance, damage: 0 }
    const item = rnd(seed + 5) < 0.15 * (1 + st.luck) ? rollItem(p, seed + 6, luck - st.luck) : null
    // a grimoire page, for a spell not learned yet (new seeds: the rest of the chest rolls as before)
    const page = rollPage(p.level, p.pages, rnd(seed + 7), rnd(seed + 8))
    return { ...base, ...(page ? { page } : {}), casts: [cast], gold: Math.floor((4 + Math.floor(rnd(seed + 1) * 6)) * (1 + st.gold) * reward(mult) + rnd(seed + 98)), xp: Math.round(3 * reward(mult)), potion: rnd(seed + 2) < 0.2, item }
  }

  // A swarm: several small monsters that share one monster's HP.
  // in a themed biome, two swarms in three are its own monsters (biomes.ts);
  // the monsters of Claude's other tools come out wherever the road runs (tool-foes.ts)
  const mine = own ?? foeFor(tool)
  const foe = ((TOOL_FOES as readonly Foe[]).includes(mine) ? undefined : biomeFoe(q.biome, rnd(seed + 30), rnd(seed + 31))) ?? mine
  const fs = FOE_STATS[foe]
  // monsters grow with the hero faster than his level alone makes him stronger: gear, spells and upgrades make up the gap
  const grow = 1 + GROW_HP * (p.level - 1)
  const bites = ATK * (1 + GROW_ATK * (p.level - 1))
  // the difficulty makes them both tougher and harder-hitting: what a swarm costs grows with its square
  const foeHp = Math.round(fs.hp * FOE_HP * mult ** HP_POW * grow)
  const m = mult ** ATK_POW
  const [lo, hi] = SWARM[foe]
  const n = Math.min(foeHp, lo + Math.floor(rnd(seed + 4) * (hi - lo + 1)))
  const left = splitHp(foeHp, n)
  const foes: SwarmFoe[] = left.map(max => ({ max, dies: -1 }))
  const casts: Cast[] = []
  let hurt = 0
  let raw = 0
  // what the monsters' last attack added (a Git spell cancels it)
  let last = 0
  const roundAt = rnd(seed + 99)
  // the familiars throw their light first: it wounds, the mage finishes (companion.ts)
  const helps = helpers(q).flatMap((mate, i) => {
    const target = i % n
    const damage = Math.min((left[target] ?? 0) - 1, Math.max(1, Math.round(heroPower(p) * LIGHT_DAMAGE)))
    if (damage < 1) return []
    left[target] = (left[target] ?? 0) - damage
    return [{ mate: mate.id, target, damage }]
  })
  const alive = () => left.flatMap((h, i) => (h > 0 ? [i] : []))
  for (let i = 0; i < MAX_CASTS && alive().length > 0; i++) {
    const d = drawSpell(p, rnd(seed + 10 + i))
    const sp = d.spell
    const damage = spellDamage(heroPower(p), sp, rnd(seed + 20 + i))
    const area = sp.area + st.area
    const targets: number[] = []
    const hits: number[] = []
    if (sp.undo) raw -= last
    if (sp.area <= 1) {
      // a single-target spell goes through: what one monster does not need hits the next
      let rest = damage
      for (const j of alive()) {
        if (rest <= 0) break
        const take = Math.min(left[j] ?? 0, rest)
        left[j] = (left[j] ?? 0) - take
        rest -= take
        targets.push(j)
        hits.push(take)
      }
    } else {
      for (const j of alive().slice(0, area)) {
        left[j] = (left[j] ?? 0) - damage
        targets.push(j)
        hits.push(damage)
      }
    }
    for (const j of targets) {
      const f = foes[j]
      if (f && f.dies < 0 && (left[j] ?? 0) <= 0) f.dies = i
    }
    // the survivors strike back, as hard as their share of the swarm (a bit more: they bite from all sides);
    // and the swarm always lands a first bite as it rushes in, however fast it falls
    const standing = alive().length
    // a Git spell cast first cancels the bite of the arrival itself
    const bite = i === 0 && !sp.undo ? AMBUSH * fs.atk * m * bites : 0
    // rounded on the running total with a random threshold: fair on average, so a few % of armor still
    // count on bites of a few HP (−8 % of 9 would round back to 9 every time)
    last = (bite + (standing > 0 ? fs.atk * m * bites * Math.min(1, (1.25 * standing) / n) : 0)) * (1 - st.armor)
    // a forbidden spell burns the hero too
    raw += last + (sp.backlash ?? 0) * max
    const h = Math.floor(raw + roundAt) - hurt
    hurt += h
    casts.push({ spell: sp.id, ...faceOf(sp, SKY_LIGHT[q.biome?.id ?? 'default'], rnd(seed + 140 + i)), chance: d.chance, damage, targets, hits, hurt: h })
  }
  const kills = foes.filter(f => f.dies >= 0).length
  const share = kills / n
  return {
    ...base,
    foe,
    ...(helps.length > 0 ? { helps } : {}),
    casts,
    foeHp,
    foes,
    kills,
    killed: kills === n,
    hurt,
    // a few coins a swarm: a fair random rounding keeps a +15 % gold bonus worth +15 %
    gold: Math.floor((fs.gold + Math.floor(rnd(seed + 3) * 3)) * share * (1 + st.gold) * reward(mult) + rnd(seed + 98)),
    xp: Math.max(1, Math.round((fs.hp / 3) * share * (1 + st.xp) * reward(mult))),
  }
}

/** The Settings switch: below 30 % HP the hero drinks a potion alone (on by default). Off, he keeps them for the player. */
let autoPotion = true
export function setAutoPotion(on: boolean): void {
  autoPotion = on
}

/** Applies damage or healing to the hero; a knock-out gets back up at 40 %, then drinks a potion if the setting allows. */
export function hurtHero(q: Quest, hurt: number): { heroHp: number; potions: number; ko: number } {
  const max = heroMax(q.prog)
  let heroHp = clamp(q.heroHp - hurt, 0, max)
  let potions = q.prog.potions
  let ko = 0
  if (heroHp <= 0) {
    ko = 1
    heroHp = Math.round(max * 0.4)
  }
  if (autoPotion && heroHp < max * 0.3 && potions > 0) {
    potions -= 1
    heroHp = Math.min(max, heroHp + Math.round(max * potionHeal(q.prog)))
  }
  return { heroHp, potions, ko }
}

/** HP no longer refill between prompts: a new prompt only rests the hero for 20 % of his max. */
export const REST = 0.2
export function restHeal(q: Pick<Quest, 'heroHp' | 'prog'>): number {
  const max = heroMax(q.prog)
  return Math.max(0, Math.min(max, q.heroHp + Math.round(max * (REST + 0.1 * stacks(q.prog, 'regen')))) - q.heroHp)
}

// ── End of a prompt: the loot ────────────────────────────────────────────────

export function freshRun(prompt: number): Run {
  return { prompt, gold: 0, xp: 0, kills: 0, chests: 0, shrines: 0, thoughts: 0, potions: 0, events: 0, ko: 0, found: [], sold: 0 }
}

export function finalize(q: Quest, win: boolean, at: number): { prog: Progress; loot: Loot } {
  const { run, diff } = q
  const st = stats(q.prog)
  // the wyrm pays for the damage dealt to it, the final blow included
  const dealt = win && q.boss ? finishBoss(q.boss, q).dealt : undefined
  const pay = wyrmPay(q, dealt)
  let gold = run.gold + (win ? pay.gold : 0)
  let xp = run.xp + (win ? pay.xp : 0)
  if (run.ko > 0) {
    gold = Math.round(gold * (1 - KO_GOLD))
    xp = Math.round(xp * (1 - KO_XP))
  }
  if (!win) xp = Math.round(xp * 0.5)

  // the dragon drops a piece (luckier than a chest); never more than 3 prompts without one
  const chance = clamp((0.3 + 0.1 * run.chests + 0.1 * run.shrines) * (1 + st.luck), 0, 0.9)
  // a knock-out during the prompt costs the dragon's piece: potions are what keep the hero standing
  const drop = win && run.ko === 0 && (rnd(q.nonce * 31 + run.prompt) < chance || q.prog.pity >= 2)
  let prog: Progress = q.prog
  const items = [...run.found]
  let sold = run.sold
  if (drop) {
    const got = addItem(prog, rollItem(prog, q.nonce * 17 + run.prompt, pay.luck))
    prog = got.prog
    sold += got.gold
    const last = prog.bag[prog.bag.length - 1]
    if (got.kept && last) items.push(last)
  }

  let level = prog.level
  let pool = prog.xp + xp
  while (pool >= xpNeeded(level)) {
    pool -= xpNeeded(level)
    level += 1
  }
  prog = {
    ...prog,
    level,
    xp: pool,
    gold: prog.gold + gold,
    prompts: Math.max(prog.prompts, run.prompt),
    kills: prog.kills + run.kills,
    bosses: prog.bosses + (win ? 1 : 0),
    ...(dealt === undefined ? {} : { best: Math.max(prog.best ?? 0, dealt) }),
    pity: drop ? 0 : prog.pity + 1,
    count: rollUp(prog.count, run, { gold, win, items: items.length }),
    // one upgrade to choose per level gained (none once every upgrade is maxed)
    pending: perkOffer(prog).length > 0 ? prog.pending + (level - prog.level) : 0,
  }
  const loot: Loot = { prompt: run.prompt, win, gold, xp, potions: run.potions, items, sold, levelUp: level > q.prog.level, level, ko: run.ko, kills: run.kills, diff, ...(run.pages?.length ? { pages: run.pages } : {}), ...(dealt === undefined ? {} : { wyrm: { dealt, gold: pay.gold, xp: pay.xp, before: q.prog.best ?? 0 } }), at }
  return { prog, loot }
}

// ── The stats book: counters rolled up at the end of each prompt ─────────────

/** Adds what a prompt gathered to the book's counters. */
function rollUp(c: Counters, run: Run, end: { gold: number; win: boolean; items: number }): Counters {
  const swarms = Math.max(0, run.events - run.chests - run.shrines - run.thoughts)
  return {
    ...c,
    actions: c.actions + swarms + run.chests + run.shrines,
    swarms: c.swarms + swarms,
    chests: c.chests + run.chests,
    shrines: c.shrines + run.shrines,
    thoughts: c.thoughts + run.thoughts,
    gold: c.gold + end.gold,
    ko: c.ko + run.ko,
    retreats: c.retreats + (end.win ? 0 : 1),
    items: c.items + end.items,
    potFound: c.potFound + run.potions,
  }
}

/** Everything the stats book shows, with the prompt in progress counted in (it rolls up at its end). */
export type Book = Counters & { prompts: number; kills: number; bosses: number; drunk: number; live: boolean }

export function book(q: Pick<Quest, 'prog' | 'run'>): Book {
  const p = q.prog
  // the prompt in progress has not been rolled up yet while its number is ahead of the save's
  const live = q.run.prompt > p.prompts
  const c = live ? rollUp(p.count, q.run, { gold: q.run.gold, win: true, items: q.run.found.length }) : p.count
  const drunk = Math.max(0, c.potBase + c.potFound + c.potBought - p.potions)
  return { ...c, prompts: live ? q.run.prompt : p.prompts, kills: p.kills + (live ? q.run.kills : 0), bosses: p.bosses, drunk, live }
}

// ── The save ($.store) ───────────────────────────────────────────────────────

const NO_WORN: Worn = { arme: 0, tete: 0, corps: 0, bijou: 0 }
const NO_COUNT: Counters = { since: 0, actions: 0, swarms: 0, chests: 0, shrines: 0, thoughts: 0, gold: 0, spent: 0, ko: 0, retreats: 0, items: 0, sold: 0, forged: 0, potBase: 0, potFound: 0, potBought: 0 }
export const NEW_SAVE: Progress = { level: 1, xp: 0, gold: 0, potions: 1, bag: [], worn: NO_WORN, uid: 1, prompts: 0, kills: 0, bosses: 0, pity: 0, shop: { prompt: 0, roll: 0, sold: [] }, hp: -1, hero: 'sorcier', count: { ...NO_COUNT, potBase: 1 }, perks: {}, pending: 0, pages: [] }

/**
 * $.store hands back unknown JSON: keep only fields of the right type.
 * Reads both formats: v1 (`gear`: ids, one of each) becomes rare pieces, one worn per slot.
 * Running it again on its own output gives the same save.
 */
export function readSave(v: unknown): Progress | undefined {
  if (typeof v !== 'object' || v === null) return undefined
  const o = v as Record<string, unknown>
  const num = (k: string, d: number) => {
    const x = o[k]
    return typeof x === 'number' && Number.isFinite(x) ? x : d
  }
  const rarities = RARITIES.map(r => r.id as string)
  let bag: Item[] = []
  const seen = new Set<number>()
  if (Array.isArray(o.bag)) {
    for (const x of o.bag) {
      if (typeof x !== 'object' || x === null) continue
      const r = x as Record<string, unknown>
      if (typeof r.uid !== 'number' || !Number.isInteger(r.uid) || r.uid <= 0 || seen.has(r.uid)) continue
      if (typeof r.base !== 'string' || !baseById(r.base)) continue
      if (typeof r.rarity !== 'string' || !rarities.includes(r.rarity)) continue
      seen.add(r.uid)
      const plus = typeof r.plus === 'number' && r.plus >= 1 ? Math.min(FORGE.max, Math.floor(r.plus)) : 0
      bag.push({ uid: r.uid, base: r.base, rarity: r.rarity as Rarity, ...(plus > 0 ? { plus } : {}) })
    }
  } else if (Array.isArray(o.gear)) {
    // v1 save: every piece it had, as a rare one
    const ids = o.gear.filter((g): g is string => typeof g === 'string' && baseById(g) !== undefined)
    bag = [...new Set(ids)].map((base, i) => ({ uid: i + 1, base, rarity: 'rare' as const }))
  }
  const worn: Worn = { ...NO_WORN }
  const w = typeof o.worn === 'object' && o.worn !== null ? (o.worn as Record<string, unknown>) : undefined
  for (const s of SLOTS) {
    if (w) {
      const uid = w[s.id]
      const it = typeof uid === 'number' ? bag.find(x => x.uid === uid) : undefined
      if (it && baseById(it.base)?.slot === s.id) worn[s.id] = it.uid
    } else {
      // no worn record (v1): wear the first piece of each slot
      worn[s.id] = bag.find(x => baseById(x.base)?.slot === s.id)?.uid ?? 0
    }
  }
  const top = bag.reduce((m, x) => Math.max(m, x.uid), 0)
  const potions = num('potions', 1)
  const prompts = num('prompts', 0)
  const level = Math.max(1, Math.round(num('level', 1)))
  return {
    level,
    xp: num('xp', 0),
    gold: num('gold', 0),
    potions,
    bag,
    worn,
    uid: Math.max(top + 1, num('uid', 1)),
    prompts,
    kills: num('kills', 0),
    bosses: num('bosses', 0),
    pity: num('pity', 0),
    shop: readShop(o.shop),
    hp: Math.round(num('hp', -1)),
    hero: o.hero === 'claude' ? 'claude' : 'sorcier',
    count: readCount(o.count, prompts, potions),
    ...readPerks(o.perks, o.pending, level),
    // grimoire pages; a save from before 1.5 gets those of the spells its pieces gave
    pages: readPages(o.pages, bag.map(x => x.base)),
    ...(num('best', 0) > 0 ? { best: Math.round(num('best', 0)) } : {}),
    ...(num('era', 0) > 0 ? { era: num('era', 0) } : {}),
  }
}

/** The upgrades taken; a save from before them gets one choice per level already gained. */
function readPerks(v: unknown, pending: unknown, level: number): { perks: Perks; pending: number } {
  if (typeof v !== 'object' || v === null) return { perks: {}, pending: level - 1 }
  const o = v as Record<string, unknown>
  const perks: Perks = {}
  for (const x of PERKS) {
    const n = o[x.id]
    if (typeof n === 'number' && Number.isFinite(n) && n >= 1) perks[x.id] = Math.min(x.max, Math.round(n))
  }
  const left = typeof pending === 'number' && Number.isFinite(pending) ? Math.max(0, Math.round(pending)) : 0
  return { perks, pending: perkOffer({ level, perks, pending: 0 }).length > 0 ? left : 0 }
}

/** The book's counters; a save from before V2 starts them now, with the potions it holds as the base. */
function readCount(v: unknown, prompts: number, potions: number): Counters {
  if (typeof v !== 'object' || v === null) return { ...NO_COUNT, since: prompts, potBase: potions }
  const o = v as Record<string, unknown>
  const out: Counters = { ...NO_COUNT }
  for (const k of Object.keys(NO_COUNT) as (keyof Counters)[]) {
    const x = o[k]
    out[k] = typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.round(x)) : 0
  }
  return out
}

function readShop(v: unknown): Shop {
  const o = typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {}
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0)
  const sold = Array.isArray(o.sold) ? o.sold.filter((x): x is number => x === 0 || x === 1 || x === 2) : []
  return { prompt: n(o.prompt), roll: n(o.roll), sold: [...new Set(sold)] }
}

// ── The journal on the bottom screen ─────────────────────────────────────────

/** Each monster's name, one and many, in English then in French. */
const FOE_NAMES: Record<Foe, [string, string, string, string]> = {
  slime: ['Slime', 'Slimes', 'Slime', 'Slimes'],
  bat: ['Bat', 'Bats', 'Chauve-souris', 'Chauves-souris'],
  bug: ['Bug', 'Bugs', 'Bug', 'Bugs'],
  ghost: ['Ghost', 'Ghosts', 'Fantôme', 'Fantômes'],
  golem: ['Golem', 'Golems', 'Golem', 'Golems'],
  ...BIOME_FOE_NAMES,
  ...TOOL_FOE_NAMES,
}

export function foeName(foe: Foe, n = 1): string {
  const [en1, enN, fr1, frN] = FOE_NAMES[foe]
  return n > 1 ? L(enN, frN) : L(en1, fr1)
}

/** "3 Chauves-souris" or "Bug". */
export function swarmName(ev: Pick<MapEvent, 'foe' | 'foes'>): string {
  const n = Math.max(1, ev.foes.length)
  return n > 1 ? `${n} ${foeName(ev.foe, n)}` : foeName(ev.foe)
}

/** One line of the journal for a map event. */
export function logLine(ev: MapEvent): string {
  const tool = shortTool(ev.label)
  if (ev.kind === 'shrine') return L(`Shrine · ${ev.label} · +${-ev.hurt} HP`, `Sanctuaire · ${ev.label} · +${-ev.hurt} PV`) + pageLine(ev.page)
  if (ev.kind === 'thought') return L(`Thought crystal · +${-ev.hurt} HP, +${ev.xp} XP`, `Cristal de pensée · +${-ev.hurt} PV, +${ev.xp} XP`)
  if (ev.kind === 'chest') {
    const it = ev.item ? L(` · found: ${itemName(ev.item)} (${rarityOf(ev.item.rarity).name})`, ` · trouvé : ${itemName(ev.item)} (${rarityOf(ev.item.rarity).name})`) : ''
    return L(`Chest (${tool}) · +${ev.gold} gold${ev.potion ? ', +1 potion' : ''}${it}`, `Coffre (${tool}) · +${ev.gold} or${ev.potion ? ', +1 potion' : ''}${it}`) + pageLine(ev.page)
  }
  const n = ev.foes.length
  const c = ev.casts.length
  const end = ev.killed
    ? L(`${n > 1 ? 'all defeated' : 'defeated'}, +${ev.gold} gold`, `${n > 1 ? 'tous vaincus' : 'vaincu'}, +${ev.gold} or`)
    : ev.kills > 0
      ? L(`${ev.kills}/${n} defeated, the rest flee`, `${ev.kills}/${n} vaincus, les autres s'enfuient`)
      : L('flees', "s'enfuit")
  const casts = L(`${c} spell${c === 1 ? '' : 's'}`, `${c} sort${c > 1 ? 's' : ''}`)
  return `${swarmName(ev)} (${tool}) · ${casts} · ${end}${ev.hurt > 0 ? L(` · −${ev.hurt} HP`, ` · −${ev.hurt} PV`) : ''}`
}

/** A grimoire page found, in a chest or at a shrine: " · grimoire page: Avalanche 2/3", and when it completes the spell, learned. */
export function pageLine(page: MapEvent['page']): string {
  if (!page) return ''
  const sp = spellById(page.spell)
  return page.n >= sp.pages
    ? L(` · grimoire page: ${sp.name} ${page.n}/${sp.pages}, spell learned!`, ` · page de grimoire : ${sp.name} ${page.n}/${sp.pages}, sort appris !`)
    : L(` · grimoire page: ${sp.name} ${page.n}/${sp.pages}`, ` · page de grimoire : ${sp.name} ${page.n}/${sp.pages}`)
}

/** The icon of an event's journal line: a monster's own, or the chest's, shrine's, crystal's. */
export function logIcon(ev: Pick<MapEvent, 'kind' | 'foe'>): string {
  return ev.kind === 'foe' ? `foe:${ev.foe}` : ev.kind === 'thought' ? 'crystal' : ev.kind
}

/** A journal line is stored as `icon<TAB>text`, the icon an id the bottom screen draws. */
export function pushLog(log: readonly string[], line: string, icon = ''): string[] {
  return [...log, icon ? `${icon}\t${line}` : line].slice(-8)
}

/** A stored journal line, split back into its icon id (or '') and its text. */
export function splitLog(line: string): { icon: string; text: string } {
  const i = line.indexOf('\t')
  return i < 0 ? { icon: '', text: line } : { icon: line.slice(0, i), text: line.slice(i + 1) }
}

// ── The End-Turn Wyrm: a turn-based duel, one move per clock tick ────

/** The dragon's HP for this prompt's difficulty. */
export function dragonMax(q: Pick<Quest, 'diff'>): number {
  return Math.round(120 * q.diff.mult)
}

/** The hero's spell at the dragon: drawn from the grimoire, seeded by the nonce. */
function strike(q: Quest, n: number): Cast {
  const d = drawSpell(q.prog, rnd(q.nonce * 5 + n))
  const damage = spellDamage(heroPower(q.prog), d.spell, rnd(q.nonce + n))
  // the lair shows neither sun nor moon
  return { spell: d.spell.id, ...faceOf(d.spell, null, rnd(q.nonce * 3 + n + 140)), chance: d.chance, damage }
}

/** The dragon comes in: full HP, the spell the hero will open with already drawn. */
export function summonBoss(q: Quest, now: number): Boss {
  const max = dragonMax(q)
  return { hp: max, max, cast: strike(q, 0), casts: 0, at: now, move: 'intro', breaths: 0, breath: 0, dealt: 0 }
}

/** How many plain spells (plainDamage) pay the usual reward: what an average duel deals (measured with tools/balance.mjs). */
export const WYRM_USUAL = 10
/** A duel never pays more than this many usual rewards, however long the answer. */
export const WYRM_CAP = 5
/** The luck a usual duel adds to the wyrm's piece (more damage, more luck, up to WYRM_LUCK_MAX). */
export const WYRM_LUCK = 0.5
export const WYRM_LUCK_MAX = 2
/** The gold and XP of a usual duel at x1, before the hero's bonuses. */
export const WYRM_GOLD = 15
export const WYRM_XP = 25

/** What the wyrm pays for the damage dealt to it so far: gold, XP and the luck of its piece all climb with that one number. */
export function wyrmPay(q: Pick<Quest, 'prog' | 'diff'>, dealt: number | undefined): { gold: number; xp: number; luck: number } {
  // a duel begun in an older version did not count: the usual reward
  const share = dealt === undefined ? 1 : Math.min(WYRM_CAP, dealt / (plainDamage(q.prog.level) * WYRM_USUAL))
  const st = stats(q.prog)
  const e = effortPay(q.diff)
  const m = reward(q.diff.mult)
  return {
    gold: Math.round(WYRM_GOLD * share * m * (1 + st.gold) * e.gold),
    xp: Math.round(WYRM_XP * share * m * (1 + st.xp) * e.xp),
    luck: Math.min(WYRM_LUCK_MAX, WYRM_LUCK * share) + DIFF_LUCK * Math.max(0, q.diff.mult - 1),
  }
}

/** The chance, in %, that the wyrm's piece is better than common, if it drops one. */
export function wyrmRare(q: Pick<Quest, 'prog' | 'diff'>, dealt: number | undefined): number {
  return Math.round(100 - (rarityOdds(stats(q.prog).luck + wyrmPay(q, dealt).luck)[0]?.pct ?? 0))
}

/** Is this total a new record? The very first duel sets one without a fuss: there was nothing to beat. */
export function isRecord(dealt: number, before: number): boolean {
  return before > 0 && dealt > before
}

/** "1,284" ("1 284" in French). */
export function bigNumber(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, L(',', '\u00a0'))
}

/** Only the first breaths get through: after that the shield blocks them all. */
export const BREATHS_THAT_HURT = 3
/** One breath that gets through, as a share of the hero's max HP at ×1. */
export const BREATH = 0.05

/**
 * One move of the duel. 'hero': a spell hits the dragon, which holds at 5 % of
 * its HP until the answer is over. 'dragon': a fire breath, mostly blocked.
 */
export function duelMove(q: Quest, move: 'hero' | 'dragon', now: number): Quest {
  const b = q.boss
  if (!b) return q
  if (move === 'hero') {
    const n = b.casts + 1
    const cast = strike(q, n)
    // near the end the dragon resists: each hit takes at most a quarter of what is left
    // above the floor, so the bar keeps moving however long the answer is
    const room = b.hp - Math.round(b.max * 0.05)
    // (the damage shown and counted is the spell's own: only the bar resists)
    const hp = Math.max(Math.round(b.max * 0.05), b.hp - Math.max(1, Math.min(cast.damage, Math.round(room * 0.25))))
    // a Git spell takes back the last breath; a forbidden one burns the hero too
    const sp = spellById(cast.spell)
    const self = Math.round((sp.backlash ?? 0) * heroMax(q.prog)) - (sp.undo ? b.breath : 0)
    const hit = self !== 0 ? hurtHero(q, self) : undefined
    return {
      ...q,
      boss: { ...b, hp, cast, casts: n, move, breath: 0, ...(b.dealt === undefined ? {} : { dealt: b.dealt + cast.damage }) },
      ...(hit ? { heroHp: hit.heroHp, prog: { ...q.prog, potions: hit.potions }, run: { ...q.run, ko: q.run.ko + hit.ko } } : {}),
      at: now,
      nonce: q.nonce + 1,
    }
  }
  const breaths = b.breaths + 1
  const breath = breaths <= BREATHS_THAT_HURT ? Math.max(1, Math.round(heroMax(q.prog) * BREATH * q.diff.mult * (1 - stats(q.prog).armor))) : 0
  const hit = hurtHero(q, breath)
  return {
    ...q,
    boss: { ...b, move, breaths, breath },
    heroHp: hit.heroHp,
    prog: { ...q.prog, potions: hit.potions },
    run: { ...q.run, ko: q.run.ko + hit.ko },
    at: now,
    nonce: q.nonce + 1,
  }
}

/** The answer is over: the final blow takes the dragon's last HP. */
export function finishBoss(b: Boss, q: Quest): Boss {
  const cast = strike(q, b.casts + 1)
  return { ...b, hp: 0, cast, casts: b.casts + 1, move: 'fall', breath: 0, ...(b.dealt === undefined ? {} : { dealt: b.dealt + cast.damage }) }
}
