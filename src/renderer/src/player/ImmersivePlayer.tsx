import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  Bookmark,
  ChevronLeft,
  Download,
  ListVideo,
  Maximize,
  Minimize,
  MoreHorizontal,
  Pause,
  PictureInPicture2,
  Play,
  Share2,
  Subtitles,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX
} from 'lucide-react'
import type { Drama } from '@shared/types'
import { formatPlaybackTime } from '../core/playback/resume'
import { formatCount } from '../core/format'
import { useAppStore } from '../store'
import { PlayerStage, buildSubtitles, type DanmakuItem } from './PlayerStage'
import { useVideoSession } from './useVideoSession'

interface ImmersivePlayerProps {
  drama: Drama
  src: string | null
}

const DANMAKU_COLORS = ['#ffffff', '#ffd60a', '#64d2ff', '#ff9f0a', '#bf5af2', '#30d158']

export function ImmersivePlayer({ drama, src }: ImmersivePlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const settings = useAppStore((state) => state.settings)
  const system = useAppStore((state) => state.system)
  const signals = useAppStore((state) => state.signals)
  const saveProgress = useAppStore((state) => state.saveProgress)
  const closePlayer = useAppStore((state) => state.closePlayer)
  const toggleLike = useAppStore((state) => state.toggleLike)
  const toggleDislike = useAppStore((state) => state.toggleDislike)
  const showToast = useAppStore((state) => state.showToast)

  const [episode, setEpisode] = useState(1)
  const [rate, setRate] = useState(settings.playback.speed)
  const [danmaku, setDanmaku] = useState<DanmakuItem[]>([])
  const [draft, setDraft] = useState('')
  const [chromeVisible, setChromeVisible] = useState(true)
  const [panel, setPanel] = useState<'episodes' | 'info' | null>(null)
  const [subtitlesOn, setSubtitlesOn] = useState(settings.playback.subtitles)
  const [isFullscreen, setIsFullscreen] = useState(false)

  const subtitles = useMemo(() => buildSubtitles(drama.synopsis), [drama.synopsis])
  const liked = signals.likes.includes(drama.id)

  const session = useVideoSession({
    videoRef,
    src,
    startAt: 0,
    initialRate: rate,
    onProgress: (position, duration) => saveProgress(drama.id, position, duration),
    onEnded: () => showToast('本集播放结束，可从选集继续观看')
  })

  const hideTimer = useRef<number | null>(null)
  const pausedRef = useRef(session.paused)
  pausedRef.current = session.paused

  const scheduleHide = useCallback(() => {
    setChromeVisible(true)
    if (hideTimer.current) window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => {
      if (!pausedRef.current) setChromeVisible(false)
    }, 3000)
  }, [])

  useEffect(() => {
    scheduleHide()
    return () => {
      if (hideTimer.current) window.clearTimeout(hideTimer.current)
    }
  }, [scheduleHide])

  useEffect(() => {
    if (session.paused) {
      setChromeVisible(true)
      if (hideTimer.current) window.clearTimeout(hideTimer.current)
    } else {
      scheduleHide()
    }
  }, [session.paused, scheduleHide])

  useEffect(() => {
    const handleFullscreenChange = (): void => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', handleFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange)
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

      switch (event.code) {
        case 'Space':
          event.preventDefault()
          session.toggle()
          break
        case 'ArrowLeft':
          event.preventDefault()
          session.seekBy(-10)
          break
        case 'ArrowRight':
          event.preventDefault()
          session.seekBy(10)
          break
        case 'ArrowUp':
          event.preventDefault()
          session.setVolume(Math.min(1, session.volume + 0.1))
          break
        case 'ArrowDown':
          event.preventDefault()
          session.setVolume(Math.max(0, session.volume - 0.1))
          break
        case 'KeyM':
          session.toggleMute()
          break
        case 'KeyF':
          void toggleFullscreen()
          break
        case 'Escape':
          if (panel) setPanel(null)
          else if (document.fullscreenElement) void document.exitFullscreen()
          else closePlayer()
          break
        default:
          break
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [session, panel, closePlayer, toggleFullscreen])

  const cycleRate = (): void => {
    const options = [0.75, 1, 1.25, 1.5, 2]
    const index = options.indexOf(rate)
    const next = options[(index + 1) % options.length]
    setRate(next)
    session.setRate(next)
    showToast(`播放速度 ${next}×`)
  }

  const sendDanmaku = (): void => {
    const text = draft.trim()
    if (!text) return
    const item: DanmakuItem = {
      id: Date.now() + Math.random(),
      text: text.slice(0, 40),
      top: 12 + Math.round(Math.random() * 46),
      duration: 7 + Math.round(Math.random() * 4),
      hue: DANMAKU_COLORS[Math.floor(Math.random() * DANMAKU_COLORS.length)]
    }
    setDanmaku((previous) => [...previous.slice(-30), item])
    setDraft('')
    window.setTimeout(() => {
      setDanmaku((previous) => previous.filter((entry) => entry.id !== item.id))
    }, 13000)
  }

  const share = (): void => {
    const text = `${drama.title} · 红果播放器`
    navigator.clipboard
      .writeText(text)
      .then(() => showToast('剧集信息已复制到剪贴板'))
      .catch(() => showToast('复制失败，请检查系统剪贴板权限'))
  }

  const likeBase = Math.round(drama.heat * 470)
  const favorBase = Math.round(drama.heat * 42)
  const shareBase = Math.round(drama.heat * 2300)
  const enhanceOn = settings.playback.rtxEnhance && system?.rtx.mode !== 'off'
  // 在线片源经代理协议播放：官方视频自带字幕与清晰度，不再叠加演示字幕/画质标签
  const isOnline = Boolean(src && !/^(file:|blob:|data:)/i.test(src))
  const resolution = isOnline ? '在线' : session.duration > 0 ? '1080P' : '—'

  return (
    <div
      className={`immersive${chromeVisible ? ' is-chrome' : ''}`}
      data-player-mode="fresh"
      onMouseMove={scheduleHide}
      onDoubleClick={() => void toggleFullscreen()}
    >
      <PlayerStage
        videoRef={videoRef}
        src={src}
        accent={drama.accent}
        variant="immersive"
        subtitles={subtitles}
        showSubtitles={subtitlesOn && !isOnline}
        currentTime={session.currentTime}
        buffering={session.buffering}
        error={session.error}
        enhanceEnabled={Boolean(enhanceOn)}
        rtxMode={system?.rtx.mode ?? 'off'}
        danmaku={danmaku}
        onTogglePlay={session.toggle}
      />

      <header className="immersive__top">
        <button type="button" className="immersive__back" onClick={closePlayer}>
          <ChevronLeft size={20} />
          返回
        </button>

        <div className="immersive__heading">
          <h1>{drama.title}</h1>
          <p>
            第 {episode} 集 · 全 {drama.episodes} 集
            <span className="immersive__dot" />
            {drama.genres.join(' / ')}
            <span className="immersive__dot" />
            {drama.rating.toFixed(1)} 分
          </p>
        </div>

        <div className="immersive__top-actions">
          <button
            type="button"
            className={`pill${liked ? ' is-active' : ''}`}
            onClick={() => {
              toggleLike(drama.id)
              showToast(liked ? '已取消追剧' : '已追剧，更新会出现在首页')
            }}
          >
            {liked ? '已追剧' : '+ 追剧'}
          </button>
          <button type="button" className="immersive__icon" onClick={share} aria-label="分享" title="分享">
            <Share2 size={17} />
          </button>
          <button
            type="button"
            className="immersive__icon"
            onClick={() => setPanel(panel === 'info' ? null : 'info')}
            aria-label="更多信息"
            title="播放信息"
          >
            <MoreHorizontal size={18} />
          </button>
        </div>
      </header>

      <aside className="immersive__rail">
        <button
          type="button"
          className={`rail-item${liked ? ' is-active' : ''}`}
          onClick={() => toggleLike(drama.id)}
        >
          <ThumbsUp size={22} fill={liked ? 'currentColor' : 'none'} />
          <span>{formatCount(likeBase + (liked ? 1 : 0))}</span>
        </button>
        <button
          type="button"
          className={`rail-item${liked ? ' is-active' : ''}`}
          onClick={() => {
            toggleLike(drama.id)
            showToast(liked ? '已移出片单' : '已加入片单')
          }}
        >
          <Bookmark size={22} fill={liked ? 'currentColor' : 'none'} />
          <span>{formatCount(favorBase)}</span>
        </button>
        <button type="button" className="rail-item" onClick={share}>
          <Share2 size={22} />
          <span>{formatCount(shareBase)}</span>
        </button>
        <button
          type="button"
          className="rail-item"
          onClick={() => showToast('当前为本地片源，无需下载缓存')}
        >
          <Download size={22} />
          <span>下载</span>
        </button>
        <button
          type="button"
          className="rail-item rail-item--muted"
          onClick={() => {
            toggleDislike(drama.id)
            closePlayer()
          }}
        >
          <ThumbsDown size={20} />
          <span>不感兴趣</span>
        </button>
      </aside>

      <footer className="immersive__bottom">
        <input
          className="timeline"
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

        <div className="immersive__controls">
          <button type="button" className="control control--play" onClick={session.toggle} aria-label="播放 / 暂停">
            {session.paused ? <Play size={20} fill="currentColor" strokeWidth={0} /> : <Pause size={20} fill="currentColor" strokeWidth={0} />}
          </button>
          <span className="control__time">
            {formatPlaybackTime(session.currentTime)} / {formatPlaybackTime(session.duration)}
          </span>

          <div className="danmaku-input">
            <input
              value={draft}
              placeholder="发条弹幕…"
              maxLength={40}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') sendDanmaku()
              }}
              aria-label="弹幕输入"
            />
            <button type="button" onClick={sendDanmaku}>
              发送
            </button>
          </div>

          <div className="immersive__spacer" />

          <button
            type="button"
            className="control control--text"
            onClick={() => setPanel(panel === 'episodes' ? null : 'episodes')}
          >
            <ListVideo size={16} />
            选集 · 全 {drama.episodes} 集
          </button>
          <button type="button" className="control control--text" onClick={() => setPanel(panel === 'info' ? null : 'info')}>
            {resolution}
          </button>
          <button type="button" className="control control--text" onClick={cycleRate}>
            {rate}×
          </button>
          <button
            type="button"
            className={`control${subtitlesOn ? ' is-on' : ''}`}
            onClick={() => {
              setSubtitlesOn((value) => !value)
              showToast(subtitlesOn ? '字幕已关闭' : '字幕已开启')
            }}
            aria-label="字幕"
            title="字幕"
          >
            <Subtitles size={18} />
          </button>
          <button
            type="button"
            className="control"
            onClick={() => void session.requestPictureInPicture()}
            aria-label="画中画"
            title="画中画"
          >
            <PictureInPicture2 size={18} />
          </button>
          <button
            type="button"
            className="control"
            onClick={() => void toggleFullscreen()}
            aria-label="全屏"
            title="全屏"
          >
            {isFullscreen ? <Minimize size={18} /> : <Maximize size={18} />}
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
        </div>
      </footer>

      {panel === 'episodes' && (
        <div className="sheet" role="dialog" aria-label="选集">
          <div className="sheet__head">
            <h2>选集</h2>
            <span>全 {drama.episodes} 集 · 演示片源复用同一视频流</span>
            <button type="button" className="sheet__close" onClick={() => setPanel(null)}>
              收起
            </button>
          </div>
          <div className="sheet__episodes">
            {Array.from({ length: Math.min(drama.episodes, 40) }, (_, index) => index + 1).map((item) => (
              <button
                key={item}
                type="button"
                className={`episode${item === episode ? ' is-active' : ''}`}
                onClick={() => {
                  setEpisode(item)
                  session.seekTo(0)
                  session.play()
                  setPanel(null)
                  showToast(`已切换到第 ${item} 集`)
                }}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      )}

      {panel === 'info' && (
        <div className="sheet sheet--info" role="dialog" aria-label="播放信息">
          <div className="sheet__head">
            <h2>播放信息</h2>
            <button type="button" className="sheet__close" onClick={() => setPanel(null)}>
              收起
            </button>
          </div>
          <div className="info-grid">
            <span>片源</span>
            <strong>{src ? decodeURIComponent(src.split('/').pop() ?? '') : '未加载'}</strong>
            <span>分辨率</span>
            <strong>{videoRef.current?.videoWidth ?? 0} × {videoRef.current?.videoHeight ?? 0}</strong>
            <span>解码策略</span>
            <strong>{settings.playback.hardwareDecode === 'off' ? '软件解码' : '自动（优先硬解）'}</strong>
            <span>RTX 增强</span>
            <strong>{enhanceOn ? system?.rtx.mode === 'native-vsr' ? '原生 VSR' : 'GPU Shader' : '已关闭'}</strong>
            <span>显卡</span>
            <strong>{system?.gpuName ?? '未知'}</strong>
            <span>快捷键</span>
            <strong>空格播放 / ←→ 快进退 / F 全屏 / M 静音</strong>
          </div>
        </div>
      )}
    </div>
  )
}
