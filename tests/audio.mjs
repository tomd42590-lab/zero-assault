// Render the actual sound engine through the browser's Web Audio implementation
// without depending on speakers, an OS audio daemon or audible output.
import { launch } from './launch.mjs'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } })
await server.listen()
const browser = await launch()
try {
  const page = await browser.newPage()
  await page.route('**/audio-probe', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Audio</title>' }),
  )
  await page.goto(new URL('audio-probe', server.resolvedUrls.local[0]).href)
  const levels = await page.evaluate(async () => {
    const { Sound } = await import('/src/audio/sound.ts'),
      { Fighter } = await import('/src/core/combat.ts'),
      { defaults } = await import('/src/config/tuning.ts')
    const player = new Fighter(0, 'listener'),
      actor = new Fighter(1, 'source')
    actor.gun = 'rifle'
    const render = async (x) => {
      const ctx = new OfflineAudioContext(2, 24000, 24000)
      window.AudioContext = function () {
        return ctx
      }
      actor.pos.x = x
      const audio = new Sound(defaults, player)
      audio.unlock()
      audio.shot(actor)
      const record = await ctx.startRendering()
      return [0, 1].map((i) => record.getChannelData(i).reduce((sum, v) => sum + v * v, 0))
    }
    return [await render(-3), await render(3)]
  })
  console.log('offline stereo energy [left,right]', levels)
  const [l, r] = levels
  assert.ok(l[0] > l[1] * 4 && r[1] > r[0] * 4 && l[0] > 0 && r[1] > 0)
} finally {
  await browser.close()
  await server.close()
}
