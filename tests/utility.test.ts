import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 as V } from 'three'
import { Fighter } from '../src/core/combat'
import { Game, blank } from '../src/core/game'
import { Match } from '../src/match/match'
import { Canister, Utility, exposure, fragDamage, segmentInSmoke } from '../src/core/utility'
import { TYPES, THROW } from '../src/config/utility'
import { PERF, defaults } from '../src/config/tuning'
const dt = PERF.step
const actor = (id = 0, x = 0, z = 10) => {
  const b = new Fighter(id, String(id))
  b.spawn(x, z, 0)
  return b
}
const quiet = { blast: () => {}, damage: () => {} }
test('手雷：按住预览、打断不消耗，松手后 3 秒炸，实落点匹配反弹预览', () => {
  const g = new Game({ ...defaults })
  let blasts = 0
  const center = new V()
  g.onBlast = (_, p) => {
    blasts++
    center.copy(p)
  }
  const b = g.player
  b.pos.z = -17
  g.throwable('throw')
  g.utility.plan(b)
  assert.ok(g.utility.preview.length > 3)
  g.throwable('cancel')
  assert.equal(g.utility.flying.length, 0)
  assert.ok(g.utility.inventory.has('frag'))
  g.throwable('throw')
  g.utility.plan(b)
  const predicted = g.utility.preview.at(-1)!.clone()
  g.throwable('release')
  assert.equal(g.utility.flying.length, 1)
  for (let i = 0; i < 269; i++) g.step(dt, blank())
  assert.equal(blasts, 0)
  g.step(dt, blank())
  assert.equal(blasts, 1)
  assert.ok(center.distanceTo(predicted) < 0.01)
  assert.ok(center.z > -19.7)
})
test('手雷半径 6 米、中心 90，墙体遮挡；闪光背面减弱、墙后免疫', () => {
  const b = actor()
  assert.equal(fragDamage(new V(0, 0.15, 10), b), 90)
  assert.equal(fragDamage(new V(0, 0.15, 7), b), 45)
  assert.equal(fragDamage(new V(0, 0.15, 4), b), 0)
  assert.equal(exposure(new V(0, 1.62, 8), b), 2.5)
  assert.ok(exposure(new V(0, 1.62, 12), b) < 1)
  b.pos.z = -18.7
  assert.equal(fragDamage(new V(0, 1, -23), b), 0)
  assert.equal(exposure(new V(0, 1.62, -23), b), 0)
})
test('烟雾双向遮挡、内外检测，辅助瞄准与自动开火均不穿烟，15 秒消散', () => {
  const g = new Game({ ...defaults, auto: true }),
    u = g.utility,
    a = g.player.origin(),
    b = g.targets[0].origin(),
    c = new Canister()
  c.pos.lerpVectors(a, b, 0.5)
  c.pos.y = 0.15
  c.kind = 'smoke'
  u.detonate(c, g.roster, quiet)
  u.step(0.55, g.roster, quiet)
  assert.ok(!g.sees(a, b) && !g.sees(b, a))
  assert.ok(segmentInSmoke(c.pos, c.pos, u.clouds))
  assert.equal(g.assist(), 1)
  for (let i = 0; i < 30; i++) g.step(dt, blank())
  assert.equal(g.stats.shots, 0)
  u.step(14, g.roster, quiet)
  assert.equal(u.clouds.length, 1)
  u.step(0.2, g.roster, quiet)
  assert.equal(u.clouds.length, 0)
  assert.ok(g.sees(a, b))
  assert.ok(g.assist() < 1)
})
test('投掷物每种限一，存活继承，阵亡清空，AI 按难度投掷', () => {
  const g = new Game({ ...defaults }),
    m = new Match(g)
  m.start('hard', 3)
  for (const k of TYPES) {
    assert.ok(m.buy(k))
    assert.ok(!m.buy(k))
  }
  assert.equal(m.money, 0)
  m.step(15, blank())
  g.throwable('throw')
  g.throwable('release')
  assert.equal(g.utility.inventory.size, 2)
  m.finish('行动超时')
  m.next()
  assert.equal(g.utility.inventory.size, 2)
  m.step(15, blank())
  g.player.hp = 0
  m.finish('阵亡')
  m.next()
  assert.equal(g.utility.inventory.size, 0)
  const u = new Utility(),
    f = actor(1),
    s = actor(2),
    point = new V(0, 0, 0)
  u.opponent(f, point, 'easy', 4)
  assert.equal(u.flying.length, 0)
  u.opponent(f, point, 'hard', 5)
  u.opponent(s, point, 'hard', 5)
  assert.deepEqual(
    u.flying.map((b) => b.kind),
    ['flash', 'smoke'],
  )
  u.opponent(f, point, 'hard', 20)
  assert.equal(u.flying.length, 2)
})
test('投掷物和烟雾有容量上限，不因反复使用而增长', () => {
  const u = new Utility(),
    f = actor()
  for (let i = 0; i < 15; i++) {
    for (let j = 0; j < 12; j++) u.toss(f, 'smoke')
    assert.equal(u.flying.length, THROW.max)
    u.step(1.8, [f], quiet)
    assert.ok(u.clouds.length <= THROW.max)
    assert.equal(u.flying.length, 0)
  }
  u.reset()
  assert.equal(u.clouds.length, 0)
})
