import { useState } from 'react'
import { BrandIcon, SortableList } from '@wesang/ui'
import { api, type Platform } from './api'

interface PlatformOrderBlockProps {
  platforms: Platform[]
  onPlatformsChange: (platforms: Platform[]) => void
}

/** Settings block: the global platform priority. */
export function PlatformOrderBlock({ platforms, onPlatformsChange }: PlatformOrderBlockProps) {
  const [error, setError] = useState<string | null>(null)

  async function reorder(next: Platform[]) {
    const previous = platforms
    onPlatformsChange(next.map((platform, sortOrder) => ({ ...platform, sortOrder })))
    try {
      await api.reorderPlatforms(next.map((platform) => platform.id))
      setError(null)
    } catch {
      onPlatformsChange(previous)
      setError('Could not save the new order.')
    }
  }

  return (
    <>
      <h2 className="settings-heading">Platform order</h2>
      <p className="editor-hint">
        Global priority: the first platform a song has a link for is its default button on the site.
      </p>
      {error && <p className="editor-error" role="alert">{error}</p>}
      <SortableList className="platform-order" aria-label="Platform priority" items={platforms} getTextValue={(p) => p.label} onReorder={reorder}>
        {(platform) => (
          <>
            <BrandIcon brand={platform.id} />
            <span className="row-title">{platform.label}</span>
          </>
        )}
      </SortableList>
    </>
  )
}
