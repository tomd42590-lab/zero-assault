import { launch, mobile } from './launch.mjs'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } })
await server.listen()
const b = await launch()
try {
  const p = await b.newPage({ viewport: { width: 760, height: 360 }, ...mobile })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text())
  })
  await mkdir('artifacts', { recursive: true })
  const snap = (name) => p.screenshot({ path: `artifacts/${name}.jpg`, quality: 92 })
  await p.goto(server.resolvedUrls.local[0])
  const tap = (s) => p.locator(s).first().tap()
  await tap('#match')
  await tap('[data-count="1"]')
  await tap('#deploy')
  await tap('[data-item="helmet"]')
  for (let r = 1; r <= 5; r++) {
    await p.waitForSelector('#ready')
    if (r === 2) await tap('[data-item="rifle"]')
    const state = await p.evaluate(() => {
      const { game: g, match: m, controls: c } = window.qa
      // Move one bot to a known, visible firing lane, then run the same step / hit / payout logic.
      m.step(15, c.state)
      g.targets[0].spawn(0, 23, Math.PI)
      const input = { x: 0, y: 0, dx: 0, dy: 0, fire: true, actions: [] }
      for (let i = 0; i < 180 && m.phase === 'combat'; i++) m.step(1 / 90, input)
      return [m.phase, m.wins, m.total.kills, g.player.helmet, g.player.gun]
    })
    assert.deepEqual(state, ['settle', r, r, true, r === 1 ? 'pistol' : 'rifle'])
    if (r === 1) await snap('round')
    if (await p.isVisible('#next')) await tap('#next')
  }
  await p.waitForSelector('#again')
  await snap('report')
  await tap('#again')
  await p.waitForSelector('#ready')
  assert.deepEqual(
    await p.evaluate(() => [qa.match.money, qa.match.round, qa.match.total.kills, qa.match.history.length]),
    [800, 1, 0, 0],
  )
  assert.deepEqual(errors, [])
  console.log('5:0 series, reward, report and restart passed')
} finally {
  await b.close()
  await server.close()
}
