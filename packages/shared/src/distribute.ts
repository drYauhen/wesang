// Distribute: upload one video once and create it on several platforms.
// Platforms are described as data, so the admin form renders their fields and
// limits by itself; adding a platform = a spec here + an adapter in the admin Worker.

import type { PostCommentState } from './comments.ts'
import { isClipKind, type ClipKind } from './clip.ts'
import { HOOK_KIND_ID } from './hooks.ts'
import type { Validation } from './admin.ts'
import type { LinkSource } from './links.ts'
import { requirementsFor } from './requirements.ts'

export type FieldType = 'text' | 'textarea' | 'select' | 'boolean' | 'datetime' | 'seconds'

export interface FieldSpec {
  id: string
  label: string
  type: FieldType
  description?: string
  options?: Array<{ id: string; label: string }>
  default?: string | boolean | null
  required?: boolean
  /** Sent with the upload only: the platform cannot read it back or change it later (hidden when editing a published post). */
  uploadOnly?: boolean
  /** A select whose options come from the connected account (loaded by the admin), not from `options`. */
  optionsFrom?: 'youtubePlaylists'
}

/** Languages offered for a video's metadata and audio (BCP-47, as YouTube takes them); '' = not set. */
export const VIDEO_LANGUAGES: Array<{ id: string; label: string }> = [
  { id: '', label: 'Not set' },
  { id: 'en', label: 'English' },
  { id: 'ru', label: 'Russian' },
  { id: 'uk', label: 'Ukrainian' },
  { id: 'es', label: 'Spanish' },
  { id: 'pt', label: 'Portuguese' },
  { id: 'de', label: 'German' },
  { id: 'fr', label: 'French' },
  { id: 'it', label: 'Italian' },
  { id: 'pl', label: 'Polish' },
  { id: 'ja', label: 'Japanese' },
  { id: 'ko', label: 'Korean' },
  { id: 'zh-Hans', label: 'Chinese (Simplified)' },
  { id: 'zxx', label: 'No linguistic content' },
]

/** How the video reaches the platform. */
export type Delivery =
  /** The browser uploads the file straight to the platform with a short-lived token (no R2, no Worker traffic). */
  | 'browser-direct'
  /** The platform fetches the file from a temporary public R2 URL (deleted afterwards). */
  | 'temporary-url'
  /** The Worker streams the file to the platform in chunks. */
  | 'server-stream'

export interface PlatformSpec {
  /** Same ids as `platforms` / BrandIcon. */
  id: string
  label: string
  status: 'available' | 'planned'
  delivery: Delivery
  /** OAuth flow of the admin Worker: `/api/oauth/<oauth>/start`. */
  oauth?: string
  /** 0 = the platform does not take this field (no limit checked). */
  limits: { title: number; description: number }
  /** How a post's text looks there: a separate title or not, "Description" or "Caption", tags as a field or only as #hashtags inside the text. */
  text: {
    title: boolean
    body: 'Description' | 'Caption'
    tags: 'field' | 'hashtags'
    /** Links in the text open when tapped (else they are plain text: no {links} in the default template). */
    linksClickable: boolean
  }
  /** A published post can still be changed through the API (else its tab is read-only once published). */
  editableAfterPublish: boolean
  /** Platform-only fields, besides the common title / description / tags. */
  fields: FieldSpec[]
  /** Short note shown in the admin (e.g. why it is planned only). */
  note?: string
  /** Platforms whose uploads can wait there before going public (TikTok inbox, Facebook drafts): how the tab says it. */
  sent?: { status: string; next: string; linkExample: string }
  /** Settings only the platform's own app can set (its API takes none of them here): a checklist in the tab. */
  appSteps?: string[]
  /** The account's videos can be listed: a draft finds its video already there (published by hand, or before the app). */
  findable?: boolean
}

/** Title / description limits from the compatibility registry (0 = the platform takes no such field). */
function registryLimits(platform: string): PlatformSpec['limits'] {
  const text = requirementsFor(platform)?.text
  return {
    title: text?.titleChars?.value ?? 0,
    // YouTube counts bytes; checking characters against it is exact for Latin text and lenient for other scripts.
    description: text?.descriptionChars?.value ?? text?.descriptionBytes?.value ?? 0,
  }
}

export const DISTRIBUTION_PLATFORMS: PlatformSpec[] = [
  {
    id: 'youtube',
    label: 'YouTube',
    status: 'available',
    findable: true,
    delivery: 'browser-direct',
    oauth: 'google',
    limits: registryLimits('youtube'),
    // Not in Shorts (since Aug 2023: support.google.com/youtube/answer/13748639) — plain text there, still copyable.
    text: { title: true, body: 'Description', tags: 'field', linksClickable: true },
    editableAfterPublish: true,
    note: 'YouTube decides Short vs. regular video from the file: vertical or square and up to 3 minutes becomes a Short.',
    fields: [
      {
        id: 'privacy',
        label: 'Visibility',
        type: 'select',
        options: [
          { id: 'private', label: 'Private' },
          { id: 'unlisted', label: 'Unlisted' },
          { id: 'public', label: 'Public' },
        ],
        default: 'private',
        required: true,
      },
      {
        id: 'madeForKids',
        label: 'Made for kids',
        type: 'boolean',
        description: 'YouTube requires this answer for every video.',
        default: false,
        required: true,
      },
      {
        id: 'syntheticMedia',
        label: 'Altered or synthetic content',
        type: 'boolean',
        description: 'YouTube’s disclosure for realistic content made or changed with AI.',
        default: true,
      },
      {
        id: 'notifySubscribers',
        label: 'Notify subscribers',
        type: 'boolean',
        description: 'Off for re-uploads and tests. Only at upload.',
        default: true,
        uploadOnly: true,
      },
      {
        id: 'language',
        label: 'Title and description language',
        type: 'select',
        options: VIDEO_LANGUAGES,
        default: '',
      },
      {
        id: 'audioLanguage',
        label: 'Audio language',
        type: 'select',
        options: VIDEO_LANGUAGES,
        description: 'Helps search and automatic captions.',
        default: '',
      },
      {
        id: 'playlistId',
        label: 'Add to playlist',
        type: 'select',
        optionsFrom: 'youtubePlaylists',
        description: 'Right after the upload (50 of the 10,000 daily quota units).',
        default: '',
        uploadOnly: true,
      },
      {
        id: 'categoryId',
        label: 'Category',
        type: 'select',
        options: [
          { id: '10', label: 'Music' },
          { id: '1', label: 'Film & Animation' },
          { id: '24', label: 'Entertainment' },
          { id: '22', label: 'People & Blogs' },
        ],
        default: '10',
        required: true,
      },
      {
        id: 'publishAt',
        label: 'Publish at',
        type: 'datetime',
        description: 'Optional: stays private until then, then goes public.',
        default: null,
      },
    ],
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    status: 'available',
    findable: true,
    delivery: 'server-stream',
    oauth: 'tiktok',
    // Inbox drafts take no metadata: the caption is kept here to copy into the TikTok app.
    limits: registryLimits('tiktok'),
    // Caption links stay plain text (the link in the profile is the way).
    text: { title: false, body: 'Caption', tags: 'hashtags', linksClickable: false },
    editableAfterPublish: false,
    fields: [],
    note: 'Goes to the TikTok inbox as a draft. Add the caption and post it in the TikTok app.',
    sent: { status: 'Draft sent to the TikTok inbox', next: 'Post it in the app.', linkExample: 'https://www.tiktok.com/@…/video/…' },
    appSteps: [
      'Paste the caption (Copy caption above)',
      'More options → turn on “AI-generated content”',
      'Choose the cover',
      'Who can watch: Everyone (only a public post gets its link here automatically)',
      'Comments, Duet, Stitch: as wanted',
    ],
  },
  {
    id: 'instagram',
    label: 'Instagram',
    status: 'available',
    findable: true,
    delivery: 'temporary-url',
    oauth: 'instagram',
    // The caption is the text as it is (hashtags included).
    limits: registryLimits('instagram'),
    // Caption links stay plain text (bio link, link stickers only).
    text: { title: false, body: 'Caption', tags: 'hashtags', linksClickable: false },
    editableAfterPublish: false,
    fields: [
      {
        id: 'shareToFeed',
        label: 'Also show in the main feed',
        type: 'boolean',
        description: 'Off: the Reel shows only on the Reels tab.',
        default: true,
      },
      {
        id: 'aiGenerated',
        label: 'Made with AI',
        type: 'boolean',
        description: 'Instagram’s “AI info” label. Cannot be added or removed after publishing.',
        default: true,
      },
      {
        id: 'commentsEnabled',
        label: 'Allow comments',
        type: 'boolean',
        default: true,
      },
      {
        id: 'audioName',
        label: 'Audio name',
        type: 'text',
        description: 'Shown instead of “Original audio”. Empty: the song’s title. Instagram lets it be renamed only once.',
        default: '',
      },
      {
        id: 'coverAt',
        label: 'Cover frame (seconds)',
        type: 'seconds',
        description: 'The frame used as the cover. Empty: the first frame (Instagram’s default).',
        default: null,
      },
      {
        id: 'collaborators',
        label: 'Collaborators',
        type: 'text',
        description: 'Up to 3 Instagram usernames, comma separated. Each gets an invite; once accepted, the Reel shows on their profile too.',
        default: '',
      },
      {
        id: 'trial',
        label: 'Trial reel',
        type: 'select',
        description: 'Instagram opens trial reels from 200 followers.',
        options: [
          { id: 'off', label: 'No: show it to followers' },
          { id: 'manual', label: 'Trial: non-followers first, I share it with followers' },
          { id: 'performance', label: 'Trial: shared with followers automatically if it does well' },
        ],
        default: 'off',
        required: true,
      },
    ],
    note: 'Publishes a public Reel right away: Instagram has no drafts. Vertical 9:16, 3 s – 15 min.',
  },
  {
    id: 'facebook',
    label: 'Facebook',
    status: 'available',
    delivery: 'temporary-url',
    oauth: 'facebook',
    limits: registryLimits('facebook'),
    // A Reel's description: hashtags inside, links not clickable in the Reels viewer (to confirm on the first posts).
    text: { title: false, body: 'Description', tags: 'hashtags', linksClickable: false },
    editableAfterPublish: false,
    fields: [
      {
        id: 'state',
        label: 'Send as',
        type: 'select',
        options: [
          { id: 'draft', label: 'Draft: publish it yourself in Meta Business Suite' },
          { id: 'scheduled', label: 'Scheduled: public at “Publish at”' },
          { id: 'published', label: 'Public right away' },
        ],
        default: 'draft',
        required: true,
      },
      {
        id: 'publishAt',
        label: 'Publish at',
        type: 'datetime',
        description: 'Only with “Scheduled”: 10 minutes to 29 days ahead.',
        default: null,
      },
      {
        id: 'aiGenerated',
        label: 'Made with AI',
        type: 'boolean',
        description: 'Facebook’s “AI info” label.',
        default: true,
      },
    ],
    note: 'Sends a Reel to the Facebook Page, as a draft unless chosen otherwise. Vertical 9:16, 3–90 s.',
    sent: {
      status: 'Sent to the Facebook Page',
      next: 'Publish it in Meta Business Suite: the check here notices when it is out.',
      linkExample: 'https://www.facebook.com/reel/…',
    },
  },
  {
    id: 'vimeo',
    label: 'Vimeo',
    status: 'planned',
    delivery: 'browser-direct',
    limits: { title: 128, description: 5000 },
    text: { title: true, body: 'Description', tags: 'field', linksClickable: true },
    editableAfterPublish: true,
    fields: [],
  },
]

export function distributionPlatform(id: string): PlatformSpec | undefined {
  return DISTRIBUTION_PLATFORMS.find((platform) => platform.id === id)
}

export type TargetStatus = 'pending' | 'uploading' | 'processing' | 'done' | 'failed'

export interface ReleaseInput {
  title: string
  description: string
  tags: string[]
  /** Platform id → values of its own fields. */
  targets: Record<string, Record<string, string | boolean | null>>
  /** The song the video belongs to: its links go into the descriptions, new links are added to it. */
  itemId: string
  /** Platform id → the post (of that song) this upload is for. */
  posts?: Record<string, string>
}

export interface ReleaseTarget {
  id: string
  platform: string
  /** The post this upload was for (null: older uploads before posts had ids here). */
  postId: string | null
  status: TargetStatus
  options: Record<string, string | boolean | null>
  remoteId: string | null
  remoteUrl: string | null
  error: string | null
  updatedAt: string
}

export interface Release {
  id: string
  title: string
  description: string
  tags: string[]
  itemId: string | null
  createdAt: string
  targets: ReleaseTarget[]
}

export interface Connection {
  platform: string
  /** Account name on the platform, e.g. the channel title. */
  accountName: string | null
  connectedAt: string
}

export type OptionValues = Record<string, string | boolean | null>

/** A platform's own field values (defaults filled in); problems go into `errors` as `<prefix>.<field>`. */
export function checkOptions(spec: PlatformSpec, raw: unknown, prefix: string, errors: Record<string, string>): OptionValues {
  const values = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const out: OptionValues = {}
  for (const field of spec.fields) {
    const value = values[field.id] ?? field.default ?? null
    const key = `${prefix}.${field.id}`
    if (field.type === 'boolean') {
      if (typeof value !== 'boolean') errors[key] = 'Choose yes or no.'
      out[field.id] = value === true
    } else if (field.type === 'select') {
      // Options of the connected account are not known here: any id (or none) passes.
      if (field.optionsFrom ? typeof value !== 'string' : !field.options?.some((option) => option.id === value)) errors[key] = 'Choose an option.'
      out[field.id] = typeof value === 'string' ? value : null
    } else if (field.type === 'seconds') {
      const text = typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : ''
      if (text && !/^\d+(\.\d+)?$/.test(text)) errors[key] = 'Seconds, e.g. 12 or 12.5.'
      out[field.id] = text || null
    } else if (field.type === 'datetime') {
      if (value !== null && (typeof value !== 'string' || Number.isNaN(Date.parse(value)))) errors[key] = 'Use a valid date and time.'
      else if (typeof value === 'string' && Date.parse(value) < Date.now()) errors[key] = 'Choose a time in the future.'
      out[field.id] = typeof value === 'string' ? value : null
    } else {
      if (field.required && (typeof value !== 'string' || !value.trim())) errors[key] = 'Required.'
      out[field.id] = typeof value === 'string' ? value.trim() : null
    }
  }
  return out
}

/**
 * Why a publish with these options is public at once (no draft, no private or
 * scheduled step in between), or null when it is not: the admin asks first.
 */
export function publicAtOnce(platform: string, options: OptionValues): string | null {
  if (platform === 'instagram') return 'Instagram has no drafts: the Reel is public as soon as it is processed, and it cannot be changed afterwards.'
  if (platform === 'youtube' && options.privacy === 'public' && !options.publishAt) return 'Visibility is Public: the video is public as soon as YouTube has processed it.'
  if (platform === 'facebook' && options.state === 'published') return '“Public right away”: the Reel is public on the Page as soon as Facebook has processed it.'
  return null
}

/** Instagram usernames from "a, @b c" → ['a', 'b', 'c']. */
export const instagramCollaborators = (raw: unknown): string[] =>
  typeof raw === 'string' ? raw.split(/[\s,]+/).map((name) => name.replace(/^@/, '')).filter(Boolean) : []

/** Comma-separated text or an array → trimmed, non-empty tags. */
export function parseTags(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',') : []
  return list.filter((tag): tag is string => typeof tag === 'string').map((tag) => tag.trim()).filter(Boolean)
}

export type PostStatus = 'draft' | 'sent' | 'published'

/**
 * What a post shows viewers on its platform. Only `public` is seen by everyone; the rest say why not:
 * unlisted / private / scheduled (YouTube), processing (the platform still takes the file in), inbox (a TikTok
 * draft waiting in the app), draft (a draft on the platform: Facebook), restricted (posted, but not among the
 * public videos: only me / friends, in moderation, or deleted — TikTok cannot tell), gone (deleted there),
 * unsent (our draft: never went out).
 */
export type PostVisibility = 'public' | 'unlisted' | 'private' | 'scheduled' | 'processing' | 'inbox' | 'draft' | 'restricted' | 'gone' | 'unsent'

export const VISIBILITY_LABELS: Record<PostVisibility, string> = {
  public: 'public',
  unlisted: 'unlisted',
  private: 'private',
  scheduled: 'scheduled',
  processing: 'processing',
  inbox: 'in the inbox',
  draft: 'a draft on the platform',
  restricted: 'not public',
  gone: 'deleted',
  unsent: 'not sent (a draft)',
}

/** The values a platform's word may take (stored in `posts.visibility`). */
export const isPostVisibility = (value: unknown): value is PostVisibility => typeof value === 'string' && value in VISIBILITY_LABELS

/**
 * A post's visibility: the platform's last word (`visibility`, from a check or a statistics run) — else what we sent
 * (status and options: YouTube's privacy and publish time, a Facebook draft or schedule, a TikTok draft in the inbox).
 */
export function postVisibility(post: { platform: string; status: PostStatus; options: OptionValues; visibility: PostVisibility | null }): PostVisibility {
  if (post.status === 'draft') return 'unsent'
  if (post.visibility) return post.visibility
  if (post.status === 'sent') {
    if (post.platform === 'tiktok') return 'inbox'
    return post.options.state === 'scheduled' ? 'scheduled' : 'draft'
  }
  if (post.platform === 'youtube') {
    const publishAt = typeof post.options.publishAt === 'string' ? Date.parse(post.options.publishAt) : NaN
    if (publishAt > Date.now()) return 'scheduled'
    return post.options.privacy === 'unlisted' || post.options.privacy === 'private' ? post.options.privacy : 'public'
  }
  return 'public'
}

/** One post of a song, as the songs list needs it (its filters). */
export interface PostReach {
  itemId: string
  postId: string
  platform: string
  visibility: PostVisibility
  /** When the platform last said it; null = what we sent (never checked since). */
  checkedAt: string | null
}

/** A published video's frame and length, as its platform reports them. */
export interface RemoteVideo {
  width: number | null
  height: number | null
  durationSeconds: number | null
}

/** One publication of a song on a platform (a song may have several there): its own text and options, and where it stands. */
export interface Post {
  id: string
  itemId: string
  platform: string
  /** Ours, to tell a platform's posts apart ("Teaser", "Clip v2"); '' = none. */
  label: string
  /** The video that went out (or is chosen), as its file name; null = not known. */
  videoName: string | null
  /** That video among the song's videos (its Drive file id), as chosen for the draft and sent; null = not known. */
  videoFileId: string | null
  /** One of that video's covers (its Drive file id), picked to go with it; null = none (the platform's own frame). */
  coverFileId: string | null
  /** The video as the platform reports it once out (YouTube: frame and length; never changes there); null = not read yet. */
  remoteVideo: RemoteVideo | null
  /** What the clip is (ours): the template's closing line follows it; null = not said (the whole song). */
  clipKind: ClipKind | null
  /** The song's hook in its title: a kind, `none` (NO_HOOK), or null = the song's first hook. */
  hook: string | null
  title: string
  description: string
  tags: string[]
  options: OptionValues
  status: PostStatus
  remoteId: string | null
  remoteUrl: string | null
  publishedAt: string | null
  /** The platform account it went out from (YouTube channel id…); null for older posts until their first check. */
  accountId: string | null
  /** What it shows viewers, as the platform last said; null = not said since it last went out or changed (see postVisibility). */
  visibility: PostVisibility | null
  visibilityCheckedAt: string | null
  /** How its link got here. */
  source: LinkSource
  /** Who added it, where known (a link pasted in the admin, an agent's package entry). */
  addedBy: string | null
  /** Its first comment as chosen from the song's (and edited for it); null = none chosen. */
  comment: string | null
  /** That comment on the platform, as far as the app knows; null = not there. */
  commentState: PostCommentState | null
  createdAt: string
  updatedAt: string
}

/**
 * A post compared with the platform:
 *   ok            — there, on the connected account, as we have it
 *   changed       — there, but differs (see `differences`)
 *   missing       — not there (deleted, or private on another account)
 *   other-account — went out from / lives on another account than the connected one
 *   waiting       — sent, not out yet (a TikTok draft still in the inbox, or posted but not public)
 *   unchecked     — cannot be checked (not connected, no id stored)
 */
export interface PostCheck {
  state: 'ok' | 'changed' | 'missing' | 'other-account' | 'waiting' | 'unchecked'
  message: string
  differences: string[]
  checkedAt: string
  /** The check changed the post (a TikTok draft found posted: now published, with its link). */
  post?: Post
  /** What the platform said about the post's visibility (stored with the post); absent = it could not tell. */
  visibility?: PostVisibility
  /** A link platform turned us away (403, 429): a batch of checks stops here. */
  refused?: boolean
}

export interface PostInput {
  title: string
  description: string
  tags: string[]
  options: OptionValues
  /** Saved with a draft when given. */
  label?: string
  videoName?: string | null
  videoFileId?: string | null
  coverFileId?: string | null
  clipKind?: ClipKind | null
  hook?: string | null
}

export const POST_LABEL_MAX = 40

/** The platforms a post's video cover goes to (Instagram: at publish, `cover_url`). YouTube and Facebook take one too, not built yet; TikTok takes none. */
export const VIDEO_COVER_PLATFORMS: ReadonlySet<string> = new Set(['instagram'])

/** A post's text and options as saved (a draft may be incomplete: completeness is checked on publish). */
export function validatePostInput(platform: string, raw: unknown): Validation<PostInput> {
  const spec = distributionPlatform(platform)
  if (!spec) return { ok: false, errors: { platform: 'Unknown platform.' } }
  const data = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const errors: Record<string, string> = {}
  const title = spec.text.title && typeof data.title === 'string' ? data.title.trim() : ''
  const description = typeof data.description === 'string' ? data.description.trim() : ''
  const tags = parseTags(data.tags)
  if (spec.limits.title && title.length > spec.limits.title) errors.title = `At most ${spec.limits.title} characters.`
  if (spec.limits.description && description.length > spec.limits.description) errors.description = `At most ${spec.limits.description} characters.`
  // Lenient on drafts: a missing choice is only an error when publishing.
  const optionErrors: Record<string, string> = {}
  const options = checkOptions(spec, data.options, 'options', optionErrors)
  const label = typeof data.label === 'string' ? data.label.trim() : undefined
  if (label && label.length > POST_LABEL_MAX) errors.label = `At most ${POST_LABEL_MAX} characters.`
  const videoName = typeof data.videoName === 'string' ? data.videoName.slice(0, 300) : data.videoName === null ? null : undefined
  const videoFileId = typeof data.videoFileId === 'string' ? data.videoFileId.slice(0, 200) : data.videoFileId === null ? null : undefined
  const coverFileId = typeof data.coverFileId === 'string' ? data.coverFileId.slice(0, 200) : data.coverFileId === null ? null : undefined
  const clipKind = isClipKind(data.clipKind) ? data.clipKind : data.clipKind === null ? null : undefined
  if (data.clipKind !== undefined && clipKind === undefined) errors.clipKind = 'Unknown kind of clip.'
  // A kind, or `none` (no hook); null = the song's first.
  const hook = typeof data.hook === 'string' && HOOK_KIND_ID.test(data.hook) ? data.hook : data.hook === null ? null : undefined
  if (data.hook !== undefined && hook === undefined) errors.hook = 'Unknown hook.'
  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return { ok: true, value: { title, description, tags, options, label, videoName, videoFileId, coverFileId, clipKind, hook } }
}

/**
 * Checks the common fields against every chosen platform's limits and each
 * platform's own fields. Error keys: `title`, `targets.youtube.privacy`, …
 */
export function validateRelease(raw: unknown): Validation<ReleaseInput> {
  const data = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const errors: Record<string, string> = {}
  const title = typeof data.title === 'string' ? data.title.trim() : ''
  const description = typeof data.description === 'string' ? data.description.trim() : ''
  const tags = parseTags(data.tags)
  const rawTargets = (typeof data.targets === 'object' && data.targets !== null ? data.targets : {}) as Record<string, unknown>

  if (!title) errors.title = 'Title is required.'
  const targets: ReleaseInput['targets'] = {}
  const ids = Object.keys(rawTargets)
  if (ids.length === 0) errors.targets = 'Choose at least one platform.'

  for (const id of ids) {
    const spec = distributionPlatform(id)
    if (!spec || spec.status !== 'available') {
      errors[`targets.${id}`] = 'This platform is not available yet.'
      continue
    }
    if (spec.limits.title && title.length > spec.limits.title) errors.title = `${spec.label}: at most ${spec.limits.title} characters.`
    if (spec.limits.description && description.length > spec.limits.description) errors.description = `${spec.label}: at most ${spec.limits.description} characters.`

    targets[id] = checkOptions(spec, rawTargets[id], `targets.${id}`, errors)
  }

  // YouTube: a scheduled publish only works for private videos.
  if (targets.youtube?.publishAt && targets.youtube.privacy !== 'private') {
    errors['targets.youtube.publishAt'] = 'Scheduling needs visibility "Private".'
  }

  // Facebook: a schedule is 10 minutes to 29 days ahead, and only with "Scheduled".
  const facebook = targets.facebook
  if (facebook) {
    const at = typeof facebook.publishAt === 'string' ? Date.parse(facebook.publishAt) : null
    if (facebook.state === 'scheduled' && at === null) errors['targets.facebook.publishAt'] = 'Choose when it goes public.'
    else if (facebook.state !== 'scheduled' && at !== null) errors['targets.facebook.publishAt'] = 'Only with “Scheduled”: clear it, or choose Scheduled.'
    else if (at !== null && (at < Date.now() + 10 * 60_000 || at > Date.now() + 29 * 86_400_000)) {
      errors['targets.facebook.publishAt'] = 'Between 10 minutes and 29 days from now.'
    }
  }

  // Instagram: the caption is the text as it is.
  // Hashtag limits from the registry (Instagram 5, YouTube 60 — over that YouTube ignores them all).
  const hashtagCount = (description.match(/(^|\s)#[\p{L}\p{N}_]/gu) ?? []).length
  for (const platform of Object.keys(targets)) {
    const limit = requirementsFor(platform)?.text.hashtags?.value
    if (limit !== undefined && hashtagCount > limit) errors.description = `${distributionPlatform(platform)?.label ?? platform}: at most ${limit} hashtags.`
  }
  if (targets.instagram && instagramCollaborators(targets.instagram.collaborators).length > 3) errors['targets.instagram.collaborators'] = 'At most 3 collaborators.'

  const itemId = typeof data.itemId === 'string' ? data.itemId : ''
  if (!itemId) errors.itemId = 'A release belongs to a song.'
  const rawPosts = (typeof data.posts === 'object' && data.posts !== null ? data.posts : {}) as Record<string, unknown>
  const posts = Object.fromEntries(Object.entries(rawPosts).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[0] in targets))

  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return { ok: true, value: { title, description, tags, targets, itemId, posts } }
}

/** A video on the platform that may be a post published there by hand (Find on the platform, a draft or sent tab). */
export interface PostCandidate {
  remoteId: string
  url: string
  /** Its title, or its caption's first line where the platform has no title. */
  title: string
  caption: string
  /** YYYY-MM-DD. */
  publishedAt: string | null
  thumbnailUrl: string | null
  durationSeconds: number | null
  /** As the platform says it (YouTube's private / unlisted / public), when it lists more than public videos. */
  privacy: string | null
  /** Its title or caption has the song's title. */
  byTitle: boolean
}
