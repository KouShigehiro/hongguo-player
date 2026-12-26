import { create } from 'zustand'
import { mergePersistedState } from '@shared/defaults'
import type {
  AppSettings,
  Drama,
  Genre,
  ImportedVideo,
  PersistedState,
  ResumeMode,
  SystemInfo,
  UserSignals,
  WatchRecord
} from '@shared/types'
import { buildWatchRecord, resolveEntryMode } from './core/playback/resume'

export type RouteName =
  | 'home'
  | 'recommend'
  | 'search'
  | 'history'
  | 'favorites'
  | 'library'
  | 'online'
  | 'settings'

export interface PlayerSession {
  dramaId: string
  mode: ResumeMode
  startAt: number
  entryLabel: string
}

interface ToastState {
  id: number
  text: string
}

interface AppStore {
  ready: boolean
  bootError: string | null
  route: RouteName
  dramas: Drama[]
  localDramas: Drama[]
  history: WatchRecord[]
  signals: UserSignals
  settings: AppSettings
  localSources: Record<string, string>
  system: SystemInfo | null
  demoVideoUrl: string | null
  player: PlayerSession | null
  toast: ToastState | null

  bootstrap: () => Promise<void>
  navigate: (route: RouteName) => void
  openPlayer: (dramaId: string, options?: { restart?: boolean }) => void
  closePlayer: () => void
  saveProgress: (dramaId: string, positionSec: number, durationSec: number) => void
  toggleLike: (dramaId: string) => void
  toggleDislike: (dramaId: string) => void
  setGenreLift: (genre: Genre, value: number) => void
  resetTaste: () => void
  updateSettings: (patch: DeepPartial<AppSettings>) => void
  importVideo: () => Promise<void>
  registerLocalVideo: (file: ImportedVideo) => void
  openOnlineStream: (payload: { title: string; url: string; src: string }) => void
  clearHistory: () => void
  removeLocalVideo: (dramaId: string) => void
  showToast: (text: string) => void
}

type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K]
}

const LOCAL_PALETTES: Array<[string, string]> = [
  ['#0a84ff', '#5e5ce6'],
  ['#ff375f', '#ff9f0a'],
  ['#30d158', '#0a84ff'],
  ['#bf5af2', '#ff375f'],
  ['#64d2ff', '#30d158']
]

function hashString(value: string): number {
  let hash = 5381
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) + hash + value.charCodeAt(index)) | 0
  }
  return Math.abs(hash)
}

function fileNameOf(url: string): string {
  const raw = url.split('/').pop() ?? '本地视频'
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

function buildLocalDrama(id: string, fileName: string): Drama {
  const seed = hashString(id)
  const palette = LOCAL_PALETTES[seed % LOCAL_PALETTES.length]
  const title = fileName.replace(/\.[^.]+$/, '')
  return {
    id,
    title: title || '本地视频',
    subtitle: '本地文件 · 直接播放',
    synopsis: '来自本地磁盘的视频文件，使用系统硬件解码播放，画质增强按全局设置生效。',
    genres: ['都市日常'],
    episodes: 1,
    year: new Date().getFullYear(),
    rating: 8,
    heat: 0,
    addedAt: Date.now(),
    creator: '本地导入',
    accent: palette,
    seed,
    badges: ['本地']
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null
let toastTimer: ReturnType<typeof setTimeout> | null = null

function snapshot(state: AppStore): PersistedState {
  return {
    history: state.history,
    signals: state.signals,
    settings: state.settings,
    localSources: state.localSources
  }
}

function scheduleSave(state: AppStore): void {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = null
    void window.hongguo.saveState(snapshot(state)).catch((error: unknown) => {
      console.error('[store] 保存状态失败', error)
    })
  }, 350)
}

export const useAppStore = create<AppStore>()((set, get) => ({
  ready: false,
  bootError: null,
  route: 'home',
  dramas: [],
  localDramas: [],
  history: [],
  signals: { likes: [], dislikes: [], genreLift: {} },
  settings: mergePersistedState(null).settings,
  localSources: {},
  system: null,
  demoVideoUrl: null,
  player: null,
  toast: null,

  async bootstrap() {
    try {
      const payload = await window.hongguo.bootstrap()
      const persisted = mergePersistedState(payload.persisted)
      const localDramas = Object.entries(persisted.localSources).map(([id, url]) =>
        buildLocalDrama(id, fileNameOf(url))
      )

      set({
        ready: true,
        bootError: null,
        dramas: payload.dramas,
        localDramas,
        history: persisted.history,
        signals: persisted.signals,
        settings: persisted.settings,
        localSources: persisted.localSources,
        system: payload.system,
        demoVideoUrl: payload.demoVideoUrl
      })

      if (payload.launchFile) {
        get().registerLocalVideo(payload.launchFile)
      }
    } catch (error) {
      set({
        ready: true,
        bootError: error instanceof Error ? error.message : '初始化失败'
      })
    }
  },

  navigate(route) {
    set({ route })
  },

  openPlayer(dramaId, options) {
    const { history, localDramas, dramas } = get()
    const exists = dramas.some((item) => item.id === dramaId) || localDramas.some((item) => item.id === dramaId)
    if (!exists) return
    const record = history.find((item) => item.dramaId === dramaId) ?? null
    const decision = options?.restart
      ? { mode: 'fresh' as const, startAt: 0, label: '重新播放' }
      : resolveEntryMode(record)
    set({
      player: {
        dramaId,
        mode: decision.mode,
        startAt: decision.startAt,
        entryLabel: decision.label
      }
    })
  },

  closePlayer() {
    set({ player: null })
  },

  saveProgress(dramaId, positionSec, durationSec) {
    const record = buildWatchRecord(dramaId, positionSec, durationSec)
    const history = get().history.filter((item) => item.dramaId !== dramaId)
    history.unshift(record)
    // 只保留最近 200 条，避免状态文件无限增长
    const next = { ...get(), history: history.slice(0, 200) }
    set({ history: next.history })
    scheduleSave(next)
  },

  toggleLike(dramaId) {
    const { signals } = get()
    const liked = signals.likes.includes(dramaId)
    const likes = liked ? signals.likes.filter((id) => id !== dramaId) : [...signals.likes, dramaId]
    const dislikes = signals.dislikes.filter((id) => id !== dramaId)
    const nextSignals = { ...signals, likes, dislikes }
    set({ signals: nextSignals })
    scheduleSave({ ...get(), signals: nextSignals })
  },

  toggleDislike(dramaId) {
    const { signals } = get()
    const disliked = signals.dislikes.includes(dramaId)
    const dislikes = disliked
      ? signals.dislikes.filter((id) => id !== dramaId)
      : [...signals.dislikes, dramaId]
    const likes = signals.likes.filter((id) => id !== dramaId)
    const nextSignals = { ...signals, likes, dislikes }
    set({ signals: nextSignals })
    scheduleSave({ ...get(), signals: nextSignals })
    if (!disliked) get().showToast('已记录「不感兴趣」，推荐结果会立即调整')
  },

  setGenreLift(genre, value) {
    const { signals } = get()
    const lift = { ...signals.genreLift, [genre]: value }
    if (Math.abs(value) < 0.02) delete lift[genre]
    const nextSignals = { ...signals, genreLift: lift }
    set({ signals: nextSignals })
    scheduleSave({ ...get(), signals: nextSignals })
  },

  resetTaste() {
    const nextSignals: UserSignals = { likes: [], dislikes: [], genreLift: {} }
    set({ signals: nextSignals })
    scheduleSave({ ...get(), signals: nextSignals })
    get().showToast('已清空观看学习记录')
  },

  updateSettings(patch) {
    const current = get().settings
    const settings: AppSettings = {
      recommendation: { ...current.recommendation, ...patch.recommendation },
      playback: { ...current.playback, ...patch.playback }
    }
    set({ settings })
    scheduleSave({ ...get(), settings })
  },

  async importVideo() {
    const file = await window.hongguo.importVideo()
    if (file) get().registerLocalVideo(file)
  },

  registerLocalVideo(file) {
    const id = `local-${hashString(file.path)}`
    const drama = buildLocalDrama(id, file.fileName)
    const localSources = { ...get().localSources, [id]: file.url }
    const localDramas = [...get().localDramas.filter((item) => item.id !== id), drama]
    set({ localSources, localDramas })
    scheduleSave({ ...get(), localSources })
    get().showToast(`已打开《${drama.title}》`)
    get().openPlayer(id, { restart: true })
  },

  openOnlineStream(payload) {
    // 地址里的路径部分作为稳定标识：同一集反复打开会复用同一条剧集记录
    const id = `online-${hashString(payload.url.split('?')[0])}`
    const seed = hashString(id)
    const palette = LOCAL_PALETTES[seed % LOCAL_PALETTES.length]
    const title = payload.title
      .replace(/\s*\|.*$/, '')
      .replace(/第\d+集\s*$/, '')
      .trim()
    const drama: Drama = {
      id,
      title: title || '红果在线视频',
      subtitle: '红果在线 · 官方页面播放源',
      synopsis: '在线播放的红果短剧，清晰度取决于官方页面当前选择的档位（登录后可看高清）。',
      genres: ['都市日常'],
      episodes: 1,
      year: new Date().getFullYear(),
      rating: 8.6,
      heat: 0,
      addedAt: Date.now(),
      creator: '红果短剧',
      accent: palette,
      seed,
      badges: ['在线']
    }
    const localSources = { ...get().localSources, [id]: payload.src }
    const localDramas = [...get().localDramas.filter((item) => item.id !== id), drama]
    set({ localSources, localDramas })
    scheduleSave({ ...get(), localSources })
    get().showToast('已切换到播放器界面')
    get().openPlayer(id, { restart: true })
  },

  clearHistory() {
    set({ history: [] })
    scheduleSave({ ...get(), history: [] })
    get().showToast('观看历史已清空')
  },

  removeLocalVideo(dramaId) {
    const localSources = { ...get().localSources }
    delete localSources[dramaId]
    set({
      localSources,
      localDramas: get().localDramas.filter((item) => item.id !== dramaId)
    })
    scheduleSave({ ...get(), localSources })
  },

  showToast(text) {
    const id = Date.now() + Math.random()
    set({ toast: { id, text } })
    if (toastTimer) clearTimeout(toastTimer)
    toastTimer = setTimeout(() => {
      if (get().toast?.id === id) set({ toast: null })
    }, 2600)
  }
}))

/** 剧集 + 本地视频的统一查询 */
export function selectAllDramas(state: AppStore): Drama[] {
  return [...state.localDramas, ...state.dramas]
}

export function selectDrama(state: AppStore, dramaId: string): Drama | undefined {
  return (
    state.localDramas.find((item) => item.id === dramaId) ??
    state.dramas.find((item) => item.id === dramaId)
  )
}
