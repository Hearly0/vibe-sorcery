// The tabs of the bottom screen open one by one, each when it starts to be of use:
// a new player meets three of them, not eight. Pure functions, no `$`.
//
// Nothing about it is saved: what the save holds says which tabs are open, and every
// condition stays true once met (gold once spent still counts). Level 3 opens them all.

import { buyPrice } from './game'
import { L } from './i18n'
import type { Progress, Quest, Tab } from '../types'

/** The gold that buys a first piece. */
const FIRST_BUY = buyPrice('commun')
const ALL_AT = 3

const OPENS: Record<Tab, (p: Progress) => boolean> = {
  combat: () => true,
  grimoire: () => true,
  reglages: () => true,
  butin: p => p.prompts > 0,
  inventaire: p => p.bag.length > 0 || p.count.items > 0,
  boutique: p => p.gold >= FIRST_BUY || p.count.spent > 0,
  encyclopedie: p => p.level >= 2,
  livre: p => p.level >= ALL_AT,
}

export function isOpen(p: Progress, tab: Tab): boolean {
  return p.level >= ALL_AT || OPENS[tab](p)
}

/** `after`, with the tabs its progress has just opened marked as new. */
export function withNews(before: Quest, after: Quest): Quest {
  const opened = (Object.keys(OPENS) as Tab[]).filter(t => isOpen(after.prog, t) && !isOpen(before.prog, t))
  return opened.length === 0 ? after : { ...after, fresh: [...(after.fresh ?? []).filter(t => !opened.includes(t)), ...opened] }
}

/** The new tabs left to discover once `tab` has been seen. */
export function looked(fresh: readonly Tab[] | undefined, tab: Tab): readonly Tab[] {
  return (fresh ?? []).filter(t => t !== tab)
}

/** What a newly opened tab is for, in one line. */
export function tabNews(tab: Tab): string {
  switch (tab) {
    case 'butin':
      return L('what each prompt brings back', 'ce que chaque prompt te rapporte')
    case 'inventaire':
      return L('wear, sell or forge what the mage finds', 'équipe, vends ou forge ce que le mage trouve')
    case 'boutique':
      return L('you can afford a first piece of gear', 'tu as de quoi acheter une première pièce')
    case 'encyclopedie':
      return L('every spell, monster and rule', 'tous les sorts, les monstres et les règles')
    case 'livre':
      return L('the numbers of your adventure', 'les chiffres de ton aventure')
    default:
      return ''
  }
}
