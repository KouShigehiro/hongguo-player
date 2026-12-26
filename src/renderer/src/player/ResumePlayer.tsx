import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Home,
  Maximize,
  Pause,
  PictureInPicture2,
  Play,
  Star,
  Subtitles,
  Volume2,
  VolumeX,
  X
} from 'lucide-react'
import type { Drama } from '@shared/types'
import { formatPlaybackTime } from '../core/playback/resume'
import { useAppStore } from '../store'
import { PlayerStage, buildSubtitles } from './PlayerStage'
import { useVideoSession } from './useVideoSession'

interface ResumePlayerProps {
  drama: Drama
  src: string | null
  startAt: number
}

/**
 * 图 4 样式的续播窗口：桌面端窗口化播放器外壳 + 顶部窗口栏 + 简洁底部控制。
 * 首次进入时提示「已从 xx:xx 继续播放」，与图 3 的沉浸式界面形成明确区分。
 */
export function ResumePlayer({ drama, src, startAt }: ResumePlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const settings = useAppStore((state) => state.settings)
  const system = useAppStore((state) => state.system)
  const signals = useAppStore((state) => state.signals)
  const saveProgress = useAppStore((state) => state.saveProgress)
  const closePlayer = useAppStore((state) => state.closePlayer)
  const toggleLike = useAppStore((state) => state.toggleLike)
  const showToast = useAppStore((state) => state.showToast)

  const [rate, setRate] = useState(settings.playback.speed)
  const [subtitlesOn, setSubtitlesOn] = useState(settings.playback.subtitles)
  const [showHint, setShowHint] = useState(true)
  const [hovering, setHovering] = useState(false)

  const subtitles = useMemo(() => buildSubtitles(drama.synopsis), [drama.synopsis])
  const liked = signals.likes.includes(drama.id)

  const session = useVideoSession({
    videoRef,
    src,
    startAt,
    initialRate: rate,
    onProgress: (position, duration) => saveProgress(drama.id, position, duration),
    onEnded: () => showToast('已播放完毕，进度已标记为看完')
  })

  useEffect(() => {
    const timer = window.setTimeout(() => setShowHint(false), 4200)
    return () => window.clearTimeout(timer)
  }, [])

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      showToast('当前系统未允许进入全屏')
    }
  }, [showToast])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      if (event.code === 'Space') {
        event.preventDefault()
        session.toggle()
      } else if (event.code === 'ArrowLeft') {
        session.seekBy(-10)
      } else if (event.code === 'ArrowRight') {
        session.seekBy(10)
      } else if (event.code === 'KeyF') {
        void toggleFullscreen()
      } else if (event.code === 'Escape') {
        closePlayer()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [session, closePlayer, toggleFullscreen])

  const enhanceOn = settings.playback.rtxEnhance && system?.rtx.mode !== 'off'

  return (
    <div className="resume" data-player-mode="resume">
      <div
        className={`resume__window${hovering ? ' is-hover' : ''}`}
        onMouseEnter={() => setHovering(true)}
        onMouseLeave={() => setHovering(false)}
      >
        <header className="resume__chrome">
          <div className="resume__chrome-side">
            <button type="button" className="pill pill--light" onClick={closePlayer}>
              <Home size={14} />
              回到主界面
            </button>
            <button type="button" className="chrome-icon" onClick={closePlayer} aria-label="关闭播放器">
              <X size={15} />
            </button>
            <span className="chrome-divider" />
            <button
              type="button"
              className="chrome-icon"
              disabled={drama.episodes <= 1}
              onClick={() => showToast('已是第一集')}
              aria-label="上一集"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              className="chrome-icon"
              disabled={drama.episodes <= 1}
              onClick={() => showToast('演示片源仅提供单集')}
              aria-label="下一集"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="resume__chrome-title" title={drama.title}>
            {drama.title}
            <span> · 第 1 集</span>
          </div>

          <div className="resume__chrome-side resume__chrome-side--right">
            <button
              type="button"
              className={`chrome-icon${liked ? ' is-active' : ''}`}
              onClick={() => {
                toggleLike(drama.id)
                showToast(liked ? '已移出片单' : '已加入片单')
              }}
              aria-label="收藏"
              title="收藏"
            >
              <Star size={16} fill={liked ? 'currentColor' : 'none'} />
            </button>
            <button
              type="button"
              className="chrome-icon"
              onClick={() => void session.requestPictureInPicture()}
              aria-label="画中画"
              title="画中画"
            >
              <PictureInPicture2 size={16} />
            </button>
            <button
              type="button"
              className="chrome-icon"
              onClick={() => void toggleFullscreen()}
              aria-label="全屏"
              title="全屏"
            >
              <Maximize size={16} />
            </button>
            <span className="chrome-divider" />
            <button
              type="button"
              className="chrome-icon"
              onClick={() => void window.hongguo.minimizeWindow()}
              aria-label="最小化窗口"
            >
              <span className="window-glyph window-glyph--min" />
            </button>
            <button
              type="button"
              className="chrome-icon"
              onClick={() => void window.hongguo.toggleMaximizeWindow()}
              aria-label="最大化窗口"
            >
              <span className="window-glyph window-glyph--max" />
            </button>
            <button
              type="button"
              className="chrome-icon chrome-icon--close"
              onClick={() => void window.hongguo.closeWindow()}
              aria-label="关闭窗口"
            >
              <X size={15} />
            </button>
          </div>
        </header>

        <div className="resume__body">
          <PlayerStage
            videoRef={videoRef}
            src={src}
            accent={drama.accent}
            variant="resume"
            subtitles={subtitles}
            showSubtitles={subtitlesOn}
            currentTime={session.currentTime}
            buffering={session.buffering}
            error={session.error}
            enhanceEnabled={Boolean(enhanceOn)}
            rtxMode={system?.rtx.mode ?? 'off'}
            danmaku={[]}
            onTogglePlay={session.toggle}
          />

          {session.paused && !session.error && (
            <button type="button" className="resume__bigplay" onClick={session.play} aria-label="播放">
              <Play size={28} fill="currentColor" strokeWidth={0} />
            </button>
          )}

          {showHint && (
            <div className="resume__hint">
              <span className="resume__hint-dot" />
              已从 {formatPlaybackTime(startAt)} 继续播放
            </div>
          )}

          <div className="resume__badge" title="AI 字幕由本地模型生成">
            A
          </div>

          <footer className="resume__controls">
            <button type="button" className="control" onClick={session.toggle} aria-label="播放 / 暂停">
              {session.paused ? (
                <Play size={18} fill="currentColor" strokeWidth={0} />
              ) : (
                <Pause size={18} fill="currentColor" strokeWidth={0} />
              )}
            </button>
            <span className="control__time">
              {formatPlaybackTime(session.currentTime)} / {formatPlaybackTime(session.duration)}
            </span>
            <input
              className="timeline timeline--thin"
              type="range"
              min={0}
              max={Math.max(1, session.duration || 1)}
              step={0.1}
              value={Math.min(session.currentTime, session.duration || 0)}
              onChange={(event) => session.seekTo(Number(event.target.value))}
              style={
                {
                  '--pos': `${session.duration > 0 ? Math.min(100, (session.currentTime / session.duration) * 100) : 0}%`
                } as CSSProperties
              }
              aria-label="播放进度"
            />
            <button
              type="button"
              className="control control--text"
              onClick={() => {
                const options = [0.75, 1, 1.25, 1.5, 2]
                const next = options[(options.indexOf(rate) + 1) % options.length]
                setRate(next)
                session.setRate(next)
                showToast(`播放速度 ${next}×`)
              }}
            >
              {rate}×
            </button>
            <button
              type="button"
              className={`control${subtitlesOn ? ' is-on' : ''}`}
              onClick={() => setSubtitlesOn((value) => !value)}
              aria-label="字幕"
              title="字幕"
            >
              <Subtitles size={18} />
            </button>
            <div className="volume">
              <button type="button" className="control" onClick={session.toggleMute} aria-label="静音">
                {session.muted || session.volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
              </button>
              <input
                className="volume__range"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={session.muted ? 0 : session.volume}
                onChange={(event) => session.setVolume(Number(event.target.value))}
                style={{ '--pos': `${(session.muted ? 0 : session.volume) * 100}%` } as CSSProperties}
                aria-label="音量"
              />
            </div>
          </footer>
        </div>
      </div>
    </div>
  )
}
