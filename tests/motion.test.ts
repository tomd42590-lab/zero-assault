import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Game, blank } from '../src/core/game'
import { stickCurve } from '../src/input/pointer'
import { defaults, PERF, PRESETS, BODY, AIM } from '../src/config/tuning'
const dt = PERF.step

test('摇杆死区无跳速，不同灵敏度单调且都能满速', () => {
  for (const gain of [0.55, 0.95, 1, 1.75]) {
    let last = 0
    for (let n = 0; n <= 1000; n++) {
      const m = stickCurve(n / 1000, gain)
      assert.ok(m >= last && m <= 1 && m - last < 0.02)
      last = m
    }
    assert.equal(last, 1)
    assert.equal(stickCurve(0.075, gain), 0)
  }
  assert.ok(stickCurve(0.5, 1.3) > stickCurve(0.5, 0.8))
})
test('30/60/90/120Hz 转向总量相等，平滑关闭即时转向，打断后不残留', () => {
  for (const fps of [30, 60, 90, 120]) {
    const g = new Game({ ...defaults, assist: false, vertical: 0.7, smooth: 0.83 }),
      c = blank()
    for (let i = 0; i < fps; i++) {
      c.dx = 2 / fps
      c.dy = 0.4 / fps
      g.look(1 / fps, c)
    }
    for (let i = 0; i < fps; i++) g.look(1 / fps, c)
    assert.ok(Math.abs(g.player.yaw - 2) < 1e-6)
    assert.ok(Math.abs(g.player.pitch + 0.28) < 1e-6)
    c.dx = 1
    g.look(0.006, c)
    g.resetLook()
    const yaw = g.player.yaw
    g.look(0.02, c)
    assert.equal(g.player.yaw, yaw)
    g.settings.smooth = 0
    c.dx = 0.42
    g.look(0.005, c)
    assert.equal(g.player.yaw, yaw + 0.42)
  }
})
test('三预设仅调响应，不加速上限；松杆停稳，开镜二段无突变', () => {
  const starts = []
  for (const profile of Object.values(PRESETS)) {
    const g = new Game({ ...defaults, ...profile }),
      p = g.player,
      c = blank()
    c.y = 1
    g.step(dt, c)
    starts.push(p.speed)
    for (let n = 0; n < 70; n++) g.step(dt, c)
    assert.ok(Math.abs(p.speed - BODY.speed * p.spec.speed) < 0.01)
    c.y = 0
    for (let n = 0; n < 17; n++) g.step(dt, c)
    assert.equal(p.speed, 0)
    p.switchTo('sniper')
    p.aim()
    for (let n = 0; n < 18; n++) g.step(dt, c)
    assert.equal(p.fov, AIM.zoom[0])
    p.aim()
    assert.equal(p.fov, AIM.zoom[0])
    g.step(dt, c)
    assert.ok(p.fov < AIM.zoom[0] && p.fov > AIM.zoom[1])
    for (let n = 0; n < 16; n++) g.step(dt, c)
    assert.equal(p.fov, AIM.zoom[1])
    p.aim()
    assert.equal(p.fov, AIM.zoom[1])
    g.step(dt, c)
    assert.ok(p.fov - AIM.zoom[1] < 1)
  }
  assert.ok(starts[0] < starts[1] && starts[1] < starts[2])
})
