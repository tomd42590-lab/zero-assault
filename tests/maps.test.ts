import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 as V } from 'three'
import { arena, selectArena, blocks, circuits } from '../src/config/arenas'
import { BODY, PERF, defaults } from '../src/config/tuning'
import { Game, blank } from '../src/core/game'
import { cast } from '../src/core/combat'
import { clearAt, hasSight, Motion, wallRay } from '../src/core/space'
import { route, cover } from '../src/ai/nav'
import { SENSE } from '../src/config/bots'
const dt = PERF.step
const at = ([x, z, y = 0]: readonly number[]) => new V(x, y, z)
afterEach(() => selectArena('port'))
function walk(start: V, end: V) {
  const path = route(start, end),
    m = new Motion(),
    v = new V()
  m.reset(start.x, start.z, start.y)
  const detail = `${start.toArray()} → ${end.toArray()}`
  assert.ok(path.at(-1)?.distanceTo(end)! < 0.02, 'route ' + detail + ' ' + JSON.stringify(path))
  for (let step = 0; step < 2100 && path.length; step++) {
    if (m.pos.distanceTo(path[0]) < SENSE.snap) {
      path.shift()
      continue
    }
    v.subVectors(path[0], m.pos).setY(0).normalize().multiplyScalar(4.9)
    m.step(dt, v.x, v.z)
    assert.ok(clearAt(m.pos, BODY.height), 'collision ' + detail + ' ' + m.pos.toArray())
  }
  assert.ok(
    m.pos.distanceTo(end) < SENSE.snap,
    'stuck ' + detail + ' at ' + m.pos.toArray() + ' heading ' + JSON.stringify(path),
  )
}
test('换图重建：遮挡、靶位横移范围、雷达感知及掩体缓存', () => {
  const g = new Game({ ...defaults })
  for (const id of ['port', 'canyon', 'port', 'canyon'] as const) {
    selectArena(id)
    g.train()
    assert.equal(arena.id, id)
    assert.equal(blocks, arena.blocks)
    assert.equal(g.targets.length, arena.targets.length)
    const p = g.player
    assert.ok(clearAt(p.pos, p.height))
    assert.equal(cast(p.origin(), p.direction(), g.targets).id, 1)
    for (const [x, z, amp, , y = 0] of arena.targets)
      for (let i = -10; i <= 10; i++)
        assert.ok(clearAt(new V(x + (amp * i) / 10, y, z), BODY.height), `${id} target ${x},${z} at ${i}`)
    g.duel('hard', 5)
    for (const b of g.targets) {
      assert.ok(clearAt(b.pos, b.height))
      assert.equal(hasSight(p.origin(), b.origin()), false)
      walk(b.pos, p.pos)
    }
    g.perception()
    assert.equal(g.contacts.size, 0)
    const spot = cover(g.targets[0].pos, p.pos)
    assert.ok(spot && clearAt(spot, BODY.height))
  }
})
test('赤峡电站：5 条巡逻线实走、上下桥切换和廊道通行', () => {
  selectArena('canyon')
  for (const [i, points] of circuits.entries()) {
    let prev = at(arena.bots[i])
    for (const target of points) {
      const next = at(target)
      walk(prev, next)
      prev = next
    }
  }
  assert.ok(Math.abs(wallRay(new V(0, 1, 11), new V(0, 1, 0)) - 4.775) < 1e-6)
  const low = new V(-5.8, 0, -3),
    high = low.clone().setY(3.1)
  walk(low, high)
  walk(high, low)
  walk(new V(-17, 0, 4), new V(15, 0, 0))
})
test('赤峡电站：1 到 5 人都能巡逻并交战', () => {
  selectArena('canyon')
  const g = new Game({ ...defaults })
  for (let n = 1; n <= 5; n++) {
    g.duel('medium', n)
    let shots = 0
    g.onShot = (e) => {
      if (e.who.id) shots++
    }
    for (let i = 0; i < 90 * 42 && !shots; i++) g.step(dt, blank())
    assert.ok(shots > 0, `${n} bots never fired`)
  }
})
