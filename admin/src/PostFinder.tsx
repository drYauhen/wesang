import { useEffect, useState } from 'react'
import { Button, Link, Skeleton, TruncatedText } from '@wesang/ui'
import type { Post, PostCandidate } from '@wesang/shared'
import { api } from './api'

interface PostFinderProps {
  post: Post
  label: string
  /** Takes the video: the post becomes published with its link and id. */
  onTake: (candidate: PostCandidate) => Promise<void>
}

const when = (day: string | null) => (day ? new Date(`${day}T12:00:00Z`).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '')

/**
 * A draft or sent post already on the platform (published there by hand, or before the app): the account's videos on
 * no song, the ones with the song's title first; Take it links the post. Asked on mount and with Look again; nothing is
 * taken without a press.
 */
export function PostFinder({ post, label, onTake }: PostFinderProps) {
  const [found, setFound] = useState<{ candidates: PostCandidate[]; note: string | null } | { error: string } | null>(null)
  const [version, setVersion] = useState(0)
  const [taking, setTaking] = useState<string | null>(null)

  useEffect(() => {
    let current = true
    api
      .findPost(post.itemId, post.id)
      .then((result) => current && setFound(result))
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
      <h3 className="link-log-heading">Already on {label}?</h3>
      {found === null ? (
        <Skeleton shape="text" className="post-found-skeleton" />
      ) : 'error' in found ? (
        <p className="editor-hint" data-state="error">
          Could not look on {label}: {found.error} {lookAgain}
        </p>
      ) : found.candidates.length === 0 ? (
        <p className="editor-hint">
          Every video on {label} belongs to a song already.{found.note ? ` ${found.note}` : ''} Not listed: paste its link below. {lookAgain}
        </p>
      ) : (
        <>
          <p className="editor-hint">
            {found.candidates.some((candidate) => candidate.byTitle) ? `Found on ${label}:` : `On ${label}, on no song, none with the song’s title (the newest):`}
            {found.note ? ` ${found.note}` : ''}
          </p>
          <ul className="post-found-list">
            {found.candidates.map((candidate) => (
              <li key={candidate.remoteId} className="post-found-row">
                {candidate.thumbnailUrl ? <img className="post-found-cover" src={candidate.thumbnailUrl} alt="" /> : <span className="post-found-cover" />}
                <span className="post-found-text">
                  <TruncatedText>{candidate.title || '(no caption)'}</TruncatedText>
                  <span className="editor-hint">
                    {when(candidate.publishedAt)}
                    {candidate.durationSeconds ? ` · ${candidate.durationSeconds} s` : ''}
                    {candidate.privacy && candidate.privacy !== 'public' ? ` · ${candidate.privacy}` : ''}
                    {candidate.byTitle ? ' · has the song’s title' : ''} ·{' '}
                    <Link variant="inline" className="post-status-link" href={candidate.url}>
                      Open
                    </Link>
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
