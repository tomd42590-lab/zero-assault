// Offline-capable single file, no imports, fetches, CDNs or servers required.
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
const read = async (p) => readFile(join('dist', p), 'utf8')
let html = await read('index.html')
const asset = (re) => {
  const path = html.match(re)?.[1]
  if (!path) throw new Error(`Missing bundled asset: ${re}`)
  return read(path)
}
const js = await asset(/src="([^"]+\.js)"/),
  css = await asset(/href="([^"]+\.css)"/)
html = html
  .replace(/<script\b.*?<\/script>/g, '')
  .replace(/<link\b[^>]+>/g, '')
  .replace('</head>', () => `<style>${css}</style></head>`)
  .replace('</body>', () => `<script type="module">${js.replace(/<\/script/gi, '<\\/script')}</script></body>`)
await writeFile('dist/零点突击.html', html)
console.log('单文件版本', Buffer.byteLength(html), 'bytes')
