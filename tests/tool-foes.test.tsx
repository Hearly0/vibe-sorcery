import { expect, test } from 'claude-code/testing'

import type { BiomeTrack, Foe, Quest } from '../types'
import { ALL_BIOME_FOES } from '../hooks/biomes'
import { buildEvent, foeFor, foeName, FOE_STATS, freshRun, heroMax, NEUTRAL, NEW_SAVE, SWARM } from '../hooks/game'
import { foeIcon, iconById, miscIcon } from '../hooks/icons'
import { setLang } from '../hooks/i18n'
import { sceneSvg } from '../hooks/scene'
import { bashFoe, commandWords, TOOL_FOES } from '../hooks/tool-foes'

// ── v1.7 "Le bestiaire": a monster for each family of Claude's tools ────────

const T = 5_000_000
const CLASSIC: Foe[] = ['slime', 'bat', 'bug', 'ghost', 'golem']
const settled = (id: BiomeTrack['id']): BiomeTrack => ({ id, from: id, at: 1, n: 5, quiet: 0, lastAt: 1 })
function quest(extra: Partial<Quest> = {}): Quest {
  return { phase: 'walk', prog: { ...NEW_SAVE, level: 3 }, run: freshRun(1), ev: null, boss: null, loot: null, diff: NEUTRAL, heroHp: heroMax(NEW_SAVE), at: T, steps: 4, nonce: 1, tab: 'combat', pick: 0, log: [], page: 'sorts', ...extra } as Quest
}

test('each tool brings its monster: agents, connectors, computer use, skills, and git, tests and rm in Bash', () => {
  const cases: [string, Record<string, unknown>, Foe][] = [
    // Bash, by the command
    ['Bash', { command: 'git status' }, 'hydra'],
    ['Bash', { command: 'cd ~/x && git log --oneline | head -5' }, 'hydra'],
    ['Bash', { command: 'git rm old.ts' }, 'hydra'],
    ['Bash', { command: 'npm test' }, 'flaky'],
    ['Bash', { command: 'npm run test:e2e' }, 'flaky'],
    ['Bash', { command: 'cd app && npx playwright test --headed' }, 'flaky'],
    ['Bash', { command: 'python3 -m pytest -q' }, 'flaky'],
    ['Bash', { command: 'pytest tests/' }, 'flaky'],
    ['Bash', { command: 'bun test' }, 'flaky'],
    ['Bash', { command: 'claude plugin test .' }, 'flaky'],
    ['Bash', { command: 'go test ./...' }, 'flaky'],
    ['Bash', { command: 'npm test && git commit -am fix' }, 'flaky'],
    ['Bash', { command: 'rm -rf dist' }, 'reaper'],
    ['Bash', { command: 'cd /tmp && rm -f a.txt && git status' }, 'reaper'],
    ['Bash', { command: 'sudo rm x' }, 'reaper'],
    ['Bash', { command: 'find . -name "*.tmp" -exec rm {} \\;' }, 'reaper'],
    ['Bash', { command: 'ls | xargs -0 rm' }, 'reaper'],
    ['Bash', { command: '/bin/rm x' }, 'reaper'],
    // the rest of Bash stays slime: quoted text, heredocs and look-alike words are no commands
    ['Bash', { command: 'grep -rn "rm -rf" hooks' }, 'slime'],
    ['Bash', { command: "echo 'git push' > notes.txt" }, 'slime'],
    ['Bash', { command: "python3 - <<'EOF'\nimport os\nos.system('rm -rf x')\nrm\nEOF" }, 'slime'],
    ['Bash', { command: 'npm install' }, 'slime'],
    ['Bash', { command: 'ls -la; cat format.json' }, 'slime'],
    ['Bash', { command: 'node scripts/test-data.js' }, 'slime'],
    ['Bash', {}, 'slime'],
    ['mcp__terminal__run_in_terminal', { command: 'git pull' }, 'hydra'],
    // subagents and sessions
    ['Agent', {}, 'slime'],
    ['SendMessage', {}, 'golem'],
    ['Workflow', {}, 'slime'],
    ['mcp__ccd_session__start_session', {}, 'slime'],
    ['mcp__ccd_session_mgmt__search_session_transcripts', {}, 'bat'],
    // computer use, even its "find"
    ['mcp__computer-use__app_click', {}, 'puppet'],
    ['mcp__computer-use__app_ax_find', {}, 'puppet'],
    ['mcp__computer-use__screenshot', {}, 'puppet'],
    // skills, and only them
    ['Skill', {}, 'mimic'],
    ['ListSkills', {}, 'golem'],
    // connectors, even their searches
    ['mcp__d2d1cab3-555b-437e-9ab1-97adfff57110__search_files', {}, 'imp'],
    ['mcp__2414e495-8c4d-4469-b8a4-dc8f7f51d7d2__create_event', {}, 'imp'],
    ['mcp__79e59bbf-b182-4788-b680-33bbc36a60c1__alexandria_library_read', {}, 'imp'],
    ['mcp__claude_ai_Gmail__send_email', {}, 'imp'],
    // the web keeps its monsters (it is the jungle's): browsers, firecrawl's search and scrape
    ['mcp__Claude_Browser__navigate', {}, 'ghost'],
    ['mcp__claude-in-chrome__computer', {}, 'ghost'],
    ['mcp__plugin_playwright_playwright__browser_click', {}, 'ghost'],
    ['mcp__79e59bbf-b182-4788-b680-33bbc36a60c1__firecrawl_scrape', {}, 'ghost'],
    ['mcp__79e59bbf-b182-4788-b680-33bbc36a60c1__firecrawl_search', {}, 'bat'],
    ['WebFetch', {}, 'ghost'],
    // the classic ones are as before
    ['Grep', {}, 'bat'],
    ['Edit', {}, 'bug'],
    ['mcp__ccd_view__show_pane', {}, 'golem'],
    ['ToolSearch', {}, 'bat'],
  ]
  for (const [tool, input, want] of cases) {
    const got = foeFor(tool, input)
    if (got !== want) throw new Error(`${tool} ${JSON.stringify(input)}: ${got}, expected ${want}`)
  }
  // without its arguments, Bash is the slime of old
  expect(foeFor('Bash')).toBe('slime')
  expect(bashFoe(42)).toBe(undefined)
  expect(commandWords('cd x && FOO=1 git status | head')).toEqual([['cd', 'x'], ['git', 'status'], ['head']])
})

test('every new monster is whole: stats in the classic range, swarm, names in both languages, sprite, icon', () => {
  expect(TOOL_FOES.length).toBe(6)
  // no name shared with the biomes' monsters
  for (const f of TOOL_FOES) expect((ALL_BIOME_FOES as readonly string[]).includes(f)).toBe(false)
  const chest = miscIcon('chest')
  const lo = Math.min(...CLASSIC.map(f => FOE_STATS[f].hp))
  const hi = Math.max(...CLASSIC.map(f => FOE_STATS[f].hp))
  for (const f of TOOL_FOES) {
    const s = FOE_STATS[f]
    expect(s.hp).toBeGreaterThanOrEqual(lo)
    expect(s.hp).toBeLessThanOrEqual(hi)
    expect(s.atk).toBeGreaterThanOrEqual(3)
    expect(s.atk).toBeLessThanOrEqual(8)
    expect(s.gold).toBeGreaterThanOrEqual(1)
    expect(s.gold).toBeLessThanOrEqual(6)
    const [a, z] = SWARM[f]
    expect(a).toBeGreaterThanOrEqual(1)
    expect(z).toBeGreaterThanOrEqual(a)
    setLang('en')
    const en = [foeName(f), foeName(f, 3)]
    setLang('fr')
    const fr = [foeName(f), foeName(f, 3)]
    for (const n of [...en, ...fr]) expect(n.length).toBeGreaterThan(2)
    expect(fr[1]).not.toBe(fr[0])
    expect(foeIcon(f)).not.toBe(chest)
    expect(iconById(`foe:${f}`)).toBe(foeIcon(f))
    const ev = { kind: 'foe' as const, foe: f, label: 'Bash', casts: [], foeHp: 30, foes: [{ max: 30, dies: -1 }], kills: 0, killed: false, hurt: 0, gold: 0, xp: 0, potion: false, item: null, at: T - 1500, speed: 1 }
    expect(sceneSvg(quest({ phase: 'event', ev })).length).toBeGreaterThan(sceneSvg(quest()).length + 400)
  }
  // the rm -rf Reaper: alone, the hardest hitter, the best pay
  expect(SWARM.reaper).toEqual([1, 1])
  expect(FOE_STATS.reaper.gold).toBe(Math.max(...CLASSIC.map(f => FOE_STATS[f].gold)))
  // the flaky test is there, then not there
  const ev = { kind: 'foe' as const, foe: 'flaky' as const, label: 'Bash', casts: [], foeHp: 30, foes: [{ max: 10, dies: -1 }, { max: 10, dies: -1 }], kills: 0, killed: false, hurt: 0, gold: 0, xp: 0, potion: false, item: null, at: T - 1500, speed: 1 }
  expect(sceneSvg(quest({ phase: 'event', ev }))).toContain('bm-flaky ')
})

test('the new monsters come out in every biome: no biome takes their place', () => {
  for (const id of ['default', 'code', 'jungle', 'castle'] as const) {
    for (let n = 0; n < 60; n++) {
      const q = quest({ nonce: n, biome: settled(id) })
      expect(buildEvent(q, 'foe', 'Bash', 'Bash', T, 1, 'hydra').foe).toBe('hydra')
      expect(buildEvent(q, 'foe', 'Skill', 'Skill', T, 1).foe).toBe('mimic')
    }
  }
  // the classic monsters still give way to the biome's two times in three
  let own = 0
  for (let n = 0; n < 300; n++) if (buildEvent(quest({ nonce: n, biome: settled('code') }), 'foe', 'Bash', 'Bash', T, 1, 'slime').foe !== 'slime') own++
  expect(own).toBeGreaterThan(150)
})
