import { FolderOpen, TriangleAlert } from 'lucide-react'
import { formatPlaybackTime } from '../core/playback/resume'
import { useAppStore } from '../store'
import { ImmersivePlayer } from '../player/ImmersivePlayer'
import { ResumePlayer } from '../player/ResumePlayer'

/**
 * 播放页路由：
 * - 首次打开（无有效进度）→ ImmersivePlayer（图 3）
 * - 存在历史进度 → ResumePlayer（图 4），并自动定位
 */
export function PlayerPage() {
  const session = useAppStore((state) => state.player)
  const dramas = useAppStore((state) => state.dramas)
  const localDramas = useAppStore((state) => state.localDramas)
  const localSources = useAppStore((state) => state.localSources)
  const demoVideoUrl = useAppStore((state) => state.demoVideoUrl)
  const importVideo = useAppStore((state) => state.importVideo)
  const closePlayer = useAppStore((state) => state.closePlayer)

  if (!session) return null

  const drama =
    localDramas.find((item) => item.id === session.dramaId) ??
    dramas.find((item) => item.id === session.dramaId)

  if (!drama) return null

  const src = localSources[drama.id] ?? demoVideoUrl

  if (!src) {
    return (
      <div className="player-fallback">
        <TriangleAlert size={34} />
        <h2>未找到可播放的片源</h2>
        <p>安装包内置演示视频缺失，或该剧集尚未关联本地文件。你可以直接打开一个本地视频开始播放。</p>
        <div className="player-fallback__actions">
          <button type="button" className="btn btn--primary" onClick={() => void importVideo()}>
            <FolderOpen size={16} />
            打开本地视频
          </button>
          <button type="button" className="btn btn--glass" onClick={closePlayer}>
            返回主页
          </button>
        </div>
        <span className="player-fallback__hint">上次进度 {formatPlaybackTime(session.startAt)}</span>
      </div>
    )
  }

  if (session.mode === 'resume') {
    return (
      <ResumePlayer drama={drama} src={src} startAt={session.startAt} />
    )
  }

  return <ImmersivePlayer drama={drama} src={src} />
}
