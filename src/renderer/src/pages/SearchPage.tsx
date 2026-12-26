import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import type { Genre } from '@shared/types'
import { GENRES } from '@shared/types'
import { Chip } from '../components/primitives'
import { PosterCard } from '../components/PosterCard'
import { useAppStore } from '../store'

export function SearchPage() {
  const dramas = useAppStore((state) => state.dramas)
  const localDramas = useAppStore((state) => state.localDramas)
  const history = useAppStore((state) => state.history)
  const openPlayer = useAppStore((state) => state.openPlayer)
  const [query, setQuery] = useState('')
  const [genre, setGenre] = useState<Genre | 'all'>('all')

  const allDramas = useMemo(() => [...localDramas, ...dramas], [localDramas, dramas])
  const progressMap = useMemo(
    () => new Map(history.map((record) => [record.dramaId, record])),
    [history]
  )

  const results = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    return allDramas.filter((drama) => {
      if (genre !== 'all' && !drama.genres.includes(genre)) return false
      if (!keyword) return true
      return (
        drama.title.toLowerCase().includes(keyword) ||
        drama.synopsis.toLowerCase().includes(keyword) ||
        drama.creator.toLowerCase().includes(keyword) ||
        drama.genres.some((item) => item.includes(keyword))
      )
    })
  }, [allDramas, query, genre])

  return (
    <div className="page page--search">
      <header className="page__head">
        <div>
          <p className="page__eyebrow">
            <Search size={14} />
            搜索
          </p>
          <h1 className="page__title">找到下一部想看的短剧</h1>
        </div>
      </header>

      <div className="search-field">
        <Search size={18} />
        <input
          autoFocus
          value={query}
          placeholder="搜索剧名、题材、创作者或剧情关键词"
          onChange={(event) => setQuery(event.target.value)}
          aria-label="搜索"
        />
        {query && (
          <button type="button" className="search-field__clear" onClick={() => setQuery('')}>
            清除
          </button>
        )}
      </div>

      <div className="chip-row chip-row--scroll">
        <Chip active={genre === 'all'} onClick={() => setGenre('all')}>
          全部题材
        </Chip>
        {GENRES.map((item) => (
          <Chip key={item} active={genre === item} onClick={() => setGenre(item)}>
            {item}
          </Chip>
        ))}
      </div>

      <p className="result-count">共 {results.length} 个结果</p>

      {results.length === 0 ? (
        <div className="empty">
          <p>没有找到匹配的内容，试试更短的关键词或切换题材。</p>
        </div>
      ) : (
        <div className="page__grid">
          {results.map((drama) => {
            const record = progressMap.get(drama.id)
            const progress =
              record && record.durationSec > 0
                ? record.completed
                  ? 100
                  : Math.round((record.positionSec / record.durationSec) * 100)
                : undefined
            return (
              <PosterCard
                key={drama.id}
                drama={drama}
                progress={progress}
                onOpen={openPlayer}
              />
            )
          })}
        </div>
      )}
    </div>
  )
}
