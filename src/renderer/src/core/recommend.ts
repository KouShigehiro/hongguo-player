import type {
  Drama,
  Genre,
  Recommendation,
  RecommendPreference,
  RecommendReason,
  RecommendStrength,
  UserSignals,
  WatchRecord
} from '@shared/types'

const DAY_MS = 24 * 60 * 60 * 1000

type AffinityMap = Partial<Record<Genre, number>>

interface ScoredItem {
  drama: Drama
  score: number
  affinity: number
  similarity: number
  freshness: number
  trending: number
  quality: number
  similarTo: Drama | null
  reasons: RecommendReason[]
}

interface TasteFixture {
  drama: Drama
  completion: number
  weight: number
}

export interface TasteProfile {
  /** 每个题材的归一化偏好 0~1 */
  genreAffinity: AffinityMap
  watched: TasteFixture[]
  hasHistory: boolean
  /** 画像置信度（0~1）：观看越多、越新，置信度越高；用于避免单条久远记录被过度放大 */
  confidence: number
  excludedIds: Set<string>
}

interface Weights {
  affinity: number
  similar: number
  freshness: number
  trending: number
  quality: number
}

/**
 * 推荐权重矩阵：strength 控制「个性化 / 探索」的比例，preference 控制侧重方向。
 * 亮 -> 更依赖历史；强 -> 几乎完全跟随历史。发现模式会主动抬高新鲜度与热度权重。
 */
const WEIGHT_MATRIX: Record<RecommendPreference, Record<RecommendStrength, Weights>> = {
  auto: {
    light: { affinity: 0.3, similar: 0.1, freshness: 0.24, trending: 0.2, quality: 0.16 },
    balanced: { affinity: 0.46, similar: 0.13, freshness: 0.16, trending: 0.13, quality: 0.12 },
    strong: { affinity: 0.62, similar: 0.16, freshness: 0.08, trending: 0.08, quality: 0.06 }
  },
  favorite: {
    light: { affinity: 0.42, similar: 0.14, freshness: 0.18, trending: 0.14, quality: 0.12 },
    balanced: { affinity: 0.58, similar: 0.16, freshness: 0.1, trending: 0.08, quality: 0.08 },
    strong: { affinity: 0.72, similar: 0.16, freshness: 0.04, trending: 0.04, quality: 0.04 }
  },
  discover: {
    light: { affinity: 0.26, similar: 0.08, freshness: 0.26, trending: 0.24, quality: 0.16 },
    balanced: { affinity: 0.3, similar: 0.08, freshness: 0.28, trending: 0.22, quality: 0.12 },
    strong: { affinity: 0.4, similar: 0.1, freshness: 0.24, trending: 0.16, quality: 0.1 }
  }
}

/** 冷启动（无任何观看行为）时使用的权重：热度 + 评分 + 新鲜度 */
const COLD_START_WEIGHTS: Weights = {
  affinity: 0,
  similar: 0,
  freshness: 0.35,
  trending: 0.45,
  quality: 0.2
}

/** 关闭个性化推荐后的纯编辑权重 */
const GENERIC_WEIGHTS: Weights = {
  affinity: 0,
  similar: 0,
  freshness: 0.3,
  trending: 0.4,
  quality: 0.3
}

const RECENCY_HALF_LIFE_DAYS = 12
const FRESHNESS_TAU_DAYS = 30
const MMR_LAMBDA = 0.24
const MAX_PER_GENRE = 3

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function jaccard(a: readonly Genre[], b: readonly Genre[]): number {
  if (!a.length || !b.length) return 0
  const setB = new Set(b)
  const intersection = a.reduce((acc, genre) => acc + (setB.has(genre) ? 1 : 0), 0)
  const union = new Set([...a, ...b]).size
  return union === 0 ? 0 : intersection / union
}

/**
 * 构建口味画像：观看完成度 × 时间衰减 × 显式喜欢 / 题材滑杆修正。
 * 纯函数，不读取任何外部状态，便于单元测试。
 */
export function buildTasteProfile(
  dramas: readonly Drama[],
  history: readonly WatchRecord[],
  signals: UserSignals,
  now: number = Date.now()
): TasteProfile {
  const byId = new Map(dramas.map((item) => [item.id, item]))
  const disliked = new Set(signals.dislikes)
  const liked = new Set(signals.likes)
  const raw: AffinityMap = {}
  const watched: TasteFixture[] = []

  for (const record of history) {
    const drama = byId.get(record.dramaId)
    if (!drama || disliked.has(drama.id)) continue

    const completion = record.completed
      ? 1
      : record.durationSec > 0
        ? clamp(record.positionSec / record.durationSec, 0, 1)
        : 0
    const ageDays = Math.max(0, (now - record.updatedAt) / DAY_MS)
    const recency = Math.pow(0.5, ageDays / RECENCY_HALF_LIFE_DAYS)
    const likeBoost = liked.has(drama.id) ? 1.45 : 1
    const finishBoost = record.completed ? 1.15 : 1
    const weight = (0.35 + 0.65 * completion) * recency * likeBoost * finishBoost

    watched.push({ drama, completion, weight })
    drama.genres.forEach((genre, index) => {
      const slot = index === 0 ? 1 : 0.6
      raw[genre] = (raw[genre] ?? 0) + weight * slot
    })
  }

  // 用户在设置页手动拖动的题材滑杆，直接参与画像修正
  for (const [genre, lift] of Object.entries(signals.genreLift) as Array<[Genre, number]>) {
    if (!Number.isFinite(lift) || lift === 0) continue
    raw[genre] = Math.max(0, (raw[genre] ?? 0) + lift * 1.2)
  }

  const peak = Math.max(1e-6, ...Object.values(raw))
  const genreAffinity: AffinityMap = {}
  for (const [genre, value] of Object.entries(raw) as Array<[Genre, number]>) {
    genreAffinity[genre] = clamp(value / peak, 0, 1)
  }

  const totalWeight = watched.reduce((sum, item) => sum + item.weight, 0)
  const confidence = clamp(1 - Math.exp(-totalWeight / 1.5), 0, 1)

  const excludedIds = new Set<string>(signals.dislikes)
  return { genreAffinity, watched, hasHistory: watched.length > 0, confidence, excludedIds }
}

function affinityScore(drama: Drama, profile: TasteProfile): number {
  if (!profile.hasHistory) return 0
  let numerator = 0
  let denominator = 0
  drama.genres.forEach((genre, index) => {
    const slot = index === 0 ? 1.3 : 1
    numerator += (profile.genreAffinity[genre] ?? 0) * slot
    denominator += slot
  })
  const relative = denominator === 0 ? 0 : numerator / denominator
  // 置信度低（例如只看了几分钟或记录很旧）时，主动削弱个性化加分
  return relative * (0.45 + 0.55 * profile.confidence)
}

function bestSimilarity(drama: Drama, profile: TasteProfile): { drama: Drama | null; score: number } {
  let bestDrama: Drama | null = null
  let bestScore = 0
  for (const item of profile.watched) {
    if (item.drama.id === drama.id) continue
    const overlap = jaccard(drama.genres, item.drama.genres)
    if (overlap === 0) continue
    // 看得越完整、越新，作为「相似依据」的可信度越高
    const score = overlap * (0.55 + 0.45 * item.completion) * clamp(item.weight, 0, 1)
    if (score > bestScore) {
      bestScore = score
      bestDrama = item.drama
    }
  }
  return { drama: bestDrama, score: bestScore }
}

function buildReasons(
  item: Omit<ScoredItem, 'reasons'>,
  profile: TasteProfile,
  allowAffinity: boolean
): RecommendReason[] {
  const reasons: RecommendReason[] = []

  if (allowAffinity && item.affinity >= 0.42) {
    const topGenre = [...item.drama.genres].sort(
      (a, b) => (profile.genreAffinity[b] ?? 0) - (profile.genreAffinity[a] ?? 0)
    )[0]
    const value = profile.genreAffinity[topGenre] ?? 0
    if (value >= 0.45) {
      reasons.push({
        kind: 'affinity',
        label: `你偏爱的「${topGenre}」题材`,
        detail: `题材匹配度 ${Math.round(value * 100)}%`
      })
    }
  }

  if (item.similarTo && item.similarity >= 0.32) {
    reasons.push({ kind: 'similar', label: `因为你看了《${item.similarTo.title}》` })
  }

  if (item.freshness >= 0.82) reasons.push({ kind: 'fresh', label: '新剧上线' })
  if (item.trending >= 0.88) reasons.push({ kind: 'trending', label: '本周热度飙升' })

  if (reasons.length === 0) {
    reasons.push({ kind: 'quality', label: `站内评分 ${item.drama.rating.toFixed(1)}` })
  }

  return reasons.slice(0, 2)
}

export interface RecommendOptions {
  now?: number
  limit?: number
  /** 已经看过的剧集默认不再进入推荐流（继续观看由单独的模块负责） */
  includeWatched?: boolean
}

/**
 * 主推荐入口：打分 -> 解释 -> MMR 多样性重排。
 * 结果按 MMR 重排后的最终顺序返回，score 为原始相关性得分。
 */
export function recommend(
  dramas: readonly Drama[],
  history: readonly WatchRecord[],
  signals: UserSignals,
  settings: { personalized: boolean; strength: RecommendStrength; preference: RecommendPreference },
  options: RecommendOptions = {}
): Recommendation[] {
  const now = options.now ?? Date.now()
  const limit = options.limit ?? 12
  const profile = buildTasteProfile(dramas, history, signals, now)
  const watchedIds = new Set(history.map((record) => record.dramaId))
  const disliked = new Set(signals.dislikes)

  const weights: Weights = !settings.personalized
    ? GENERIC_WEIGHTS
    : profile.hasHistory
      ? WEIGHT_MATRIX[settings.preference][settings.strength]
      : COLD_START_WEIGHTS

  const pool: ScoredItem[] = []

  for (const drama of dramas) {
    if (disliked.has(drama.id)) continue
    if (!options.includeWatched && watchedIds.has(drama.id)) continue

    const ageDays = Math.max(0, (now - drama.addedAt) / DAY_MS)
    const freshness = clamp(Math.exp(-ageDays / FRESHNESS_TAU_DAYS), 0, 1)
    const trending = drama.heat / 100
    const quality = drama.rating / 10
    const affinity = affinityScore(drama, profile)
    const similar = bestSimilarity(drama, profile)

    const score =
      weights.affinity * affinity +
      weights.similar * similar.score +
      weights.freshness * freshness +
      weights.trending * trending +
      weights.quality * quality

    const base = {
      drama,
      score,
      affinity,
      similarity: similar.score,
      freshness,
      trending,
      quality,
      similarTo: similar.drama
    }

    pool.push({
      ...base,
      reasons: buildReasons(base, profile, weights.affinity > 0)
    })
  }

  // 关闭个性化时统一使用编辑推荐文案；冷启动则保留新鲜度 / 热度解释
  if (!settings.personalized) {
    for (const item of pool) {
      item.reasons = [{ kind: 'editorial', label: '全站热播' }]
    }
  } else if (!profile.hasHistory) {
    for (const item of pool) {
      if (item.reasons.length === 1 && item.reasons[0].kind === 'quality') {
        item.reasons = [{ kind: 'editorial', label: '为你精选' }]
      }
    }
  }

  pool.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    return a.drama.id.localeCompare(b.drama.id)
  })

  // MMR：在保持相关性的同时抑制同题材扎堆
  const selected: ScoredItem[] = []
  const remaining = [...pool]
  while (selected.length < limit && remaining.length > 0) {
    let bestIndex = 0
    let bestValue = Number.NEGATIVE_INFINITY
    let bestFallbackIndex = 0
    let bestFallbackValue = Number.NEGATIVE_INFINITY

    for (let index = 0; index < remaining.length; index += 1) {
      const candidate = remaining[index]
      const primary = candidate.drama.genres[0]
      const sameGenreCount = selected.filter((item) => item.drama.genres[0] === primary).length
      const overlap = selected.length
        ? Math.max(...selected.map((item) => jaccard(candidate.drama.genres, item.drama.genres)))
        : 0
      const mmr = candidate.score - MMR_LAMBDA * overlap

      if (mmr > bestFallbackValue) {
        bestFallbackValue = mmr
        bestFallbackIndex = index
      }
      if (sameGenreCount >= MAX_PER_GENRE) continue
      if (mmr > bestValue) {
        bestValue = mmr
        bestIndex = index
      }
    }

    const useFallback = bestValue === Number.NEGATIVE_INFINITY
    const picked = remaining.splice(useFallback ? bestFallbackIndex : bestIndex, 1)[0]
    selected.push(picked)
  }

  return selected.map((item) => ({
    dramaId: item.drama.id,
    score: Number(item.score.toFixed(4)),
    reasons: item.reasons
  }))
}

export interface GenreInsight {
  genre: Genre
  value: number
  source: 'watched' | 'manual' | 'none'
}

/** 设置页「从你的观看学到的」滑杆数据源 */
export function genreInsights(profile: TasteProfile, signals: UserSignals): GenreInsight[] {
  const genres = Object.keys(profile.genreAffinity) as Genre[]
  return genres
    .map((genre) => {
      const manual = signals.genreLift[genre] ?? 0
      const value = profile.genreAffinity[genre] ?? 0
      const source: GenreInsight['source'] =
        manual !== 0 ? 'manual' : value > 0.01 ? 'watched' : 'none'
      return { genre, value, source }
    })
    .sort((a, b) => b.value - a.value)
}

/** 首页「因为你看过…」横滑行的数据源 */
export function similarTo(
  seed: Drama,
  dramas: readonly Drama[],
  excludeIds: readonly string[] = [],
  limit = 8
): Drama[] {
  const excluded = new Set(excludeIds)
  return dramas
    .filter((item) => item.id !== seed.id && !excluded.has(item.id))
    .map((item) => ({
      item,
      score: jaccard(item.genres, seed.genres) * 0.7 + (item.rating / 10) * 0.3
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id))
    .slice(0, limit)
    .map((entry) => entry.item)
}
