import { join } from 'node:path'
import { BrowserWindow, shell } from 'electron'

/**
 * 无边框主窗口：自定义标题栏与窗口控制按钮，匹配 Apple TV 的极简视觉。
 * 背景色与页面底色一致，避免启动瞬间白屏闪烁。
 */
export function createMainWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1180,
    minHeight: 720,
    show: false,
    frame: false,
    backgroundColor: '#08080a',
    title: '红果播放器',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: true,
      backgroundThrottling: false
    }
  })

  window.once('ready-to-show', () => {
    window.show()
  })

  window.on('maximize', () => window.webContents.send('window:state', true))
  window.on('unmaximize', () => window.webContents.send('window:state', false))

  // 外链一律交给系统浏览器，禁止在应用内打开任意站点
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    void window.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return window
}
