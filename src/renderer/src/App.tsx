import { useEffect } from 'react'
import { Sidebar } from './components/Sidebar'
import { TitleBar } from './components/TitleBar'
import { Toast } from './components/primitives'
import { CollectionPage } from './pages/CollectionPage'
import { HomePage } from './pages/HomePage'
import { OnlinePage } from './pages/OnlinePage'
import { PlayerPage } from './pages/PlayerPage'
import { RecommendPage } from './pages/RecommendPage'
import { SearchPage } from './pages/SearchPage'
import { SettingsPage } from './pages/SettingsPage'
import { useAppStore } from './store'

export default function App() {
  const ready = useAppStore((state) => state.ready)
  const bootError = useAppStore((state) => state.bootError)
  const route = useAppStore((state) => state.route)
  const player = useAppStore((state) => state.player)
  const bootstrap = useAppStore((state) => state.bootstrap)

  useEffect(() => {
    void bootstrap()
    // 双击关联文件启动新实例时，主进程会把文件推送给当前窗口
    return window.hongguo.onOpenFile((file) => {
      useAppStore.getState().registerLocalVideo(file)
    })
  }, [bootstrap])

  if (!ready) {
    return (
      <div className="splash">
        <span className="splash__mark">
          <svg viewBox="0 0 24 24" width="30" height="30">
            <path d="M8 5.5v13l10-6.5-10-6.5Z" fill="currentColor" />
          </svg>
        </span>
        <span className="splash__name">红果播放器</span>
        <span className="splash__bar">
          <span />
        </span>
      </div>
    )
  }

  if (bootError) {
    return (
      <div className="splash">
        <TriangleAlertIcon />
        <span className="splash__name">启动失败</span>
        <p className="splash__error">{bootError}</p>
      </div>
    )
  }

  if (player) {
    return (
      <>
        <PlayerPage />
        <Toast />
      </>
    )
  }

  return (
    <div className="app">
      <TitleBar />
      <div className="app__body">
        <Sidebar />
        <main className="app__content">
          {route === 'home' && <HomePage />}
          {route === 'recommend' && <RecommendPage />}
          {route === 'search' && <SearchPage />}
          {route === 'history' && <CollectionPage mode="history" />}
          {route === 'favorites' && <CollectionPage mode="favorites" />}
          {route === 'library' && <CollectionPage mode="library" />}
          {route === 'online' && <OnlinePage />}
          {route === 'settings' && <SettingsPage />}
        </main>
      </div>
      <Toast />
    </div>
  )
}

function TriangleAlertIcon() {
  return (
    <span className="splash__mark splash__mark--error" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 4 2.8 20h18.4L12 4Z" strokeLinejoin="round" />
        <path d="M12 10v4.5M12 17.2v.1" strokeLinecap="round" />
      </svg>
    </span>
  )
}
