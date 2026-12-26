/**
 * 在线片库 → 自有播放器界面 冒烟测试：
 *  1) 进入「在线片库」，加载官方播放页（用户登录态分区）
 *  2) 主进程捕获官方页面自身请求到的播放地址
 *  3) 点击「用播放器观看」，切到沉浸式播放器，校验远程视频真正起播
 */
const path = require('node:path')
const fs = require('node:fs')
const { _electron: electron } = require('playwright-core')

const root = path.resolve(__dirname, '..')
const electronPath = require('electron')
const installedExe = process.env.HONGGUO_EXE || ''
const launchOptions = installedExe
  ? { executablePath: installedExe, args: [] }
  : { executablePath: electronPath, args: ['.'], cwd: root }

const PLAYER_URL = 'https://hongguoduanju.com/player/7703101760809749528'

async function main() {
  const app = await electron.launch(launchOptions)
  try {
    const page = await app.firstWindow()
    await page.waitForSelector('.hero__title', { timeout: 30000 })
    await page.getByRole('button', { name: '在线片库' }).first().click()
    await page.waitForSelector('.online__stage', { timeout: 10000 })
    console.log('online page mounted')

    await page.evaluate((target) => {
      void window.hongguo.online.open(target)
    }, PLAYER_URL)

    // 等官方页面起播、主进程捕获到媒体地址，按钮点亮
    await page.waitForSelector('.online__watch:not([disabled])', { timeout: 60000 })
    console.log('media captured, switching to player UI')
    await page.locator('.online__watch').click()

    await page.waitForSelector('.immersive', { timeout: 15000 })
    const title = await page.locator('.immersive__heading h1').innerText()
    console.log('player title:', title)

    const deadline = Date.now() + 25000
    let state = null
    while (Date.now() < deadline) {
      state = await page.evaluate(() => {
        const video = document.querySelector('.stage__video')
        if (!video) return null
        return {
          src: String(video.currentSrc || video.src).slice(0, 60),
          paused: video.paused,
          currentTime: Number(video.currentTime.toFixed(2)),
          duration: Number.isFinite(video.duration) ? Number(video.duration.toFixed(1)) : -1,
          errorCode: video.error ? video.error.code : null
        }
      })
      if (state && state.currentTime > 1) break
      await page.waitForTimeout(500)
    }

    console.log('player video state:', JSON.stringify(state))
    if (!state) throw new Error('播放器未渲染 video')
    if (!/^(https?:|hongguo-media:)/i.test(state.src)) throw new Error(`播放源不是在线地址：${state.src}`)
    if (state.errorCode) throw new Error(`远程视频解码失败：${state.errorCode}`)
    if (state.currentTime <= 1) throw new Error('在线视频未起播')

    await page.screenshot({ path: 'artifacts/09-online-player-ui.png' })
    console.log('ONLINE PLAYER SMOKE PASSED')
  } finally {
    await app.close().catch(() => undefined)
  }
}

main().catch((error) => {
  console.error('ONLINE PLAYER SMOKE FAILED:', error)
  process.exitCode = 1
})
