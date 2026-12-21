import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Controls } from '../src/input/pointer'
import { defaults } from '../src/config/tuning'
import { Game } from '../src/core/game'

// Headless unit harness; browser.mjs separately covers browser delivery and actual pointer capture.
function controller() {
  const noop = () => {},
    elem = {
      addEventListener: noop,
      setPointerCapture: noop,
      clientWidth: 96,
      firstElementChild: { setAttribute: noop, removeAttribute: noop },
      style: {},
    }
  Object.assign(globalThis, { window: elem, document: elem, innerWidth: 840, innerHeight: 390 })
  const c = new Controls(elem as unknown as HTMLElement, elem as unknown as HTMLElement, { ...defaults })
  c.active = true
  return c
}
function ev(pointerId: number, x: number, y: number, role?: string) {
  return {
    type: 'pointerdown',
    pointerId,
    clientX: x,
    clientY: y,
    pointerType: 'touch',
    preventDefault() {},
    target: {
      closest() {
        return role ? { dataset: { act: role }, classList: { add() {}, remove() {} } } : undefined
      },
    },
  } as unknown as PointerEvent
}
test('独立指针、对称开火键、滑动越界和取消', () => {
  const c = controller()
  c.start(ev(71, 60, 260))
  c.start(ev(3, 480, 195))
  c.start(ev(77, 620, 120, 'fireR'))
  c.start(ev(83, 200, 90, 'fireL'))
  c.move(ev(71, 60, 250))
  assert.ok(c.state.y > 0 && c.state.y < 0.46)
  c.move(ev(71, 60, 150))
  assert.equal(c.state.y, 1)
  c.move(ev(3, 490, 190))
  const turn = c.state.dx
  c.move(ev(77, 665, 140))
  assert.ok(c.state.dx > turn && c.state.dy > 0)
  c.end(ev(77, 665, 140))
  assert.equal(c.state.fire, true)
  c.end(ev(83, 300, 50))
  assert.equal(c.state.fire, false)
  assert.equal(c.state.y, 1)
  c.end(ev(71, 200, 160))
  assert.equal(c.state.y, 0)
  c.reset()
  assert.equal(c.holds.size, 0)
  assert.equal(c.state.actions.length, 0)
})
test('同一帧内轻触一次可开火，失焦清空未消费输入', () => {
  const c = controller(),
    g = new Game({ ...defaults })
  const e = ev(1, 600, 180, 'fireR')
  c.start(e)
  c.end(e)
  g.step(0.01, c.state)
  assert.equal(g.stats.shots, 1)
  c.start(e)
  c.reset()
  g.step(0.2, c.state)
  assert.equal(g.stats.shots, 1)
})
