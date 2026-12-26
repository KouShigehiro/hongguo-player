import { ArrowLeft, ArrowRight, ExternalLink, Play, RotateCw, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useAppStore } from '../store'

const HOME_URL = 'https://hongguoduanju.com/'

/**
 * 在线片库：内嵌红果官方网页播放器。
 *
 * 这里只负责「浏览器外壳」：地址栏、前进/后退/刷新、关闭。
 * 播放、登录、选集、解锁与广告全部由官方页面自身完成，应用不做任何接口解析或解密。
 * 真正的网页由主进程的 WebContentsView 渲染，叠加在本组件的 stage 区域之上，
 * 因此必须把 stage 的实时矩形同步给主进程（窗口缩放 / 侧栏变化都会触发）。
 */
export function OnlinePage() {
  const navigate = useAppStore((state) => state.navigate)
  const openOnlineStream = useAppStore((state) => state.openOnlineStream)
  const showToast = useAppStore((state) => state.showToast)
  const stageRef = useRef<HTMLDivElement>(null)
  const [url, setUrl] = useState(HOME_URL)
  const [input, setInput] = useState(HOME_URL)
  const [title, setTitle] = useState('红果在线片库')
  const [hasMedia, setHasMedia] = useState(false)

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return undefined

    void window.hongguo.online.open(HOME_URL)

    const sync = (): void => {
      const rect = stage.getBoundingClientRect()
      window.hongguo.online.setBounds({
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height
      })
    }
    sync()

    const observer = new ResizeObserver(sync)
    observer.observe(stage)
    window.addEventListener('resize', sync)

    const offNavigate = window.hongguo.online.onNavigate((next) => {
      setUrl(next)
      setInput(next)
    })
    const offTitle = window.hongguo.online.onTitle((next) => setTitle(next))

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', sync)
      offNavigate()
      offTitle()
      void window.hongguo.online.close()
    }
  }, [])

  // 官方页面起播后主进程会记录播放地址，这里轮询以便点亮「用播放器观看」
  useEffect(() => {
    const timer = window.setInterval(() => {
      void window.hongguo.online.latest().then((media) => setHasMedia(Boolean(media)))
    }, 2000)
    return () => window.clearInterval(timer)
  }, [])

  const watchInPlayer = async (): Promise<void> => {
    const media = await window.hongguo.online.latest()
    if (!media) {
      showToast('请先在页面里播放任意一集，再点这里')
      return
    }
    openOnlineStream({ title: media.title, url: media.url, src: media.src })
  }

  const openAddress = (): void => {
    const raw = input.trim()
    if (!raw) return
    const next = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
    setInput(next)
    void window.hongguo.online.open(next)
  }

  return (
    <div className="online">
      <div className="online__bar">
        <button type="button" className="online__icon" title="后退" onClick={() => window.hongguo.online.back()}>
          <ArrowLeft size={15} />
        </button>
        <button type="button" className="online__icon" title="前进" onClick={() => window.hongguo.online.forward()}>
          <ArrowRight size={15} />
        </button>
        <button type="button" className="online__icon" title="刷新" onClick={() => window.hongguo.online.reload()}>
          <RotateCw size={14} />
        </button>

        <form
          className="online__form"
          onSubmit={(event) => {
            event.preventDefault()
            openAddress()
          }}
        >
          <input
            className="online__url"
            value={input}
            spellCheck={false}
            onChange={(event) => setInput(event.target.value)}
            aria-label="地址"
          />
        </form>

        <button
          type="button"
          className="online__watch"
          disabled={!hasMedia}
          onClick={() => void watchInPlayer()}
          title="用红果播放器的界面播放当前视频"
        >
          <Play size={12} strokeWidth={2.4} />
          用播放器观看
        </button>

        <button
          type="button"
          className="online__icon"
          title="在系统浏览器打开"
          onClick={() => void window.hongguo.openExternal(url)}
        >
          <ExternalLink size={14} />
        </button>
        <button type="button" className="online__icon" title="关闭在线片库" onClick={() => navigate('home')}>
          <X size={15} />
        </button>
      </div>

      <div className="online__meta">
        <span className="online__title">{title}</span>
        <span className="online__tip">登录后可看高清 · 在官方页面起播后点「用播放器观看」</span>
      </div>

      <div className="online__stage" ref={stageRef} />
    </div>
  )
}
