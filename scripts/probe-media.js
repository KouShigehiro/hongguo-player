/**
 * 诊断：官方页面捕获到的媒体地址在播放器里能否直接播。
 * 分别测试：无 Referer / 带 Referer / 带在线分区 Cookie 三种情况下的 HTTP 状态与类型。
 */
const path = require('node:path')
const { _electron: electron } = require('playwright-core')

const root = path.resolve(__dirname, '..')
const electronPath = require('electron')

async function main() {
  const app = await electron.launch({ executablePath: electronPath, args: ['.'], cwd: root })
  try {
    const page = await app.firstWindow()
    await page.waitForSelector('.hero__title', { timeout: 30000 })
    await page.getByRole('button', { name: '在线片库' }).first().click()
    await page.waitForSelector('.online__stage', { timeout: 10000 })
    await page.evaluate(() => {
      void window.hongguo.online.open('https://hongguoduanju.com/player/7703101760809749528')
    })

    let media = null
    const deadline = Date.now() + 60000
    while (Date.now() < deadline) {
      media = await page.evaluate(() => window.hongguo.online.latest())
      if (media) break
      await page.waitForTimeout(1000)
    }
    if (!media) throw new Error('未捕获到媒体地址')
    console.log('captured url:', media.url)

    const report = await app.evaluate(async ({ net, session }, target) => {
      const cookies = await session.fromPartition('persist:hongguo-online').cookies.get({ url: target })
      const cookieHeader = cookies.map((item) => `${item.name}=${item.value}`).join('; ')
      const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'
      const results = {}
      const attempts = {
        plain: {},
        referer: { Referer: 'https://hongguoduanju.com/', 'User-Agent': ua },
        cookie: cookieHeader ? { Cookie: cookieHeader, Referer: 'https://hongguoduanju.com/', 'User-Agent': ua } : null
      }
      for (const [name, headers] of Object.entries(attempts)) {
        if (!headers) {
          results[name] = 'no-cookie'
          continue
        }
        try {
          const response = await net.fetch(target, { headers })
          results[name] = `${response.status} ${response.headers.get('content-type')} len=${response.headers.get('content-length')}`
          await response.arrayBuffer()
        } catch (error) {
          results[name] = `ERR ${String(error && error.message)}`
        }
      }
      return { cookieCount: cookies.length, results }
    }, media.url)

    console.log(JSON.stringify(report, null, 2))

    // 在渲染层直接用 <video> 试播，抓取具体错误信息
    const playback = await page.evaluate(async (target) => {
      const video = document.createElement('video')
      video.src = target
      video.muted = true
      video.style.position = 'fixed'
      video.style.left = '-9999px'
      document.body.appendChild(video)
      const result = await new Promise((resolve) => {
        const timer = setTimeout(() => resolve({ timeout: true, readyState: video.readyState, networkState: video.networkState }), 8000)
        video.addEventListener('loadedmetadata', () => {
          clearTimeout(timer)
          resolve({ ok: true, duration: video.duration, videoWidth: video.videoWidth, videoHeight: video.videoHeight })
        })
        video.addEventListener('error', () => {
          clearTimeout(timer)
          resolve({ ok: false, code: video.error ? video.error.code : -1, message: video.error ? video.error.message : '', networkState: video.networkState })
        })
      })
      video.remove()
      return result
    }, media.url)
    console.log('renderer video test:', JSON.stringify(playback))
  } finally {
    await app.close().catch(() => undefined)
  }
}

main().catch((error) => {
  console.error('MEDIA PROBE FAILED:', error)
  process.exitCode = 1
})
