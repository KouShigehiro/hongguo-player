/**
 * 冒烟测试：启动打包后的 Electron 主进程，收集渲染日志，10 秒后自动关闭。
 * 用于验证主进程、预加载脚本与渲染进程能够正常启动。
 */
const { spawn } = require('node:child_process')
const electron = require('electron')

const child = spawn(electron, ['.', '--enable-logging'], {
  cwd: process.cwd(),
  env: { ...process.env, ELECTRON_ENABLE_LOGGING: '1' },
  stdio: ['ignore', 'pipe', 'pipe']
})

let output = ''
child.stdout.on('data', (chunk) => {
  output += String(chunk)
})
child.stderr.on('data', (chunk) => {
  output += String(chunk)
})

child.on('exit', (code) => {
  console.log(`electron exited with code ${code}`)
  console.log('----- captured logs -----')
  console.log(output.split('\n').slice(-60).join('\n'))
  process.exit(code === 0 || code === null ? 0 : 1)
})

setTimeout(() => {
  console.log('----- captured logs (10s) -----')
  console.log(output.split('\n').slice(-80).join('\n'))
  child.kill()
  process.exit(0)
}, 10000)
