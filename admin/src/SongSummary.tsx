import type { ReactNode } from 'react'
import { BrandIcon, Icon, Link, Thumbnail, TruncatedText } from '@wesang/ui'
import { smallCoverUrl, titleOf, type AdminItem } from './api'

interface SongSummaryProps {
  song: AdminItem
  /** The picture and the title open it (the songs list); none where the whole row is the action (a menu item). */
  href?: string
  /** What one place adds after the title (the list's "why not public" when filtered). */
  children?: ReactNode
}

/**
 * A song in one line, the same wherever songs are listed (the songs list, the song switcher): its small cover, its
 * title (muted when hidden on the site), the eye when it is on the site, its links' platforms. Change it here and every
 * list follows. Adapts to its container (`container-type` on the summary).
 */
export function SongSummary({ song, href, children }: SongSummaryProps) {
  const hidden = song.isPublished ? undefined : ''
  const name = (
    <>
      <Thumbnail src={smallCoverUrl(song)} />
      <TruncatedText>{titleOf(song)}</TruncatedText>
    </>
  )
  return (
    <span className="song-summary">
      {href ? (
        <Link className="song-summary-name" href={href} data-hidden={hidden}>
          {name}
        </Link>
      ) : (
        <span className="song-summary-name" data-hidden={hidden}>
          {name}
        </span>
      )}
      {song.isPublished && <Icon name="eye" label="On the site" className="song-summary-visible" />}
      {children}
      <span className="song-summary-links">
        {song.links.map((link) => (
          <BrandIcon key={link.platform} brand={link.platform} label={link.platform} />
        ))}
      </span>
    </span>
  )
}
