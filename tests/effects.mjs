import { launch, mobile } from './launch.mjs'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } })
await server.listen()
const b = await launch()
try {
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, ...mobile })
  const errors = []
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e)
  })
  p.on('console', (e) => {
    if (e.type() === 'error') {
      errors.push(e.text())
      console.error(e.text())
    }
  })
  await mkdir('artifacts', { recursive: true })
  await p.goto(server.resolvedUrls.local[0])
  p.setDefaultTimeout(60000)
  await p.waitForFunction(() => !!window.qa)
  const tap = (sel) => p.locator(sel).first().tap(),
    snap = (name) => p.screenshot({ path: `artifacts/${name}.jpg`, quality: 94 })
  assert.ok(await p.evaluate(() => !qa.audio.ctx))
  await tap('#train')
  await tap('.cycle')
  await tap('.cycle')
  const hold = async (type) =>
    p
      .locator('.throw')
      .dispatchEvent(type, {
        pointerType: 'touch',
        pointerId: 77,
        clientX: 665,
        clientY: 135,
        bubbles: true,
        cancelable: true,
      })
  await hold('pointerdown')
  console.log(
    'held',
    await p.evaluate(() => [
      qa.game.utility.aiming,
      qa.game.utility.selected,
      qa.game.utility.inventory.size,
      qa.mode(),
      qa.controls.holds.size,
      qa.game.player.reload,
    ]),
  )
  await p.waitForFunction(() => qa.game.utility.aiming && qa.game.utility.preview.length > 5, null, {
    timeout: 12000,
  })
  await snap('trajectory')
  const state = await p.evaluate(() => [
    qa.game.utility.selected,
    qa.game.utility.preview.length,
    qa.audio.ctx?.state,
  ])
  console.log('smoke preview, points, AudioContext:', state)
  assert.equal(state[0], 'smoke')
  await hold('pointerup')
  await p.waitForFunction(() => qa.game.utility.clouds.length === 1 && qa.game.utility.clouds[0].radius > 3.5)
  await snap('smoke')
  await tap('.fireR')
  await p.waitForFunction(() => qa.game.stats.shots > 0)
  await tap('.reload')
  await p.waitForFunction(() => qa.game.player.reload > 0)
  await snap('reload')
  const fx = await p.evaluate(() => {
    const { game: g, feedback: f, audio: a } = qa
    for (const gun of ['pistol', 'smg', 'rifle', 'sniper', 'knife']) {
      g.player.gun = gun
      a.shot(g.player)
    }
    for (const kind of ['frag', 'flash', 'smoke']) a.blast(kind, g.player.pos)
    g.player.gun = 'rifle'
    a.hit(true)
    a.step(g.player.pos)
    a.heartbeat()
    a.result(true)
    a.result(false)
    for (let i = 1; i <= 5; i++) {
      g.stats.kills = i
      g.targets[i - 1].hp = 0
      g.onDamage(g.player, g.targets[i - 1], 100, false, true)
    }
    g.onDamage(g.targets[4], g.player, 1, false, false)
    f.draw()
    return {
      streak: f.callout.textContent,
      damage: !f.incoming.hidden,
      buffers: a.buffers.size,
      voices: a.voices.length,
      feedback: f.feed.children.length,
      ctx: a.ctx?.state,
    }
  })
  console.log('feedback', fx)
  assert.equal(fx.streak, '清场  ×5')
  assert.ok(fx.damage && fx.buffers >= 15 && fx.voices <= 18 && fx.feedback === 4)
  await snap('streak')
  await tap('.pause')
  await p.waitForFunction(() => !qa.audio.enabled)
  await tap('#resume')
  await p.waitForFunction(() => qa.audio.enabled)
  assert.deepEqual(errors, [])
  console.log('effects ok')
} finally {
  await b.close()
  await server.close()
}
