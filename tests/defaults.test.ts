import { describe, expect, it } from 'vitest'
import { createDefaultPersistedState, mergePersistedState } from '@shared/defaults'

describe('持久化状态归一化', () => {
  it('非法输入回退到默认值', () => {
    const state = mergePersistedState(null)
    expect(state).toEqual(createDefaultPersistedState())
    expect(mergePersistedState('broken').history).toEqual([])
  })

  it('过滤非法历史记录并补齐字段', () => {
    const state = mergePersistedState({
      history: [
        { dramaId: 'hg-001', positionSec: 120, durationSec: 600, updatedAt: 1, completed: false },
        { positionSec: 10 },
        'oops'
      ]
    })
    expect(state.history).toHaveLength(1)
    expect(state.history[0].dramaId).toBe('hg-001')
  })

  it('校正越界设置与非法枚举值', () => {
    const state = mergePersistedState({
      settings: {
        recommendation: { strength: 'insane', preference: 'favorite', personalized: false },
        playback: { hardwareDecode: 'turbo', rtxEnhance: false, subtitles: true, speed: 9 }
      },
      signals: { likes: ['a', 1, 'b'], dislikes: 'x', genreLift: { 神女: -1, 悬疑: 'bad' } }
    })
    expect(state.settings.recommendation.strength).toBe('balanced')
    expect(state.settings.recommendation.personalized).toBe(false)
    expect(state.settings.recommendation.preference).toBe('favorite')
    expect(state.settings.playback.hardwareDecode).toBe('auto')
    expect(state.settings.playback.speed).toBe(3)
    expect(state.signals.likes).toEqual(['a', 'b'])
    expect(state.signals.dislikes).toEqual([])
    expect(state.signals.genreLift).toEqual({ 神女: -1 })
  })

  it('只保留合法的本地文件 URI', () => {
    const state = mergePersistedState({
      localSources: {
        'local-1': 'file:///C:/videos/demo.mp4',
        'local-2': 'https://evil.example/x.mp4',
        'local-3': 123
      }
    })
    expect(Object.keys(state.localSources)).toEqual(['local-1'])
  })
})
