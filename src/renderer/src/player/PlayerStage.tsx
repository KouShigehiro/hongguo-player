import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import { Loader2, Sparkles } from 'lucide-react'
import { VideoEnhancer } from '../core/playback/enhancer'

export interface DanmakuItem {
  id: number
  text: string
  top: number
  duration: number
  hue: string
}

interface PlayerStageProps {
  videoRef: MutableRefObject<HTMLVideoElement | null>
  src: string | null
  accent: [string, string]
  variant: 'immersive' | 'resume'
  subtitles: string[]
  showSubtitles: boolean
  currentTime: number
  buffering: boolean
  error: string | null
  enhanceEnabled: boolean
  rtxMode: 'native-vsr' | 'gpu-shader' | 'off'
  danmaku: DanmakuItem[]
  onTogglePlay: () => void
}

/** 根据剧情简介生成演示字幕，约每 4.5 秒切一句 */
export function buildSubtitles(synopsis: string): string[] {
  return synopsis
    .split(/[，。；！？]/)
    .map((line) => line.trim())
    .filter((line) => line.length > 3)
    .map((line) => `${line}。`)
}

export function PlayerStage({
  videoRef,
  src,
  accent,
  variant,
  subtitles,
  showSubtitles,
  currentTime,
  buffering,
  error,
  enhanceEnabled,
  rtxMode,
  danmaku,
  onTogglePlay
}: PlayerStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [enhanceActive, setEnhanceActive] = useState(false)
  const [enhanceMessage, setEnhanceMessage] = useState('')

  useEffect(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas) return

    // 在线片源经自定义协议代理，跨域纹理上传不可用，直接回退原画
    const isRemote = !/^(file:|blob:|data:)/i.test(src ?? '')
    if (!enhanceEnabled || rtxMode === 'off' || !src || isRemote) {
      setEnhanceActive(false)
      setEnhanceMessage(isRemote ? '在线视频暂不启用画质增强' : '')
      return
    }

    const enhancer = new VideoEnhancer(canvas)
    if (!enhancer.enable(video)) {
      setEnhanceActive(false)
      setEnhanceMessage(enhancer.status.message)
      return
    }

    setEnhanceActive(true)
    setEnhanceMessage('')

    const resize = (): void => {
      const rect = canvas.getBoundingClientRect()
      const width = Math.max(1, rect.width)
      const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1))
      const videoWidth = video.videoWidth || 1920
      const videoHeight = video.videoHeight || 1080
      const targetWidth = Math.max(2, Math.min(2560, Math.round(width * ratio)))
      const targetHeight = Math.max(2, Math.round((targetWidth * videoHeight) / videoWidth))
      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth
        canvas.height = targetHeight
      }
    }

    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)

    let frameHandle = 0
    const loop = (): void => {
      enhancer.render()
      if (enhancer.status.active) {
        frameHandle = video.requestVideoFrameCallback(loop)
      } else {
        setEnhanceActive(false)
        setEnhanceMessage(enhancer.status.message)
      }
    }
    frameHandle = video.requestVideoFrameCallback(loop)

    return () => {
      observer.disconnect()
      if (frameHandle) video.cancelVideoFrameCallback(frameHandle)
      enhancer.dispose()
      setEnhanceActive(false)
    }
  }, [enhanceEnabled, rtxMode, src, videoRef])

  const subtitle = useMemo(() => {
    if (!showSubtitles || subtitles.length === 0) return ''
    const index = Math.floor(currentTime / 4.5) % subtitles.length
    return subtitles[index]
  }, [showSubtitles, subtitles, currentTime])

  return (
    <div
      className={`stage stage--${variant}`}
      style={{
        ['--stage-a' as string]: accent[0],
        ['--stage-b' as string]: accent[1]
      }}
    >
      <span className="stage__backdrop" aria-hidden="true" />
      <video
        ref={videoRef}
        className={`stage__video${enhanceActive ? ' is-hidden' : ''}`}
        playsInline
        preload="auto"
        onClick={onTogglePlay}
      />
      <canvas ref={canvasRef} className={`stage__canvas${enhanceActive ? ' is-active' : ''}`} />

      {enhanceActive && (
        <span className="stage__enhance-tag">
          <Sparkles size={12} />
          {rtxMode === 'native-vsr' ? 'RTX VSR · 原生' : 'RTX 增强 · GPU'}
        </span>
      )}

      {enhanceEnabled &&
        rtxMode !== 'off' &&
        !enhanceActive &&
        enhanceMessage &&
        /^(file:|blob:|data:)/i.test(src ?? '') && (
          <span className="stage__enhance-tag is-muted">增强不可用 · 已回退原画</span>
        )}

      {showSubtitles && subtitle && (
        <span className={`stage__subtitle${variant === 'resume' ? ' stage__subtitle--window' : ''}`}>
          {subtitle}
        </span>
      )}

      <div className="danmaku">
        {danmaku.map((item) => (
          <span
            key={item.id}
            className="danmaku__item"
            style={{
              top: `${item.top}%`,
              animationDuration: `${item.duration}s`,
              color: item.hue
            }}
          >
            {item.text}
          </span>
        ))}
      </div>

      {buffering && !error && (
        <span className="stage__spinner">
          <Loader2 size={30} className="spin" />
        </span>
      )}

      {error && (
        <div className="stage__error">
          <p>{error}</p>
          <span>支持 MP4 / MKV / MOV / WebM / AVI，建议使用 H.264 或 H.265 编码</span>
        </div>
      )}
    </div>
  )
}
