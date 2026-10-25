import { BrandIcon } from '@wesang/ui'
import type { Release } from '@wesang/shared'

/** Uploads of a song, newest first, with the status per platform. */
export function ReleaseHistory({ releases }: { releases: Release[] }) {
  if (releases.length === 0) return null
  return (
    <>
      <h2 className="settings-heading">Uploads</h2>
      <ul className="import-list">
        {releases.map((release) => (
          <li key={release.id} className="import-row">
            <span className="import-text">
              <span className="row-title">{new Date(release.createdAt).toLocaleString()}</span>
            </span>
            {release.targets.map((target) => (
              <span key={target.id} className="row-badge" title={target.error ?? undefined}>
                <BrandIcon brand={target.platform} />{' '}
                {target.remoteUrl ? (
                  <a className="row-badge-link" href={target.remoteUrl} target="_blank" rel="noreferrer">
                    {target.status}
                  </a>
                ) : (
                  target.status
                )}
              </span>
            ))}
          </li>
        ))}
      </ul>
    </>
  )
}
