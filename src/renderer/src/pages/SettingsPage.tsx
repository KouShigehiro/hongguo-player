import { useEffect, useMemo, useState } from 'react'
import {
  ChevronRight,
  Cpu,
  Database,
  Gauge,
  Info,
  MonitorPlay,
  Sparkles,
  Trash2,
  Wand2
} from 'lucide-react'
import type { CodecProbe } from '@shared/types'
import { Panel, Segmented, Toggle } from '../components/primitives'
import { decodeModeLabel, describeDecodePolicy, probeCodecSupport } from '../core/playback/capabilities'
import { formatCount } from '../core/format'
import { useAppStore } from '../store'

const DECODE_OPTIONS = [
  { value: 'auto', label: '自动' },
  { value: 'on', label: '优先硬解' },
  { value: 'off', label: '关闭硬解' }
] as const

const SPEED_OPTIONS = [
  { value: '0.75', label: '0.75×' },
  { value: '1', label: '1.0×' },
  { value: '1.25', label: '1.25×' },
  { value: '1.5', label: '1.5×' }
] as const

const RTX_MODE_LABEL = {
  'native-vsr': '原生 VSR',
  'gpu-shader': 'GPU Shader',
  off: '不可用'
} as const

export function SettingsPage() {
  const system = useAppStore((state) => state.system)
  const settings = useAppStore((state) => state.settings)
  const history = useAppStore((state) => state.history)
  const localDramas = useAppStore((state) => state.localDramas)
  const updateSettings = useAppStore((state) => state.updateSettings)
  const clearHistory = useAppStore((state) => state.clearHistory)
  const removeLocalVideo = useAppStore((state) => state.removeLocalVideo)
  const navigate = useAppStore((state) => state.navigate)
  const showToast = useAppStore((state) => state.showToast)
  const [probes, setProbes] = useState<CodecProbe[] | null>(null)

  useEffect(() => {
    let alive = true
    void probeCodecSupport().then((result) => {
      if (alive) setProbes(result)
    })
    return () => {
      alive = false
    }
  }, [])

  const rtx = system?.rtx
  const rtxEnabled = settings.playback.rtxEnhance
  const rtxUsable = rtx?.mode !== 'off'

  const codecRows = useMemo(() => {
    if (!probes) return null
    return probes.map((probe) => (
      <div className="codec-row" key={probe.codec}>
        <span className="codec-row__name">{probe.label}</span>
        <span className={`codec-row__badge${probe.supported ? ' is-ok' : ' is-bad'}`}>
          {probe.supported ? '支持' : '不支持'}
        </span>
        <span className="codec-row__mode">{decodeModeLabel(probe)}</span>
      </div>
    ))
  }, [probes])

  return (
    <div className="page page--settings">
      <header className="page__head">
        <div>
          <p className="page__eyebrow">
            <Gauge size={14} />
            设置
          </p>
          <h1 className="page__title">播放与偏好</h1>
          <p className="page__desc">所有配置保存在本机；涉及图形管线的开关需要重启应用后完全生效。</p>
        </div>
      </header>

      <div className="settings-column">
        <Panel
          title="硬件解码"
          description="基于 Chromium MediaCapabilities 与 Windows 平台解码器，自动匹配 H.264 / H.265 / AV1。"
          action={<MonitorPlay size={18} />}
        >
          <div className="setting-line">
            <div className="setting-line__text">
              <strong>解码策略</strong>
              <span>{describeDecodePolicy(settings.playback.hardwareDecode)}</span>
            </div>
            <Segmented
              label="硬件解码策略"
              value={settings.playback.hardwareDecode}
              options={DECODE_OPTIONS}
              onChange={(value) => {
                updateSettings({ playback: { hardwareDecode: value } })
                showToast('解码策略已保存，重启应用后完全生效')
              }}
            />
          </div>

          <div className="codec-table">
            <div className="codec-row codec-row--head">
              <span>编码格式</span>
              <span>解码支持</span>
              <span>当前通路</span>
            </div>
            {codecRows ?? (
              <div className="codec-row">
                <span className="codec-row__name">正在检测…</span>
              </div>
            )}
          </div>
          <p className="hint">
            HEVC 需要系统已安装「HEVC 视频扩展」；若显示「软件解码」，播放依然可用，但功耗与 CPU 占用会升高。
          </p>
        </Panel>

        <Panel
          title="NVIDIA RTX 视频增强"
          description="对低于显示器分辨率的视频做 GPU 侧超分与自适应锐化，降低放大后的糊化与锯齿。"
          action={<Wand2 size={18} />}
        >
          <div className={`gpu-card${rtxUsable ? ' is-ok' : ' is-off'}`}>
            <div className="gpu-card__head">
              <span className="gpu-card__name">{rtx?.gpuName ?? '正在检测显卡…'}</span>
              <span className="gpu-card__pill">{RTX_MODE_LABEL[rtx?.mode ?? 'off']}</span>
            </div>
            <p className="gpu-card__message">{rtx?.message ?? '正在读取 NVIDIA 驱动信息'}</p>
            <div className="gpu-card__meta">
              <span>驱动 {rtx?.driverVersion ?? '—'}</span>
              <span>显存 {rtx?.memoryMb ? `${Math.round(rtx.memoryMb / 1024)} GB` : '—'}</span>
              <span>RTX SDK {rtx?.vsrRuntimeDetected ? '已安装' : '未安装'}</span>
            </div>
          </div>

          <div className="setting-line">
            <div className="setting-line__text">
              <strong>启用 RTX 增强</strong>
              <span>
                {rtxUsable
                  ? '播放时实时接管渲染，逐帧锐化；关闭后完全旁路，不产生额外开销'
                  : '当前显卡或驱动不满足 RTX VSR 要求，开关不会生效'}
              </span>
            </div>
            <Toggle
              label="启用 RTX 增强"
              checked={rtxEnabled}
              onChange={(value) => updateSettings({ playback: { rtxEnhance: value } })}
            />
          </div>

          <p className="hint">
            原生 VSR 由 NVIDIA 驱动在系统层接管；未安装 RTX Video SDK 时，应用自动使用内置 WebGL2 增强管线，
            同样在 GPU 上完成缩放与锐化，可在播放页右上角查看当前通路。
          </p>
        </Panel>

        <Panel title="播放体验" description="字幕与默认倍速作用于所有片源。" action={<Info size={18} />}>
          <div className="setting-line">
            <div className="setting-line__text">
              <strong>显示字幕</strong>
              <span>演示片源显示内置中文字幕；本地文件按硬字幕呈现</span>
            </div>
            <Toggle
              label="显示字幕"
              checked={settings.playback.subtitles}
              onChange={(value) => updateSettings({ playback: { subtitles: value } })}
            />
          </div>
          <div className="setting-line">
            <div className="setting-line__text">
              <strong>默认倍速</strong>
              <span>进入播放页时采用的初始播放速度</span>
            </div>
            <Segmented
              label="默认倍速"
              size="sm"
              value={String(settings.playback.speed) as (typeof SPEED_OPTIONS)[number]['value']}
              options={SPEED_OPTIONS}
              onChange={(value) => updateSettings({ playback: { speed: Number(value) } })}
            />
          </div>
        </Panel>

        <Panel
          title="个性化推荐"
          description="推荐模型完全在本机运行，不上传观看记录。"
          action={<Sparkles size={18} />}
        >
          <div className="setting-line">
            <div className="setting-line__text">
              <strong>个性化推荐</strong>
              <span>关闭后只按全站热度与评分排序</span>
            </div>
            <Toggle
              label="个性化推荐"
              checked={settings.recommendation.personalized}
              onChange={(value) => updateSettings({ recommendation: { personalized: value } })}
            />
          </div>
          <button type="button" className="link-row" onClick={() => navigate('recommend')}>
            打开推荐控制台
            <ChevronRight size={15} />
          </button>
        </Panel>

        <Panel title="数据与存储" description="观看历史与导入记录仅保存在本机用户数据目录。" action={<Database size={18} />}>
          <div className="data-row">
            <span>观看历史</span>
            <span className="data-row__value">{history.length} 条记录</span>
            <button type="button" className="btn btn--ghost" onClick={clearHistory}>
              <Trash2 size={14} />
              清空
            </button>
          </div>

          {localDramas.length > 0 ? (
            <div className="local-list">
              {localDramas.map((drama) => (
                <div className="local-row" key={drama.id}>
                  <Cpu size={15} />
                  <span className="local-row__name">{drama.title}</span>
                  <span className="local-row__hint">本地文件</span>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => removeLocalVideo(drama.id)}
                  >
                    移除
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="hint">尚未导入本地视频。可通过「打开本地视频」或双击视频文件（安装后已关联 .mp4/.mkv/.mov/.webm/.avi）。</p>
          )}
        </Panel>

        <Panel title="关于" description="红果播放器 · Windows 桌面版" tone="flat">
          <div className="about-grid">
            <span>应用版本</span>
            <strong>{system?.appVersion ?? '1.0.0'}</strong>
            <span>Electron</span>
            <strong>{system?.electronVersion ?? '—'}</strong>
            <span>Chromium</span>
            <strong>{system?.chromeVersion ?? '—'}</strong>
            <span>运行平台</span>
            <strong>
              Windows {system?.arch === 'x64' ? 'x64' : system?.arch ?? ''}
            </strong>
            <span>开发者</span>
            <strong>KouShigehiro</strong>
            <span>版权</span>
            <strong>Copyright © 2026 KouShigehiro</strong>
          </div>
          <p className="hint">
            播放热度累计 {formatCount(92_000_000)} 次 · 本应用演示片库为虚构内容，仅用于功能演示。
          </p>
        </Panel>
      </div>
    </div>
  )
}
