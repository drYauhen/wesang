import { useEffect, useState } from 'react'
import { BrandIcon, LinkButton } from '@wesang/ui'
import { DISTRIBUTION_PLATFORMS, samePlace, type Release, type ReleaseTarget } from '@wesang/shared'
import { api, type AdminItem } from './api'

const date = (iso: string) => new Date(iso).toLocaleDateString()

/** One platform's state for a song: its link, else its latest upload. */
function state(song: AdminItem, platform: string, releases: Release[]): { text: string; url?: string } {
  const link = song.links.find((candidate) => samePlace(platform).includes(candidate.platform))
  if (link) return { text: 'Published', url: link.url }
  const latest = releases
    .flatMap((release) => release.targets)
    .filter((target): target is ReleaseTarget => target.platform === platform)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
  if (!latest) return { text: 'Not yet' }
  if (latest.status === 'done') return { text: platform === 'tiktok' ? `Draft sent ${date(latest.updatedAt)}` : `Done ${date(latest.updatedAt)}` }
  if (latest.status === 'failed') return { text: `Failed ${date(latest.updatedAt)}: ${latest.error ?? 'unknown error'}` }
  return { text: 'In progress' }
}

/** Song editor block: where the song is, and the way to publish it further. */
export function SongPlatforms({ song }: { song: AdminItem }) {
  const [releases, setReleases] = useState<Release[]>([])

  useEffect(() => {
    api.releases(song.id).then(setReleases).catch(() => undefined)
  }, [song.id])

  return (
    <section className="song-platforms" aria-labelledby="song-platforms-heading">
      <h3 id="song-platforms-heading">Platforms</h3>
      <ul className="connections">
        {DISTRIBUTION_PLATFORMS.filter((spec) => spec.status === 'available').map((spec) => {
          const { text, url } = state(song, spec.id, releases)
          return (
            <li key={spec.id}>
              <BrandIcon brand={spec.id} />
              <span className="row-title">{spec.label}</span>
              {url ? (
                <a href={url} target="_blank" rel="noreferrer" className="editor-hint">
                  {text} ↗
                </a>
              ) : (
                <span className="editor-hint">{text}</span>
              )}
            </li>
          )
        })}
      </ul>
      <div className="editor-actions">
        <LinkButton href={`/items/${song.id}/publish`}>Publish…</LinkButton>
        <span className="editor-hint">Uses the saved title, description and tags.</span>
      </div>
    </section>
  )
}
