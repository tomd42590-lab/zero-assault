import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TouchPad } from '../src/wechat/input'
import type { MiniPlatform, TouchHandler } from '../src/wechat/api'
import { defaults } from '../src/config/tuning'
function setup() {
  const cbs: Record<string, TouchHandler> = {}
  const api = {
    onTouchStart: (f: TouchHandler) => (cbs.start = f),
    onTouchMove: (f: TouchHandler) => (cbs.move = f),
    onTouchCancel: (f: TouchHandler) => (cbs.cancel = f),
    onTouchEnd: (f: TouchHandler) => (cbs.end = f),
  } as unknown as MiniPlatform
  const pad = new TouchPad(api, { ...defaults })
  pad.width = 844
  pad.height = 390
  pad.radius = 45
  pad.playing = true
  pad.buttons = [
    { role: 'fireR', x: 680, y: 200, w: 55, h: 65 },
    { role: 'throw', x: 610, y: 90, w: 70, h: 55 },
    { role: 'fireL', x: 50, y: 90, w: 70, h: 60 },
  ]
  const event = (k: string, ...list: number[][]) =>
    cbs[k]({
      changedTouches: list.map(([identifier, clientX, clientY]) => ({ identifier, clientX, clientY })),
      touches: [],
    })
  return { pad, event }
}
test('微信触点 0、稀疏 ID、双开火按住移动，局部取消与系统中断', () => {
  const { pad, event } = setup()
  event('start', [0, 90, 265], [14, 530, 170], [42, 75, 110], [6, 718, 224])
  assert.equal(pad.held.size, 4)
  event('move', [0, 90, 195], [14, 558, 169], [6, 735, 238])
  assert.ok(pad.state.dx > 0 && pad.state.dy > 0 && pad.state.y === 1 && pad.state.fire)
  event('cancel', [42, 75, 110])
  assert.equal(pad.state.fire, true)
  event('end', [6, 740, 238])
  assert.equal(pad.state.fire, false)
  assert.equal(pad.state.y, 1)
  event('cancel')
  assert.equal(pad.held.size, 0)
  assert.equal(pad.state.y, 0)
  event('start', [99, 715, 222])
  assert.ok(pad.state.fire)
})
test('微信投掷只在对应手指松开后触发；暂停清理不能扔雷', () => {
  const { pad, event } = setup(),
    actions: string[] = []
  pad.throwEvent = (a) => actions.push(a)
  event('start', [1, 630, 119], [2, 490, 200])
  event('end', [2, 490, 200])
  pad.reset()
  assert.deepEqual(actions, ['throw', 'cancel'])
  pad.playing = true
  pad.buttons = [{ role: 'throw', x: 600, y: 95, w: 60, h: 45 }]
  event('start', [0, 630, 119])
  event('end', [0, 630, 119])
  assert.deepEqual(actions, ['throw', 'cancel', 'throw', 'release'])
})
