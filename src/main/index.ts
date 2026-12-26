import { join, isAbsolute, resolve } from 'node:path'
import { BrowserWindow, Menu, app } from 'electron'
import { registerIpcHandlers } from './ipc'
import { handleMediaProtocol, registerMediaScheme } from './protocol'
import { JsonStore } from './services/json-store'
import { isVideoFile, toImportedVideo } from './services/media'
import { createMainWindow } from './window'

// 自定义媒体协议必须在 ready 之前登记权限级别
registerMediaScheme()

const store = new JsonStore()

/**
 * 媒体管线开关必须在 app ready 之前生效：
 * - HEVC 需要显式打开 PlatformHEVCDecoderSupport 才会走 Windows 平台硬解
 * - 关闭硬解时直接禁用 GPU 加速，确保所有编解码回退到软件实现
 */
function configureMediaPipeline(): void {
  const { hardwareDecode } = store.readSettings().playback
  app.commandLine.appendSwitch(
    'enable-features',
    'PlatformHEVCDecoderSupport,HardwareMediaKeyHandling'
  )
  app.commandLine.appendSwitch('enable-accelerated-video-decode')
  app.commandLine.appendSwitch('enable-zero-copy')
  // 在线片库内嵌官方网页播放器时，允许在用户点击后立即起播（不改变本播放器的本地播放逻辑）
  app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

  if (hardwareDecode === 'off') {
    app.disableHardwareAcceleration()
  } else if (hardwareDecode === 'on') {
    app.commandLine.appendSwitch('ignore-gpu-blocklist')
  }
}

configureMediaPipeline()
app.setAppUserModelId('com.koushigehiro.hongguo-player')

let mainWindow: BrowserWindow | null = null
let pendingFile: string | null = null

/** 从命令行 / 文件关联参数中提取第一个存在的视频路径 */
function extractVideoArg(argv: readonly string[], cwd: string): string | null {
  for (const raw of argv.slice(1)) {
    if (!raw || raw.startsWith('-')) continue
    const candidate = isAbsolute(raw) ? raw : resolve(cwd, raw)
    if (isVideoFile(candidate) && toImportedVideo(candidate)) return candidate
  }
  return null
}

function deliverOpenFile(filePath: string): void {
  const imported = toImportedVideo(filePath)
  if (!imported) return
  if (!mainWindow) {
    pendingFile = filePath
    return
  }
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
  mainWindow.webContents.send('media:open-file', imported)
}

const gotLock = app.requestSingleInstanceLock()

if (!gotLock) {
  app.quit()
} else {
  pendingFile = extractVideoArg(process.argv, process.cwd())

  app.on('second-instance', (_event, argv, workingDirectory) => {
    const file = extractVideoArg(argv, workingDirectory)
    if (file) {
      deliverOpenFile(file)
      return
    }
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    handleMediaProtocol()

    registerIpcHandlers({
      store,
      getWindow: () => mainWindow,
      // 只消费一次，避免页面刷新后重复打开同一个文件
      getLaunchFile: () => {
        const file = pendingFile
        pendingFile = null
        return file
      }
    })

    mainWindow = createMainWindow()
    mainWindow.on('closed', () => {
      mainWindow = null
    })

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow()
        mainWindow.on('closed', () => {
          mainWindow = null
        })
      }
    })
  })

  app.on('window-all-closed', () => {
    app.quit()
  })
}

// 便于日志定位：把 userData 路径输出到控制台（打包后写入 app.log 由系统接管）
console.info(`[hongguo] userData: ${join(app.getPath('userData'))}`)
