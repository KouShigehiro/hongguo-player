import { useEffect, useMemo, useState } from 'react'
import { Check, Info, Play, Plus, Star } from 'lucide-react'
import type { Recommendation, RecommendReason } from '@shared/types'
import { PosterMosaic } from '../components/Artwork'
import { ContinueRow, MediaRow } from '../components/MediaRow'
import { formatCount } from '../core/format'
import { formatPlaybackTime, progressPercent } from '../core/playback/resume'
import { recommend, similarTo } from '../core/recommend'
import { useAppStore } from '../store'

export function HomePage() {
  const dramas = useAppStore((state) => state.dramas)
  const localDramas = useAppStore((state) => state.localDramas)
  const history = useAppStore((state) => state.history)
  const signals = useAppStore((state) => state.signals)
  const settings = useAppStore((state) => state.settings)
  const openPlayer = useAppStore((state) => state.openPlayer)
  const navigate = useAppStore((state) => state.navigate)
  const toggleLike = useAppStore((state) => state.toggleLike)
  const showToast = useAppStore((state) => state.showToast)

  const [heroIndex, setHeroIndex] = useState(0)

  const allDramas = useMemo(() => [...localDramas, ...dramas], [localDramas, dramas])

  const featured = useMemo(
    () => [...allDramas].sort((a, b) => b.heat - a.heat || a.id.localeCompare(b.id)).slice(0, 5),
    [allDramas]
  )

  useEffect(() => {
    if (featured.length <= 1) return
    const timer = setInterval(() => {
      setHeroIndex((index) => (index + 1) % featured.length)
    }, 9000)
    return () => clearInterval(timer)
  }, [featured.length])

  const hero = featured[Math.min(heroIndex, Math.max(0, featured.length - 1))]

  const continueList = useMemo(() => {
    return [...history]
      .filter((record) => !record.completed && record.positionSec >= 5)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((record) => allDramas.find((drama) => drama.id === record.dramaId))
      .filter((drama): drama is NonNullable<typeof drama> => Boolean(drama))
      .slice(0, 8)
  }, [history, allDramas])

  const recordOf = useMemo(() => {
    const map = new Map(history.map((record) => [record.dramaId, record]))
    return (dramaId: string) => map.get(dramaId)
  }, [history])

  const recommendations = useMemo(
    () => recommend(dramas, history, signals, settings.recommendation, { limit: 12 }),
    [dramas, history, signals, settings.recommendation]
  )

  const recommendationMap = useMemo(() => {
    const map = new Map<string, Recommendation>()
    for (const item of recommendations) map.set(item.dramaId, item)
    return map
  }, [recommendations])

  const recommendedDramas = useMemo(
    () =>
      recommendations
        .map((item) => dramas.find((drama) => drama.id === item.dramaId))
        .filter((drama): drama is NonNullable<typeof drama> => Boolean(drama)),
    [recommendations, dramas]
  )

  const topTen = useMemo(
    () => [...dramas].sort((a, b) => b.heat - a.heat || a.id.localeCompare(b.id)).slice(0, 10),
    [dramas]
  )

  const latestWatched = useMemo(() => {
    const latest = [...history].sort((a, b) => b.updatedAt - a.updatedAt)[0]
    if (!latest) return null
    return dramas.find((drama) => drama.id === latest.dramaId) ?? null
  }, [history, dramas])

  const becauseOf = useMemo(() => {
    if (!latestWatched) return []
    return similarTo(latestWatched, dramas, history.map((record) => record.dramaId), 10)
  }, [latestWatched, dramas, history])

  const freshDramas = useMemo(
    () => [...dramas].sort((a, b) => b.addedAt - a.addedAt).slice(0, 10),
    [dramas]
  )

  const topRated = useMemo(
    () => [...dramas].sort((a, b) => b.rating - a.rating).slice(0, 10),
    [dramas]
  )

  const reasonsOf = (dramaId: string): RecommendReason[] | undefined =>
    recommendationMap.get(dramaId)?.reasons

  const progressOf = (dramaId: string): number | undefined => {
    const record = recordOf(dramaId)
    return record ? progressPercent(record) : undefined
  }

  if (!hero) {
    return (
      <div className="page page--empty">
        <p>片库为空，请先打开一个本地视频。</p>
      </div>
    )
  }

  const liked = signals.likes.includes(hero.id)

  return (
    <div className="page page--home">
      <section className="hero">
        <div className="hero__bg">
          <PosterMosaic dramas={topTen} />
          <span className="hero__scrim" />
        </div>

        <div className="hero__content">
          <div className="hero__mark">
            <span className="hero__mark-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18">
                <path d="M8 5.5v13l10-6.5-10-6.5Z" fill="currentColor" />
              </svg>
            </span>
            <span className="hero__wordmark">红果</span>
            <span className="hero__wordmark-sub">PLAYER</span>
          </div>

          <h1 className="hero__title">{hero.title}</h1>

          <p className="hero__meta">
            <Star size={13} fill="currentColor" strokeWidth={0} />
            {hero.rating.toFixed(1)}
            <span className="hero__dot" />
            {hero.episodes} 集
            <span className="hero__dot" />
            {hero.genres.join(' · ')}
            <span className="hero__dot" />
            热度 {formatCount(hero.heat * 12500)}
          </p>

          <p className="hero__synopsis">{hero.synopsis}</p>

          <div className="hero__actions">
            <button type="button" className="btn btn--primary" onClick={() => openPlayer(hero.id)}>
              <Play size={17} fill="currentColor" strokeWidth={0} />
              立即播放
            </button>
            <button
              type="button"
              className="btn btn--glass"
              onClick={() => {
                toggleLike(hero.id)
                showToast(liked ? '已从我的片单移除' : '已加入我的片单')
              }}
            >
              {liked ? <Check size={16} /> : <Plus size={16} />}
              {liked ? '已加入片单' : '我的片单'}
            </button>
            <button
              type="button"
              className="btn btn--icon"
              aria-label="查看详情"
              title="查看详情"
              onClick={() => navigate('library')}
            >
              <Info size={16} />
            </button>
          </div>

          <p className="hero__legal">
            含 {hero.episodes} 集 · {hero.creator} · 支持 H.264 / H.265 / AV1 硬解
          </p>
        </div>

        <div className="hero__dots" role="tablist" aria-label="精选内容">
          {featured.map((drama, index) => (
            <button
              key={drama.id}
              type="button"
              role="tab"
              aria-selected={index === heroIndex}
              aria-label={drama.title}
              className={`hero__dot-btn${index === heroIndex ? ' is-active' : ''}`}
              onClick={() => setHeroIndex(index)}
            />
          ))}
        </div>
      </section>

      <div className="page__rows">
        <ContinueRow
          dramas={continueList}
          progressOf={progressOf}
          labelOf={(dramaId) => {
            const record = recordOf(dramaId)
            return record
              ? `${formatPlaybackTime(record.positionSec)} / ${formatPlaybackTime(record.durationSec)}`
              : ''
          }}
          onOpen={openPlayer}
        />

        <MediaRow
          title="红果十大热门剧集"
          subtitle="此刻全站播放量最高的短剧"
          dramas={topTen}
          ranked
          progressOf={progressOf}
          onOpen={openPlayer}
          onViewAll={() => navigate('library')}
        />

        <MediaRow
          title="为你推荐"
          subtitle={`${
            settings.recommendation.personalized ? '基于你的观看行为实时生成' : '个性化已关闭，展示全站热播'
          } · 仅在本机计算`}
          dramas={recommendedDramas}
          reasonsOf={reasonsOf}
          progressOf={progressOf}
          onOpen={openPlayer}
          onViewAll={() => navigate('recommend')}
        />

        {latestWatched && becauseOf.length > 0 && (
          <MediaRow
            title={`因为你看过《${latestWatched.title}》`}
            subtitle="同题材与同创作班底的高相关剧集"
            dramas={becauseOf}
            progressOf={progressOf}
            onOpen={openPlayer}
          />
        )}

        <MediaRow
          title="新剧上线"
          subtitle="最近 30 天内上线的独播短剧"
          dramas={freshDramas}
          progressOf={progressOf}
          onOpen={openPlayer}
          onViewAll={() => navigate('library')}
        />

        <MediaRow
          title="高分口碑"
          subtitle="站内评分 8.5 以上的作品"
          dramas={topRated}
          progressOf={progressOf}
          onOpen={openPlayer}
          onViewAll={() => navigate('library')}
        />
      </div>
    </div>
  )
}
