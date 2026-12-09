// ── Languages: English by default, French when the computer is in French ────
//
// Every text the game shows goes through `L(english, french)`, read when it is drawn,
// never when a module loads: the language is known only once the session starts.
// Saves and button keys hold ids only, never text, so a change of language changes nothing else.

export type Lang = 'en' | 'fr'

let current: Lang = 'en'

/** The language every text is drawn in from now on. */
export function setLang(l: Lang): void {
  current = l
}

export function lang(): Lang {
  return current
}

/** The text in the current language: English first, then French. */
export function L(en: string, fr: string): string {
  return current === 'fr' ? fr : en
}

/** A decimal number as the language writes it: 1.24 in English, 1,24 in French. */
export function dec(n: number, digits = 1): string {
  const s = n.toFixed(digits)
  return current === 'fr' ? s.replace('.', ',') : s
}

/** A percentage: "65%" in English, "65 %" in French. */
export function pc(text: string | number): string {
  return current === 'fr' ? `${text} %` : `${text}%`
}

/** `n` and its noun, singular or plural: plural(3, 'item', 'items', 'objet', 'objets'). */
export function plural(n: number, en1: string, enN: string, fr1: string, frN: string): string {
  return `${n} ${current === 'fr' ? (n > 1 ? frN : fr1) : n === 1 ? en1 : enN}`
}

/**
 * The language a locale names ("fr_FR.UTF-8", "fr-FR", "en_US"): French for any "fr…", English
 * otherwise. Empty, "C" and "POSIX" say nothing: undefined.
 */
export function langOfLocale(v: string | undefined): Lang | undefined {
  const s = (v ?? '').trim().replace(/^["(\s]+/, '')
  if (s === '' || s === 'C' || s === 'POSIX' || s.startsWith('C.')) return undefined
  return /^fr\b|^fr[_-]/i.test(s) ? 'fr' : 'en'
}
