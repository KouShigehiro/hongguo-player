import { existsSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app, dialog, shell, type BrowserWindow, type OpenDialogOptions } from 'electron'
import type { ImportedVideo } from '@shared/types'

export const VIDEO_EXTENSIONS = ['mp4', 'mkv', 'mov', 'webm', 'avi', 'm4v', 'ts']

export function isVideoFile(filePath: string): boolean {
  const extension = filePath.split('.').pop()?.toLowerCase() ?? ''
  return VIDEO_EXTENSIONS.includes(extension)
}

export function toImportedVideo(filePath: string): ImportedVideo | null {
  try {
    const stat = statSync(filePath)
    if (!stat.isFile()) return null
    return {
      path: filePath,
      url: pathToFileURL(filePath).href,
      fileName: basename(filePath),
      sizeBytes: stat.size
    }
  } catch {
    return null
  }
}

export async function pickVideo(parent: BrowserWindow | null): Promise<ImportedVideo | null> {
  const options: OpenDialogOptions = {
    title: '打开本地视频',
    properties: ['openFile'],
    filters: [
      { name: '视频文件', extensions: VIDEO_EXTENSIONS },
      { name: '全部文件', extensions: ['*'] }
    ]
  }
  const result = parent
    ? await dialog.showOpenDialog(parent, options)
    : await dialog.showOpenDialog(options)
  if (result.canceled || result.filePaths.length === 0) return null
  return toImportedVideo(result.filePaths[0])
}

/** 内置演示片源：开发期位于 resources/media，安装后位于 resources/media（asarUnpack） */
export function resolveDemoVideo(): string | null {
  const candidates = [
    join(process.resourcesPath, 'media', 'demo.mp4'),
    join(app.getAppPath(), 'resources', 'media', 'demo.mp4')
  ]
  const found = candidates.find((candidate) => existsSync(candidate))
  return found ? pathToFileURL(found).href : null
}

export async function revealInFolder(filePath: string): Promise<void> {
  if (!filePath) return
  try {
    shell.showItemInFolder(filePath)
  } catch (error) {
    console.error('[media] 定位文件失败：', error)
  }
}
