import { useEffect, useState } from 'react'
import { Maximize2, Minimize2, Search, X } from 'lucide-react'
import { useAppStore } from '../store'

export function TitleBar() {
  const navigate = useAppStore((state) => state.navigate)
  const [maximized, setMaximized] = useState(false)

  useEffect(() => {
    return window.hongguo.onWindowState(setMaximized)
  }, [])

  return (
    <header className="titlebar">
      <div className="titlebar__brand">
        <span className="titlebar__mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="14" height="14">
            <path d="M8 5.5v13l10-6.5-10-6.5Z" fill="currentColor" />
          </svg>
        </span>
        <span className="titlebar__name">红果播放器</span>
        <span className="titlebar__badge">PC</span>
      </div>

      <div className="titlebar__center">
        <span>为你推荐</span>
        <span className="titlebar__dot" />
        <span>4K HDR</span>
        <span className="titlebar__dot" />
        <span>RTX 画质增强</span>
      </div>

      <div className="titlebar__actions">
        <button
          type="button"
          className="titlebar__icon"
          onClick={() => navigate('search')}
          aria-label="搜索"
          title="搜索"
        >
          <Search size={15} />
        </button>
        <span className="titlebar__divider" />
        <button
          type="button"
          className="titlebar__icon"
          onClick={() => void window.hongguo.minimizeWindow()}
          aria-label="最小化"
          title="最小化"
        >
          <Minimize2 size={14} />
        </button>
        <button
          type="button"
          className="titlebar__icon"
          onClick={() => {
            void window.hongguo.toggleMaximizeWindow().then(setMaximized)
          }}
          aria-label={maximized ? '还原' : '最大化'}
          title={maximized ? '还原' : '最大化'}
        >
          <Maximize2 size={13} />
        </button>
        <button
          type="button"
          className="titlebar__icon titlebar__icon--close"
          onClick={() => void window.hongguo.closeWindow()}
          aria-label="关闭"
          title="关闭"
        >
          <X size={15} />
        </button>
      </div>
    </header>
  )
}
