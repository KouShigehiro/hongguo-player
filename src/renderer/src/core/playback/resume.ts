import type { ResumeDecision, WatchRecord } from '@shared/types'

/** 少于 5 秒视为「刚点开就退出」，不触发续播 */
export const RESUME_MIN_POSITION = 5
/** 距离片尾不足 8 秒视为已看完，下次从头播放 */
export const RESUME_TAIL_GUARD = 8

/**
 * 决定播放页的入口形态：
 * - fresh  -> 首次打开，使用图 3 的沉浸式播放界面（从头播放）
 * - resume -> 存在有效进度，切换为图 4 的续播界面，并自动定位到上次位置
 */
export function resolveEntryMode(
  record: WatchRecord | null | undefined,
  durationOverride?: number
): ResumeDecision {
  const duration =
    Number.isFinite(durationOverride) && (durationOverride ?? 0) > 0
      ? (durationOverride as number)
      : (record?.durationSec ?? 0)

  if (!record || record.completed || record.positionSec < RESUME_MIN_POSITION) {
    return { mode: 'fresh', startAt: 0, treatAsCompleted: false, label: '从头播放' }
  }

  if (duration > 0 && record.positionSec >= duration - RESUME_TAIL_GUARD) {
    return { mode: 'fresh', startAt: 0, treatAsCompleted: true, label: '已看完 · 重新播放' }
  }

  const startAt = duration > 0 ? Math.min(record.positionSec, duration - 1) : record.positionSec
  return {
    mode: 'resume',
    startAt: Math.max(0, startAt),
    treatAsCompleted: false,
    label: `上次看到 ${formatPlaybackTime(record.positionSec)}`
  }
}

/** 计算写回历史记录的进度（播放到 95% 以上自动标记为已看完） */
export function buildWatchRecord(
  dramaId: string,
  positionSec: number,
  durationSec: number,
  now: number = Date.now()
): WatchRecord {
  const safeDuration = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0
  const position = Number.isFinite(positionSec) ? Math.max(0, positionSec) : 0
  return {
    dramaId,
    positionSec: safeDuration > 0 ? Math.min(position, safeDuration) : position,
    durationSec: safeDuration,
    updatedAt: now,
    completed: safeDuration > 0 && position >= safeDuration * 0.95
  }
}

/** 播放进度百分比，用于卡片角标（0~100 的整数） */
export function progressPercent(record: WatchRecord | null | undefined): number {
  if (!record || record.durationSec <= 0) return 0
  if (record.completed) return 100
  return Math.min(99, Math.max(0, Math.round((record.positionSec / record.durationSec) * 100)))
}

export function formatPlaybackTime(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) && totalSeconds > 0 ? Math.floor(totalSeconds) : 0
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const seconds = safe % 60
  const mm = String(minutes).padStart(2, '0')
  const ss = String(seconds).padStart(2, '0')
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`
}
