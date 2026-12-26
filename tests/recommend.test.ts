import { describe, expect, it } from 'vitest'
import { CATALOG } from '@shared/catalog'
import type { RecommendationSettings, UserSignals, WatchRecord } from '@shared/types'
import { buildTasteProfile, recommend } from '@/core/recommend'

const NOW = Date.UTC(2026, 11, 10, 12, 0, 0)
const DAY = 24 * 60 * 60 * 1000

const EMPTY_SIGNALS: UserSignals = { likes: [], dislikes: [], genreLift: {} }
const DEFAULT_SETTINGS: RecommendationSettings = {
  personalized: true,
  strength: 'balanced',
  preference: 'auto'
}

function historyOf(
  dramaId: string,
  positionSec = 540,
  durationSec = 600,
  daysAgo = 1
): WatchRecord[] {
  return [
    {
      dramaId,
      positionSec,
      durationSec,
      updatedAt: NOW - daysAgo * DAY,
      completed: positionSec / durationSec >= 0.95
    }
  ]
}

describe('推荐引擎', () => {
  it('冷启动返回固定数量且每条都有推荐理由', () => {
    const result = recommend(CATALOG, [], EMPTY_SIGNALS, DEFAULT_SETTINGS, { now: NOW, limit: 10 })
    expect(result).toHaveLength(10)
    expect(new Set(result.map((item) => item.dramaId)).size).toBe(10)
    for (const item of result) {
      expect(item.reasons.length).toBeGreaterThan(0)
      expect(item.reasons.length).toBeLessThanOrEqual(2)
    }
  })

  it('过滤「不感兴趣」的剧集', () => {
    const signals: UserSignals = { ...EMPTY_SIGNALS, dislikes: ['hg-003'] }
    const result = recommend(CATALOG, [], signals, DEFAULT_SETTINGS, { now: NOW, limit: 12 })
    expect(result.some((item) => item.dramaId === 'hg-003')).toBe(false)
  })

  it('强个性化会把同题材剧集推到前列', () => {
    const history = historyOf('hg-003', 600, 600, 1)
    const result = recommend(
      CATALOG,
      history,
      { ...EMPTY_SIGNALS, likes: ['hg-003'] },
      { personalized: true, strength: 'strong', preference: 'favorite' },
      { now: NOW, limit: 6 }
    )
    const ids = result.map((item) => item.dramaId)
    expect(ids.some((id) => id === 'hg-013' || id === 'hg-023')).toBe(true)
  })

  it('关闭个性化后不再使用观看历史，结果可复现', () => {
    const history = historyOf('hg-003', 600, 600, 1)
    const options = { personalized: false, strength: 'balanced', preference: 'auto' } as const
    const first = recommend(CATALOG, history, EMPTY_SIGNALS, options, { now: NOW, limit: 10 })
    const second = recommend(CATALOG, history, EMPTY_SIGNALS, options, { now: NOW, limit: 10 })
    expect(first).toEqual(second)
    for (const item of first) {
      for (const reason of item.reasons) {
        expect(['editorial', 'quality']).toContain(reason.kind)
      }
    }
  })

  it('多样性重排限制同题材扎堆（每种主题材最多 3 部）', () => {
    const result = recommend(CATALOG, [], EMPTY_SIGNALS, DEFAULT_SETTINGS, { now: NOW, limit: 12 })
    const counts = new Map<string, number>()
    for (const item of result) {
      const drama = CATALOG.find((candidate) => candidate.id === item.dramaId)
      expect(drama).toBeTruthy()
      if (!drama) continue
      const primary = drama.genres[0]
      counts.set(primary, (counts.get(primary) ?? 0) + 1)
    }
    for (const count of counts.values()) {
      expect(count).toBeLessThanOrEqual(3)
    }
  })

  it('口味画像会随时间衰减：近期观看对推荐得分贡献更高', () => {
    const recent = historyOf('hg-003', 600, 600, 1)
    const stale = historyOf('hg-003', 600, 600, 120)
    const settings = { personalized: true, strength: 'strong', preference: 'favorite' } as const

    const scoreOf = (history: WatchRecord[], dramaId: string): number => {
      const result = recommend(CATALOG, history, EMPTY_SIGNALS, settings, { now: NOW, limit: 24 })
      return result.find((item) => item.dramaId === dramaId)?.score ?? 0
    }

    expect(scoreOf(recent, 'hg-013')).toBeGreaterThan(scoreOf(stale, 'hg-013'))
    expect(buildTasteProfile(CATALOG, recent, EMPTY_SIGNALS, NOW).genreAffinity['神女']).toBe(1)
  })

  it('手动滑杆负值会抑制对应题材', () => {
    const signals: UserSignals = {
      likes: [],
      dislikes: [],
      genreLift: { 神女: -1 }
    }
    const profile = buildTasteProfile(CATALOG, historyOf('hg-003', 600, 600, 1), signals, NOW)
    expect(profile.genreAffinity['神女']).toBe(0)
  })
})
