import { useEffect, useState } from 'react'
import { Button } from '@wesang/ui'
import { api, type StatsStatus } from './api'

const LABELS: Record<string, string> = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram' }

/** Settings → Statistics: the collection of the posts' numbers (twice a day) and its last result. */
export function StatsBlock() {
  const [status, setStatus] = useState<StatsStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isCollecting, setCollecting] = useState(false)

  const load = () =>
    api
      .statsStatus()
      .then(setStatus)
      .catch((cause: Error) => setError(cause.message))

  useEffect(() => {
    void load()
  }, [])

  async function collect() {
    setCollecting(true)
    setError(null)
    try {
      await api.collectStats()
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not collect.')
    } finally {
      setCollecting(false)
    }
  }

  const run = status?.lastRun
  return (
    <>
      <div className="settings-heading-row">
        <h2 className="settings-heading">Statistics</h2>
        <Button variant="secondary" onPress={() => void collect()} isDisabled={isCollecting}>
          {isCollecting ? 'Collecting…' : 'Collect now'}
        </Button>
      </div>
      <p className="editor-hint">
        Twice a day (00:10 and 12:10 UTC) the admin stores each published post's totals; YouTube also gives its numbers per day. The
        history of TikTok and Instagram starts with the first collection.
      </p>
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}
      {status && (
        <div className="drive-status" data-state={run && Object.values(run.summary).every((entry) => !entry.error) ? 'ok' : 'problem'} role="status">
          <span>
            {run
              ? `Last collection ${new Date(run.startedAt).toLocaleString()} (${run.trigger})`
              : 'Nothing collected yet: press Collect now, or wait for the next run.'}
          </span>
          {run &&
            Object.entries(run.summary).map(([platform, entry]) => (
              <span key={platform} className="editor-hint">
                {entry.error ? '⚠' : '✓'} {LABELS[platform] ?? platform}: {entry.collected} of {entry.posts} post{entry.posts === 1 ? '' : 's'}
                {entry.withoutId > 0 && ` · ${entry.withoutId} without a video link (a TikTok draft: Attach to in New song from TikTok)`}
                {entry.error && ` — ${entry.error}`}
              </span>
            ))}
          <span className="editor-hint">
            Stored: {status.stored.snapshots} snapshot{status.stored.snapshots === 1 ? '' : 's'}, {status.stored.days} YouTube day
            {status.stored.days === 1 ? '' : 's'}
            {status.stored.first && ` · since ${new Date(status.stored.first).toLocaleDateString()}`}
          </span>
        </div>
      )}
    </>
  )
}
