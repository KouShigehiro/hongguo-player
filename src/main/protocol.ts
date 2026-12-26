import { net, protocol } from 'electron'
import { randomUUID } from 'node:crypto'

/**
 * 在线媒体代理：把「官方页面自己请求到的播放地址」包一层自定义协议。
 *
 * 为什么需要：
 * - 渲染进程页面来自 file://，Chromium 的媒体 URL 安全检查会拒绝直接加载
 *   无扩展名的跨域 https 媒体地址（报 MEDIA_ELEMENT_ERROR: Media load rejected by URL safety check）；
 * - 走自定义协议后由主进程转发请求（透传 Range，支持拖动进度），
 *   同时天然规避跨域与 Referer 问题。
 *
 * 这里不做任何签名构造或解密，只转发已获取到的地址。
 */

const MEDIA_SCHEME = 'hongguo-media'
const mediaTargets = new Map<string, string>()

/** 必须在 app ready 之前调用 */
export function registerMediaScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: MEDIA_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        stream: true,
        bypassCSP: true
      }
    }
  ])
}

/** 为在线地址生成一个短令牌，返回播放器可直接使用的 src */
export function createMediaToken(targetUrl: string): string {
  const token = randomUUID().replace(/-/g, '')
  mediaTargets.set(token, targetUrl)
  return `${MEDIA_SCHEME}://stream/${token}`
}

/** app ready 之后调用，注册协议处理器 */
export function handleMediaProtocol(): void {
  protocol.handle(MEDIA_SCHEME, async (request) => {
    const token = new URL(request.url).pathname.replace(/^\/+/, '')
    const target = mediaTargets.get(token)
    if (!target) return new Response('media not found', { status: 404 })

    const range = request.headers.get('range')
    try {
      const response = await net.fetch(target, {
        headers: range ? { range } : undefined,
        // 避免自定义协议递归
        bypassCustomProtocolHandlers: true
      })
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers
      })
    } catch (error) {
      return new Response(`proxy error: ${String(error)}`, { status: 502 })
    }
  })
}
