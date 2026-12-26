import { describe, expect, it } from 'vitest'
import {
  detectVsrRuntime,
  evaluateRtxCapability,
  isRtxCapable,
  parseDriverVersion,
  parseNvidiaSmi
} from '../src/main/services/gpu'

describe('GPU / RTX 能力探测', () => {
  it('解析 nvidia-smi 输出', () => {
    const snapshot = parseNvidiaSmi('NVIDIA GeForce RTX 3060 Laptop GPU, 621.47, 6144\n')
    expect(snapshot).toEqual({
      gpuName: 'NVIDIA GeForce RTX 3060 Laptop GPU',
      driverVersion: '621.47',
      memoryMb: 6144
    })
    expect(parseNvidiaSmi('')).toBeNull()
    expect(parseNvidiaSmi('garbage')).toBeNull()
  })

  it('识别 RTX 与非 RTX 显卡', () => {
    expect(isRtxCapable('NVIDIA GeForce RTX 3060 Laptop GPU')).toBe(true)
    expect(isRtxCapable('NVIDIA RTX A4000')).toBe(true)
    expect(isRtxCapable('NVIDIA GeForce GTX 1660 Ti')).toBe(false)
    expect(isRtxCapable('Intel UHD Graphics 630')).toBe(false)
  })

  it('解析驱动版本并判定 VSR 门槛', () => {
    expect(parseDriverVersion('621.47')).toEqual([621, 47])
    expect(parseDriverVersion('unknown')).toBeNull()

    const ready = evaluateRtxCapability(
      { gpuName: 'NVIDIA GeForce RTX 3060 Laptop GPU', driverVersion: '621.47', memoryMb: 6144 },
      false
    )
    expect(ready.mode).toBe('gpu-shader')
    expect(ready.rtxCapable).toBe(true)
    expect(ready.driverReady).toBe(true)

    const outdated = evaluateRtxCapability(
      { gpuName: 'NVIDIA GeForce RTX 3060', driverVersion: '528.02', memoryMb: 8192 },
      false
    )
    expect(outdated.mode).toBe('off')
    expect(outdated.message).toContain('531.18')

    const nonRtx = evaluateRtxCapability(
      { gpuName: 'NVIDIA GeForce GTX 1660 Ti', driverVersion: '621.47', memoryMb: 6144 },
      false
    )
    expect(nonRtx.mode).toBe('off')
  })

  it('检测到 RTX Video SDK 运行时后优先使用原生 VSR', () => {
    const capability = evaluateRtxCapability(
      { gpuName: 'NVIDIA GeForce RTX 4070', driverVersion: '560.94', memoryMb: 12288 },
      true
    )
    expect(capability.mode).toBe('native-vsr')
    expect(capability.vsrRuntimeDetected).toBe(true)
  })

  it('不存在的运行时路径不会误报', () => {
    expect(detectVsrRuntime(['Z:\\definitely-missing\\nvngx_vsr.dll'])).toBe(false)
  })
})
