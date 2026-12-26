import type { AppSettings, PersistedState, UserSignals } from './types'

export const DEFAULT_SETTINGS: AppSettings = {
  recommendation: {
    personalized: true,
    strength: 'balanced',
    preference: 'auto'
  },
  playback: {
    hardwareDecode: 'auto',
    rtxEnhance: true,
    subtitles: true,
    speed: 1
  }
}

export const DEFAULT_SIGNALS: UserSignals = {
  likes: [],
  dislikes: [],
  genreLift: {}
}

export function createDefaultPersistedState(): PersistedState {
  return {
    history: [],
    signals: { likes: [], dislikes: [], genreLift: {} },
    settings: {
      recommendation: { ...DEFAULT_SETTINGS.recommendation },
      playback: { ...DEFAULT_SETTINGS.playback }
    },
    localSources: {}
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function sanitizeArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

/**
 * 持久化状态可能来自旧版本或被手工修改的 JSON，
 * 在 IPC / 磁盘边界做一次防御性归一化，避免渲染层拿到非法结构。
 */
export function mergePersistedState(input: unknown): PersistedState {
  const base = createDefaultPersistedState()
  if (!isRecord(input)) return base

  if (Array.isArray(input.history)) {
    base.history = input.history
      .filter(isRecord)
      .filter((item) => typeof item.dramaId === 'string')
      .map((item) => ({
        dramaId: item.dramaId as string,
        positionSec: Number.isFinite(item.positionSec) ? Math.max(0, Number(item.positionSec)) : 0,
        durationSec: Number.isFinite(item.durationSec) ? Math.max(0, Number(item.durationSec)) : 0,
        updatedAt: Number.isFinite(item.updatedAt) ? Number(item.updatedAt) : Date.now(),
        completed: Boolean(item.completed)
      }))
  }

  if (isRecord(input.signals)) {
    base.signals = {
      likes: sanitizeArray(input.signals.likes),
      dislikes: sanitizeArray(input.signals.dislikes),
      genreLift: isRecord(input.signals.genreLift)
        ? (Object.fromEntries(
            Object.entries(input.signals.genreLift).filter(([, v]) => Number.isFinite(v))
          ) as UserSignals['genreLift'])
        : {}
    }
  }

  if (isRecord(input.settings)) {
    if (isRecord(input.settings.recommendation)) {
      const recommendation = input.settings.recommendation
      base.settings.recommendation = {
        personalized:
          typeof recommendation.personalized === 'boolean'
            ? recommendation.personalized
            : base.settings.recommendation.personalized,
        strength: ['light', 'balanced', 'strong'].includes(String(recommendation.strength))
          ? (recommendation.strength as AppSettings['recommendation']['strength'])
          : base.settings.recommendation.strength,
        preference: ['auto', 'favorite', 'discover'].includes(String(recommendation.preference))
          ? (recommendation.preference as AppSettings['recommendation']['preference'])
          : base.settings.recommendation.preference
      }
    }
    if (isRecord(input.settings.playback)) {
      const playback = input.settings.playback
      base.settings.playback = {
        hardwareDecode: ['auto', 'on', 'off'].includes(String(playback.hardwareDecode))
          ? (playback.hardwareDecode as AppSettings['playback']['hardwareDecode'])
          : base.settings.playback.hardwareDecode,
        rtxEnhance:
          typeof playback.rtxEnhance === 'boolean' ? playback.rtxEnhance : base.settings.playback.rtxEnhance,
        subtitles:
          typeof playback.subtitles === 'boolean' ? playback.subtitles : base.settings.playback.subtitles,
        speed: Number.isFinite(playback.speed)
          ? Math.min(3, Math.max(0.5, Number(playback.speed)))
          : base.settings.playback.speed
      }
    }
  }

  if (isRecord(input.localSources)) {
    base.localSources = Object.fromEntries(
      Object.entries(input.localSources).filter(
        ([, value]) => typeof value === 'string' && value.startsWith('file://')
      )
    ) as Record<string, string>
  }

  return base
}
