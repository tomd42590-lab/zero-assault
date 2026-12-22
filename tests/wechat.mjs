// Test the exact compiled upload, not a separate HTML game. Firefox supplies real WebGL2
// plus a local wx-shaped event surface. No access to the WeChat client is implied.
import { launch } from './launch.mjs'
import { readFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const root = 'artifacts/wechat-game/'
assert.equal(JSON.parse(await readFile(root + 'project.config.json', 'utf8')).compileType, 'game')
assert.equal(JSON.parse(await readFile(root + 'game.json', 'utf8')).deviceOrientation, 'landscape')
const b = await launch()
try {
  const p = await b.newPage({ viewport: { width: 844, height: 390 } }),
    errors = []
  p.on('pageerror', (e) => {
    console.error(e.message)
    errors.push(e.message)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text())
      console.error(m.text().slice(0, 380))
    } else if (m.text().includes('ZeroAssault')) console.log(m.text())
  })
  await mkdir('artifacts', { recursive: true })
  await p.setContent('<style>*{margin:0}body{background:#123}body>canvas{width:100vw;height:100vh}</style>')
  await p.evaluate(() => {
    const cb = {},
      storage = {},
      touches = new Map(),
      frames = [],
      texts = []
    let main,
      now = 10000
    const wx = {
      createCanvas() {
        const c = document.createElement('canvas')
        if (!main) {
          main = c
          document.body.append(c)
        }
        return c
      },
      getWindowInfo: () => ({
        windowWidth: 844,
        windowHeight: 390,
        pixelRatio: 1,
        safeArea: { left: 42, top: 0, right: 802, bottom: 378 },
      }),
      getMenuButtonBoundingClientRect: () => ({ left: 720, top: 4, right: 810, bottom: 35 }),
      getStorageSync: (k) => storage[k],
      setStorageSync: (k, v) => (storage[k] = v),
      showModal: (o) => {
        throw Error(o.content)
      },
      setPreferredFramesPerSecond: (f) => {},
      vibrateShort: () => {},
      createWebAudioContext: () => new AudioContext(),
    }
    for (const k of ['TouchStart', 'TouchMove', 'TouchEnd', 'TouchCancel', 'Hide', 'Show', 'WindowResize'])
      wx['on' + k] = (fn) => (cb[k] = fn)
    const original = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (str, x, y, ...args) {
      texts.push({ str, x, y })
      return original.call(this, str, x, y, ...args)
    }
    window.wx = wx
    window.requestAnimationFrame = (fn) => frames.push(fn)
    Date.now = () => now
    window.apiTest = {
      texts,
      storage,
      advance(times, ms) {
        for (let i = 0; i < times; i++) {
          now += ms
          const f = frames.shift()
          if (!f) throw Error('Stopped drawing')
          f(now)
        }
      },
      touch(kind, list) {
        const changes = list.map(([identifier, clientX, clientY]) => ({ identifier, clientX, clientY }))
        for (const finger of changes) {
          if (kind === 'TouchEnd' || kind === 'TouchCancel') touches.delete(finger.identifier)
          else touches.set(finger.identifier, finger)
        }
        cb[kind]({ changedTouches: changes, touches: [...touches.values()] })
      },
      event: (key) => cb[key](),
      gl: () => [main.getContext('webgl2')?.isContextLost(), main.width, main.height],
    }
  })
  // Shadow browser globals when evaluating the production bundle. Only the mock API owns the DOM.
  const code = await readFile(root + 'game.js', 'utf8')
  await p.addScriptTag({
    content: `(function(window,document,location,navigator,localStorage,HTMLCanvasElement,OffscreenCanvas,devicePixelRatio,innerWidth,innerHeight,self){\n${code}\n})();`,
  })
  const shot = (key) => p.screenshot({ path: `artifacts/wx-${key}.jpg`, quality: 92 })
  const frame = (n = 1, dt = 33) => p.evaluate(([n, dt]) => apiTest.advance(n, dt), [n, dt])
  const text = () => p.evaluate(() => apiTest.texts.slice(-40).map((a) => a.str))
  const tap = async (name) => {
    await p.evaluate((name) => {
      const ui = apiTest.texts
        .slice()
        .reverse()
        .find((a) => a.str.includes(name))
      if (!ui) throw Error('Missing ' + name + JSON.stringify(apiTest.texts.slice(-25)))
      const one = [[78, ui.x, ui.y]]
      apiTest.touch('TouchStart', one)
      apiTest.touch('TouchEnd', one)
      apiTest.advance(1, 30)
    }, name)
  }
  const touch = (kind, pts) => p.evaluate(([kind, pts]) => apiTest.touch(kind, pts), [kind, pts])
  console.log('WebGL', await p.evaluate(() => apiTest.gl()))
  assert.deepEqual(await p.evaluate(() => apiTest.gl()), [false, 844, 390])
  await shot('home')
  await tap('设置')
  await tap('灵敏')
  await tap('完成并保存')
  await tap('赤峡电站')
  assert.equal(await p.evaluate(() => apiTest.storage['za-wx-01'].map), 'canyon')
  await tap('训练场')
  await frame()
  await shot('range')
  const pts = [
    [0, 157, 273],
    [3, 493, 198],
    [9, 130, 139],
    [12, 731, 288],
  ]
  await touch('TouchStart', pts)
  await touch('TouchMove', [
    [0, 157, 213],
    [3, 506, 196],
  ])
  await frame(3, 85)
  await shot('four')
  assert.ok((await text()).some((t) => /^2[0-9] \/ ∞/.test(t)))
  await touch('TouchCancel', pts)
  await p.evaluate(() => {
    apiTest.event('Hide')
    apiTest.advance(1, 2000)
    apiTest.event('Show')
    apiTest.advance(1, 50)
  })
  assert.ok((await text()).includes('行动暂停'))
  await tap('主菜单')
  await tap('废弃港口')
  await tap('开始对战')
  await tap('困难')
  await tap('开始游戏')
  await shot('shop')
  await tap('护甲')
  assert.ok((await text()).some((t) => t.startsWith('$150')))
  await tap('返回战场')
  await frame(1, 15100)
  await frame(2, 65)
  await shot('combat')
  assert.ok((await text()).some((t) => t.includes('敌 3')))
  await tap('暂停')
  await tap('继续游戏')
  await frame()
  assert.deepEqual(errors, [])
  console.log('WX simulation: menu, settings, both maps, four fingers, shot, pause, buy and 3-bot combat passed')
} finally {
  await b.close()
}
