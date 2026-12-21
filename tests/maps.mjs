import { launch, mobile } from './launch.mjs'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const remote = process.env.GAME_URL
const server = remote
  ? null
  : await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } })
await server?.listen()
const browser = await launch()
try {
  await mkdir('artifacts', { recursive: true })
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, ...mobile })
  const errors = []
  page.setDefaultTimeout(45000)
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text())
      console.error(m.text())
    }
  })
  const snap = (name) => page.screenshot({ path: `artifacts/${remote ? 'public-' : ''}${name}.jpg`, quality: 93 })
  const tap = (s) => page.locator(s).first().tap()
  const map = (id) => tap(`[data-map=${id}]`)
  const url = remote ?? server.resolvedUrls.local[0]
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('#train')
  await snap('harbor-menu')
  await map('canyon')
  await snap('canyon-menu')
  assert.equal(await page.locator('[data-map=canyon]').getAttribute('aria-pressed'), 'true')
  await tap('#train')
  await page.waitForSelector('#calOpen')
  await snap('canyon-training')
  await tap('.fireR')
  await page.waitForFunction(() => +document.querySelector('#clip').textContent < 30)
  console.log('range', await page.locator('.tally').innerText(), await page.locator('#zone').innerText())
  assert.equal(await page.locator('#zone').innerText(), '涡轮中庭')
  await tap('#calOpen')
  await tap('#calNext')
  await snap('canyon-motion')
  await tap('#calClose')
  await tap('.pause')
  await tap('#home')
  await page.reload()
  await page.waitForSelector('#match')
  assert.equal(await page.locator('[data-map=canyon]').getAttribute('aria-pressed'), 'true')
  await tap('#match')
  await map('port')
  await map('canyon')
  await tap('[data-count="5"]')
  await tap('[data-level="hard"]')
  await snap('canyon-setup')
  await tap('#deploy')
  await page.waitForSelector('#ready')
  assert.match(await page.locator('.supply header').innerText(), /赤峡电站/)
  await tap('#ready')
  if (!remote) {
    const stat = await page.evaluate(() => {
      const { match: m, game: g, controls, view } = qa
      m.step(15, controls.state)
      g.player.pos.set(-5.8, 3.1, 3.5)
      g.player.yaw = 0.76
      g.player.pitch = -0.22
      view.render(g, 0)
      return {
        worlds: view.worlds.size,
        actors: g.targets.length,
        calls: view.renderer.info.render.calls,
        webgl2: !view.renderer.getContext().isContextLost(),
      }
    })
    assert.ok(stat.worlds === 2 && stat.actors === 5 && stat.webgl2)
    console.log('map cache / combat', stat)
    await snap('canyon-bridge')
  } else await page.waitForFunction(() => document.querySelector('#stats').textContent.includes('敌 5'))
  await tap('.pause')
  await tap('#home')
  await map('port')
  await tap('#train')
  await page.waitForSelector('#calOpen')
  assert.equal(await page.locator('#zone').innerText(), '吊车广场')
  await snap('harbor-back')
  assert.deepEqual(errors, [])
  console.log('both maps + live panel + 5 opponents + reload OK')
} finally {
  await browser.close()
  await server?.close()
}
