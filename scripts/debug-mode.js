const fs = require('node:fs')
const path = require('node:path')
const { _electron: electron } = require('playwright-core')

const root = path.resolve(__dirname, '..')
const stateFile = path.join(process.env.APPDATA || '', 'hongguo-player', 'hongguo-state.json')

async function main() {
  try {
    fs.unlinkSync(stateFile)
  } catch {}

  const app = await electron.launch({ args: ['.'], cwd: root })
  const page = await app.firstWindow()
  page.on('console', (message) => console.log('[console]', message.type(), message.text()))
  page.on('pageerror', (error) => console.log('[pageerror]', error.message))

  await page.waitForSelector('.hero__title')
  await page.locator('.btn--primary').click()
  await page.waitForSelector('.immersive')
  console.log('mode1:', await page.locator('[data-player-mode]').getAttribute('data-player-mode'))
  for (let i = 0; i < 12; i += 1) {
    await page.waitForTimeout(1000)
    const t = await page.locator('.control__time').first().innerText().catch(() => 'n/a')
    console.log('t+' + (i + 1) + 's', t)
  }
  console.log('immersive class:', await page.locator('.immersive').getAttribute('class'))
  console.log('back visible:', await page.locator('.immersive__back').isVisible())
  await page.locator('.immersive__back').click()
  console.log('after click, immersive count:', await page.locator('.immersive').count())
  await page.waitForSelector('.hero__title')
  console.log('home visible at', new Date().toISOString())
  console.log('state:', fs.existsSync(stateFile) ? fs.readFileSync(stateFile, 'utf-8').slice(0, 400) : 'missing')

  await page.getByRole('button', { name: '最近观看' }).first().click()
  await page.waitForTimeout(800)
  console.log('history posters:', await page.locator('.poster').count())
  await page.locator('.poster__hit').first().click()
  await page.waitForTimeout(2500)
  console.log('mode2:', await page.locator('[data-player-mode]').getAttribute('data-player-mode'))
  console.log('has resume:', await page.locator('.resume').count(), 'has immersive:', await page.locator('.immersive').count())
  await page.screenshot({ path: 'artifacts/debug-mode.png' })
  await app.close()
}

main().catch((error) => {
  console.error('DEBUG FAILED:', error)
  process.exitCode = 1
})
