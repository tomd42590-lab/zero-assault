import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 as V } from 'three'
import { Game, blank } from '../src/core/game'
import { Fighter, damage, cast } from '../src/core/combat'
import { Motion, clearAt, hasSight, wallRay } from '../src/core/space'
import { BODY, PERF, defaults, GUNS, specs } from '../src/config/tuning'
import { PORT, blocks } from '../src/config/port'
const dt = PERF.step
function run(m: Motion, x: number, z: number, n: number) {
  for (let i = 0; i < n; i++) {
    m.step(dt, x, z)
    assert.ok(clearAt(m.pos, m.height), `collision at ${m.pos.toArray()}`)
  }
}
test('出生点有效且互相不可见；中路可射击靶', () => {
  const g = new Game({ ...defaults }),
    p = g.player
  for (const [x, z] of PORT.bots) {
    const v = new V(x, 0, z)
    assert.ok(clearAt(v, BODY.height))
    assert.ok(!hasSight(p.origin(), v.setY(BODY.eye)))
  }
  for (const b of g.targets) assert.ok(clearAt(b.pos, b.height), b.name)
  assert.deepEqual(cast(p.origin(), p.direction(), g.targets).id, 1)
})
test('边界、墙滑、仓库坡道双向、平台下方', () => {
  const m = new Motion()
  m.reset(0, 26)
  run(m, 0, -6, 990)
  assert.ok(m.pos.z > -19.5)
  run(m, 5, -2, 90)
  assert.ok(m.pos.x > 4)
  m.reset(19, 14)
  run(m, 0, -5, 300)
  assert.equal(m.pos.y, 2.8)
  run(m, 0, 5, 320)
  assert.equal(m.pos.y, 0)
  m.reset(14, -10)
  run(m, 6, 0, 150)
  assert.equal(m.pos.y, 0)
  assert.ok(m.pos.x > 21 && m.pos.x < 22)
  assert.ok(Math.abs(wallRay(new V(19, 5, 6), new V(0, -1, 0)) - 3.6) < 0.001)
})
test('4 万步随机推杆、跳蹲切换，不穿墙、不掉出地图', () => {
  const m = new Motion()
  let seed = 8
  function rand() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (const [x, z] of [PORT.player, ...PORT.bots, [19, 12], [-13, 8]]) {
    m.reset(x, z)
    for (let j = 0; j < 50; j++) {
      const a = rand() * Math.PI * 2
      for (let i = 0; i < 100; i++) {
        m.step(dt, Math.sin(a) * 6, Math.cos(a) * 6, i === 0 && j % 3 === 0, j % 8 === 0)
        assert.ok(m.pos.y >= 0 && Math.abs(m.pos.x) < 22.5 && Math.abs(m.pos.z) < 30)
        assert.ok(
          clearAt(m.pos, m.height),
          `${m.pos.toArray()} ${JSON.stringify(blocks.filter((b) => Math.abs(m.pos.x - b.x) < b.w / 2 + 0.31 && Math.abs(m.pos.z - b.z) < b.d / 2 + 0.31))}`,
        )
      }
    }
  }
})
test('伤害倍率、背刺、头盔护甲', () => {
  const b = new Fighter(1, 'D'),
    d = new V(0, 0, -1)
  assert.equal(damage('pistol', b, 'head', d), 112)
  assert.equal(damage('knife', b, 'limb', d), 100)
  assert.equal(damage('knife', b, 'head', d.negate()), 40)
  b.armor = b.helmet = true
  assert.equal(damage('rifle', b, 'head', d), 105)
  assert.equal(damage('pistol', b, 'torso', d), 21)
  assert.equal(damage('rifle', b, 'limb', d), 21)
})
test('五种武器射速，训练无限备弹，开镜、回正及松杆精度', () => {
  const g = new Game({ ...defaults })
  const p = g.player,
    c = blank()
  c.fire = true
  for (const gun of GUNS) {
    g.train()
    p.gun = gun
    for (let i = 0; i < 90; i++) g.step(dt, c)
    assert.ok(Math.abs(g.stats.shots - Math.ceil(specs[gun].rpm / 60)) <= 1, gun)
  }
  g.train()
  for (let i = 0; i < 600; i++) g.step(dt, c)
  assert.ok(g.stats.shots > 30)
  assert.equal(p.mag.reserve, 90)
  c.fire = false
  for (let i = 0; i < 90; i++) g.step(dt, c)
  assert.ok(Math.abs(p.kickY) < 0.001)
  p.switchTo('sniper')
  p.aim()
  p.aim()
  assert.equal(p.scope, 2)
  p.aim()
  assert.equal(p.scope, 0)
  c.x = 1
  for (let i = 0; i < 40; i++) g.step(dt, c)
  let moving = p.spread
  c.x = 0
  for (let i = 0; i < 13; i++) g.step(dt, c)
  assert.ok(p.sinceMove < 0.15)
  g.step(dt, c)
  assert.ok(p.sinceMove >= 0.15 && p.spread < moving)
})
test('自动开火需连续对准 0.2 秒且不穿过墙体', () => {
  const g = new Game({ ...defaults, auto: true }),
    i = blank()
  for (let n = 0; n < 17; n++) g.step(dt, i)
  assert.equal(g.stats.shots, 0)
  g.step(dt, i)
  g.step(dt, i)
  assert.equal(g.stats.shots, 1)
  g.train()
  g.player.pos.z = -18
  for (let n = 0; n < 90; n++) g.step(dt, i)
  assert.equal(g.stats.shots, 0)
})
