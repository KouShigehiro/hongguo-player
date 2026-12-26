/**
 * 全局共享类型定义：主进程、预加载脚本与渲染进程三方共用。
 * 使用 interface + 字面量联合，保证 IPC 传输数据在编译期一致。
 */

export const GENRES = [
  '都市日常',
  '神女',
  '极寒',
  '灾难',
  '国漫风',
  '铁血人生',
  '经营奋斗',
  '悬疑',
  '甜宠',
  '古装',
  '穿越',
  '复仇'
] as const

export type Genre = (typeof GENRES)[number]

/** 单部短剧的元数据。所有封面由前端程序化绘制，不依赖网络图片。 */
export interface Drama {
  id: string
  title: string
  subtitle: string
  synopsis: string
  genres: Genre[]
  episodes: number
  year: number
  /** 站内评分 0-10 */
  rating: number
  /** 热度 0-100 */
  heat: number
  /** 上线时间（epoch ms） */
  addedAt: number
  creator: string
  /** 封面色板：[主色, 辅色]，用于程序化海报渲染 */
  accent: [string, string]
  /** 封面种子，决定几何构图 */
  seed: number
  badges: string[]
}

/** 观看记录，positionSec 为上次退出时的播放位置 */
export interface WatchRecord {
  dramaId: string
  positionSec: number
  durationSec: number
  updatedAt: number
  completed: boolean
}

/** 用户显式反馈：喜欢 / 不感兴趣 / 题材偏好滑杆（-1 ~ 1） */
export interface UserSignals {
  likes: string[]
  dislikes: string[]
  genreLift: Partial<Record<Genre, number>>
}

export type RecommendStrength = 'light' | 'balanced' | 'strong'
export type RecommendPreference = 'auto' | 'favorite' | 'discover'

export interface RecommendationSettings {
  /** 个性化推荐总开关 */
  personalized: boolean
  strength: RecommendStrength
  preference: RecommendPreference
}

export type HardwareDecodeMode = 'auto' | 'on' | 'off'

export interface PlaybackSettings {
  hardwareDecode: HardwareDecodeMode
  /** NVIDIA RTX 视频增强开关 */
  rtxEnhance: boolean
  subtitles: boolean
  /** 默认倍速 */
  speed: number
}

export interface AppSettings {
  recommendation: RecommendationSettings
  playback: PlaybackSettings
}

export type RecommendReasonKind =
  | 'affinity'
  | 'similar'
  | 'fresh'
  | 'trending'
  | 'quality'
  | 'resume'
  | 'editorial'

export interface RecommendReason {
  kind: RecommendReasonKind
  label: string
  detail?: string
}

export interface Recommendation {
  dramaId: string
  score: number
  reasons: RecommendReason[]
}

export type ResumeMode = 'fresh' | 'resume'

export interface ResumeDecision {
  mode: ResumeMode
  startAt: number
  /** 是否视作已看完（例如距离片尾不足 8 秒） */
  treatAsCompleted: boolean
  label: string
}

export type Codec = 'h264' | 'hevc' | 'av1'

export interface CodecProbe {
  codec: Codec
  label: string
  supported: boolean
  /** powerEfficient 为 true 代表走硬件解码，功耗更低 */
  powerEfficient: boolean
}

export interface RtxCapability {
  gpuName: string
  driverVersion: string
  memoryMb: number
  /** 是否为支持 VSR 的 RTX / Ada 级别显卡 */
  rtxCapable: boolean
  /** 驱动版本是否达到 RTX VSR 最低要求 */
  driverReady: boolean
  /** 是否检测到 NVIDIA RTX Video SDK 运行时（原生 VSR 通路） */
  vsrRuntimeDetected: boolean
  /** 实际可用的增强模式 */
  mode: 'native-vsr' | 'gpu-shader' | 'off'
  message: string
}

export interface SystemInfo {
  appVersion: string
  electronVersion: string
  chromeVersion: string
  platform: string
  arch: string
  gpuName: string
  gpuDriver: string
  rtx: RtxCapability
}

/** 主进程持久化的完整状态 */
export interface PersistedState {
  history: WatchRecord[]
  signals: UserSignals
  settings: AppSettings
  /** 用户导入的本地视频：dramaId -> file:// URL */
  localSources: Record<string, string>
}

export interface BootstrapPayload {
  dramas: Drama[]
  persisted: PersistedState
  system: SystemInfo
  /** 内置演示片源（file:// URL），可能为 null */
  demoVideoUrl: string | null
  /** 本地文件关联启动时传入的文件 */
  launchFile: ImportedVideo | null
}

export interface ImportedVideo {
  path: string
  url: string
  fileName: string
  sizeBytes: number
}

/** 预加载脚本暴露给渲染进程的 API 契约 */
export interface OnlineBounds {
  x: number
  y: number
  width: number
  height: number
}

export interface HongguoApi {
  bootstrap(): Promise<BootstrapPayload>
  saveState(state: PersistedState): Promise<void>
  importVideo(): Promise<ImportedVideo | null>
  revealInFolder(path: string): Promise<void>
  minimizeWindow(): Promise<void>
  toggleMaximizeWindow(): Promise<boolean>
  closeWindow(): Promise<void>
  openExternal(url: string): Promise<void>
  onOpenFile(handler: (file: ImportedVideo) => void): () => void
  onWindowState(handler: (maximized: boolean) => void): () => void
  /** 在线片库：内嵌官方网页播放器（独立分区，Cookie 持久化） */
  online: {
    open(url?: string): Promise<void>
    close(): Promise<void>
    setBounds(bounds: OnlineBounds): void
    back(): void
    forward(): void
    reload(): void
    latest(): Promise<{ url: string; title: string; src: string } | null>
    onNavigate(handler: (url: string) => void): () => void
    onTitle(handler: (title: string) => void): () => void
  }
}
