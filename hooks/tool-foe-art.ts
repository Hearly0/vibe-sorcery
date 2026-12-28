import type { ToolFoe } from '../types'
import { iconsOf } from './biome-art'
import type { FoeArt, FoeIcon } from './biome-art'
import { IMP_MATS, IMP_ROWS } from './imp-acts'

// ── The sprites of the monsters of Claude's other tools (v1.7) ──────────────
//
// Same grid and rules as biome-art.ts: facing left (toward the hero), one letter a
// cell, a ramp [light, mid, dark] shaded by the scene's `sprite`, outlined in black.
// The letters e E m T = are left as holes in the journal icon; the first ramp gives
// the icon its colour and the burst its sparks.

// ── The Puppet: a wooden jester hanging from its cross ──────────────────────

const PUPPET = [
  '...CCCCCCCCC...',
  '...s..CCC..s...',
  '...s...s...s...',
  '..s....s....s..',
  '..s...hhh...s..',
  '..s..hhhhh..s..',
  '.s..hWWWWWh..s.',
  '.s..WWWWWWW..s.',
  '.s..WeWWWeW..s.',
  's...WcWWWcW...s',
  'WW..WWmmmWW..WW',
  '.Wj..WWWWW..jW.',
  '..jj..jjj..jj..',
  '...RRRRRRRRRR..',
  '...RYRRRRRRYR..',
  '...RRRRYYRRRR..',
  '...RRRRYYRRRR..',
  '...RYRRRRRRYR..',
  '....RRRRRRRR...',
  '....jj....jj...',
  '....WW....WW...',
  '....WW....jj...',
  '....jj...WW....',
  '....WW..WW.....',
  '...BBB..BBB....',
]

// ── The Mimic Grimoire: a book that bites ───────────────────────────────────

const MIMIC = [
  '.........gBBBBBBBBg.',
  '......BBBBBBBBBBBBBS',
  '....BBBBBBBBBnnnBBBS',
  '..BBBBBBBBBBneEnBBBS',
  '.gBBBBBBBBBBneenBBBS',
  '.PPPPPPPPPPPPnnnBBBS',
  '..PPPPPPPPPPPPPPPPPS',
  '..T.T.T.T.T.T.T.PPPS',
  '...mmmmmmmmmmmmmmPPS',
  '..LLmmmmmmmmmmmmmPPS',
  '.LLLLmmmmmmmmmmmmPPS',
  'LLLL.T.T.T.T.T.T.PPS',
  '.L..PPPPPPPPPPPPPPPS',
  'gPPPPPPPPPPPPPPPPPPS',
  'gBBBBBBBBBBBBBBBBBBS',
  '.gBBBBBBBBBBBBBBBBgS',
  '..........rr.......',
  '..........r.r......',
]

// ── The Branch Hydra: three heads, each a git branch, commits along the necks ─

const HYDRA = [
  '.HHHH...........HHHH....',
  'HHeHHH.........HHeHHH...',
  'HHHHHHH.......HHHHHHH...',
  'TmTmHHH.......TmTmHHH...',
  'mmmmHHH.......mmmmHHH...',
  '...HHHN.........NHHH....',
  '....NNN........NNN......',
  '....NoNN......NoNN......',
  '.HHHH.NN.....NN.........',
  'HHeHHH.NN...NN..........',
  'HHHHHHH.NoN.NoN.........',
  'TmTmHHH..NNNNN..........',
  'mmmmHHHN.NNNNN..........',
  '...HHHNNoNNNNN..........',
  '.....NNNNNNNNNN.........',
  '.......NNNNNNNNN........',
  '.......NbbbbbbbNNN......',
  '......NNbbbbbbbbNNN...tt',
  '......NNbbbbbbbbNNNN.tt.',
  '.....NNNNbbbbbbNNNNNtt..',
  '.....NNNNNNNNNNNNNNNt...',
  '....ccc..ccc...ccc..ccc.',
]

// ── The Flaky Test: a flask, half pass, half fail, that will not stay put ───

const FLAKY = [
  'v...........x.x',
  'vv....cccc...x.',
  '.vvv..cccc..x.x',
  '.....GGGGGG....',
  '......GwgG.....',
  '......GwgG.....',
  '.....GwgggG....',
  '....GwgggggG...',
  '...GwgeEgeEgG..',
  '...GwgeegeegG..',
  '..GgggggggggggG',
  '..GrrrrmmmrrrrG',
  '..GrrrrrrrrrorG',
  '...GrrorrrrrrG.',
  '....GrrrrrrrG..',
  '.....GGGGGGG...',
]

// ── The rm -rf Reaper: a hood over nothing, and a scythe ────────────────────

const REAPER = [
  '..............RRRR...',
  '.....SSS....RRRRRRRR.',
  '..SSSSSSSHRRRRRRRRRRR',
  'SSSSSS..HRRRvvvvvRRRR',
  'SSS.....HRRvvvvvvvRRR',
  'SS......HRRveEvveERRR',
  'S.......HRRvvvvvvvRRR',
  'S.....bbHbRRvvvvvRRRR',
  '......bbHbbRRRRRRRRRR',
  '........HRRRRRRRRRRRRR',
  '........HRRRRRRRRRRRRR',
  '........HRRRRRRRRRRRRR',
  '........HRRRRRRRRRRRRRR',
  '........HRRRRRRRRRRRRRR',
  '........HRRRRRRRRRRRRRR',
  '........HRRRRRRRRRRRRRRR',
  '........H.RRRRRRRRRRRRRR',
  '........H..RRR.RRRR.RRR.',
  '........H...R...RR...R..',
]

export const TOOL_FOE_ART: Record<ToolFoe, FoeArt> = {
  // its poses: imp-acts.ts
  imp: { rows: IMP_ROWS, mats: IMP_MATS },
  puppet: {
    rows: PUPPET,
    mats: { R: ['#ff8aa0', '#d03a5a', '#8a1a3a'], W: ['#f6d29c', '#c88e52', '#7a4a24'], C: ['#c99258', '#8a5a2b', '#55351a'], s: '#e8e2cc', h: ['#ff8aa0', '#d03a5a', '#8a1a3a'], Y: '#f2c14e', j: '#5a3418', e: '#1a0e08', c: '#ff7a8a', m: '#3a1a0a', B: '#3a2a4a' },
  },
  mimic: {
    rows: MIMIC,
    mats: { B: ['#e07a6a', '#a8323a', '#5e1622'], S: ['#f2c14e', '#a8741f', '#6a4410'], g: '#f2c14e', P: ['#fff6e0', '#e8d8b0', '#b09a70'], T: '#ffffff', m: '#2a0a14', L: '#ff6a8a', n: '#f2c14e', e: '#120a18', E: '#ffdf6b', r: '#7df9ff' },
  },
  hydra: {
    rows: HYDRA,
    mats: { H: ['#ffa47a', '#e8583a', '#8a2a1a'], N: ['#ff8a5a', '#d0482a', '#7a2214'], b: ['#ffe0a0', '#f2b04e', '#a8741f'], o: '#7df9ff', t: '#d0482a', e: '#ffdf6b', T: '#ffffff', m: '#2a0a08', c: '#3a1a10' },
    p: 3,
  },
  flaky: {
    rows: FLAKY,
    mats: { G: ['#f0faff', '#a8c8e8', '#5a7aa8'], c: '#a8743a', g: '#4fe08a', r: '#ff5a6a', w: '#ffffff', o: '#ffd0d8', v: '#4fe08a', x: '#ff3c5a', e: '#0d1430', E: '#ffffff', m: '#3a0a14' },
    fly: true,
    flicker: true,
  },
  reaper: {
    rows: REAPER,
    mats: { R: ['#6a5a8a', '#2e2448', '#16102a'], v: '#05030a', S: ['#ffffff', '#c8d2e8', '#7a86a8'], H: ['#a08060', '#6a4a30', '#3a2618'], b: '#e8e2cc', e: '#ff3c5a', E: '#ff3c5a' },
    fly: true,
    p: 3,
  },
}

export const TOOL_FOE_ICONS: Record<ToolFoe, FoeIcon> = iconsOf(TOOL_FOE_ART, { reaper: 'v', mimic: 'n', imp: 'oxyz' })
