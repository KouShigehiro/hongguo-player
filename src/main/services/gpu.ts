import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import type { RtxCapability } from '@shared/types'

/** RTX Video Super Resolution 的最低驱动版本（NVIDIA 官方要求 531.18+） */
const MIN_VSR_DRIVER: readonly [number, number] = [531, 18]

export interface GpuSnapshot {
  gpuName: string
  driverVersion: string
  memoryMb: number
}

/** 解析 `nvidia-smi --query-gpu=name,driver_version,memory.total --format=csv,noheader,nounits` */
export function parseNvidiaSmi(output: string): GpuSnapshot | null {
  const line = output
    .split(/\r?\n/)
    .map((item) => item.trim())
    .find((item) => item.length > 0)
  if (!line) return null

  const parts = line.split(',').map((item) => item.trim())
  if (parts.length < 2) return null
  const memory = Number(parts[2])
  return {
    gpuName: parts[0] || 'NVIDIA GPU',
    driverVersion: parts[1] || '0.0',
    memoryMb: Number.isFinite(memory) ? memory : 0
  }
}

/** 通过显卡型号判断是否属于 RTX / Ada 等支持 VSR 的硬件 */
export function isRtxCapable(name: string): boolean {
  return /RTX|Quadro RTX|Ada|L40|L4\b|A40|A10\b/i.test(name)
}

export function parseDriverVersion(version: string): [number, number] | null {
  const match = /^(\d+)\.(\d+)/.exec(version.trim())
  if (!match) return null
  return [Number(match[1]), Number(match[2])]
}

function driverAtLeast(version: string, minimum: readonly [number, number]): boolean {
  const parsed = parseDriverVersion(version)
  if (!parsed) return false
  if (parsed[0] !== minimum[0]) return parsed[0] > minimum[0]
  return parsed[1] >= minimum[1]
}

/** NVIDIA RTX Video SDK 运行时的常见安装位置 */
function vsrRuntimePaths(): string[] {
  const programFiles = process.env['ProgramFiles'] ?? 'C:\\Program Files'
  const systemRoot = process.env['SystemRoot'] ?? 'C:\\Windows'
  return [
    `${programFiles}\\NVIDIA Corporation\\NVIDIA RTX Video SDK\\nvngx_vsr.dll`,
    `${programFiles}\\NVIDIA Corporation\\NVIDIA Video Effects\\nvngx_vsr.dll`,
    `${programFiles}\\NVIDIA Corporation\\NVIDIA RTX Video Super Resolution\\nvngx_vsr.dll`,
    `${systemRoot}\\System32\\nvngx_vsr.dll`
  ]
}

export function detectVsrRuntime(paths: readonly string[] = vsrRuntimePaths()): boolean {
  return paths.some((path) => {
    try {
      return existsSync(path)
    } catch {
      return false
    }
  })
}

/**
 * 纯函数：根据 GPU 快照 + 运行时探测结果，推导增强模式。
 * - native-vsr：显卡、驱动、SDK 运行时同时满足 -> 可请求驱动级超分
 * - gpu-shader：显卡与驱动满足 -> 使用内置 WebGL2 增强管线
 * - off：不满足条件（完全不产生额外开销）
 */
export function evaluateRtxCapability(gpu: GpuSnapshot, vsrRuntimeDetected: boolean): RtxCapability {
  const rtxCapable = isRtxCapable(gpu.gpuName)
  const driverReady = driverAtLeast(gpu.driverVersion, MIN_VSR_DRIVER)

  if (!rtxCapable) {
    return {
      ...gpu,
      rtxCapable,
      driverReady,
      vsrRuntimeDetected,
      mode: 'off',
      message: '未检测到 RTX 系列显卡，RTX 视频增强不可用'
    }
  }

  if (!driverReady) {
    return {
      ...gpu,
      rtxCapable,
      driverReady,
      vsrRuntimeDetected,
      mode: 'off',
      message: `显卡驱动 ${gpu.driverVersion} 低于 RTX VSR 要求的 531.18，请更新 NVIDIA 驱动`
    }
  }

  if (vsrRuntimeDetected) {
    return {
      ...gpu,
      rtxCapable,
      driverReady,
      vsrRuntimeDetected,
      mode: 'native-vsr',
      message: '已检测到 NVIDIA RTX Video SDK 运行时，优先使用驱动级超分'
    }
  }

  return {
    ...gpu,
    rtxCapable,
    driverReady,
    vsrRuntimeDetected,
    mode: 'gpu-shader',
    message: 'RTX 显卡就绪，使用内置 GPU Shader 增强管线（4K 输出 + 自适应锐化）'
  }
}

function queryNvidiaSmi(): Promise<GpuSnapshot | null> {
  return new Promise((resolve) => {
    const executable = `${process.env['SystemRoot'] ?? 'C:\\Windows'}\\System32\\nvidia-smi.exe`
    const args = ['--query-gpu=name,driver_version,memory.total', '--format=csv,noheader,nounits']
    const options = { timeout: 3500, windowsHide: true, encoding: 'utf-8' as const }
    execFile(executable, args, options, (error, stdout) => {
      if (error) {
        // 部分机器上 nvidia-smi 不在 System32，回退到 PATH 查找
        execFile('nvidia-smi', args, options, (fallbackError, fallbackStdout) => {
          resolve(fallbackError ? null : parseNvidiaSmi(String(fallbackStdout)))
        })
        return
      }
      resolve(parseNvidiaSmi(String(stdout)))
    })
  })
}

export async function detectGpu(): Promise<{ snapshot: GpuSnapshot; rtx: RtxCapability }> {
  const snapshot =
    (await queryNvidiaSmi()) ??
    ({ gpuName: '未检测到 NVIDIA 显卡', driverVersion: '0.0', memoryMb: 0 } satisfies GpuSnapshot)
  const vsrRuntimeDetected = detectVsrRuntime()
  return { snapshot, rtx: evaluateRtxCapability(snapshot, vsrRuntimeDetected) }
}
