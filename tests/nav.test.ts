import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 as V } from 'three'
import { route, cover } from '../src/ai/nav'
import { circuits, SENSE } from '../src/config/bots'
import { PORT } from '../src/config/port'
import { BODY, PERF } from '../src/config/tuning'
import { Motion, clearAt, hasSight } from '../src/core/space'

const pos = (x: number, z: number, y = 0) => new V(x, y, z)

// Follow the actual acceleration, body radius and waypoint snap used by the AI.
// A line-of-sight polyline alone wouldn't detect an impossible turn or step.
function walk(start: V, goal: V) {
  const path = route(start, goal)
  assert.ok(path.length, `missing path from ${start.toArray()} to ${goal.toArray()}`)
  assert.ok(!path[0].equals(start))
  assert.ok(path[path.length - 1].distanceTo(goal) < 1e-5)
  const motion = new Motion(),
    delta = new V()
  motion.reset(start.x, start.z, start.y)
  let prev = start,
    length = 0
  for (const node of path) {
    assert.ok(clearAt(node, BODY.height), `invalid waypoint ${node.toArray()}`)
    const segment = prev.distanceTo(node)
    if (!prev.y && !node.y) {
      for (let n = 0; n < segment; n += 0.09) {
        delta.lerpVectors(prev, node, n / segment)
        assert.ok(clearAt(delta, BODY.height), `cut corner at ${delta.toArray()}`)
      }
    }
    length += segment
    prev = node
  }
  const speed = 4.9,
    maxSteps = Math.ceil((length / speed + 3) / PERF.step)
  let index = 0
  for (let i = 0; i < maxSteps; i++) {
    while (index < path.length && motion.pos.distanceTo(path[index]) < SENSE.snap) index++
    if (index === path.length) break
    delta.subVectors(path[index], motion.pos).setY(0).normalize().multiplyScalar(speed)
    motion.step(PERF.step, delta.x, delta.z)
    assert.ok(clearAt(motion.pos, BODY.height), `clipped at ${motion.pos.toArray()}`)
    assert.ok(motion.grounded, 'the path must not require a jump or fall')
  }
  assert.equal(index, path.length, `stuck at ${motion.pos.toArray()} aiming for ${goal.toArray()}`)
  assert.ok(motion.pos.distanceTo(goal) < SENSE.snap)
  return path
}

test('五个出生位均可绕开北侧集装箱抵达对侧', () => {
  for (const [x, z] of PORT.bots) {
    const path = walk(pos(x, z), pos(...PORT.player))
    assert.ok(path.some((p) => Math.abs(p.x) > 6 + BODY.radius))
  }
})

test('西巷窄缝、港口五条巡逻线、仓库正门和侧门均可通行', () => {
  walk(pos(-22.17, 6.26), pos(0.43, -23.36))
  walk(pos(-13.02, -1.67), pos(-22.15, 8.69))
  walk(pos(13, 20), pos(19, -10))
  walk(pos(19, -10), pos(4, 8))
  for (const [i, circuit] of circuits.entries()) {
    const [x, z] = PORT.bots[i]
    let start = pos(x, z)
    for (const [u, v] of circuit) {
      const goal = pos(u, v)
      walk(start, goal)
      start = goal
    }
  }
})

test('夹层上下同一 XZ 不跨层抄近路；坡中起终点双向可达', () => {
  const below = pos(19, -7),
    above = pos(19, -7, 2.8),
    mid = pos(20, 6, 1.4)
  const up = walk(below, above),
    down = walk(above, below)
  for (const path of [up, down]) {
    assert.ok(path.some((p) => p.z >= 10.5 && p.y === 0))
    assert.ok(path.some((p) => p.z === 1.5 && p.y === 2.8))
  }
  walk(mid, below)
  walk(below, mid)
  walk(mid, above)
  walk(above, mid)
  walk(pos(13, 12), pos(21, -11, 2.8))
  walk(pos(17, -10, 2.8), pos(13, 12))
  assert.equal(walk(pos(18, -9), pos(20, -8)).length, 1)
})

test('直线不多绕、结果互不共享；实心和越界目标回退至有效地面', () => {
  const a = pos(0, 26),
    b = pos(0, -26),
    before = route(a, b),
    second = route(a, b)
  assert.deepEqual(before, second)
  before[0].setScalar(999)
  before.pop()
  assert.deepEqual(route(a, b), second)
  assert.notEqual(second[second.length - 1], b)
  assert.deepEqual(route(a, a), [])
  assert.deepEqual(route(a, pos(0, 10)), [pos(0, 10)])
  // At z=0 the warehouse wall at x=22 is inside the x=22.5 perimeter.
  for (const [goal, limit] of [
    [pos(0, -21), 1.7],
    [pos(99, 0), 99 - 22 + BODY.radius + 0.03],
    [pos(-9.1, 15), 1.7],
  ] as const) {
    const path = route(a, goal),
      end = path[path.length - 1]
    assert.ok(clearAt(end, BODY.height))
    assert.ok(!end.equals(goal) && end.distanceTo(goal) <= limit)
    walk(a, end)
  }
})

test('中路、西巷和仓库掩体可走到，威胁点看不到头胸和肩部', () => {
  for (const [start, threat] of [
    [pos(0, 0), pos(0, 22)],
    [pos(-14, 7), pos(-13, 0)],
    [pos(13, 0), pos(13, -12)],
    [pos(0, -26), pos(0, 26)],
    [pos(14, 12), pos(14, -12)],
  ]) {
    const spot = cover(start, threat)
    assert.ok(spot)
    assert.ok(spot.distanceTo(start) < 10 && clearAt(spot, BODY.height))
    walk(start, spot)
    const eye = threat.clone().setY(threat.y + BODY.eye)
    const shoulder = new V(spot.z - eye.z, 0, eye.x - spot.x).normalize().multiplyScalar(0.39)
    for (const h of [BODY.eye, BODY.height - 0.02, BODY.eye * 0.72]) {
      assert.ok(!hasSight(eye, spot.clone().setY(spot.y + h)))
    }
    for (const s of [-1, 1])
      assert.ok(
        !hasSight(
          eye,
          spot
            .clone()
            .setY(spot.y + 1.13)
            .addScaledVector(shoulder, s),
        ),
      )
    const again = cover(start, threat)
    assert.deepEqual(again, spot)
    assert.notEqual(again, spot)
  }
})
