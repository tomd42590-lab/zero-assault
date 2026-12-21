// Benchmark simulation only, never turn these numbers into a GPU FPS claim.
import { Game, blank } from '../src/core/game'
import { PERF, defaults } from '../src/config/tuning'
import { DIFFICULTIES } from '../src/config/bots'
import assert from 'node:assert/strict'
let seed = 233
Math.random = () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
const g = new Game({ ...defaults }),
  input = blank(),
  samples: number[] = []
for (const d of DIFFICULTIES) {
  let shots = 0,
    hits = 0
  const states = new Set<string>()
  let first = -1
  g.duel(d, 5, 4)
  g.onShot = (s) => {
    if (s.who.id) {
      if (first < 0) first = g.time
      shots++
      if (s.hit.id === 0) hits++
    }
  }
  // Keep the same living target for the full sample to measure peak attack load.
  for (let i = 0; i < 90 * 60; i++) {
    g.player.hp = 100
    const t = performance.now()
    g.step(PERF.step, input)
    samples.push(performance.now() - t)
    for (const b of g.squad!.bots) states.add(b.state)
  }
  console.log(
    d,
    '1min simulated, first shot(s)',
    first.toFixed(2),
    'shots',
    shots,
    'hits',
    hits,
    'states',
    Array.from(states).join(','),
    'replans',
    g.squad!.bots.map((b) => b.replans),
  )
  assert.ok(shots > 0 && hits > 0)
}
samples.sort((a, b) => a - b)
console.log(
  '5 bots, CPU step ms: p50 / p95 / p99 / max',
  ...[0.5, 0.95, 0.99, 1].map((q) =>
    samples[Math.min(samples.length - 1, Math.floor(samples.length * q))].toFixed(3),
  ),
)
