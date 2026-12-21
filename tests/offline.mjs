import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { launch, mobile } from './launch.mjs'
const b = await launch()
try {
  const p = await b.newPage({ viewport: { width: 740, height: 360 }, ...mobile, offline: true })
  const errors = []
  p.on('pageerror', (e) => {
    console.error(e)
    errors.push(e)
  })
  p.on('console', (e) => {
    if (e.type() === 'error') {
      console.error(e.text())
      errors.push(e.text())
    }
  })
  await p.goto(pathToFileURL('dist/零点突击.html').href)
  await p.tap('#train')
  await p.tap('.fireR')
  await p.waitForFunction(() => +document.querySelector('#clip').textContent < 30)
  await p.tap('.pause')
  await p.waitForSelector('#resume')
  assert.equal(errors.length, 0)
  console.log('file:// offline play, shot and pause passed')
} finally {
  await b.close()
}
