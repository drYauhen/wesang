import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { Banner, IconButton, Link, MenuItem, MoreMenu, TruncatedText } from '@wesang/ui'
import { ATTENTION_TASKS, type AttentionNotice } from '@wesang/shared'
import { api } from './api'
import { setAttention, useAttention } from './attentionStore'
import { ConfirmModal } from './ConfirmModal'

// Attention (docs/admin.md → Attention): what should have happened by now and did not — a late store, a HyperFollow
// page missing or unfinished, a page gone. Unlike the publishing reminder it has no ×: it stays until fixed (the line
// goes by itself) or marked known (⋯, kept on the server, so agents see it too). It can be folded to its title, in
// this browser. Asked again on every page change, when the tab comes back into focus, and whenever a song's page asks
// (attentionStore.ts: one copy for both).

const FOLDED_KEY = 'ws-admin:attention-folded'

function readFolded(): boolean {
  try {
    return localStorage.getItem(FOLDED_KEY) === '1'
  } catch {
    return false
  }
}

function writeFolded(folded: boolean) {
  try {
    localStorage.setItem(FOLDED_KEY, folded ? '1' : '0')
  } catch {
    // No storage: folded for this page view only.
  }
}

export function AttentionBar() {
  const { pathname } = useLocation()
  const [version, setVersion] = useState(0)
  const notices = useAttention([pathname, version])
  const [folded, setFolded] = useState(readFolded)
  const [marking, setMarking] = useState<AttentionNotice | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const again = () => document.visibilityState === 'visible' && setVersion((value) => value + 1)
    document.addEventListener('visibilitychange', again)
    return () => document.removeEventListener('visibilitychange', again)
  }, [])

  if (!notices || notices.length === 0) return null
  const undated = notices.filter((notice) => notice.kind === 'no-date')
  const tasks = notices.filter((notice) => ATTENTION_TASKS.includes(notice.kind))
  const broken = notices.filter((notice) => notice.kind !== 'no-date' && !ATTENTION_TASKS.includes(notice.kind))
  // Problems first, then the tasks (something can be done now), each line the same.
  const problems = [...broken, ...tasks]

  const toggle = () => {
    writeFolded(!folded)
    setFolded(!folded)
  }

  async function markKnown(notice: AttentionNotice) {
    setError(null)
    try {
      setAttention((await api.markAttentionKnown(notice.keys)).notices)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not mark it known.')
    }
  }

  const title = (
    <span className="attention-bar-title">
      {problems.length > 0 ? `Attention · ${problems.length}` : `No submission day · ${undated.length}`}
      <IconButton aria-label={folded ? 'Show the list' : 'Fold the list'} aria-expanded={!folded} onPress={toggle} className="attention-bar-toggle">
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" className="attention-bar-chevron" data-folded={folded || undefined}>
          <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </IconButton>
    </span>
  )

  return (
    <>
      <Banner className="attention-bar" variant={broken.length > 0 ? 'critical' : tasks.length > 0 ? 'warning' : 'info'} title={title}>
        {!folded && (
          <>
            {problems.length > 0 && (
              <ul className="attention-bar-list">
                {problems.map((notice) => (
                  <li key={notice.keys.join(' ')} className="attention-bar-item" data-task={ATTENTION_TASKS.includes(notice.kind) || undefined}>
                    <Link href={`/items/${notice.songId}`} className="attention-bar-song">
                      <TruncatedText>{notice.title || '(untitled)'}</TruncatedText>
                    </Link>
                    <span className="attention-bar-message">{notice.message}</span>
                    <MoreMenu aria-label={`${notice.title}: actions`} onAction={(key) => key === 'known' && setMarking(notice)}>
                      <MenuItem id="known" textValue="Known, don't show">
                        Known, don’t show…
                      </MenuItem>
                    </MoreMenu>
                  </li>
                ))}
              </ul>
            )}
            {undated.length > 0 && (
              <p className="attention-bar-quiet">
                {problems.length > 0 ? 'No submission day (release.submittedOn in the package): ' : ''}
                {undated.map((notice, index) => (
                  <span key={notice.songId}>
                    {index > 0 && ', '}
                    <Link variant="inline" href={`/items/${notice.songId}`} className="attention-bar-quiet-song">
                      {notice.title || '(untitled)'}
                    </Link>
                  </span>
                ))}
                {problems.length > 0 ? '.' : ': write release.submittedOn in the package, so a late store can be noticed.'}
              </p>
            )}
            {error && (
              <p className="editor-error" role="alert">
                {error}
              </p>
            )}
          </>
        )}
      </Banner>
      <ConfirmModal
        title="Known, don’t show?"
        isOpen={marking !== null}
        onOpenChange={(open) => !open && setMarking(null)}
        action="Don’t show"
        onConfirm={() => marking && void markKnown(marking)}
      >
        {marking ? `“${marking.title}: ${marking.message}” is not shown again, here or to the agents. Use it when this is expected (a store that will not get the song); Settings → Attention shows it again.` : ''}
      </ConfirmModal>
    </>
  )
}
