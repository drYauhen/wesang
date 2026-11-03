import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { Banner, IconButton, Link, MenuItem, MoreMenu, TruncatedText } from '@wesang/ui'
import type { AttentionNotice } from '@wesang/shared'
import { api } from './api'
import { ConfirmModal } from './ConfirmModal'

// Attention (docs/admin.md → Attention): what should have happened by now and did not — a late store, a HyperFollow
// page missing or unfinished, a page gone. Unlike the publishing reminder it has no ×: it stays until fixed (the line
// goes by itself) or marked known (⋯, kept on the server, so agents see it too). It can be folded to its title, in
// this browser. Asked again on every page change and when the tab comes back into focus.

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
  const [notices, setNotices] = useState<AttentionNotice[] | null>(null)
  const [version, setVersion] = useState(0)
  const [folded, setFolded] = useState(readFolded)
  const [marking, setMarking] = useState<AttentionNotice | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let current = true
    api
      .attention()
      .then((response) => current && setNotices(response.notices))
      // What cannot be computed is just not shown.
      .catch(() => undefined)
    return () => {
      current = false
    }
  }, [pathname, version])

  useEffect(() => {
    const again = () => document.visibilityState === 'visible' && setVersion((value) => value + 1)
    document.addEventListener('visibilitychange', again)
    return () => document.removeEventListener('visibilitychange', again)
  }, [])

  if (!notices || notices.length === 0) return null
  const problems = notices.filter((notice) => notice.kind !== 'no-date')
  const undated = notices.filter((notice) => notice.kind === 'no-date')

  const toggle = () => {
    writeFolded(!folded)
    setFolded(!folded)
  }

  async function markKnown(notice: AttentionNotice) {
    setError(null)
    try {
      setNotices((await api.markAttentionKnown(notice.keys)).notices)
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
      <Banner className="attention-bar" variant={problems.length > 0 ? 'critical' : 'info'} title={title}>
        {!folded && (
          <>
            {problems.length > 0 && (
              <ul className="attention-bar-list">
                {problems.map((notice) => (
                  <li key={notice.keys.join(' ')} className="attention-bar-item">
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
            {problems.length > 0 && undated.length > 0 && (
              <p className="attention-bar-quiet">No submission day (release.submittedOn in the package): {undated.map((notice) => notice.title).join(', ')}.</p>
            )}
            {problems.length === 0 && <p className="attention-bar-quiet">{undated.map((notice) => notice.title).join(', ')}: write release.submittedOn in the package, so a late store can be noticed.</p>}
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
        {marking ? `“${marking.title}: ${marking.message}” is not shown again, here or to the agents. Use it when this is expected (a store that will not get the song).` : ''}
      </ConfirmModal>
    </>
  )
}
