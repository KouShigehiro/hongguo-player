import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { app } from 'electron'
import { mergePersistedState } from '@shared/defaults'
import type { PersistedState } from '@shared/types'

/**
 * 同步 JSON 存储：文件小（< 100KB），采用「临时文件 + 原子重命名」，
 * 避免写入过程中崩溃导致状态文件损坏。
 */
export class JsonStore {
  private readonly filePath: string
  private state: PersistedState

  constructor(fileName = 'hongguo-state.json') {
    this.filePath = join(app.getPath('userData'), fileName)
    this.state = this.read()
  }

  private read(): PersistedState {
    try {
      if (!existsSync(this.filePath)) return mergePersistedState(null)
      const raw = readFileSync(this.filePath, 'utf-8')
      return mergePersistedState(JSON.parse(raw))
    } catch (error) {
      console.error('[store] 读取状态失败，已回退默认值：', error)
      return mergePersistedState(null)
    }
  }

  getState(): PersistedState {
    return this.state
  }

  /** 主进程内部读取（用于启动时判断硬解策略） */
  readSettings(): PersistedState['settings'] {
    return this.state.settings
  }

  save(input: unknown): PersistedState {
    this.state = mergePersistedState(input)
    try {
      mkdirSync(dirname(this.filePath), { recursive: true })
      const tmp = `${this.filePath}.tmp`
      writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf-8')
      renameSync(tmp, this.filePath)
    } catch (error) {
      console.error('[store] 写入状态失败：', error)
    }
    return this.state
  }
}
