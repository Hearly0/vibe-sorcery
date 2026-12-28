// What the road holds between two fights: the chest (a file read), the shrine (a step of Claude's plan)
// and the thought crystal. Drawings only, each with its poses; scene.ts plays them.

type Mats = Record<string, string | readonly [string, string, string]>

// ── The chest: shut, ajar, open on its gold ──────────────────────────────────

const LID = [
  '....gGowwwwwwwwwwgGo....',
  '..wwgGowwwwwwwwwwgGoww..',
  '.wWWgGoWWWWWWWWWWgGoWWw.',
  '.WWWgGoWWWWWWWWWWgGoWWd.',
  'dWWWgGoddddddddddgGoWWWd',
  'dWWWgGoWWWWWWWWWWgGoWWWd',
  'gGGGgGoGGGgGGoGGGgGoGGGo',
]
const BOX = [
  'dwwwgGowwwgkkowwwgGowwwd',
  'dWWWgGoWWWgkkoWWWgGoWWWd',
  'dWWWgGoWWWoGGoWWWgGoWWWd',
  'ddddgGoddddddddddgGodddd',
  'dWWWgGoWWWWWWWWWWgGoWWWd',
  'dWWWgGoWWWWWWWWWWgGoWWWd',
  'gGGGgGoGGGGGGGGGGgGoGGGo',
  '.dd..................dd.',
]
export const CHEST_SHUT = [...LID, 'kkkkkkkkkkgGGokkkkkkkkkk', ...BOX]
export const CHEST_AJAR = [...LID, 'kyyyyyyyyyyyyyyyyyyyyyyk', 'YYYYYYYYYYYYYYYYYYYYYYYY', ...BOX]
export const CHEST_OPEN = [
  '...gGGGGGGGGGGGGGGGGGo..',
  '..gGddddddddddddddddGo..',
  '..gdkkkkkkkkkkkkkkkkdo..',
  '..gdkkkkkkkyykkkkkkkdo..',
  '..gdkkkyykyYYykkkkkkdo..',
  '..gdkyyYYyYYYYyyykkkdo..',
  '..gyyYYYYYrrYYYYYyykdo..',
  '.gyYYYGYYYrRRYYGYYYYyyo.',
  '.yYYGYYYYGYrrYYYYYGYYYy.',
  'gGGGgGoGGGgGGoGGGgGoGGGo',
  ...BOX,
]
export const CHEST_MATS: Mats = { g: '#ffe9a0', G: '#f2c14e', o: '#a8741f', w: '#c48748', W: '#8f5a2c', d: '#5c3518', k: '#1d0f0a', y: '#ffe37a', Y: '#fff6c8', r: '#ff8aa0', R: '#e0405e' }

// ── The shrine: the red gate of the journal's icon; three lanterns hang in it, the steps of the plan ──

export const SHRINE = [
  'KK...........................KK',
  'KKKK.......................KKKK',
  'KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK',
  'LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL',
  'RRRRRRRRRRRRRRRRRRRRRRRRRRRRRRR',
  '.DDDDDDDDDDDDDDDDDDDDDDDDDDDDD.',
  '.....LRRD....gGGGo....LRRD.....',
  '.....LRRD....gwrwo....LRRD.....',
  '.....LRRD....gwwwo....LRRD.....',
  '..LLLLLLLLLLLLLLLLLLLLLLLLLLL..',
  '..RRRRRRRRRRRRRRRRRRRRRRRRRRR..',
  '..DDDDDDDDDDDDDDDDDDDDDDDDDDD..',
  '.....LRRD..k...k...k..LRRD.....',
  '.....LRRD.AAA.AAA.CCC.LRRD.....',
  '.....LRRD.AaA.AaA.CcC.LRRD.....',
  '.....LRRD.AaA.AaA.CcC.LRRD.....',
  '.....LRRD.AAA.AAA.CCC.LRRD.....',
  '.....LRRD..k...k...k..LRRD.....',
  '.....LRRD.............LRRD.....',
  '.....LRRD.............LRRD.....',
  '.....LRRD.............LRRD.....',
  '.....LRRD.............LRRD.....',
  '.....LRRD.............LRRD.....',
  '....LRRRD.............LRRRD....',
  '....LRRRD.............LRRRD....',
  '....LRRRD.............LRRRD....',
  '....LRRRD.............LRRRD....',
  '...kkkkkk.............kkkkkk...',
  '...kkkkkk.............kkkkkk...',
]
const GATE: Mats = { K: '#8f2420', L: '#ff7a58', R: '#e6482e', D: '#a62d22', k: '#2f2030', g: '#ffe9a0', G: '#f2c14e', o: '#a8741f', w: '#fff2d0', r: '#e6482e', A: '#ffb83a', a: '#fff6d0' }
/** Two lanterns lit, the third still out; then all three. */
export const SHRINE_WAITS: Mats = { ...GATE, C: '#5a4250', c: '#7d6070' }
export const SHRINE_DONE: Mats = { ...GATE, C: '#ffb83a', c: '#ffffff' }

// ── The thought crystal: whole, cracked, then its pieces ─────────────────────

export const CRYSTAL = [
  '......b......',
  '.....bbc.....',
  '....Abbcc....',
  '....Abbccd...',
  '...AAbbccdd..',
  '..AAbbbcccdd.',
  '..Abbbbccccd.',
  '.AAbbbbccccdd',
  '.bbbbbbcccddd',
  '.cbbbbbcccdde',
  '..cbbbbccdde.',
  '..ccbbbccdde.',
  '...ccbbcdde..',
  '...ccbbcdde..',
  '....ccbcde...',
  '.....cbcd....',
  '.....ccd.....',
  '......d......',
]
export const CRYSTAL_CRACKED = [
  '......b......',
  '.....bWc.....',
  '....AbbWc....',
  '....AbWccd...',
  '...AAWbccdd..',
  '..AAbbWcccdd.',
  '..AbbbbWcccd.',
  '.AWWbbbcWcWdd',
  '.bbbWbbWccWdd',
  '.cbbbWWccddWe',
  '..cbbWbccdde.',
  '..cWWbbWcdde.',
  '...ccbbcWde..',
  '...ccbWcdde..',
  '....cWbcde...',
  '.....cWcd....',
  '.....ccd.....',
  '......d......',
]
export const CRYSTAL_BIT = ['..b.', '.Abc', 'Abcd', 'Abcd', '.bcd', '.cd.', '..d.']
export const CRYSTAL_PIECES = [
  ['.b..', 'Abc.', 'bbcc', '.ccd', '..d.'],
  ['..bb', '.bbc', 'bccd', 'cd..'],
  ['A...', 'bbc.', '.bcd', '..cd', '...d'],
] as const
export const CRYSTAL_MATS: Mats = { A: '#ffffff', b: '#dcc8ff', c: '#a97cf5', d: '#7446cc', e: '#4a2a96', W: '#ffffff' }
