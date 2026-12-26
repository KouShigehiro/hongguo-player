import type { CSSProperties } from 'react'
import type { Drama } from '@shared/types'

interface ArtworkProps {
  drama: Drama
  variant?: 'card' | 'wide'
}

/** 程序化封面：由片名与色板确定构图，无需任何外部图片资源 */
export function Artwork({ drama, variant = 'card' }: ArtworkProps) {
  const [primary, secondary] = drama.accent
  const style = {
    '--accent-a': primary,
    '--accent-b': secondary,
    '--seed': drama.seed
  } as CSSProperties

  return (
    <div className={`art art--${variant}`} style={style} aria-hidden="true">
      <span className="art__wash" />
      <span className="art__beam" />
      <span className="art__orb" />
      <span className="art__grid" />
      <span className="art__glyph">{drama.title.slice(0, 1)}</span>
      <span className="art__footer">
        <span className="art__brand">红果短剧</span>
        <span className="art__name">{drama.title}</span>
      </span>
      <span className="art__grain" />
    </div>
  )
}

interface PosterMosaicProps {
  dramas: Drama[]
}

/** 首页 Billboard 背后的海报墙，对应 Apple TV 的主视觉构图 */
export function PosterMosaic({ dramas }: PosterMosaicProps) {
  const tiles = dramas.length ? dramas : []
  const repeated = [...tiles, ...tiles, ...tiles].slice(0, 20)
  return (
    <div className="mosaic" aria-hidden="true">
      {repeated.map((drama, index) => (
        <div
          className="mosaic__tile"
          key={`${drama.id}-${index}`}
          style={{ '--offset': `${(index % 4) * -14}px` } as CSSProperties}
        >
          <Artwork drama={drama} variant="wide" />
        </div>
      ))}
    </div>
  )
}
