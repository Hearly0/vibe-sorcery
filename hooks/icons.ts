// Small pixel icons for the bottom screen: original art drawn for Vibe Sorcery,
// from letter grids like the scene's sprites (no outside image, no credit needed).
//
// Each letter is a colour of the icon's palette, '.' is empty; a dark outline is
// added around the shape. `icon()` returns a whole <svg> document for the Svg element.

import type { Foe, Slot } from '../types'

type Art = { rows: readonly string[]; pal: Record<string, string> }

const INK = '#120a18'
const DIM = '#5b6178'

const GOLD = { Y: '#f2c14e', y: '#fff1b0', o: '#a8741f' }
const WOOD = { w: '#8a5a2b', d: '#55351a' }

// ── Equipment: one drawing per kind (BASES in game.ts) ───────────────────────

const ITEMS: Record<string, Art> = {
  baton: {
    rows: ['........bb..', '.......bBBb.', '......{bBBb}', '.......wbb..', '......ww....', '.....ww.....', '....ww......', '...ww.......', '..ww........', '.ww.........', '.w..........'],
    pal: { b: '#3d7bd9', B: '#a9d4ff', '{': '#f2c14e', '}': '#f2c14e', ...WOOD },
  },
  capuche: {
    rows: ['....bbbb....', '...bBBBBb...', '..bBBbbBBb..', '..bBkkkkBb..', '.bBkssssk.b.', '.bbkssssk.b.', '.bb.kkkk.bb.', 'bbb......bbb', 'bbbbbbbbbbbb'],
    pal: { b: '#2f5fa8', B: '#5a8ce0', k: '#1b2440', s: '#f1c9a5' },
  },
  cape: {
    rows: ['...YY..YY...', '..bbYYYYbb..', '.bbBbbbbBbb.', '.bBbbbbbbBb.', '.bBbbbbbbBb.', 'bbBbbbbbbBbb', 'bbbbbbbbbbbb', 'bbBbbbbbbBbb', 'bbb.bbbb.bbb'],
    pal: { b: '#2f5fa8', B: '#6f9be0', Y: '#f2c14e' },
  },
  grimoire: {
    rows: ['.bbbbbbbbb..', '.bppppppbB..', '.bpbbbbpbB..', '.bppppppbB..', '.bpbbbpppbB.', '.bppppppbB..', '.bpbbbbpbB..', '.bppppppbB..', '.bbbbbbbbB..', '..BBBBBBBB..'],
    pal: { b: '#3d7bd9', B: '#24509a', p: '#f0f4ff' },
  },
  baguette: {
    rows: ['.........s..', '........sSs.', '.......sSSSs', '........sSs.', '.......w.s..', '......w.....', '.....w......', '....w.......', '...w........', '..w.........', '.w..........'],
    pal: { s: '#b18cff', S: '#ffffff', w: '#2b1d16' },
  },
  chapeau: {
    rows: ['.......pp...', '......ppP...', '.....pPPp...', '....pPyPPp..', '....pPPPPp..', '...pPPPPPPp.', '...pPPPPPPp.', '..pPPPPPPPPp', 'pppppppppppp', '.pppppppppp.'],
    pal: { p: '#5c3590', P: '#9a72d8', y: '#ffe96a' },
  },
  robe: {
    rows: ['....tttt....', '...tTttTt...', '..ttTttTtt..', '.tt.tttt.tt.', '.t..tTTt..t.', '....tTTt....', '...ttTTtt...', '...tttttt...', '..tttttttt..', '.tttttttttt.'],
    pal: { t: '#2f9484', T: '#6fd6c0' },
  },
  orbe: {
    rows: ['....pppp....', '..ppPPPPpp..', '.pPPWWPPPPp.', '.pPWWPPPPPp.', 'pPPPPPPPPPPp', 'pPPPPPPPPPPp', '.pPPPPPPPPp.', '..ppPPPPpp..', '....pppp....', '...oYYYYo...', '..oYYYYYYo..'],
    pal: { p: '#6a4cc0', P: '#b18cff', W: '#ffffff', ...GOLD },
  },
  sceptre: {
    rows: ['......yYy...', '.....yYrYy..', '.....YrrrY..', '.....yYrYy..', '......YYY...', '.......Y....', '......Y.....', '.....Y......', '....Y.......', '...Y........', '..o.........'],
    pal: { ...GOLD, r: '#e0405e' },
  },
  couronne: {
    rows: ['............', 'Y....Y....Y.', 'YY..YYY..YY.', 'YYYYYrYYYYY.', 'YyYYYYYYYyY.', 'YrYYbYYbYrY.', 'YYYYYYYYYYY.', 'ooooooooooo.'],
    pal: { ...GOLD, r: '#e0405e', b: '#4fd8ff' },
  },
  manteau: {
    rows: ['..rrYYYYrr..', '.rRrrYYrrRr.', '.rRrrrrrrRr.', 'rrRrrYrrrRrr', 'rrRrrrrrrRrr', 'rrRrrYrrrRrr', 'rrRrrrrrrRrr', 'rrRrrrrrrRrr', 'rrr.rrrr.rrr'],
    pal: { r: '#a3323f', R: '#e0707a', Y: '#f2c14e' },
  },
  amulette: {
    rows: ['.o........o.', '..o......o..', '...o....o...', '....oYYo....', '...YYrrYY...', '...YrRrrY...', '...YrrrrY...', '...YYrrYY...', '....YYYY....'],
    pal: { ...GOLD, r: '#c02040', R: '#ff9ab0' },
  },
}

/** The drawing shown in an empty slot (in grey). */
const SLOT_ART: Record<Slot, string> = { arme: 'baton', tete: 'chapeau', corps: 'robe', bijou: 'amulette' }

// ── Spells: one drawing per spell (SPELLS in game.ts) ────────────────────────

const SPELL_ART: Record<string, Art> = {
  etincelle: {
    rows: ['.....y......', '.....y......', '....yWy.....', 'yyyyWWWyyyy.', '....yWy.....', '.....y......', '.....y......'],
    pal: { y: '#ffd24a', W: '#ffffff' },
  },
  pew: {
    rows: ['...OOOO...', '..OooooO..', '.OoWWoooO.', '.OoWWoooO.', '.OooooooO.', '..OooooO..', '...OOOO...'],
    pal: { O: '#2fb8e8', o: '#7df9ff', W: '#ffffff' },
  },
  boucle: {
    rows: ['.......rr...', '....rrrooy..', '..rrooyyyWy.', '.rrooyyWWWy.', '..rrooyyyWy.', '....rrrooy..', '.......rr...'],
    pal: { r: '#d8361e', o: '#ff8a2a', y: '#ffd24a', W: '#fff8d0' },
  },
  condition: {
    rows: ['......yyy.', '.....yyy..', '....yyy...', '...yyyyyy.', '.....yyy..', '....yyy...', '...yyy....', '..yy......', '.y........'],
    pal: { y: '#ffe14a' },
  },
  liste: {
    rows: ['.......ii...', '...iiiiIIi..', 'iiiiIIIIIW..', '...iiiiIIi..', '.......ii...', '..ii........', '.iIIi.......', '..ii........'],
    pal: { i: '#6fc4ff', I: '#cfefff', W: '#ffffff' },
  },
  reduce: {
    rows: ['bb..........', 'bBbbbbbbbbbb', 'bWWWWWWWWWWW', 'bBbbbbbbbbbb', 'bb..........'],
    pal: { b: '#2fb8e8', B: '#7df9ff', W: '#ffffff' },
  },
  async: {
    rows: ['.......oo...', '.....ooyyo..', '...ooyyWWyR.', '.ooyyyWWWRR.', '...ooyyRRRR.', '.....ooRRR..', '........R...'],
    pal: { o: '#ff8a2a', y: '#ffd24a', W: '#fff8d0', R: '#7a3a2a' },
  },
  match: {
    rows: ['...VVVV...', '..VvvvvV..', '.VvkkkkvV.', '.VvkkkkvV.', '.VvkkkkvV.', '..VvvvvV..', '...VVVV...'],
    pal: { V: '#b18cff', v: '#5b2a9a', k: '#05010d' },
  },
  ycomb: {
    rows: ['.vv.......', '..vv......', '...vv.....', '...vvv....', '..vv.vv...', '.vv...vv..', 'vv.....vvv'],
    pal: { v: '#b18cff' },
  },
}

// ── Monsters (the five kinds of the map) ─────────────────────────────────────

const FOE_ART: Record<Foe, Art> = {
  slime: {
    rows: ['....gggg....', '..ggGGggg...', '.gGGgggggg..', '.gGkggggkg..', 'ggggggggggg.', 'ggggggkkggg.', 'gggggggggggg', '.gggggggggg.'],
    pal: { g: '#4cc25a', G: '#b6f5a8', k: '#12301a' },
  },
  bat: {
    rows: ['b..........b', 'bb...bb...bb', 'bbb.bbbb.bbb', 'bbbbbrbrbbbb', '.bbbbbbbbbb.', '..b..bb..b..', '.....ww.....'],
    pal: { b: '#5a4a7a', r: '#ff4060', w: '#ffffff' },
  },
  bug: {
    rows: ['..a....a....', '...a..a.....', '..rrrrrr....', '.rRkrrkRr...', 'lrrrrrrrrl..', '.rrRrrRrr...', 'lrrrrrrrrl..', '.rrrrrrrr...', 'l.rrrrrr.l..'],
    pal: { r: '#d84a3a', R: '#ff9a7a', k: '#1a0a0a', a: '#2b1d16', l: '#2b1d16' },
  },
  ghost: {
    rows: ['...wwwww....', '..wWWWWWw...', '.wWWWWWWWw..', '.wWkWWkWWw..', '.wWWWWWWWw..', '.wWWWkkWWw..', '.wWWWWWWWw..', '.wWWWWWWWw..', '.w.w.w.w.w..'],
    pal: { w: '#9aa6d8', W: '#e8eeff', k: '#2a2f4a' },
  },
  golem: {
    rows: ['...ssssss...', '..sSSSSSSs..', '..sSySSySs..', '..sSSSSSSs..', 'sssssssssss.', 'sSSssSSssSs.', 'sSSssSSssSs.', '...ss..ss...', '..sss..sss..'],
    pal: { s: '#6b7393', S: '#9aa2c0', y: '#ffd24a' },
  },
}

// ── The rest: potion, chest, shrine, crystal, dragon, heart, coin ────────────

const MISC: Record<string, Art> = {
  potion: {
    rows: ['....ww....', '....ww....', '...gggg...', '..rrrrrr..', '.rRrrrrrr.', '.rRrrrrrr.', '.rrrrrrrr.', '..rrrrrr..'],
    pal: { w: '#8a5a2b', g: '#cfe8ff', r: '#e0405e', R: '#ffd0da' },
  },
  chest: {
    rows: ['.wwwwwwwwww.', 'wWWWWWWWWWWw', 'wwwwwYYwwwww', 'YYYYYyYYYYYY', 'wwwwwYYwwwww', 'wWWWWWWWWWWw', 'wwwwwwwwwwww'],
    pal: { w: '#8a5a2b', W: '#c99258', Y: '#f2c14e', y: '#fff2b0' },
  },
  shrine: {
    rows: ['....YYYY....', '...YyyyyY...', '..YyyWWyyY..', '...YyyyyY...', '....YYYY....', '..SSSSSSSS..', '...SsSSsS...', '...SsSSsS...', '..SSSSSSSS..'],
    pal: { Y: '#e07a1c', y: '#ffc94a', W: '#fff3b0', S: '#6b7393', s: '#434a66' },
  },
  crystal: {
    rows: ['....C....', '...CCC...', '..CcCCC..', '.CccCCCC.', 'CccCCCCCC', '.CcCCCCC.', '..CCCCC..', '...CCC...', '....C....'],
    pal: { C: '#b18cff', c: '#ffffff' },
  },
  dragon: {
    rows: ['.h......h...', '.hh....hh...', '..RRRRRRR...', '.RRyRRRyRR..', 'RRRRRRRRRRR.', 'RRRRrrrrRRRR', '.RRw.w.wRRR.', '..RRRRRRRR..', '...ffff.....'],
    pal: { R: '#b8323a', r: '#7a1a22', y: '#ffe14a', w: '#ffffff', h: '#e8d8b0', f: '#ff8a2a' },
  },
  heart: {
    rows: ['.rr...rr.', 'rRrr.rrrr', 'rRrrrrrrr', 'rrrrrrrrr', '.rrrrrrr.', '..rrrrr..', '...rrr...', '....r....'],
    pal: { r: '#e0405e', R: '#ffd0da' },
  },
  coin: {
    rows: ['..YYYY..', '.YyyYYY.', 'YyYYoYYY', 'YyYYoYYY', 'YYYYoYYY', 'YYYYoYYY', '.YYooYY.', '..YYYY..'],
    pal: GOLD,
  },
  ko: {
    rows: ['.ssssss.', 'sSSSSSSs', 'sSkSSkSs', 'sSSSSSSs', 'sSkkkkSs', '.sSSSSs.', '..s.s...'],
    pal: { s: '#9aa2c0', S: '#e8eeff', k: '#2a2f4a' },
  },
}

// ── Drawing ──────────────────────────────────────────────────────────────────

const cache = new Map<string, string>()

/** Rects for every coloured cell, merged along each row, with a 1-cell dark outline. */
function draw(art: Art, dim: boolean): { body: string; w: number; h: number } {
  const w0 = Math.max(...art.rows.map(r => r.length))
  const h0 = art.rows.length
  const at = (x: number, y: number) => {
    const c = art.rows[y]?.[x] ?? '.'
    return c !== '.' && art.pal[c] !== undefined ? c : ''
  }
  const w = w0 + 2
  const h = h0 + 2
  const cells: string[][] = []
  for (let y = 0; y < h; y++) {
    const row: string[] = []
    for (let x = 0; x < w; x++) {
      const c = at(x - 1, y - 1)
      if (c) row.push(dim ? DIM : (art.pal[c] as string))
      else if (at(x - 2, y - 1) || at(x, y - 1) || at(x - 1, y - 2) || at(x - 1, y)) row.push(INK)
      else row.push('')
    }
    cells.push(row)
  }
  let body = ''
  cells.forEach((row, y) => {
    let x = 0
    while (x < w) {
      const c = row[x] ?? ''
      let n = 1
      while (c && row[x + n] === c) n++
      if (c) body += `<rect x="${x}" y="${y}" width="${n}" height="1" fill="${c}"/>`
      x += n
    }
  })
  return { body, w, h }
}

function svg(key: string, art: Art | undefined, dim = false): string {
  const k = `${key}${dim ? ':dim' : ''}`
  const hit = cache.get(k)
  if (hit) return hit
  const a = art ?? (MISC.chest as Art)
  const { body, w, h } = draw(a, dim)
  // a square box, the drawing centred in it, so icons line up whatever their size
  const s = Math.max(w, h)
  const out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" shape-rendering="crispEdges"><g transform="translate(${(s - w) / 2} ${(s - h) / 2})">${body}</g></svg>`
  cache.set(k, out)
  return out
}

/** The icon of a kind of equipment (its `base` id). */
export function itemIcon(base: string): string {
  return svg(`item:${base}`, ITEMS[base])
}

/** An empty slot: the slot's usual piece, in grey. */
export function slotIcon(slot: Slot): string {
  return svg(`item:${SLOT_ART[slot]}`, ITEMS[SLOT_ART[slot]], true)
}

export function spellIcon(id: string): string {
  return svg(`spell:${id}`, SPELL_ART[id] ?? SPELL_ART.pew)
}

export function foeIcon(foe: Foe): string {
  return svg(`foe:${foe}`, FOE_ART[foe])
}

export type Misc = 'potion' | 'chest' | 'shrine' | 'crystal' | 'dragon' | 'heart' | 'coin' | 'ko'
export function miscIcon(id: Misc): string {
  return svg(`misc:${id}`, MISC[id])
}
