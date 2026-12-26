import { describe, expect, it } from 'vitest'
import { CODEC_PROBES, decodeModeLabel, probeCodecSupport } from '@/core/playback/capabilities'

describe('编解码能力探测', () => {
  it('覆盖 H.264 / H.265 / AV1 三种编码', () => {
    expect(CODEC_PROBES.map((probe) => probe.codec)).toEqual(['h264', 'hevc', 'av1'])
  })

  it('根据 powerEfficient 区分硬解与软解', async () => {
    const calls: string[] = []
    const capabilities = {
      decodingInfo: async (config: { video: { contentType: string } }) => {
        calls.push(config.video.contentType)
        const isHevc = config.video.contentType.includes('hvc1')
        return { supported: !isHevc, powerEfficient: !isHevc, smooth: true }
      }
    }

    const result = await probeCodecSupport(
      capabilities as unknown as Pick<MediaCapabilities, 'decodingInfo'>
    )

    expect(calls).toHaveLength(3)
    expect(result).toHaveLength(3)
    const hevc = result.find((probe) => probe.codec === 'hevc')
    const h264 = result.find((probe) => probe.codec === 'h264')
    expect(hevc?.supported).toBe(false)
    expect(h264?.powerEfficient).toBe(true)
    expect(decodeModeLabel(h264!)).toBe('硬件解码')
    expect(decodeModeLabel(hevc!)).toBe('不支持')
  })

  it('decodingInfo 抛错时降级为不支持而不崩溃', async () => {
    const capabilities = {
      decodingInfo: async () => {
        throw new TypeError('unsupported codec string')
      }
    }
    const result = await probeCodecSupport(
      capabilities as unknown as Pick<MediaCapabilities, 'decodingInfo'>
    )
    expect(result.every((probe) => probe.supported === false)).toBe(true)
  })

  it('环境不支持 MediaCapabilities 时返回保守结果', async () => {
    const result = await probeCodecSupport(undefined)
    expect(result).toHaveLength(3)
    expect(result.every((probe) => probe.supported === false)).toBe(true)
  })
})
