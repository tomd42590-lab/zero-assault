import { Game, blank } from '../src/core/game'
import { PERF, defaults, GUNS } from '../src/config/tuning'
import { TYPES } from '../src/config/utility'
import { clearAt } from '../src/core/space'
import { strict as assert } from 'node:assert'
import { selectArena } from '../src/config/arenas'
selectArena(process.argv.includes('--canyon') ? 'canyon' : 'port')
let seed = 9472
Math.random = () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
const g = new Game({ ...defaults }),
  input = blank()
let shots = 0,
  blasts = 0,
  restarts = 0,
  active = 0
const restart = () => {
  g.duel('hard', 5, 4)
  g.player.arm(['rifle', 'smg', 'sniper', 'pistol', 'knife'])
  restarts++
}
g.onShot = () => shots++
g.onBlast = () => blasts++
restart()
const t = performance.now()
for (let i = 0; i < Math.round(600 / PERF.step); i++) {
  if (!g.player.alive || !g.targets.some((b) => b.alive) || g.time > 65) restart()
  if (i % 5 === 0) g.player.hp = 100
  input.fire = i % 200 < 164
  input.x = Math.sin(i * 0.011)
  input.y = Math.cos(i * 0.011)
  input.dx = 0.005 * Math.cos(i * 0.008)
  if (i % 127 === 0) input.actions.push('jump')
  if (i % 233 === 0) input.actions.push('crouch')
  if (i % 653 === 0) input.actions.push(GUNS[Math.floor(i / 653) % 5])
  if (i % 425 === 0) g.utility.toss(g.player, TYPES[Math.floor(i / 425) % 3])
  g.step(PERF.step, input)
  active += PERF.step
  for (const b of g.roster) {
    assert.ok(Number.isFinite(b.pos.lengthSq()))
    assert.ok(clearAt(b.pos, b.height), `${i}: ${b.name} at ${b.pos.toArray()}`)
  }
  assert.ok(g.utility.clouds.length <= 6 && g.utility.flying.length <= 6 && g.contacts.size <= 5)
}
console.log({
  simulatedSeconds: Math.round(active),
  shots,
  blasts,
  restarts,
  elapsedMs: Math.round(performance.now() - t),
})
