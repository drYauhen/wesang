// First comments (docs/publishing.md → Comments): a song keeps a list of them, as many as it needs, discussed with
// Eugene before they are written (media-kit/app/contract.md). Each post picks one; Eugene posts and pins it (pinning
// has no API on any platform), or the app posts it where it can (YouTube).

import { requirementsFor } from './requirements.ts'

/** Comments per song (the package's song.comments and the We Sang tab). */
export const COMMENTS_MAX = 20
/** One comment's length in the song; each platform's own limit is checked on the post (commentLimit). */
export const COMMENT_MAX_CHARS = 2000


/** Errors at `<path>` (the list) or `<path>.<index>` (one comment). */
export function commentErrors(raw: unknown, path: string): Record<string, string> {
  if (!Array.isArray(raw)) return { [path]: 'A list of texts expected.' }
  const errors: Record<string, string> = {}
  if (raw.length > COMMENTS_MAX) errors[path] = `At most ${COMMENTS_MAX} comments.`
  raw.forEach((comment, index) => {
    if (typeof comment !== 'string' || !comment.trim()) errors[`${path}.${index}`] = 'Write the comment, or remove it.'
    else if (comment.trim().length > COMMENT_MAX_CHARS) errors[`${path}.${index}`] = `At most ${COMMENT_MAX_CHARS} characters.`
  })
  return errors
}

/** Trimmed, empty and repeated ones left out (checked first: commentErrors). */
export const cleanComments = (comments: string[]): string[] => [...new Set(comments.map((comment) => comment.trim()).filter(Boolean))]

/** The comments as stored (items.comments): a JSON list, or NULL. */
export const parseComments = (raw: string | null): string[] => {
  if (!raw) return []
  const parsed = JSON.parse(raw) as unknown
  return Array.isArray(parsed) ? parsed.filter((comment): comment is string => typeof comment === 'string') : []
}

/** A comment's first words, to tell it apart in a list. */
export function commentPreview(text: string, words = 8): string {
  const all = text.trim().split(/\s+/)
  return all.length > words ? `${all.slice(0, words).join(' ')}…` : all.join(' ')
}

/** The platform's limit on a comment's length (the registry), or null when it is not known. */
export const commentLimit = (platform: string): number | null => requirementsFor(platform)?.text.commentChars?.value ?? null

/** How the app knows the post's comment is on the platform. */
export type CommentBy = 'app' | 'found' | 'hand'

export const COMMENT_BY_LABELS: Record<CommentBy, string> = { app: 'posted by the app', found: 'found on the platform', hand: 'marked by hand' }

export const isCommentBy = (value: unknown): value is CommentBy => typeof value === 'string' && value in COMMENT_BY_LABELS

/** A post's comment on the platform; null = not there (as far as the app knows). */
export interface PostCommentState {
  /** Its id on the platform; null when only marked by hand. */
  id: string | null
  at: string
  by: CommentBy
}

/** Platforms whose own comment the app can find among a post's comments (and post itself). */
export const COMMENT_API_PLATFORMS = ['youtube', 'instagram', 'facebook']

export const postCommentState = (row: { comment_id: string | null; comment_at: string | null; comment_by: string | null }): PostCommentState | null =>
  row.comment_at ? { id: row.comment_id, at: row.comment_at, by: isCommentBy(row.comment_by) ? row.comment_by : 'hand' } : null


