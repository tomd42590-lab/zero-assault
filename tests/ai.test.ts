import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 as V } from 'three'
import { Fighter } from '../src/core/combat'
import { Game, blank } from '../src/core/game'
import { observe, audible, Squad } from '../src/ai/squad'
import { BODY, PERF, RAD, defaults } from '../src/config/tuning'
import { DIFFICULTIES, BRAINS, profiles } from '../src/config/bots'
import { clearAt } from '../src/core/space'
const dt = PERF.step
let seed = 11
Math.random = () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
const fresh = (i: number, x: number, z: number, yaw = 0) => {
  const b = new Fighter(i, String(i))
  b.spawn(x, z, yaw)
  return b
}
test('感知边界：100°/40 米、遮挡、15 米跑步、40 米枪声', () => {
  const a = fresh(0, 0, 25),
    b = fresh(1, 0, 15)
  assert.ok(observe(a, b))
  a.yaw = 51 * RAD
  assert.equal(observe(a, b), null)
  a.yaw = 49 * RAD
  assert.ok(observe(a, b))
  a.yaw = 0
  b.pos.z = -16
  assert.equal(observe(a, b), null)
  b.pos.z = 15
  assert.equal(
    observe(a, b, () => false),
    null,
  )
  a.pos.z = -18
  b.pos.z = -24
  assert.equal(observe(a, b), null)
  assert.ok(audible(new V(), { id: 0, pos: new V(0, 0, 15), type: 'run' }))
  assert.ok(!audible(new V(), { id: 0, pos: new V(0, 0, 15.01), type: 'run' }))
  assert.ok(audible(new V(), { id: 0, pos: new V(0, 0, 40), type: 'shot' }))
  assert.ok(!audible(new V(), { id: 0, pos: new V(0, 0, 40.01), type: 'shot' }))
})
test('丢失后只搜索最后观测；不在感知外更新，困难共享真实报告', () => {
  const a = fresh(1, 0, 21),
    b = fresh(2, 1, 22, Math.PI),
    p = fresh(0, 0, 14),
    s = new Squad([a, b], 'hard')
  const actions = { visible: () => true, fire: () => {}, reload: () => {} }
  s.update(dt, p, actions)
  assert.deepEqual(s.bots[0].lastKnown, p.pos)
  assert.deepEqual(s.bots[1].lastKnown, p.pos)
  p.pos.set(4, 0, -27)
  for (let i = 0; i < 18; i++) s.update(dt, p, actions)
  for (const brain of s.bots) {
    assert.deepEqual(brain.lastKnown, new V(0, 0, 14))
    assert.equal(brain.state, '搜索')
  }
  const g = new Game({ ...defaults })
  g.duel('medium', 1)
  g.player.pos.z = -17
  g.targets[0].pos.z = -24
  g.perception()
  assert.equal(g.contacts.size, 0)
  g.sound(g.targets[0], 'shot')
  assert.equal(g.contacts.get(1)?.seen, false)
  g.targets[0].pos.z = -25
  assert.equal(g.contacts.get(1)?.pos.z, -24)
})
test('卡住两秒重新规划；换弹和低血撤退', () => {
  const bot = fresh(1, 0, 3),
    p = fresh(0, 0, 14),
    s = new Squad([bot], 'hard'),
    brain = s.bots[0]
  brain.destination = new V(0, 0, 16)
  brain.path = [new V(0, 0, 16)]
  for (let i = 0; i < 185; i++) {
    bot.pos.set(0, 0, 3)
    brain.follow(dt, i * dt)
  }
  assert.equal(brain.replans, 1)
  bot.spawn(-3, -2, Math.PI)
  bot.mag.clip = 0
  bot.hp = 15
  const actions = { visible: () => true, fire: () => {}, reload: () => {} }
  s.update(dt, p, actions)
  assert.equal(brain.state, '换弹')
  assert.ok(bot.reload > 0)
  bot.reload = 0
  bot.refill('pistol')
  brain.coverUntil = 2
  brain.update(dt, 1, actions, true)
  assert.equal(brain.state, '撤退')
})
for (const difficulty of DIFFICULTIES)
  test(`${difficulty} 5 人：反应时间、火力上限与统一生命值`, () => {
    const cfg = BRAINS[difficulty],
      p = fresh(0, 0, 12),
      team = Array.from({ length: 5 }, (_, i) => fresh(i + 1, i - 2, 22)),
      s = new Squad(team, difficulty)
    let first = Infinity,
      peak = 0
    for (let k = 0; k < 270; k++) {
      s.update(dt, p, {
        visible: () => true,
        fire: (b) => {
          first = Math.min(first, s.time)
          b.fire()
        },
        reload: () => {},
      })
      peak = Math.max(peak, s.bots.filter((b) => b.firingUntil > s.time).length)
    }
    assert.ok(Math.abs(first - dt - cfg.delay) < 0.02, `first ${first}`)
    assert.equal(peak, cfg.cap)
    assert.ok(team.every((b) => b.hp === BODY.hp))
    for (const r of [1, 2, 3, 4, 9])
      assert.equal(
        team.filter((_, i) => profiles(r, difficulty, i) === 'sniper').length,
        difficulty === 'hard' && r > 3 ? 1 : 0,
      )
  })
test('轻推不产生脚步事件，跑步产生；静止目标能被五人组搜寻发现', () => {
  const g = new Game({ ...defaults })
  g.duel('medium', 5)
  let heard = 0,
    shots = 0
  g.onSound = (s) => {
    if (!s.id && s.type === 'run') heard++
  }
  g.onShot = (s) => {
    if (s.who.id) shots++
  }
  const input = blank()
  input.y = 0.35
  for (let i = 0; i < 90; i++) g.step(dt, input)
  assert.equal(heard, 0)
  input.y = 1
  for (let i = 0; i < 40; i++) g.step(dt, input)
  assert.ok(heard > 0)
  input.y = 0
  for (let i = 0; i < 90 * 48 && !g.finished; i++) {
    g.step(dt, input)
    for (const b of g.targets) assert.ok(clearAt(b.pos, b.height), b.pos.toArray().join(','))
  }
  assert.ok(shots > 0, JSON.stringify(g.targets.map((b) => b.pos)))
  assert.ok(g.finished)
})
