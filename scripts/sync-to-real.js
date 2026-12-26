/**
 * 将构建工作区（ASCII 路径）同步回真实工作区（包含中文字符的目录）。
 * 仅同步源码、配置与打包资源，不复制 node_modules / out / release。
 */
const fs = require('node:fs')
const path = require('node:path')

const from = path.resolve(__dirname, '..')
const to = 'C:/Users/Shige/Documents/SoftWare/自写软件/shipin'

const entries = [
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'tsconfig.node.json',
  'tsconfig.web.json',
  'electron.vite.config.ts',
  'vitest.config.ts',
  'electron-builder.yml',
  'build/icon.png',
  'resources/media/demo.mp4',
  'src',
  'tests',
  'scripts',
  'release/HongguoPlayer-1.0.0-x64.msi'
]

function copyRecursive(source, target) {
  const stat = fs.statSync(source)
  if (stat.isDirectory()) {
    fs.mkdirSync(target, { recursive: true })
    for (const name of fs.readdirSync(source)) {
      copyRecursive(path.join(source, name), path.join(target, name))
    }
    return
  }
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.copyFileSync(source, target)
}

for (const entry of entries) {
  const source = path.join(from, entry)
  if (!fs.existsSync(source)) {
    console.warn('skip missing', entry)
    continue
  }
  copyRecursive(source, path.join(to, entry))
}

console.log('sync to real workspace complete')
