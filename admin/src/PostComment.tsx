import { useState } from 'react'
import { Button, Select, TextField } from '@wesang/ui'
import { COMMENT_API_PLATFORMS, COMMENT_BY_LABELS, COMMENT_MAX_CHARS, commentLimit, commentPreview, distributionPlatform, type AdminItem, type Post } from '@wesang/shared'
import { api } from './api'
import { CopyButton } from './platformFields'

interface PostCommentProps {
  song: AdminItem
  post: Post
  /** The song's posts: where each comment is already used. */
  posts: Post[]
  onPostChange: (post: Post) => void
}

const OWN = 'own'
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

/**
 * The post's first comment: one of the song's (We Sang → Comments), edited for it if needed, saved at once. Eugene
 * posts and pins it (Copy), or the app posts it where it can (YouTube, Instagram, Facebook); pinning has no API. Mark it posted where the
 * app cannot see it (TikTok); on YouTube, Instagram and Facebook the daily pass finds the account's own comment by itself.
 */
export function PostComment({ song, post, posts, onPostChange }: PostCommentProps) {
  const spec = distributionPlatform(post.platform)
  const label = spec?.label ?? post.platform
  const [text, setText] = useState(post.comment ?? '')
  const [error, setError] = useState<string | null>(null)
  const [isBusy, setBusy] = useState(false)
  const limit = Math.min(COMMENT_MAX_CHARS, commentLimit(post.platform) ?? COMMENT_MAX_CHARS)
  const saved = post.comment ?? ''
  const isDirty = text.trim() !== saved
  const canSend = COMMENT_API_PLATFORMS.includes(post.platform) && post.status === 'published'

  const usedOn = (comment: string) =>
    posts
      .filter((other) => other.id !== post.id && other.comment?.trim() === comment.trim())
      .map((other) => `${distributionPlatform(other.platform)?.label ?? other.platform}${other.label ? ` “${other.label}”` : ''}`)
  const options = [
    ...song.comments.map((comment, index) => {
      const used = usedOn(comment)
      return { id: String(index), label: `${commentPreview(comment)}${used.length > 0 ? ` — used: ${used.join(', ')}` : ''}` }
    }),
    { id: OWN, label: song.comments.length > 0 ? 'Its own text' : 'Its own text (the song has no comments yet)' },
  ]
  const chosen = song.comments.findIndex((comment) => comment.trim() === text.trim())

  async function run(action: () => Promise<{ comment: string | null; commentState: Post['commentState'] }>) {
    setBusy(true)
    setError(null)
    try {
      const next = await action()
      setText(next.comment ?? '')
      onPostChange({ ...post, ...next })
    } catch (cause) {
      setError((cause as { fields?: Record<string, string> }).fields?.comment ?? (cause instanceof Error ? cause.message : 'Could not save.'))
    } finally {
      setBusy(false)
    }
  }

  const state = post.commentState
  const status = state
    ? `On ${label} since ${day(state.at)} (${COMMENT_BY_LABELS[state.by]}). Pin it there if you have not.`
    : post.status === 'published'
      ? `Not on ${label} yet, as far as the app knows.${COMMENT_API_PLATFORMS.includes(post.platform) ? ' Posted by hand, it is found the next morning.' : ''}`
      : 'Choose it now; it goes under the post once the post is public.'

  return (
    <fieldset className="post-comment">
      <legend className="field-group-legend">First comment</legend>
      <Select
        label="From the song’s comments"
        description="Its first words; where it is already used. Edit the text below for this post."
        options={options}
        value={chosen >= 0 ? String(chosen) : OWN}
        onChange={(id) => {
          if (id !== OWN) setText(song.comments[Number(id)] ?? '')
        }}
        isDisabled={isBusy}
      />
      <TextField
        name="postComment"
        label="Comment"
        multiline
        value={text}
        onChange={(next) => {
          setText(next)
          setError(null)
        }}
        description={`${text.trim().length}${commentLimit(post.platform) ? ` of ${limit}` : ''} characters. Saved apart from the post’s text.`}
        validate={(value) => (value.trim().length > limit ? `At most ${limit} characters here.` : (error ?? null))}
      />
      <div className="editor-actions">
        <Button onPress={() => void run(() => api.savePostComment(song.id, post.id, text.trim() || null))} isDisabled={isBusy || !isDirty || text.trim().length > limit}>
          Save comment
        </Button>
        {saved && <CopyButton text={saved} label="Copy" />}
        {canSend && !state && saved && !isDirty && (
          <Button variant="secondary" onPress={() => void run(() => api.sendPostComment(song.id, post.id))} isDisabled={isBusy}>
            Post on {label}
          </Button>
        )}
        {post.status === 'published' &&
          (state ? (
            state.by === 'hand' && (
              <Button variant="secondary" onPress={() => void run(() => api.markPostComment(song.id, post.id, false))} isDisabled={isBusy}>
                Not posted after all
              </Button>
            )
          ) : (
            <Button variant="secondary" onPress={() => void run(() => api.markPostComment(song.id, post.id, true))} isDisabled={isBusy}>
              Mark as posted
            </Button>
          ))}
      </div>
      <p className="editor-hint" role="status">
        {status}
      </p>
    </fieldset>
  )
}
