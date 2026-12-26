import { BrowserWindow, WebContentsView, shell, type WebContents } from 'electron'
import type { OnlineBounds } from '@shared/types'
import { createMediaToken } from './protocol'

/**
 * 在线片库：内嵌红果官方网页播放器（WebContentsView）。
 *
 * 设计原则：
 * - 只加载官方站点，播放/鉴权/广告/解锁全部由官方前端完成，不做任何接口解析或解密；
 * - 独立 session 分区（persist:hongguo-online），登录态可持久化，与主界面 Cookie 隔离；
 * - 视图叠在渲染层内容区之上，由渲染层通过 setBounds 精确对齐，侧边栏与顶栏仍可交互；
 * - 页面内 window.open 一律交给系统浏览器，避免弹出不可控窗口。
 */

const ONLINE_HOME = 'https://hongguoduanju.com/'

let view: WebContentsView | null = null
let captureAttached = false
let latestTitle = '红果在线片库'
let latestMedia: { url: string; title: string; src: string; at: number } | null = null

/**
 * 监听官方页面自身发出的媒体请求，记录「官方页面已经用你的登录态拿到的播放地址」。
 * 这里不构造、不伪造、不解密任何地址：只复用页面自己请求到的 URL，
 * 供我们用自有播放器界面呈现；清晰度取决于官方页面当前选择的档位。
 */
function attachMediaCapture(contents: WebContents): void {
  if (captureAttached) return
  captureAttached = true
  contents.session.webRequest.onBeforeRequest({ urls: ['*://*/*'] }, (details, callback) => {
    const url = details.url
    if (details.resourceType === 'media' || /\/video\/tos\/|\.mp4(\?|$)/i.test(url)) {
      latestMedia = { url, title: latestTitle, src: createMediaToken(url), at: Date.now() }
    }
    callback({})
  })
}

export function getLatestMedia(): { url: string; title: string; src: string } | null {
  if (!latestMedia) return null
  return { url: latestMedia.url, title: latestMedia.title, src: latestMedia.src }
}

/** 仅允许 http(s)，其它协议（file/javascript 等）一律回落到官方首页 */
function normalizeUrl(input?: string): string {
  if (!input) return ONLINE_HOME
  try {
    const url = new URL(input)
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.toString()
  } catch {
    return ONLINE_HOME
  }
  return ONLINE_HOME
}

function sanitizeBounds(bounds: OnlineBounds): { x: number; y: number; width: number; height: number } {
  const safe = (value: number): number => (Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0)
  return {
    x: safe(bounds.x),
    y: safe(bounds.y),
    width: safe(bounds.width),
    height: safe(bounds.height)
  }
}

export function openOnlineView(win: BrowserWindow, input?: string): void {
  if (win.isDestroyed()) return
  if (view) {
    void view.webContents.loadURL(normalizeUrl(input))
    return
  }

  const created = new WebContentsView({
    webPreferences: {
      partition: 'persist:hongguo-online',
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  })
  view = created

  const send = (channel: string, payload: unknown): void => {
    if (!win.isDestroyed()) win.webContents.send(channel, payload)
  }

  created.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  created.webContents.on('did-navigate', (_event, url) => {
    // 换页后旧地址失效，避免把上一集的地址错配给新标题
    latestMedia = null
    send('online:navigate', url)
  })
  created.webContents.on('did-navigate-in-page', (_event, url) => send('online:navigate', url))
  created.webContents.on('page-title-updated', (_event, title) => {
    latestTitle = title
    send('online:title', title)
  })
  attachMediaCapture(created.webContents)

  win.contentView.addChildView(created)
  // 先给 1x1 尺寸，等渲染层把真实内容区尺寸传过来，避免瞬间遮挡整窗
  created.setBounds({ x: 0, y: 0, width: 1, height: 1 })
  void created.webContents.loadURL(normalizeUrl(input))

  win.once('closed', () => closeOnlineView(win))
}

export function closeOnlineView(win?: BrowserWindow | null): void {
  const current = view
  if (!current) return
  view = null
  try {
    if (win && !win.isDestroyed()) win.contentView.removeChildView(current)
  } catch {
    // 窗口已销毁时忽略
  }
  if (!current.webContents.isDestroyed()) {
    try {
      current.webContents.close()
    } catch {
      // 忽略重复关闭
    }
  }
}

export function setOnlineBounds(bounds: OnlineBounds): void {
  if (!view) return
  view.setBounds(sanitizeBounds(bounds))
}

export function onlineNavigate(action: 'back' | 'forward' | 'reload'): void {
  const contents = view?.webContents
  if (!contents || contents.isDestroyed()) return
  const navigation = contents.navigationHistory
  if (action === 'back' && navigation.canGoBack()) navigation.goBack()
  else if (action === 'forward' && navigation.canGoForward()) navigation.goForward()
  else if (action === 'reload') contents.reload()
}
