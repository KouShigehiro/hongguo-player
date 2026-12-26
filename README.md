# Hongguo Player

面向 Windows 的沉浸式短剧播放与个性化推荐客户端，**Electron + React 18 + TypeScript**。

## 功能

- 沉浸式播放器：播放增强、续播记忆、能力探测
- 本地片单 / 收藏、在线检索与在线页、个性化推荐
- 侧栏、海报卡片、媒体行与设置页面

## 结构

| 目录 | 说明 |
| --- | --- |
| `src/main` | Electron 主进程：窗口、协议、在线服务、媒体与 JSON 存储 |
| `src/preload` | 预加载脚本 |
| `src/renderer` | React 界面：页面、组件、播放器、状态（zustand）与样式 |
| `src/shared` | 共享目录、默认值与类型 |
| `tests` | Vitest 单元测试 |
| `scripts` | 调试、冒烟、打包与资源处理脚本 |

## 环境要求

- Node.js 20+
- npm

## 构建与运行

```bash
npm install
npm run dev      # 开发
npm test         # 单元测试
npm run dist:msi # 打包 MSI
```

## 许可

MIT © 2026 Kou Shigehiro
