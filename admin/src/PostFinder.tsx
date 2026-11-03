import { useEffect, useState } from 'react'
import { Button, Skeleton, TruncatedText } from '@wesang/ui'
import type { Post, PostCandidate } from '@wesang/shared'
import { api } from './api'

interface PostFinderProps {
  post: Post
  label: string
  /** Takes the video: the post becomes published with its link and id. */
  onTake: (candidate: PostCandidate) => Promise<void>
}

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '')

/**
 * A draft or sent post published on the platform by hand: the account's new videos that may be it, the ones with the
 * song's title in their caption first; Take it links the post. Asked on mount and with Look again; nothing is taken
 * without a press.
 */
export function PostFinder({ post, label, onTake }: PostFinderProps) {
  const [found, setFound] = useState<PostCandidate[] | { error: string } | null>(null)
  const [version, setVersion] = useState(0)
  const [taking, setTaking] = useState<string | null>(null)

  useEffect(() => {
    let current = true
    api
      .findPost(post.itemId, post.id)
      .then((candidates) => current && setFound(candidates))
      .catch((cause: Error) => current && setFound({ error: cause.message }))
    return () => {
      current = false
    }
  }, [post.itemId, post.id, version])

  async function take(candidate: PostCandidate) {
    setTaking(candidate.remoteId)
    try {
      await onTake(candidate)
    } catch (cause) {
      setFound({ error: cause instanceof Error ? cause.message : 'Could not take it.' })
    } finally {
      setTaking(null)
    }
  }

  const lookAgain = (
    <Button
      variant="secondary"
      onPress={() => {
        setFound(null)
        setVersion((value) => value + 1)
      }}
      isDisabled={found === null || taking !== null}
    >
      Look again
    </Button>
  )

  return (
    <div className="post-found" aria-busy={found === null}>
      <h3 className="link-log-heading">Published on {label} by hand?</h3>
      {found === null ? (
        <Skeleton shape="text" className="post-found-skeleton" />
      ) : 'error' in found ? (
        <p className="editor-hint" data-state="error">
          Could not look on {label}: {found.error} {lookAgain}
        </p>
      ) : found.length === 0 ? (
        <p className="editor-hint">
          Nothing new on {label} since this tab (only public videos show; a private one: paste its link). {lookAgain}
        </p>
      ) : (
        <>
          <p className="editor-hint">
            {found.some((candidate) => candidate.byTitle) ? `Found on ${label}:` : `New on ${label} since this tab, none with the song’s title:`}
          </p>
          <ul className="post-found-list">
            {found.map((candidate) => (
              <li key={candidate.remoteId} className="post-found-row">
                {candidate.thumbnailUrl ? <img className="post-found-cover" src={candidate.thumbnailUrl} alt="" /> : <span className="post-found-cover" />}
                <span className="post-found-text">
                  <TruncatedText>{candidate.caption.split('\n')[0] || '(no caption)'}</TruncatedText>
                  <span className="editor-hint">
                    {when(candidate.publishedAt)}
                    {candidate.durationSeconds ? ` · ${candidate.durationSeconds} s` : ''}
                    {candidate.byTitle ? ' · has the song’s title' : ''} ·{' '}
                    <a className="post-status-link" href={candidate.url} target="_blank" rel="noreferrer">
                      Open ↗
                    </a>
                  </span>
                </span>
                <Button variant={candidate.byTitle ? 'primary' : 'secondary'} onPress={() => void take(candidate)} isDisabled={taking !== null}>
                  {taking === candidate.remoteId ? 'Taking…' : 'Take it'}
                </Button>
              </li>
            ))}
          </ul>
          {lookAgain}
        </>
      )}
    </div>
  )
}
