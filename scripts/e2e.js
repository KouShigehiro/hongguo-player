/**
 * 端到端验收：驱动真实 Electron 窗口，验证首页、首次播放页、续播页、推荐页与设置页。
 * 运行：node scripts/e2e.js
 */
const fs = require('node:fs')
const path = require('node:path')
const { _electron: electron } = require('playwright-core')

const root = path.resolve(__dirname, '..')
const stateFile = path.join(process.env.APPDATA || '', 'hongguo-player', 'hongguo-state.json')

function assert(condition, message) {
  if (!condition) throw new Error(`断言失败：${message}`)
}

/** 将 "mm:ss" 或 "hh:mm:ss" 解析为秒，避免只截取最后一段导致误判 */
function parseClock(text) {
  return String(text)
    .trim()
    .split(':')
    .reduce((total, part) => total * 60 + Number(part || 0), 0)
}

/** 轮询播放时间，直到超过阈值或超时（演示片源 30s，阈值 8s 可稳定进入续播态） */
async function waitPlaybackSeconds(page, threshold, timeout = 30000) {
  const deadline = Date.now() + timeout
  let current = 0
  while (Date.now() < deadline) {
    const text = await page.locator('.control__time').first().innerText()
    current = parseClock(text.split('/')[0])
    if (current >= threshold) return current
    await page.waitForTimeout(400)
  }
  throw new Error(`等待播放进度超时，当前 ${current}s < ${threshold}s`)
}

async function main() {
  // 每次验收都从干净状态开始，保证「首次播放 / 续播」路径可复现
  try {
    fs.unlinkSync(stateFile)
  } catch {}

  let app
  try {
    app = await electron.launch({ args: ['.'], cwd: root })
    const page = await app.firstWindow()
    page.on('console', (message) => {
      if (message.type() === 'error') console.log('[renderer error]', message.text())
    })
    page.on('pageerror', (error) => console.log('[pageerror]', error.message))

    await page.waitForSelector('.hero__title', { timeout: 25000 })
    const heroTitle = await page.locator('.hero__title').innerText()
    assert(heroTitle.length > 0, '首页 Billboard 标题为空')
    console.log('home ok:', heroTitle)
    await page.screenshot({ path: 'artifacts/01-home.png' })

    // 首次打开：应进入图 3 的沉浸式播放界面
    await page.locator('.btn--primary').click()
    await page.waitForSelector('.immersive', { timeout: 15000 })
    assert((await page.locator('.resume').count()) === 0, '首次播放不应出现续播窗口')
    await waitPlaybackSeconds(page, 8)
    await page.mouse.move(720, 420)
    await page.screenshot({ path: 'artifacts/02-player-initial.png' })

    const timeText = await page.locator('.control__time').first().innerText()
    assert(parseClock(timeText.split('/')[0]) >= 8, `播放进度不足，当前 ${timeText}`)
    console.log('player ok, time =', timeText)

    // 返回首页，进度已写入历史。
    // 注意：沉浸式播放器 3 秒后会自动隐藏控制条（pointer-events: none），
    // 因此点击返回前必须先移动鼠标唤回控制条，否则点击会一直等待。
    await page.mouse.move(700, 380)
    await page.waitForTimeout(300)
    await page.locator('.immersive__back').click()
    await page.waitForSelector('.hero__title')

    // 再次打开：应自动切换为图 4 的续播窗口
    await page.getByRole('button', { name: '最近观看' }).first().click()
    await page.waitForSelector('.page--collection .page__title', { timeout: 10000 })
    const historyTitle = await page.locator('.page--collection .page__title').innerText()
    assert(historyTitle === '最近观看', `未进入最近观看页：${historyTitle}`)
    const firstTitle = await page.locator('.page--collection .poster__title').first().innerText()
    console.log('history first:', firstTitle)
    await page.locator('.page--collection .poster__hit').first().click()
    await page.waitForSelector('[data-player-mode]', { timeout: 15000 })
    const mode = await page.locator('[data-player-mode]').getAttribute('data-player-mode')
    console.log('mode after history click:', mode)
    assert(mode === 'resume', `未切换到续播界面，当前模式 ${mode}`)
    await page.waitForSelector('.resume', { timeout: 15000 })
    const hint = await page.locator('.resume__hint').innerText()
    assert(hint.includes('继续播放'), `续播提示缺失：${hint}`)
    console.log('resume ok:', hint)
    await page.waitForTimeout(1200)
    await page.screenshot({ path: 'artifacts/03-resume.png' })

    // 回到主界面（关闭播放器后会回到进入前的页面，即「最近观看」）-> 推荐页
    await page.locator('.resume__chrome .pill').first().click()
    await page.waitForSelector('.page--collection .page__title', { timeout: 10000 })
    await page.getByRole('button', { name: '为你推荐' }).first().click()
    await page.waitForSelector('.rec-grid', { timeout: 10000 })
    const reasonCount = await page.locator('.rec-grid .reason').count()
    assert(reasonCount > 0, '推荐理由未渲染')
    console.log('recommend ok, reasons =', reasonCount)
    await page.screenshot({ path: 'artifacts/04-recommend.png', fullPage: true })

    // 设置页：GPU 探测结果
    await page.getByRole('button', { name: '设置' }).click()
    await page.waitForSelector('.gpu-card__name', { timeout: 10000 })
    const gpu = await page.locator('.gpu-card__name').innerText()
    console.log('settings gpu:', gpu)
    await page.screenshot({ path: 'artifacts/05-settings.png', fullPage: true })

    console.log('E2E PASSED')
  } finally {
    if (app) await app.close().catch(() => undefined)
  }
}

main().catch((error) => {
  console.error('E2E FAILED:', error)
  process.exitCode = 1
})
