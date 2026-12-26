import { app, ipcMain, shell, type BrowserWindow } from 'electron'
import { CATALOG } from '@shared/catalog'
import type { BootstrapPayload, OnlineBounds, SystemInfo } from '@shared/types'
import { detectGpu } from './services/gpu'
import type { JsonStore } from './services/json-store'
import { pickVideo, resolveDemoVideo, revealInFolder, toImportedVideo } from './services/media'
import { closeOnlineView, getLatestMedia, onlineNavigate, openOnlineView, setOnlineBounds } from './online'

interface IpcContext {
  store: JsonStore
  getWindow: () => BrowserWindow | null
  getLaunchFile: () => string | null
}

let systemInfoPromise: Promise<SystemInfo> | null = null

function loadSystemInfo(): Promise<SystemInfo> {
  if (!systemInfoPromise) {
    systemInfoPromise = detectGpu().then(({ snapshot, rtx }) => ({
      appVersion: app.getVersion(),
      electronVersion: process.versions.electron,
      chromeVersion: process.versions.chrome,
      platform: process.platform,
      arch: process.arch,
      gpuName: snapshot.gpuName,
      gpuDriver: snapshot.driverVersion,
      rtx
    }))
  }
  return systemInfoPromise
}

export function registerIpcHandlers(context: IpcContext): void {
  ipcMain.handle('app:bootstrap', async (): Promise<BootstrapPayload> => {
    const system = await loadSystemInfo()
    const launchPath = context.getLaunchFile()
    return {
      dramas: CATALOG,
      persisted: context.store.getState(),
      system,
      demoVideoUrl: resolveDemoVideo(),
      launchFile: launchPath ? toImportedVideo(launchPath) : null
    }
  })

  ipcMain.handle('state:save', (_event, payload: unknown) => {
    context.store.save(payload)
    return true
  })

  ipcMain.handle('media:import', async () => {
    return pickVideo(context.getWindow())
  })

  ipcMain.handle('media:reveal', async (_event, filePath: string) => {
    await revealInFolder(filePath)
  })

  ipcMain.handle('window:minimize', () => {
    context.getWindow()?.minimize()
  })

  ipcMain.handle('window:toggle-maximize', () => {
    const window = context.getWindow()
    if (!window) return false
    if (window.isMaximized()) {
      window.unmaximize()
      return false
    }
    window.maximize()
    return true
  })

  ipcMain.handle('window:close', () => {
    context.getWindow()?.close()
  })

  ipcMain.handle('shell:open-external', async (_event, url: string) => {
    if (/^https:\/\//i.test(url)) await shell.openExternal(url)
  })

  // ---- 在线片库（内嵌官方网页播放器）----
  ipcMain.handle('online:open', (_event, url?: string) => {
    const window = context.getWindow()
    if (window) openOnlineView(window, url)
  })

  ipcMain.handle('online:close', () => {
    closeOnlineView(context.getWindow())
  })

  ipcMain.on('online:bounds', (_event, bounds: OnlineBounds) => {
    setOnlineBounds(bounds)
  })

  ipcMain.on('online:nav', (_event, action: 'back' | 'forward' | 'reload') => {
    onlineNavigate(action)
  })

  // 官方页面自身解析到的播放地址，用于切换到自有播放器界面
  ipcMain.handle('online:latest', () => getLatestMedia())
}
