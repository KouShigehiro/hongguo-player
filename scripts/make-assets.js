/**
 * 资源生成脚本：应用图标 + 内置演示片源。
 * 产物：build/icon.png、resources/media/demo.mp4
 * 仅用于开发与打包阶段，不随应用代码运行。
 */
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const sharp = require('sharp')
const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path

const root = path.resolve(__dirname, '..')
const buildDir = path.join(root, 'build')
const mediaDir = path.join(root, 'resources', 'media')

fs.mkdirSync(buildDir, { recursive: true })
fs.mkdirSync(mediaDir, { recursive: true })

async function makeIcon() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#ff8a3d"/>
        <stop offset="0.5" stop-color="#ff2d55"/>
        <stop offset="1" stop-color="#b0165c"/>
      </linearGradient>
      <radialGradient id="glow" cx="0.3" cy="0.2" r="0.85">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0.38"/>
        <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect x="64" y="64" width="896" height="896" rx="208" fill="url(#bg)"/>
    <rect x="64" y="64" width="896" height="896" rx="208" fill="url(#glow)"/>
    <circle cx="512" cy="512" r="286" fill="none" stroke="#ffffff" stroke-opacity="0.16" stroke-width="12"/>
    <path d="M424 336 L716 512 L424 688 Z" fill="#ffffff"/>
  </svg>`
  await sharp(Buffer.from(svg)).png().toFile(path.join(buildDir, 'icon.png'))
  console.log('icon written: build/icon.png')
}

/**
 * 生成演示片源背景：深色品牌渐变 + 光晕 + 同心环 + 细网格。
 * 尺寸略大于 1080p，配合 ffmpeg 的平移裁切制造缓慢运镜，避免画面死板。
 */
async function makeDemoBackground() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="2112" height="1188" viewBox="0 0 2112 1188">
    <defs>
      <radialGradient id="base" cx="0.5" cy="0.45" r="0.78">
        <stop offset="0" stop-color="#171226"/>
        <stop offset="0.55" stop-color="#0c0a14"/>
        <stop offset="1" stop-color="#050508"/>
      </radialGradient>
      <radialGradient id="warm" cx="0.26" cy="0.2" r="0.5">
        <stop offset="0" stop-color="#ff7a3d" stop-opacity="0.5"/>
        <stop offset="0.6" stop-color="#ff2d55" stop-opacity="0.14"/>
        <stop offset="1" stop-color="#ff2d55" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="cool" cx="0.78" cy="0.82" r="0.52">
        <stop offset="0" stop-color="#4b7bff" stop-opacity="0.32"/>
        <stop offset="0.65" stop-color="#3a2a8f" stop-opacity="0.12"/>
        <stop offset="1" stop-color="#3a2a8f" stop-opacity="0"/>
      </radialGradient>
      <pattern id="grid" width="88" height="88" patternUnits="userSpaceOnUse">
        <path d="M88 0 L0 0 0 88" fill="none" stroke="#ffffff" stroke-opacity="0.045" stroke-width="1"/>
      </pattern>
      <linearGradient id="vignette" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#000000" stop-opacity="0.34"/>
        <stop offset="0.4" stop-color="#000000" stop-opacity="0"/>
        <stop offset="0.75" stop-color="#000000" stop-opacity="0.12"/>
        <stop offset="1" stop-color="#000000" stop-opacity="0.55"/>
      </linearGradient>
    </defs>
    <rect width="2112" height="1188" fill="url(#base)"/>
    <rect width="2112" height="1188" fill="url(#grid)"/>
    <rect width="2112" height="1188" fill="url(#warm)"/>
    <rect width="2112" height="1188" fill="url(#cool)"/>
    <g fill="none" stroke="#ffffff" stroke-opacity="0.07">
      <circle cx="1480" cy="620" r="280" stroke-width="1.5"/>
      <circle cx="1480" cy="620" r="420" stroke-width="1.2"/>
      <circle cx="1480" cy="620" r="580" stroke-width="1"/>
    </g>
    <rect width="2112" height="1188" fill="url(#vignette)"/>
  </svg>`
  const file = path.join(buildDir, 'demo-bg.png')
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(file)
  console.log('demo background written: build/demo-bg.png')
  return file
}

async function makeDemo() {
  const output = path.join(mediaDir, 'demo.mp4')
  const background = await makeDemoBackground()

  // 平移裁切（约 ±46px / ±26px 的缓慢运镜）+ 品牌文案 + 实时时间码
  const filter = [
    "crop=1920:1080:x='(iw-1920)/2+46*sin(t/8)':y='(ih-1080)/2+26*sin(t/11)'",
    "drawtext=fontfile='C\\:/Windows/Fonts/msyhbd.ttc':text='红果播放器':fontcolor=white@0.94:fontsize=104:x=(w-text_w)/2:y=h/2-150",
    "drawtext=fontfile='C\\:/Windows/Fonts/msyhbd.ttc':text='RTX VIDEO ENHANCEMENT DEMO':fontcolor=white@0.6:fontsize=26:x=(w-text_w)/2:y=h/2+4",
    "drawtext=fontfile='C\\:/Windows/Fonts/msyh.ttc':text='H.264 · 1080p · 30fps':fontcolor=white@0.4:fontsize=22:x=(w-text_w)/2:y=h/2+64",
    "drawtext=fontfile='C\\:/Windows/Fonts/msyh.ttc':text='%{pts\\:hms}':fontcolor=white@0.55:fontsize=22:x=w-220:y=h-70",
    'format=yuv420p'
  ].join(',')

  const args = [
    '-y',
    '-hide_banner',
    '-loglevel', 'warning',
    '-loop', '1',
    '-framerate', '30',
    '-i', background,
    '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000',
    '-vf', filter,
    '-t', '30',
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '21',
    '-pix_fmt', 'yuv420p',
    '-profile:v', 'high',
    '-level', '4.1',
    '-g', '60',
    '-c:a', 'aac',
    '-b:a', '96k',
    '-shortest',
    '-movflags', '+faststart',
    output
  ]

  try {
    execFileSync(ffmpegPath, args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf-8' })
  } catch (error) {
    if (error && error.stderr) console.error(String(error.stderr))
    throw error
  }
  const size = fs.statSync(output).size
  console.log(`demo written: resources/media/demo.mp4 (${(size / 1024 / 1024).toFixed(1)} MB)`)
}

async function main() {
  await makeIcon()
  makeDemo()
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
