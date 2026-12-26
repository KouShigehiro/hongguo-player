import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

interface SessionOptions {
  videoRef: RefObject<HTMLVideoElement | null>
  src: string | null
  startAt: number
  initialRate: number
  onProgress: (positionSec: number, durationSec: number) => void
  onEnded?: () => void
}

export interface VideoSessionState {
  paused: boolean
  currentTime: number
  duration: number
  buffering: boolean
  volume: number
  muted: boolean
  error: string | null
  ready: boolean
}

export interface VideoSession extends VideoSessionState {
  toggle: () => void
  play: () => void
  pause: () => void
  seekTo: (seconds: number) => void
  seekBy: (delta: number) => void
  setVolume: (value: number) => void
  toggleMute: () => void
  setRate: (rate: number) => void
  requestPictureInPicture: () => Promise<void>
}

/**
 * 统一的 <video> 会话控制：负责进度写回、续播定位、倍速与错误上报。
 * 组件卸载、暂停、播放结束都会立即持久化进度，避免丢掉最后几秒。
 */
export function useVideoSession({
  videoRef,
  src,
  startAt,
  initialRate,
  onProgress,
  onEnded
}: SessionOptions): VideoSession {
  const [state, setState] = useState<VideoSessionState>({
    paused: true,
    currentTime: 0,
    duration: 0,
    buffering: false,
    volume: 1,
    muted: false,
    error: null,
    ready: false
  })

  const progressRef = useRef(onProgress)
  progressRef.current = onProgress
  const endedRef = useRef(onEnded)
  endedRef.current = onEnded
  const rateRef = useRef(initialRate)
  rateRef.current = initialRate

  const commitProgress = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    if (!Number.isFinite(video.duration) || video.duration <= 0) return
    progressRef.current(video.currentTime, video.duration)
  }, [videoRef])

  useEffect(() => {
    const video = videoRef.current
    if (!video || !src) return
    let disposed = false

    const handleLoadedMetadata = (): void => {
      if (disposed) return
      const duration = Number.isFinite(video.duration) ? video.duration : 0
      if (startAt > 1 && duration > 0 && startAt < duration - 1) {
        video.currentTime = Math.min(startAt, duration - 0.5)
      }
      setState((previous) => ({ ...previous, duration, ready: true, buffering: false }))
      void video.play().catch(() => {
        // 自动播放被策略拦截时保持暂停，由用户点击播放按钮
        setState((previous) => ({ ...previous, paused: true }))
      })
    }

    const handlePlay = (): void => setState((previous) => ({ ...previous, paused: false }))
    const handlePause = (): void => {
      setState((previous) => ({ ...previous, paused: true }))
      commitProgress()
    }
    const handleTimeUpdate = (): void =>
      setState((previous) => ({ ...previous, currentTime: video.currentTime }))
    const handleWaiting = (): void => setState((previous) => ({ ...previous, buffering: true }))
    const handlePlaying = (): void =>
      setState((previous) => ({ ...previous, buffering: false, paused: false }))
    const handleEnded = (): void => {
      commitProgress()
      setState((previous) => ({ ...previous, paused: true }))
      endedRef.current?.()
    }
    const handleVolume = (): void =>
      setState((previous) => ({
        ...previous,
        volume: video.volume,
        muted: video.muted
      }))
    const handleError = (): void => {
      const code = video.error?.code
      const message =
        code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED
          ? '当前文件编码不受支持，或文件已被移动'
          : '视频加载失败，请尝试重新打开文件'
      setState((previous) => ({ ...previous, error: message, ready: true }))
    }

    video.src = src
    video.load()
    video.playbackRate = rateRef.current

    video.addEventListener('loadedmetadata', handleLoadedMetadata)
    video.addEventListener('play', handlePlay)
    video.addEventListener('pause', handlePause)
    video.addEventListener('timeupdate', handleTimeUpdate)
    video.addEventListener('waiting', handleWaiting)
    video.addEventListener('playing', handlePlaying)
    video.addEventListener('ended', handleEnded)
    video.addEventListener('volumechange', handleVolume)
    video.addEventListener('error', handleError)

    return () => {
      disposed = true
      video.removeEventListener('loadedmetadata', handleLoadedMetadata)
      video.removeEventListener('play', handlePlay)
      video.removeEventListener('pause', handlePause)
      video.removeEventListener('timeupdate', handleTimeUpdate)
      video.removeEventListener('waiting', handleWaiting)
      video.removeEventListener('playing', handlePlaying)
      video.removeEventListener('ended', handleEnded)
      video.removeEventListener('volumechange', handleVolume)
      video.removeEventListener('error', handleError)
      commitProgress()
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
  }, [src, startAt, videoRef, commitProgress])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.playbackRate = initialRate
  }, [initialRate, videoRef])

  // 播放过程中每 5 秒落盘一次，异常退出最多丢失 5 秒进度
  useEffect(() => {
    const timer = setInterval(() => {
      const video = videoRef.current
      if (!video || video.paused) return
      commitProgress()
    }, 5000)
    return () => clearInterval(timer)
  }, [videoRef, commitProgress])

  const play = useCallback(() => {
    void videoRef.current?.play().catch(() => undefined)
  }, [videoRef])

  const pause = useCallback(() => {
    videoRef.current?.pause()
  }, [videoRef])

  const toggle = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) void video.play().catch(() => undefined)
    else video.pause()
  }, [videoRef])

  const seekTo = useCallback(
    (seconds: number) => {
      const video = videoRef.current
      if (!video) return
      const duration = Number.isFinite(video.duration) ? video.duration : 0
      const target = Math.max(0, duration > 0 ? Math.min(seconds, duration - 0.2) : seconds)
      video.currentTime = target
      setState((previous) => ({ ...previous, currentTime: target }))
    },
    [videoRef]
  )

  const seekBy = useCallback(
    (delta: number) => {
      const video = videoRef.current
      if (!video) return
      seekTo(video.currentTime + delta)
    },
    [seekTo, videoRef]
  )

  const setVolume = useCallback(
    (value: number) => {
      const video = videoRef.current
      if (!video) return
      const clamped = Math.min(1, Math.max(0, value))
      video.volume = clamped
      if (clamped > 0 && video.muted) video.muted = false
    },
    [videoRef]
  )

  const toggleMute = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    video.muted = !video.muted
  }, [videoRef])

  const setRate = useCallback(
    (rate: number) => {
      const video = videoRef.current
      if (!video) return
      video.playbackRate = rate
    },
    [videoRef]
  )

  const requestPictureInPicture = useCallback(async () => {
    const video = videoRef.current
    if (!video) return
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture()
      } else {
        await video.requestPictureInPicture()
      }
    } catch {
      // 部分系统或片源不支持画中画，静默降级
    }
  }, [videoRef])

  return {
    ...state,
    toggle,
    play,
    pause,
    seekTo,
    seekBy,
    setVolume,
    toggleMute,
    setRate,
    requestPictureInPicture
  }
}
