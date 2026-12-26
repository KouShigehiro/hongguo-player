/**
 * 打包产物冒烟测试：直接启动已打包 / 已安装的 exe，
 * 验证「首页 → 沉浸式播放 → 视频真正解码播放」，确认打包后的资源路径正确。
 *
 * 运行：
 *   node scripts/smoke-packaged.js                                  # 默认 release/win-unpacked
 *   $env:HONGGUO_EXE='C:\Program Files\hongguo-player\红果播放器.exe'; node scripts/smoke-packaged.js
 *   $env:HONGGUO_FILE='D:\clip.mp4'; node scripts/smoke-packaged.js # 校验文件关联启动
 */
const fs = require('node:fs')
const path = require('node:path')
const { _electron: electron } = require('playwright-core')

const root = path.resolve(__dirname, '..')
// 支持指向任意已安装的 exe（例如 C:\Program Files\hongguo-player\红果播放器.exe）
const exePath =
  process.env.HONGGUO_EXE || path.join(root, 'release', 'win-unpacked', '红果播放器.exe')
// 传入视频路径时，模拟「双击关联文件启动」，应用应直接进入播放页
const launchFile = process.env.HONGGUO_FILE || ''
const stateFile = path.join(process.env.APPDATA || '', 'hongguo-player', 'hongguo-state.json')

async function main() {
  if (!fs.existsSync(exePath)) throw new Error(`未找到打包产物：${exePath}`)
  if (launchFile && !fs.existsSync(launchFile)) throw new Error(`片源不存在：${launchFile}`)
  try {
    fs.unlinkSync(stateFile)
  } catch {}

  const app = await electron.launch({
    executablePath: exePath,
    args: launchFile ? [launchFile] : []
  })
  try {
    const page = await app.firstWindow()
    page.on('pageerror', (error) => console.log('[pageerror]', error.message))

    if (launchFile) {
      // 关联启动：不经过首页，直接进入沉浸式播放页
      await page.waitForSelector('.immersive', { timeout: 30000 })
      const playerTitle = await page.locator('.immersive__heading h1').innerText()
      console.log('file association ok:', playerTitle, '←', path.basename(launchFile))
    } else {
      await page.waitForSelector('.hero__title', { timeout: 30000 })
      console.log('packaged home ok:', await page.locator('.hero__title').innerText())
      await page.locator('.btn--primary').click()
      await page.waitForSelector('.immersive', { timeout: 15000 })
    }

    // 轮询播放时间，确认片源被正确加载并解码
    const deadline = Date.now() + 25000
    let seconds = 0
    while (Date.now() < deadline) {
      const text = await page.locator('.control__time').first().innerText()
      seconds = text
        .split('/')[0]
        .trim()
        .split(':')
        .reduce((total, part) => total * 60 + Number(part || 0), 0)
      if (seconds >= 3) break
      await page.waitForTimeout(400)
    }
    if (seconds < 3) throw new Error('打包产物播放进度不足，片源可能缺失')
    console.log('packaged playback ok, time =', seconds, 's')
    await page.screenshot({ path: 'artifacts/06-packaged-player.png' })
    console.log('PACKAGED SMOKE PASSED')
  } finally {
    await app.close().catch(() => undefined)
  }
}

main().catch((error) => {
  console.error('PACKAGED SMOKE FAILED:', error)
  process.exitCode = 1
})
