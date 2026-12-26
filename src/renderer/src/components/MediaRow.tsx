import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Play } from 'lucide-react'
import type { Drama, RecommendReason } from '@shared/types'
import { PosterCard } from './PosterCard'

interface MediaRowProps {
  title: string
  subtitle?: string
  dramas: Drama[]
  progressOf?: (dramaId: string) => number | undefined
  reasonsOf?: (dramaId: string) => RecommendReason[] | undefined
  ranked?: boolean
  onOpen: (dramaId: string) => void
  onViewAll?: () => void
}

export function MediaRow({
  title,
  subtitle,
  dramas,
  progressOf,
  reasonsOf,
  ranked,
  onOpen,
  onViewAll
}: MediaRowProps) {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [canLeft, setCanLeft] = useState(false)
  const [canRight, setCanRight] = useState(false)

  const syncArrows = useCallback(() => {
    const node = scrollerRef.current
    if (!node) return
    setCanLeft(node.scrollLeft > 8)
    setCanRight(node.scrollLeft + node.clientWidth < node.scrollWidth - 8)
  }, [])

  useEffect(() => {
    syncArrows()
    const node = scrollerRef.current
    if (!node) return
    node.addEventListener('scroll', syncArrows, { passive: true })
    window.addEventListener('resize', syncArrows)
    return () => {
      node.removeEventListener('scroll', syncArrows)
      window.removeEventListener('resize', syncArrows)
    }
  }, [syncArrows, dramas.length])

  const scrollBy = (direction: 1 | -1): void => {
    const node = scrollerRef.current
    if (!node) return
    node.scrollBy({ left: direction * Math.max(360, node.clientWidth * 0.72), behavior: 'smooth' })
  }

  if (dramas.length === 0) return null

  return (
    <section className={`row${ranked ? ' row--ranked' : ''}`}>
      <header className="row__head">
        <div>
          <h2 className="row__title">{title}</h2>
          {subtitle && <p className="row__subtitle">{subtitle}</p>}
        </div>
        {onViewAll && (
          <button type="button" className="row__more" onClick={onViewAll}>
            查看全部
            <ChevronRight size={14} />
          </button>
        )}
      </header>

      <div className="row__viewport">
        {canLeft && (
          <button
            type="button"
            className="row__arrow row__arrow--left"
            onClick={() => scrollBy(-1)}
            aria-label="向左滚动"
          >
            <ChevronLeft size={18} />
          </button>
        )}
        <div className="row__scroller" ref={scrollerRef}>
          {dramas.map((drama, index) => (
            <PosterCard
              key={drama.id}
              drama={drama}
              rank={ranked ? index + 1 : undefined}
              progress={progressOf?.(drama.id)}
              reasons={reasonsOf?.(drama.id)}
              onOpen={onOpen}
            />
          ))}
        </div>
        {canRight && (
          <button
            type="button"
            className="row__arrow row__arrow--right"
            onClick={() => scrollBy(1)}
            aria-label="向右滚动"
          >
            <ChevronRight size={18} />
          </button>
        )}
      </div>
    </section>
  )
}

interface ContinueRowProps {
  dramas: Drama[]
  progressOf: (dramaId: string) => number | undefined
  labelOf: (dramaId: string) => string
  onOpen: (dramaId: string) => void
}

/** 「继续观看」使用更宽的 16:9 卡片，与普通海报行形成层级差异 */
export function ContinueRow({ dramas, progressOf, labelOf, onOpen }: ContinueRowProps) {
  if (dramas.length === 0) return null
  return (
    <section className="row row--continue">
      <header className="row__head">
        <div>
          <h2 className="row__title">继续观看</h2>
          <p className="row__subtitle">从上次离开的地方接着看</p>
        </div>
      </header>
      <div className="row__scroller row__scroller--wide">
        {dramas.map((drama) => {
          const progress = progressOf(drama.id) ?? 0
          return (
            <button type="button" className="continue" key={drama.id} onClick={() => onOpen(drama.id)}>
              <span className="continue__thumb">
                <span
                  className="continue__wash"
                  style={{
                    background: `linear-gradient(135deg, ${drama.accent[0]}, ${drama.accent[1]})`
                  }}
                />
                <span className="continue__play">
                  <Play size={20} fill="currentColor" strokeWidth={0} />
                </span>
                <span className="continue__progress">
                  <span style={{ width: `${progress}%` }} />
                </span>
              </span>
              <span className="continue__body">
                <span className="continue__title">{drama.title}</span>
                <span className="continue__hint">{labelOf(drama.id)}</span>
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
