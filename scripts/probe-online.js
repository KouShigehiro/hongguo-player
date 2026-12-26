/**
 * 在线播放可行性实验：在 Electron 中加载红果官方播放页，探测
 *  1) 页面能否正常加载（标题/是否需要登录）
 *  2) <video> 能否拿到 duration / 起播
 *  3) 是否出现 Widevine/EME 报错（标准 Electron 无 Widevine CDM）
 *  4) 实际请求的媒体类型（m3u8 / mp4 / 分片）
 */
const path = require('node:path')
const fs = require('node:fs')
const { _electron: electron } = require('playwright-core')

const root = path.resolve(__dirname, '..')
const electronPath = require('electron')
const mainJs = path.join(root, 'artifacts', 'online-probe', 'main.js')

async function main() {
  const app = await electron.launch({ executablePath: electronPath, args: [mainJs] })
  try {
    const page = await app.firstWindow()
    const mediaRequests = []
    const emeErrors = []

    page.on('request', (req) => {
      const url = req.url()
      if (/\.(m3u8|mp4|ts|m4s)(\?|$)/i.test(url) || /video|play/i.test(url)) {
        mediaRequests.push(`${req.resourceType()} ${url.slice(0, 160)}`)
      }
    })
    page.on('console', (msg) => {
      const text = msg.text()
      if (/widevine|EME|MediaKeys|DRM|NotSupported/i.test(text)) emeErrors.push(text.slice(0, 200))
    })
    page.on('pageerror', (err) => emeErrors.push(`pageerror: ${err.message.slice(0, 200)}`))

    await page.waitForTimeout(10000)
    console.log('title:', await page.title())
    console.log('url:', page.url())

    // 模拟用户点击播放：先点 video 元素，再兜底调用 play()（页面已放开自动播放策略）
    await page.locator('video').first().click({ force: true }).catch(() => undefined)
    await page.waitForTimeout(1500)
    const afterClick = await page.evaluate(() => {
      const v = document.querySelector('video')
      return v ? { paused: v.paused, currentTime: Number(v.currentTime.toFixed(2)) } : null
    })
    console.log('after click:', JSON.stringify(afterClick))
    if (afterClick && afterClick.paused) {
      await page.evaluate(() => document.querySelector('video')?.play().catch(() => undefined))
    }
    await page.waitForTimeout(5000)
    const playing = await page.evaluate(() => {
      const v = document.querySelector('video')
      return v ? { paused: v.paused, currentTime: Number(v.currentTime.toFixed(2)), readyState: v.readyState } : null
    })
    console.log('after play:', JSON.stringify(playing))

    const state = await page.evaluate(async () => {
      const v = document.querySelector('video')
      const info = {
        hasVideo: Boolean(v),
        mediaKeysCtor: typeof window.MediaKeys !== 'undefined',
        videoSrc: v ? String(v.currentSrc || v.src).slice(0, 160) : '',
        readyState: v ? v.readyState : -1,
        duration: v ? v.duration : -1,
        currentTime: v ? Number(v.currentTime.toFixed(2)) : -1,
        paused: v ? v.paused : null,
        errorCode: v && v.error ? v.error.code : null,
        videoCount: document.querySelectorAll('video').length
      }
      // 直接询问 Widevine 是否可用
      try {
        await navigator.requestMediaKeySystemAccess('com.widevine.alpha', [
          { initDataTypes: ['cenc'], videoCapabilities: [{ contentType: 'video/mp4; codecs="avc1.42E01E"' }] }
        ])
        info.widevine = 'available'
      } catch (error) {
        info.widevine = `unavailable: ${String(error && error.name)}`
      }
      return info
    })

    console.log('video state:', JSON.stringify(state, null, 2))
    console.log('media requests (前 8 条):')
    console.log([...new Set(mediaRequests)].slice(0, 8).join('\n') || '(无媒体请求)')
    console.log('EME / 报错:')
    console.log(emeErrors.join('\n') || '(无)')

    await page.screenshot({ path: 'artifacts/07-online-probe.png' })
    fs.writeFileSync('artifacts/online-probe-result.json', JSON.stringify({ state, mediaRequests, emeErrors }, null, 2))
    console.log('PROBE DONE')
  } finally {
    await app.close().catch(() => undefined)
  }
}

main().catch((error) => {
  console.error('PROBE FAILED:', error)
  process.exitCode = 1
})
