import { launch, mobile } from './launch.mjs'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } })
await server.listen()
const b = await launch()
try {
  await mkdir('artifacts', { recursive: true })
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, ...mobile })
  const errors = []
  p.setDefaultTimeout(45000)
  p.on('pageerror', (e) => errors.push(e.message))
  const tap = (sel) => p.locator(sel).first().tap()
  const snap = (name) => p.screenshot({ path: `artifacts/${name}.jpg`, quality: 90 })
  await p.goto(server.resolvedUrls.local[0])
  await tap('#prefs')
  await tap('#feel')
  await tap('[data-preset="灵敏"]')
  await snap('feel')
  assert.equal(await p.evaluate(() => qa.game.settings.hip), 1.28)
  await tap('#feelRevert')
  assert.equal(await p.evaluate(() => qa.game.settings.hip), 1)
  await tap('[data-preset="稳定"]')
  await tap('#feelBack')
  await tap('#back')
  await tap('#train')
  await tap('#calOpen')
  await tap('#calNext')
  await p.locator('.liveFeel input').evaluate((el) => {
    el.value = '87'
    el.dispatchEvent(new Event('input'))
    el.dispatchEvent(new Event('change'))
  })
  await p.keyboard.down('w')
  await p.waitForFunction(
    () => qa.game.player.speed > 1 && document.querySelector('.readings').innerText.includes('100%'),
  )
  await snap('live-feel')
  await p.keyboard.up('w')
  await tap('#calClose')
  await tap('.pause')
  assert.ok(!(await p.isVisible('#calOpen')))
  await p.reload()
  await p.waitForSelector('#train')
  assert.deepEqual(await p.evaluate(() => [qa.game.settings.zoom, qa.game.settings.response]), [0.87, 0.92])
  assert.deepEqual(errors, [])
  console.log('Motion presets, undo, live telemetry, save and reload passed')
} finally {
  await b.close()
  await server.close()
}
