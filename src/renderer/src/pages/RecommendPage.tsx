import { useMemo } from 'react'
import { RefreshCw, Sparkles, Wand2 } from 'lucide-react'
import type { Drama, Genre, RecommendReason } from '@shared/types'
import { GENRES } from '@shared/types'
import { Chip, Panel, PreferenceSlider, Segmented, Toggle } from '../components/primitives'
import { PosterCard } from '../components/PosterCard'
import { buildTasteProfile, genreInsights, recommend } from '../core/recommend'
import { useAppStore } from '../store'

const STRENGTH_OPTIONS = [
  { value: 'light', label: '轻' },
  { value: 'balanced', label: '中' },
  { value: 'strong', label: '强' }
] as const

const PREFERENCE_OPTIONS = [
  { value: 'auto', label: '均衡' },
  { value: 'favorite', label: '偏好喜欢' },
  { value: 'discover', label: '探索发现' }
] as const

export function RecommendPage() {
  const dramas = useAppStore((state) => state.dramas)
  const history = useAppStore((state) => state.history)
  const signals = useAppStore((state) => state.signals)
  const settings = useAppStore((state) => state.settings)
  const openPlayer = useAppStore((state) => state.openPlayer)
  const updateSettings = useAppStore((state) => state.updateSettings)
  const setGenreLift = useAppStore((state) => state.setGenreLift)
  const resetTaste = useAppStore((state) => state.resetTaste)

  const now = useMemo(() => Date.now(), [history, signals])
  const profile = useMemo(
    () => buildTasteProfile(dramas, history, signals, now),
    [dramas, history, signals, now]
  )

  const insights = useMemo(() => genreInsights(profile, signals), [profile, signals])
  const insightMap = useMemo(() => new Map(insights.map((item) => [item.genre, item])), [insights])

  const recommendations = useMemo(
    () =>
      recommend(dramas, history, signals, settings.recommendation, {
        limit: 16,
        includeWatched: false,
        now
      }),
    [dramas, history, signals, settings.recommendation, now]
  )

  const dislikedGenres = useMemo(
    () => new Set(GENRES.filter((genre) => (signals.genreLift[genre] ?? 0) <= -0.6)),
    [signals.genreLift]
  )

  const feed = useMemo(() => {
    const list: Array<{ drama: Drama; reasons: RecommendReason[] }> = []
    for (const item of recommendations) {
      const drama = dramas.find((candidate) => candidate.id === item.dramaId)
      if (!drama) continue
      if (drama.genres.some((genre) => dislikedGenres.has(genre))) continue
      list.push({ drama, reasons: item.reasons })
      if (list.length >= 12) break
    }
    return list
  }, [recommendations, dramas, dislikedGenres])

  const watchedCount = new Set(history.map((record) => record.dramaId)).size

  const toggleDislikedGenre = (genre: Genre): void => {
    const current = signals.genreLift[genre] ?? 0
    setGenreLift(genre, current <= -0.6 ? 0 : -1)
  }

  return (
    <div className="page page--recommend">
      <header className="page__head">
        <div>
          <p className="page__eyebrow">
            <Sparkles size={14} />
            个性化推荐
          </p>
          <h1 className="page__title">为你推荐</h1>
          <p className="page__desc">
            混合「题材偏好 + 相似观看 + 新鲜度 + 热度」四路信号，并在本机完成排序与多样性重排。
            已学习 {watchedCount} 部剧集，覆盖 {insights.length} 个题材。
          </p>
        </div>
        <div className="page__stat">
          <span>本次候选</span>
          <strong>{recommendations.length}</strong>
          <span>部</span>
        </div>
      </header>

      <div className="rec-controls">
        <Panel
          title="推荐设置"
          description="调整推荐信号的强弱，设置仅保存在本机，不会上传。"
        >
          <div className="setting-line">
            <div className="setting-line__text">
              <strong>个性化推荐</strong>
              <span>根据你的观看、收藏与快进位置实时调整排序</span>
            </div>
            <Toggle
              label="个性化推荐"
              checked={settings.recommendation.personalized}
              onChange={(value) =>
                updateSettings({ recommendation: { personalized: value } })
              }
            />
          </div>

          <div className="setting-line">
            <div className="setting-line__text">
              <strong>推荐力度</strong>
              <span>越强越贴近你的历史口味，越弱越偏向新鲜内容</span>
            </div>
            <Segmented
              label="推荐力度"
              size="sm"
              value={settings.recommendation.strength}
              options={STRENGTH_OPTIONS}
              onChange={(value) => updateSettings({ recommendation: { strength: value } })}
            />
          </div>

          <div className="setting-line">
            <div className="setting-line__text">
              <strong>推荐偏好</strong>
              <span>在「守住喜好」与「探索发现」之间选择当前策略</span>
            </div>
            <Segmented
              label="推荐偏好"
              size="sm"
              value={settings.recommendation.preference}
              options={PREFERENCE_OPTIONS}
              onChange={(value) => updateSettings({ recommendation: { preference: value } })}
            />
          </div>
        </Panel>

        <Panel
          title="从你的观看学到的"
          description="滑杆可手动修正题材权重，负值表示「少推荐这个类型」。"
          action={
            <button type="button" className="btn btn--ghost" onClick={resetTaste}>
              <RefreshCw size={14} />
              清空学习记录
            </button>
          }
        >
          <div className="genre-list">
            {GENRES.slice(0, 8).map((genre) => {
              const insight = insightMap.get(genre)
              const affinity = insight?.value ?? 0
              return (
                <div className="genre-row" key={genre}>
                  <span className="genre-row__name">{genre}</span>
                  <span className="genre-row__learned" title={`观看学习 ${Math.round(affinity * 100)}%`}>
                    <span style={{ width: `${Math.round(affinity * 100)}%` }} />
                  </span>
                  <PreferenceSlider
                    label={genre}
                    value={signals.genreLift[genre] ?? 0}
                    onChange={(value) => setGenreLift(genre, value)}
                    format={(value) => (value === 0 ? '默认' : `${Math.round(value * 100)}`)}
                  />
                </div>
              )
            })}
          </div>

          <div className="dislike-block">
            <p className="dislike-block__title">不想看的类型</p>
            <div className="chip-row">
              {GENRES.map((genre) => (
                <Chip
                  key={genre}
                  tone="danger"
                  active={dislikedGenres.has(genre)}
                  onClick={() => toggleDislikedGenre(genre)}
                >
                  {genre}
                </Chip>
              ))}
            </div>
          </div>
        </Panel>
      </div>

      <section className="rec-feed">
        <header className="rec-feed__head">
          <h2>
            <Wand2 size={17} />
            今日推荐
          </h2>
          <p>每张海报下方标注了推荐理由，标注来自本机可解释模型。</p>
        </header>

        {feed.length === 0 ? (
          <div className="empty">
            <p>当前过滤条件下没有可推荐的内容，试着放宽「不想看的类型」。</p>
          </div>
        ) : (
          <div className="rec-grid">
            {feed.map((entry) => (
              <PosterCard
                key={entry.drama.id}
                drama={entry.drama}
                reasons={entry.reasons}
                onOpen={openPlayer}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
