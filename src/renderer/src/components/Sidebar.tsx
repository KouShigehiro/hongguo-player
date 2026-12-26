import {
  Clock3,
  FolderOpen,
  Globe2,
  Heart,
  Home,
  LibraryBig,
  Search,
  Settings,
  Sparkles
} from 'lucide-react'
import { useAppStore, type RouteName } from '../store'

interface NavItem {
  key: RouteName
  label: string
  icon: typeof Home
}

const DISCOVER_NAV: NavItem[] = [
  { key: 'home', label: '主页', icon: Home },
  { key: 'recommend', label: '为你推荐', icon: Sparkles },
  { key: 'search', label: '搜索', icon: Search },
  { key: 'online', label: '在线片库', icon: Globe2 },
  { key: 'history', label: '最近观看', icon: Clock3 },
  { key: 'favorites', label: '我的收藏', icon: Heart }
]

export function Sidebar() {
  const route = useAppStore((state) => state.route)
  const navigate = useAppStore((state) => state.navigate)
  const importVideo = useAppStore((state) => state.importVideo)
  const localCount = useAppStore((state) => state.localDramas.length)
  const historyCount = useAppStore((state) => state.history.length)

  return (
    <aside className="sidebar">
      <button type="button" className="sidebar__search" onClick={() => navigate('search')}>
        <Search size={14} />
        <span>搜索剧集、演员</span>
      </button>

      <nav className="sidebar__nav">
        <p className="sidebar__label">发现</p>
        {DISCOVER_NAV.map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.label}
              type="button"
              className={`sidebar__item${route === item.key ? ' is-active' : ''}`}
              onClick={() => navigate(item.key)}
            >
              <Icon size={16} strokeWidth={1.9} />
              <span>{item.label}</span>
              {item.key === 'history' && historyCount > 0 && (
                <span className="sidebar__count">{historyCount}</span>
              )}
            </button>
          )
        })}

        <p className="sidebar__label sidebar__label--gap">资料库</p>
        <button
          type="button"
          className={`sidebar__item${route === 'library' ? ' is-active' : ''}`}
          onClick={() => navigate('library')}
        >
          <LibraryBig size={16} strokeWidth={1.9} />
          <span>全部片库</span>
        </button>
        <button type="button" className="sidebar__item" onClick={() => void importVideo()}>
          <FolderOpen size={16} strokeWidth={1.9} />
          <span>打开本地视频</span>
          {localCount > 0 && <span className="sidebar__count">{localCount}</span>}
        </button>

        <p className="sidebar__label sidebar__label--gap">偏好</p>
        <button
          type="button"
          className={`sidebar__item${route === 'settings' ? ' is-active' : ''}`}
          onClick={() => navigate('settings')}
        >
          <Settings size={16} strokeWidth={1.9} />
          <span>设置</span>
        </button>
      </nav>

      <div className="sidebar__account">
        <span className="sidebar__avatar">K</span>
        <span className="sidebar__account-text">
          <strong>KouShigehiro</strong>
          <small>本地账户 · 已同步</small>
        </span>
      </div>
    </aside>
  )
}
