import { Clapperboard, Play, Sparkles, Star, TrendingUp } from 'lucide-react'
import type { Drama, RecommendReason } from '@shared/types'
import { Artwork } from './Artwork'

const REASON_ICON = {
  affinity: Sparkles,
  similar: Clapperboard,
  fresh: Sparkles,
  trending: TrendingUp,
  quality: Star,
  resume: Play,
  editorial: Sparkles
} as const

export function ReasonList({ reasons }: { reasons: RecommendReason[] }) {
  return (
    <div className="reasons">
      {reasons.map((reason, index) => {
        const Icon = REASON_ICON[reason.kind]
        return (
          <span className={`reason reason--${reason.kind}`} key={`${reason.kind}-${index}`}>
            <Icon size={12} strokeWidth={2.2} />
            {reason.label}
          </span>
        )
      })}
    </div>
  )
}

interface PosterCardProps {
  drama: Drama
  progress?: number
  reasons?: RecommendReason[]
  rank?: number
  onOpen: (dramaId: string) => void
  onHover?: (dramaId: string | null) => void
}

export function PosterCard({ drama, progress, reasons, rank, onOpen, onHover }: PosterCardProps) {
  return (
    <article className={`poster${rank ? ' poster--rank' : ''}`}>
      {typeof rank === 'number' && <span className="poster__rank">{rank}</span>}
      <button
        type="button"
        className="poster__hit"
        onClick={() => onOpen(drama.id)}
        onMouseEnter={() => onHover?.(drama.id)}
        onMouseLeave={() => onHover?.(null)}
        onFocus={() => onHover?.(drama.id)}
        aria-label={`播放 ${drama.title}`}
      >
        <span className="poster__art">
          <Artwork drama={drama} />
          {drama.badges.length > 0 && <span className="poster__badge">{drama.badges[0]}</span>}
          {typeof progress === 'number' && progress > 0 && (
            <span className="poster__progress">
              <span style={{ width: `${Math.min(100, progress)}%` }} />
            </span>
          )}
          <span className="poster__hover">
            <span className="poster__play">
              <Play size={18} fill="currentColor" strokeWidth={0} />
            </span>
            <span className="poster__meta">
              {drama.rating.toFixed(1)} 分 · {drama.episodes} 集
            </span>
          </span>
        </span>
      </button>
      {reasons && reasons.length > 0 && <ReasonList reasons={reasons} />}
      <span className="poster__title" title={drama.title}>
        {drama.title}
      </span>
    </article>
  )
}
