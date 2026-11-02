import { useEffect, useRef, useState } from 'react'
import { Button, Modal, ProgressBar, ToggleButton, ToggleButtonGroup } from '@wesang/ui'
import type { LinkPage, LinkPlatformSpec, PostCheck } from '@wesang/shared'
import { api, titleOf, type AdminItem } from './api'

/** Between two pages: the platform is asked by a person's pace, not a crawler's. */
const PAUSE_MS = 4000

const MARKS: Record<PostCheck['state'], string> = { ok: '✓', changed: '≠', missing: '✕', 'other-account': '⚠', waiting: '…', unchecked: '–' }

type Which = 'unfinished' | 'all'
interface Row {
  page: LinkPage
  check: PostCheck | { error: string }
}

interface LinkPagesCheckProps {
  spec: LinkPlatformSpec
  items: AdminItem[]
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  /** After a run: what the checks changed (visibility) is read again. */
  onChecked: () => void
}

/**
 * Checks a read link platform's pages (HyperFollow) by request, one at a time from here with a pause: the unfinished
 * ones (no video or no bio yet) or all, complete ones included (those are checked only this way). Stops when asked,
 * or when the platform turns us away, and says how far it got.
 */
export function LinkPagesCheck({ spec, items, isOpen, onOpenChange, onChecked }: LinkPagesCheckProps) {
  const [pages, setPages] = useState<LinkPage[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [which, setWhich] = useState<Which>('unfinished')
  const [rows, setRows] = useState<Row[]>([])
  const [isRunning, setRunning] = useState(false)
  const [ending, setEnding] = useState<string | null>(null)
  const stopped = useRef(false)

  // Mounted while open (see ItemsPage): each opening starts afresh.
  useEffect(() => {
    let current = true
    api
      .linkPages()
      .then((all) => current && setPages(all.filter((page) => page.platform === spec.id)))
      .catch((error: Error) => current && setLoadError(error.message))
    return () => {
      current = false
      stopped.current = true
    }
  }, [spec.id])

  const unfinished = pages?.filter((page) => page.unfinished) ?? []
  const chosen = which === 'all' ? (pages ?? []) : unfinished
  const title = (page: LinkPage) => {
    const item = items.find((candidate) => candidate.id === page.itemId)
    return item ? titleOf(item) : 'A song'
  }

  async function run() {
    stopped.current = false
    setRunning(true)
    setRows([])
    setEnding(null)
    const list = chosen
    let done = 0
    for (const page of list) {
      if (stopped.current) {
        setEnding(`Stopped: ${done} of ${list.length} checked.`)
        break
      }
      if (done > 0) await new Promise((resolve) => setTimeout(resolve, PAUSE_MS))
      if (stopped.current) {
        setEnding(`Stopped: ${done} of ${list.length} checked.`)
        break
      }
      const check = await api.checkPost(page.itemId, page.postId).catch((error: Error) => ({ error: error.message }))
      done++
      setRows((previous) => [...previous, { page, check }])
      if ('refused' in check && check.refused) {
        setEnding(`${spec.label} turned us away at “${title(page)}”: ${done - 1} of ${list.length} checked before it. Try again later.`)
        break
      }
    }
    if (done === list.length && !stopped.current) setEnding(`All ${list.length} checked.`)
    setRunning(false)
    onChecked()
  }

  return (
    <Modal title={`Check ${spec.label} pages`} isOpen={isOpen} onOpenChange={onOpenChange}>
      {({ close }) => (
        <div className="link-pages">
          {loadError ? (
            <p className="editor-error" role="alert">
              Could not list the pages: {loadError}
            </p>
          ) : pages === null ? (
            <p className="editor-hint">Listing the pages…</p>
          ) : (
            <>
              <p className="editor-hint">
                Unfinished pages (no video or no bio yet) are also checked once a day, a few at a time. Complete ones only here. One page every {PAUSE_MS / 1000} seconds.
              </p>
              <ToggleButtonGroup
                aria-label="Which pages"
                selectionMode="single"
                disallowEmptySelection
                selectedKeys={[which]}
                onSelectionChange={(keys) => setWhich([...keys][0] as Which)}
                isDisabled={isRunning}
              >
                <ToggleButton id="unfinished">Unfinished ({unfinished.length})</ToggleButton>
                <ToggleButton id="all">All ({pages.length})</ToggleButton>
              </ToggleButtonGroup>
              {(isRunning || rows.length > 0) && (
                <ProgressBar label={`${rows.length} of ${chosen.length}`} value={chosen.length ? (rows.length / chosen.length) * 100 : 100} />
              )}
              {rows.length > 0 && (
                <ul className="link-pages-list">
                  {rows.map(({ page, check }) => (
                    <li key={page.postId} className="link-pages-row">
                      <span className="link-pages-song">{title(page)}</span>
                      <span className="link-pages-result">{'error' in check ? `Could not check: ${check.error}` : [`${MARKS[check.state]} ${check.message}`, ...check.differences].join(' ')}</span>
                    </li>
                  ))}
                </ul>
              )}
              {ending && (
                <p className="editor-hint" role="status">
                  {ending}
                </p>
              )}
            </>
          )}
          <div className="editor-actions">
            {isRunning ? (
              <Button variant="secondary" onPress={() => (stopped.current = true)}>
                Stop
              </Button>
            ) : (
              <Button onPress={() => void run()} isDisabled={pages === null || chosen.length === 0}>
                {rows.length > 0 ? 'Check again' : 'Check'}
              </Button>
            )}
            <Button variant="secondary" onPress={close}>
              Close
            </Button>
          </div>
        </div>
      )}
    </Modal>
  )
}
