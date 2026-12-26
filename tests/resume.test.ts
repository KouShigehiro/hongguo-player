import { describe, expect, it } from 'vitest'
import type { WatchRecord } from '@shared/types'
import {
  buildWatchRecord,
  formatPlaybackTime,
  progressPercent,
  resolveEntryMode
} from '@/core/playback/resume'

function record(partial: Partial<WatchRecord>): WatchRecord {
  return {
    dramaId: 'hg-001',
    positionSec: 0,
    durationSec: 600,
    updatedAt: Date.now(),
    completed: false,
    ...partial
  }
}

describe('续播策略', () => {
  it('没有观看记录时从头播放', () => {
    const decision = resolveEntryMode(null)
    expect(decision.mode).toBe('fresh')
    expect(decision.startAt).toBe(0)
    expect(decision.treatAsCompleted).toBe(false)
  })

  it('有效进度进入续播界面并定位', () => {
    const decision = resolveEntryMode(record({ positionSec: 128 }))
    expect(decision.mode).toBe('resume')
    expect(decision.startAt).toBe(128)
    expect(decision.label).toContain('02:08')
  })

  it('不足 5 秒不触发续播', () => {
    expect(resolveEntryMode(record({ positionSec: 3 })).mode).toBe('fresh')
  })

  it('距离片尾不足 8 秒视为已看完，下次从头播放', () => {
    const decision = resolveEntryMode(record({ positionSec: 595 }), 600)
    expect(decision.mode).toBe('fresh')
    expect(decision.treatAsCompleted).toBe(true)
  })

  it('已完成记录走首次播放界面', () => {
    expect(resolveEntryMode(record({ positionSec: 600, completed: true })).mode).toBe('fresh')
  })

  it('进度不会超过片长，并能在 95% 自动标记完成', () => {
    const finished = buildWatchRecord('hg-002', 700, 600, 1_000)
    expect(finished.positionSec).toBe(600)
    expect(finished.completed).toBe(true)
    expect(finished.updatedAt).toBe(1_000)

    const playing = buildWatchRecord('hg-002', 300, 600)
    expect(playing.completed).toBe(false)
  })

  it('进度百分比与时间格式化', () => {
    expect(progressPercent(record({ positionSec: 300 }))).toBe(50)
    expect(progressPercent(record({ positionSec: 600, completed: true }))).toBe(100)
    expect(progressPercent(null)).toBe(0)
    expect(formatPlaybackTime(0)).toBe('00:00')
    expect(formatPlaybackTime(128)).toBe('02:08')
    expect(formatPlaybackTime(3725)).toBe('1:02:05')
  })
})
