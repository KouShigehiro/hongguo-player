import type { Codec, CodecProbe, HardwareDecodeMode } from '@shared/types'

interface ProbeSpec {
  codec: Codec
  label: string
  contentType: string
}

/**
 * MediaCapabilities 探查用的标准编码串：
 * - H.264 High Profile Level 4.0
 * - HEVC Main10 Level 4.0（hvc1 标签，Windows 平台解码器使用）
 * - AV1 Main Profile Level 4.0
 */
export const CODEC_PROBES: readonly ProbeSpec[] = [
  { codec: 'h264', label: 'H.264 / AVC', contentType: 'video/mp4; codecs="avc1.640028"' },
  { codec: 'hevc', label: 'H.265 / HEVC', contentType: 'video/mp4; codecs="hvc1.1.6.L120.90"' },
  { codec: 'av1', label: 'AV1', contentType: 'video/mp4; codecs="av01.0.08M.08"' }
]

interface DecodingInfoLike {
  supported: boolean
  powerEfficient: boolean
}

/**
 * 通过 MediaCapabilities.decodingInfo 判断每种编码是否被支持，
 * 以及是否会走硬件解码（powerEfficient 是 Chromium 对硬解能力的权威标记）。
 */
export async function probeCodecSupport(
  mediaCaps: Pick<MediaCapabilities, 'decodingInfo'> | undefined = typeof navigator !== 'undefined'
    ? navigator.mediaCapabilities
    : undefined,
  width = 1920,
  height = 1080
): Promise<CodecProbe[]> {
  if (!mediaCaps || typeof mediaCaps.decodingInfo !== 'function') {
    return CODEC_PROBES.map((spec) => ({
      codec: spec.codec,
      label: spec.label,
      supported: false,
      powerEfficient: false
    }))
  }

  const results = await Promise.all(
    CODEC_PROBES.map(async (spec): Promise<CodecProbe> => {
      try {
        const info = (await mediaCaps.decodingInfo({
          type: 'file',
          video: {
            contentType: spec.contentType,
            width,
            height,
            bitrate: 12_000_000,
            framerate: 30
          }
        })) as DecodingInfoLike
        return {
          codec: spec.codec,
          label: spec.label,
          supported: Boolean(info.supported),
          powerEfficient: Boolean(info.powerEfficient)
        }
      } catch {
        // 编码串不被浏览器识别时，decodingInfo 会抛 TypeError
        return { codec: spec.codec, label: spec.label, supported: false, powerEfficient: false }
      }
    })
  )

  return results
}

export function decodeModeLabel(probe: CodecProbe): string {
  if (!probe.supported) return '不支持'
  return probe.powerEfficient ? '硬件解码' : '软件解码'
}

/**
 * 硬件解码策略：
 * - off   -> 主进程在 ready 之前关闭硬件加速（需重启生效）
 * - auto  -> 交给 Chromium 自动选择，遇到不支持的硬解自动回退软解
 * - on    -> 强制优先硬解，仅建议在确认驱动稳定时使用
 */
export function describeDecodePolicy(mode: HardwareDecodeMode): string {
  switch (mode) {
    case 'off':
      return '已关闭硬件加速，全部使用软件解码（降低功耗，CPU 占用升高）'
    case 'on':
      return '优先硬件解码，不受 GPU 黑名单限制'
    default:
      return '自动选择：支持的编码走硬件解码，异常时回退软件解码'
  }
}
