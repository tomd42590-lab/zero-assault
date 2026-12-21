import { launch, mobile } from './launch.mjs'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
})
await server.listen()
const b = await launch(),
  seconds = Number(process.env.SECONDS_TO_TEST || 600)
try {
  const p = await b.newPage({ viewport: { width: 640, height: 320 }, ...mobile })
  const errors = []
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e)
  })
  p.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text())
    if (e.text().includes('sample:')) console.log(e.text())
  })
  await mkdir('artifacts', { recursive: true })
  await p.goto(server.resolvedUrls.local[0])
  await p.tap('#match')
  await p.tap('[data-level=hard]')
  await p.tap('[data-count="5"]')
  await p.tap('#deploy')
  const result = await p.evaluate(async (seconds) => {
    const { game: g, match: m, controls: c, view: v, audio } = window.qa,
      renderer = v.renderer
    if (m.phase === 'buy') m.step(15, c.state)
    let start = performance.now(),
      sample = start,
      intervalFrames = 0,
      frames = 0,
      loss = 0,
      shots = 0,
      bursts = 0,
      rounds = 0
    const stats = []
    const shot = g.onShot,
      blast = g.onBlast
    g.onShot = (e) => {
      shot(e)
      shots++
    }
    g.onBlast = (k, v) => {
      blast(k, v)
      bursts++
    }
    renderer.domElement.addEventListener('webglcontextlost', () => loss++)
    // Explicit stress fixture: regenerate both sides, cycle weapons, move and repeatedly use utility.
    // The real requestAnimationFrame path (including normal 3D rendering) stays enabled.
    const setup = () => {
      g.duel('hard', 5, 4)
      g.player.arm(['rifle', 'pistol', 'smg', 'sniper', 'knife'])
      m.phase = 'combat'
      m.remaining = 150
      rounds++
    }
    setup()
    return new Promise((resolve, reject) => {
      const frame = () => {
        try {
          const t = performance.now(),
            elapsed = (t - start) / 1000
          if (qa.mode() !== 'active' || m.phase !== 'combat')
            throw Error('game interrupted: ' + qa.mode() + ' / ' + m.phase)
          frames++
          intervalFrames++
          if (g.time > 50 || !g.player.alive || !g.targets.some((bot) => bot.alive)) setup()
          g.player.hp = 100
          for (const a of g.targets) if (a.alive) a.hp = 100
          const input = c.state
          input.fire = true
          input.y = Math.sin(frames * 0.067)
          input.x = Math.cos(frames * 0.051)
          input.dx = 0.031
          if (frames % 87 === 0) input.actions.push(g.player.owned[Math.floor(frames / 87) % 5])
          if (frames % 41 === 0) g.utility.toss(g.player, ['frag', 'smoke', 'flash'][Math.floor(frames / 41) % 3])
          if (t - sample >= 30000 || elapsed >= seconds) {
            const report = {
              seconds: +elapsed.toFixed(1),
              frames,
              fps: +((intervalFrames * 1000) / (t - sample)).toFixed(2),
              sim: g.time.toFixed(1),
              calls: renderer.info.render.calls,
              geometries: renderer.info.memory.geometries,
              textures: renderer.info.memory.textures,
              shots,
              bursts,
              rounds,
            }
            stats.push(report)
            console.log('sample:', JSON.stringify(report))
            intervalFrames = 0
            sample = t
          }
          if (elapsed >= seconds) {
            resolve({
              seconds: elapsed,
              frames,
              loss,
              shots,
              bursts,
              rounds,
              renderer: renderer.getContext().getParameter(7937),
              sound: audio.ctx?.state ?? 'unsupported',
              samples: stats,
            })
            return
          }
          requestAnimationFrame(frame)
        } catch (e) {
          reject(e)
        }
      }
      requestAnimationFrame(frame)
    })
  }, seconds)
  const record = { ...result, errors }
  await writeFile('artifacts/endurance.json', JSON.stringify(record, null, 2))
  console.log('endurance:', JSON.stringify({ ...result, samples: undefined, errors }))
  assert.ok(result.frames > 0 && result.shots > 0 && result.loss === 0 && result.seconds >= seconds)
  assert.deepEqual(errors, [])
} finally {
  await b.close()
  await server.close()
}
