import { launch, mobile } from './launch.mjs'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } })
await server.listen()
const browser = await launch()
try {
  await mkdir('artifacts', { recursive: true })
  const p = await browser.newPage({ viewport: { width: 844, height: 390 }, ...mobile })
  const problems = []
  p.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text())
  })
  p.on('pageerror', (e) => problems.push(e.message))
  p.setDefaultTimeout(45000)
  await p.goto(server.resolvedUrls.local[0])
  const tap = (s) => p.locator(s).first().tap()
  const snap = (name) => p.screenshot({ path: `artifacts/${name}.jpg`, quality: 91 })
  await tap('#match')
  await tap('[data-level="hard"]')
  await tap('[data-count="5"]')
  await snap('setup')
  await tap('#deploy')
  await p.waitForFunction(() => window.qa?.game.squad)
  assert.deepEqual(await p.evaluate(() => [qa.game.difficulty, qa.game.targets.length]), ['hard', 5])
  await snap('shop')
  await tap('[data-item=armor]')
  await tap('#ready')
  await tap('.shop')
  await tap('#ready')
  await p.evaluate(() => {
    if (qa.match.phase === 'buy') qa.match.step(15, qa.controls.state)
  })
  // Test fixture: line up all models in clear view without changing their gear or sensing.
  const result = await p.evaluate(() => {
    const { game, view } = qa
    game.targets.forEach((b, i) => {
      b.spawn((i - 2) * 1.6, 18 - Math.abs(2 - i), Math.PI)
    })
    game.perception()
    view.render(game, 0)
    qa.hud.draw(game, 0)
    return {
      contacts: game.contacts.size,
      calls: view.renderer.info.render.calls,
      triangles: view.renderer.info.render.triangles,
      webgl: !view.renderer.getContext().isContextLost(),
    }
  })
  console.log('5-person scene', result)
  assert.ok(result.calls > 10 && result.calls < 75 && result.webgl && result.contacts === 5)
  await snap('duel')
  await tap('.pause')
  await p.waitForSelector('#resume')
  await tap('#home')
  await p.waitForSelector('#match')
  assert.deepEqual(problems, [])
  console.log('duel browser ok')
} finally {
  await browser.close()
  await server.close()
}
