import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } })
await server.listen()
import { launch, mobile, useFirefox } from './launch.mjs'
const browser = await launch()
const page = await browser.newPage({ viewport: { width: 844, height: 390 }, ...mobile, deviceScaleFactor: 1 })
page.setDefaultTimeout(25000)
const errors = []
page.on('pageerror', (e) => {
  errors.push(String(e))
  console.error(e)
})
page.on('console', (m) => {
  if (m.type() === 'error') {
    errors.push(m.text())
    console.error(m.text())
  } else if (m.type() === 'warning') console.log(m.text().slice(0, 180))
})
const snap = (name) => page.screenshot({ path: `artifacts/${name}.jpg`, quality: 90, timeout: 30000 })
const tap = (sel) => page.locator(sel).first().tap()
const wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 25000 })
const qa = (fn) => page.evaluate(fn)
const lcd = useFirefox ? null : await page.context().newCDPSession(page)
const touch = (type, touchPoints) =>
  lcd
    ? lcd.send('Input.dispatchTouchEvent', { type, touchPoints })
    : page.evaluate(
        ({ type, touchPoints }) => {
          const event = {
            touchStart: 'pointerdown',
            touchMove: 'pointermove',
            touchEnd: 'pointerup',
            touchCancel: 'pointercancel',
          }[type]
          const list =
            type === 'touchStart'
              ? touchPoints.slice(-1)
              : touchPoints.length
                ? touchPoints
                : Array.from(qa.controls.holds.keys(), (id) => ({ id, x: 1, y: 1 }))
          for (const { x, y, id } of list)
            document
              .elementFromPoint(x, y)
              ?.dispatchEvent(
                new PointerEvent(event, {
                  clientX: x,
                  clientY: y,
                  pointerId: id,
                  pointerType: 'touch',
                  bubbles: true,
                  cancelable: true,
                }),
              )
        },
        { type, touchPoints },
      )
async function at(sel, id) {
  const { x, y, width, height } = await page.locator(sel).first().boundingBox()
  return { x: Math.round(x + width / 2), y: Math.round(y + height / 2), id }
}
try {
  await mkdir('artifacts', { recursive: true })
  await page.goto(server.resolvedUrls.local[0])
  await wait(() => !!window.qa)
  await snap('menu')
  await tap('#train')
  await wait(() => qa.game.time > 0.1)
  await snap('field')
  console.log(
    'renderer',
    await qa(() => ({
      calls: qa.view.renderer.info.render.calls,
      triangles: qa.view.renderer.info.render.triangles,
      webgl: qa.view.renderer.capabilities.isWebGL2,
    })),
  )
  const pts = [{ x: 148, y: 280, id: 1 }, { x: 540, y: 185, id: 2 }, await at('.fireL', 3), await at('.crouch', 4)]
  for (let i = 1; i <= 4; i++) await touch('touchStart', pts.slice(0, i))
  pts[0].y -= 58
  pts[1].x += 36
  pts[2].y += 8
  await touch('touchMove', pts)
  await wait(
    () =>
      qa.game.player.pos.z < 25.85 && qa.game.player.yaw > 0.1 && qa.game.stats.shots > 0 && qa.game.player.duck,
  )
  assert.equal(await qa(() => qa.controls.holds.size), 4)
  console.log('4 concurrent pointers ok')
  await touch('touchCancel', [])
  await wait(() => !qa.controls.holds.size && !qa.controls.state.fire && qa.controls.state.y === 0)
  await tap('.fireR')
  await tap('[data-act=sniper]')
  await wait(() => qa.game.player.gun === 'sniper' && !qa.game.player.equip)
  await tap('.aim')
  await tap('.aim')
  await wait(() => qa.game.player.scope === 2)
  await snap('scope')
  await page.setViewportSize({ width: 390, height: 844 })
  await wait(() => qa.mode() === 'paused')
  assert.equal(await page.isVisible('#portrait'), true)
  await page.setViewportSize({ width: 844, height: 390 })
  await tap('#resume')
  await qa(() => window.dispatchEvent(new Event('blur')))
  await wait(() => qa.mode() === 'paused')
  await tap('#prefs')
  await snap('prefs')
  await tap('#debug:not(small)')
  await tap('#edit')
  const point = await at('.fireL', 1)
  await touch('touchStart', [point])
  await touch('touchMove', [{ ...point, x: point.x + 60, y: point.y + 50 }])
  await touch('touchEnd', [])
  await tap('#done')
  assert.ok(await qa(() => qa.game.settings.layout.fireL.x > 0.13))
  await tap('#back')
  await tap('#home')
  await page.reload()
  await wait(() => !!window.qa)
  assert.ok(await qa(() => qa.game.settings.debug && qa.game.settings.layout.fireL.x > 0.13))
  assert.deepEqual(errors, [])
  console.log('field browser checks passed')
} catch (e) {
  await snap('failure').catch(() => {})
  throw e
} finally {
  await browser.close()
  await server.close()
}
