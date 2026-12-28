import type { ToolFoe } from '../types'
import { biomeVote } from './biomes'
import { L } from './i18n'

// ── The monsters of Claude's other tools (v1.7 "Le bestiaire") ───────────────
//
// Claude does far more than read and write: it sends subagents, calls connectors,
// drives the computer, opens skills, and in the terminal it commits, runs tests and
// deletes files. Each of those brings its own monster; the golem keeps only what
// matches nothing, the slime only the rest of Bash.
//
// Pure functions only, as biomes.ts: game.ts asks `toolFoe` for a monster, register.tsx
// resolves it once when the tool is called (a swarm that comes back keeps it).

/** The new monsters, in the order the encyclopedia lists them. */
export const TOOL_FOES: readonly ToolFoe[] = ['imp', 'puppet', 'mimic', 'hydra', 'flaky', 'reaper']

/** Their stats, in the range of the five classic monsters (the reaper at its top: rare, it hits hard and pays well). */
export const TOOL_FOE_STATS: Record<ToolFoe, { hp: number; atk: number; gold: number }> = {
  imp: { hp: 24, atk: 5, gold: 3 },
  puppet: { hp: 28, atk: 5, gold: 3 },
  mimic: { hp: 30, atk: 6, gold: 4 },
  hydra: { hp: 42, atk: 7, gold: 5 },
  flaky: { hp: 16, atk: 3, gold: 1 },
  reaper: { hp: 46, atk: 8, gold: 6 },
}

export const TOOL_SWARM: Record<ToolFoe, [number, number]> = {
  imp: [2, 3],
  puppet: [1, 3],
  mimic: [1, 2],
  hydra: [1, 2],
  flaky: [3, 5],
  reaper: [1, 1],
}

/** Each monster's name, one and many, in English then in French. */
export const TOOL_FOE_NAMES: Record<ToolFoe, [string, string, string, string]> = {
  imp: ['Portal Imp', 'Portal Imps', 'Diablotin de portail', 'Diablotins de portail'],
  puppet: ['Puppet', 'Puppets', 'Marionnette', 'Marionnettes'],
  mimic: ['Mimic Grimoire', 'Mimic Grimoires', 'Grimoire mimique', 'Grimoires mimiques'],
  hydra: ['Branch Hydra', 'Branch Hydras', 'Hydre des branches', 'Hydres des branches'],
  flaky: ['Flaky Test', 'Flaky Tests', 'Test instable', 'Tests instables'],
  reaper: ['rm -rf Reaper', 'rm -rf Reapers', 'Faucheuse rm -rf', 'Faucheuses rm -rf'],
}

// ── Which tool brings which ──────────────────────────────────────────────────

/** The words of each simple command in a shell line: `cd x && git status | head` → [[cd, x], [git, status], [head]]. */
export function commandWords(cmd: string): string[][] {
  const flat = cmd
    // a heredoc's body is data, not commands (a Python script that says "rm" deletes nothing)
    .replace(/<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?(?:\n\2(?=\n|$)|$)/g, '<<$2$3')
    // nor is quoted text (grep "rm -rf" deletes nothing either)
    .replace(/'[^']*'|"(?:\\.|[^"\\])*"/g, 'Q')
  return flat
    .split(/&&|\|\||[;|&\n()`]/)
    .map(seg => seg.trim().split(/\s+/).filter(w => w !== ''))
    .map(words => {
      let i = 0
      const skip = new Set(['sudo', 'env', 'time', 'command', 'exec', 'nohup', 'then', 'do', 'else', '!', '{'])
      for (;;) {
        const w = words[i]
        if (w === undefined) break
        if (/^[A-Za-z_]\w*=/.test(w) || skip.has(w)) i++
        else if (w === 'xargs' || w === 'timeout') {
          i++
          while (words[i] !== undefined && (words[i]!.startsWith('-') || (w === 'timeout' && /^\d/.test(words[i]!)))) i++
        } else break
      }
      return words.slice(i).map((x, j) => (j === 0 ? x.replace(/^.*\//, '') : x))
    })
    .filter(words => words.length > 0)
}

const TEST_RUNNERS = new Set(['pytest', 'vitest', 'jest', 'mocha', 'rspec', 'phpunit', 'ava', 'karma', 'jasmine', 'tox', 'nox'])
const BUILD_TEST = new Set(['go', 'cargo', 'deno', 'dotnet', 'mvn', 'gradle', 'gradlew', 'swift', 'make', 'mix', 'flutter', 'dart', 'zig'])

/** Whether one simple command runs tests. */
function runsTests(w: readonly string[]): boolean {
  const [a = '', b = '', c = ''] = w
  if (TEST_RUNNERS.has(a)) return true
  if (/^(npm|pnpm|yarn|bun)$/.test(a)) return /^(test|t)(:|$)/.test(b) || (b === 'run' && /^test(:|$)/.test(c))
  if (/^(npx|pnpx|bunx)$/.test(a)) return TEST_RUNNERS.has(b) || (b === 'playwright' && c === 'test') || (b === 'cypress' && c === 'run')
  if (a === 'playwright') return b === 'test'
  if (a === 'cypress') return b === 'run'
  if (/^python3?$/.test(a)) return b === '-m' && /^(pytest|unittest)$/.test(c)
  if (a === 'node') return w.includes('--test')
  if (a === 'xcodebuild') return w.includes('test')
  if (a === 'claude') return b === 'plugin' && c === 'test'
  if (BUILD_TEST.has(a)) return b === 'test'
  return false
}

/**
 * The monster of a shell command, or undefined for the slime:
 * the reaper for `rm` (first: rare, and the worst), the flaky test for a test run, the hydra for git.
 */
export function bashFoe(cmd: unknown): ToolFoe | undefined {
  if (typeof cmd !== 'string' || cmd.trim() === '') return undefined
  const all = commandWords(cmd)
  if (all.some(w => w[0] === 'rm' || (w.includes('-exec') && w[w.indexOf('-exec') + 1] === 'rm'))) return 'reaper'
  if (all.some(runsTests)) return 'flaky'
  if (all.some(w => w[0] === 'git')) return 'hydra'
  return undefined
}

/**
 * The monster a tool call brings, or undefined for the classic five (`foeFor` in game.ts).
 * - Summoned Familiar: subagents and sessions (Agent, SendMessage, Workflow, the app's session tools)
 * - Puppet: computer use (screenshots, clicks)
 * - Mimic Grimoire: Skill
 * - Portal Imp: the connectors (any other MCP tool), but not the browser, the terminal, the app's own
 *   panes, nor the web tools that take the road to the jungle (firecrawl's search and scrape keep theirs)
 * - Bash (and the app's terminal): rm, tests and git by the command; the rest stays slime.
 */
export function toolFoe(tool: string, input?: unknown): ToolFoe | undefined {
  if (!tool) return undefined
  const o = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>
  if (tool === 'Bash' || /^mcp__terminal__/.test(tool)) return bashFoe(o.command)
  if (/^mcp__computer-use__/.test(tool)) return 'puppet'
  if (tool === 'Skill') return 'mimic'
  if (/^mcp__/.test(tool) && !/^mcp__(ccd_|visualize__)/.test(tool) && biomeVote(tool) !== 'jungle') return 'imp'
  return undefined
}

/** What brings each one, worded to follow "Come from" / "Viennent de" in the encyclopedia. */
export function toolFoeSources(): Record<ToolFoe, string> {
  return {
    imp: L('connectors (MCP tools: Drive, Calendar…)', 'les connecteurs (outils MCP : Drive, Agenda…)'),
    puppet: L('computer use (screenshots, clicks)', 'l’ordinateur piloté (captures, clics)'),
    mimic: L('skills (Skill)', 'les compétences (Skill)'),
    hydra: L('git commands in the terminal', 'les commandes git du terminal'),
    flaky: L('test runs (npm test, pytest, vitest…)', 'les lancements de tests (npm test, pytest, vitest…)'),
    reaper: L('rm in the terminal: rare, it hits hard and pays well', 'les rm du terminal : rare, elle frappe fort et rapporte gros'),
  }
}
