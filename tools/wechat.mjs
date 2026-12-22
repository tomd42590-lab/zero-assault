// Build a self-contained Mini Game, with no HTML, eval, network loader or npm step on the user's computer.
import { build } from 'esbuild'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const out = 'artifacts/wechat-game'
await mkdir(out, { recursive: true })
const result = await build({
  entryPoints: ['src/wechat/main.ts'],
  outfile: out + '/game.js',
  bundle: true,
  platform: 'neutral',
  mainFields: ['module', 'main'],
  format: 'iife',
  target: 'es2019',
  charset: 'utf8',
  minifyWhitespace: false,
  minifySyntax: false,
  minifyIdentifiers: false,
  legalComments: 'inline',
  metafile: true,
  inject: ['src/wechat/bridge.ts'],
  write: false,
})
const js = result.outputFiles[0].text
assert.ok(
  !Object.keys(result.metafile.inputs).some(
    (x) => x.startsWith('src/ui/') || x.endsWith('.css') || x === 'src/main.ts',
  ),
)
assert.ok(!/\beval\s*\(|\bnew Function\s*\(|\bimport\s*\(/.test(js), 'unsupported dynamic code')
assert.ok(Buffer.byteLength(js) < 4 * 1024 * 1024)
const license = await readFile('node_modules/three/LICENSE', 'utf8')
await writeFile(out + '/game.js', `/*! Three.js r180\n${license}\n*/\n${js}`)
for (const name of ['project.config.json', 'game.json']) await copyFile('wechat/' + name, out + '/' + name)
console.log(
  `微信调试工程: ${out}, game.js ${Math.ceil(Buffer.byteLength(js) / 1024)} KiB, ${Object.keys(result.metafile.inputs).length} modules`,
)
