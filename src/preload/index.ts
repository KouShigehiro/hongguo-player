import { contextBridge, ipcRenderer } from 'electron'
import type { HongguoApi, ImportedVideo, PersistedState } from '@shared/types'

/**
 * 仅暴露白名单方法，渲染进程无法直接访问 Node / Electron 模块。
 */
const api: HongguoApi = {
  bootstrap: () => ipcRenderer.invoke('app:bootstrap'),
  saveState: (state: PersistedState) => ipcRenderer.invoke('state:save', state),
  importVideo: () => ipcRenderer.invoke('media:import'),
  revealInFolder: (filePath: string) => ipcRenderer.invoke('media:reveal', filePath),
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximizeWindow: () => ipcRenderer.invoke('window:toggle-maximize'),
  closeWindow: () => ipcRenderer.invoke('window:close'),
  openExternal: (url: string) => ipcRenderer.invoke('shell:open-external', url),
  onOpenFile: (handler: (file: ImportedVideo) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, file: ImportedVideo): void => handler(file)
    ipcRenderer.on('media:open-file', listener)
    return () => {
      ipcRenderer.removeListener('media:open-file', listener)
    }
  },
  onWindowState: (handler: (maximized: boolean) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, maximized: boolean): void => handler(maximized)
    ipcRenderer.on('window:state', listener)
    return () => {
      ipcRenderer.removeListener('window:state', listener)
    }
  },
  online: {
    open: (url?: string) => ipcRenderer.invoke('online:open', url),
    close: () => ipcRenderer.invoke('online:close'),
    setBounds: (bounds) => ipcRenderer.send('online:bounds', bounds),
    back: () => ipcRenderer.send('online:nav', 'back'),
    forward: () => ipcRenderer.send('online:nav', 'forward'),
    reload: () => ipcRenderer.send('online:nav', 'reload'),
    latest: () => ipcRenderer.invoke('online:latest'),
    onNavigate: (handler: (url: string) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, url: string): void => handler(url)
      ipcRenderer.on('online:navigate', listener)
      return () => {
        ipcRenderer.removeListener('online:navigate', listener)
      }
    },
    onTitle: (handler: (title: string) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, title: string): void => handler(title)
      ipcRenderer.on('online:title', listener)
      return () => {
        ipcRenderer.removeListener('online:title', listener)
      }
    }
  }
}

contextBridge.exposeInMainWorld('hongguo', api)
