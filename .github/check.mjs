// Run from the checkout on an Actions runner. Playwright lives outside the project.
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'

const html = await readFile('dist/index.html', 'utf8')
assert.ok(!html.includes('<!--SCRIPTS-->') && !html.includes('<!--STYLES-->'))
assert.doesNotMatch(html, /(?:src|href)=["'](?:file:|(?:\.\/)?assets\/)/)
const url = 'http://127.0.0.1:4186/'
const server = spawn(process.execPath, ['serve.mjs'], { stdio: ['ignore', 'pipe', 'inherit'] })
let browser
try {
  await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(() => { throw Error('Preview server stopped') })
  ])
  browser = await chromium.launch({
    channel: 'chrome',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  })
  for (const [view, width, height] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'no-preference' })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)) })
    page.on('response', r => { if (r.status() >= 400) errors.push('HTTP ' + r.status()) })
    await page.route('**/*', route => {
      if (route.request().url().startsWith(url)) return route.continue()
      errors.push('Unexpected external request')
      return route.abort()
    })
    await page.goto(url)
    await page.locator('.loader').waitFor({ state: 'detached' })
    await page.locator('.product.rendered canvas').first().waitFor({ state: 'visible' })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForFunction(() => Array.from(document.images).every(i => i.complete && i.naturalWidth))
    const shot = async name => {
      await page.screenshot({path: 'preview/' + view + '-' + name + '.jpg', type: 'jpeg', quality: 88})
      console.log(view, name)
    }
    const seek = async screens => {
      await page.evaluate(n => window.scrollTo(0, Math.round(n * document.querySelector('.stage').clientHeight)), screens)
    }
    const settled = () => page.waitForFunction(() => {
      const button = document.querySelector('.replay')
      return !button.disabled && button.style.opacity === '1' &&
        document.querySelector('.wordmark').style.clipPath === 'none'
    })
    await settled()
    await shot('hero')
    await page.locator('.replay').click()
    await page.waitForFunction(() => document.querySelector('.replay').disabled)
    await settled()
    await seek(.54)
    await page.waitForFunction(() => document.querySelector('.replay').disabled &&
      getComputedStyle(document.querySelector('.wordmark')).opacity < .75)
    await shot('lift')
    await seek(2.68)
    await page.waitForFunction(() => document.querySelector('.statement').style.opacity === '1'
      && !document.querySelector('.statement .pending') && !document.querySelector('.typing'))
    await shot('statement')
    await seek(0)
    await settled()
    await page.waitForFunction(() => document.querySelector('.statement').style.opacity === '0')
    assert.equal(await page.locator('.product.rendered canvas').count(), 1)
    console.log(view, 'replay, lift and reverse passed')
    await seek(8.13)
    await page.waitForFunction(() => ['.handle-heading', '.cut-labels'].every(s => getComputedStyle(document.querySelector(s)).opacity === '1'))
    await shot('handle')
    await page.goto(url + '#the-chef')
    await page.waitForFunction(() => {
      const t = document.querySelector('.chef-type')
      return getComputedStyle(t.parentElement).opacity === '1' && getComputedStyle(t).clipPath.startsWith('inset(')
    })
    const title = page.locator('.chef-type')
    const partial = await title.boundingBox()
    await shot('mask')
    await seek(12.64)
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.chef-type')).clipPath === 'none')
    const open = await title.boundingBox()
    for (const key of ['x','y','width','height']) assert.ok(Math.abs(partial[key] - open[key]) < 1, 'Heading moved on reveal')
    await shot('chef')
    await page.goto(url + '#build')
    await page.locator('#build').waitFor({ state: 'visible' })
    await shot('set')
    assert.ok(await page.locator('.product.rendered canvas').count())
    await page.emulateMedia({reducedMotion:'reduce'})
    await page.waitForFunction(() => !document.querySelector('.loader') &&
      !document.querySelector('.product canvas') && document.querySelector('.replay')?.disabled)
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser?.close()
  server.kill()
}
