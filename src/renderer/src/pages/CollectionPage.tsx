import { useMemo, useState } from 'react'
import { Clock3, FolderOpen, Heart, LibraryBig } from 'lucide-react'
import type { Drama, Genre } from '@shared/types'
import { GENRES } from '@shared/types'
import { Chip } from '../components/primitives'
import { PosterCard } from '../components/PosterCard'
import { progressPercent } from '../core/playback/resume'
import { useAppStore } from '../store'

export type CollectionMode = 'history' | 'favorites' | 'library'

interface CollectionPageProps {
  mode: CollectionMode
}

const COPY: Record<CollectionMode, { title: string; desc: string; icon: typeof Heart; empty: string }> = {
  history: {
    title: '最近观看',
    desc: '按最后播放时间排序，点开后会从上次的位置继续播放。',
    icon: Clock3,
    empty: '还没有观看记录，打开任意剧集后会出现在这里。'
  },
  favorites: {
    title: '我的收藏',
    desc: '在播放页或首页点击「加入片单」的剧集都会集中在这里。',
    icon: Heart,
    empty: '片单还是空的，去首页挑一部喜欢的短剧吧。'
  },
  library: {
    title: '全部片库',
    desc: '内置 24 部演示短剧，以及你导入的本地视频文件。',
    icon: LibraryBig,
    empty: '片库为空。'
  }
}

export function CollectionPage({ mode }: CollectionPageProps) {
  const dramas = useAppStore((state) => state.dramas)
  const localDramas = useAppStore((state) => state.localDramas)
  const history = useAppStore((state) => state.history)
  const signals = useAppStore((state) => state.signals)
  const openPlayer = useAppStore((state) => state.openPlayer)
  const importVideo = useAppStore((state) => state.importVideo)
  const [genre, setGenre] = useState<Genre | 'all'>('all')

  const copy = COPY[mode]
  const Icon = copy.icon

  const allDramas = useMemo(() => {
    const combined = [...localDramas, ...dramas]
    if (genre === 'all') return combined
    return combined.filter((drama) => drama.genres.includes(genre))
  }, [localDramas, dramas, genre])

  const recordMap = useMemo(
    () => new Map(history.map((record) => [record.dramaId, record])),
    [history]
  )

  const list = useMemo<Drama[]>(() => {
    if (mode === 'history') {
      return [...history]
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((record) => allDramas.find((drama) => drama.id === record.dramaId))
        .filter((drama): drama is Drama => Boolean(drama))
    }
    if (mode === 'favorites') {
      return signals.likes
        .map((id) => allDramas.find((drama) => drama.id === id))
        .filter((drama): drama is Drama => Boolean(drama))
    }
    return [...allDramas].sort((a, b) => b.heat - a.heat || a.id.localeCompare(b.id))
  }, [mode, history, signals.likes, allDramas])

  return (
    <div className="page page--collection">
      <header className="page__head">
        <div>
          <p className="page__eyebrow">
            <Icon size={14} />
            {mode === 'library' ? '资料库' : '我的'}
          </p>
          <h1 className="page__title">{copy.title}</h1>
          <p className="page__desc">{copy.desc}</p>
        </div>
        {mode === 'library' && (
          <button type="button" className="btn btn--glass" onClick={() => void importVideo()}>
            <FolderOpen size={16} />
            打开本地视频
          </button>
        )}
      </header>

      {mode === 'library' && (
        <div className="chip-row chip-row--scroll">
          <Chip active={genre === 'all'} onClick={() => setGenre('all')}>
            全部
          </Chip>
          {GENRES.map((item) => (
            <Chip key={item} active={genre === item} onClick={() => setGenre(item)}>
              {item}
            </Chip>
          ))}
        </div>
      )}

      {mode === 'history' && (
        <p className="result-count">{list.length} 条观看记录</p>
      )}

      {list.length === 0 ? (
        <div className="empty">
          <p>{copy.empty}</p>
        </div>
      ) : (
        <div className="page__grid">
          {list.map((drama) => {
            const record = recordMap.get(drama.id)
            return (
              <PosterCard
                key={drama.id}
                drama={drama}
                progress={mode === 'history' ? progressPercent(record) : undefined}
                onOpen={openPlayer}
              />
            )
          })}
        </div>
      )}
    </div>
  )
}
