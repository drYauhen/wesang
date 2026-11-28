import { assemblePost, distributionPlatform, fromPackage, isYoutubeShort, songForVideo, validatePostInput, type Post, type PostInput, type SongFields } from '@wesang/shared'
import { loadItem } from '../items.ts'
import { songPosts } from '../posts.ts'
import { readSettings } from '../settings.ts'
import { songPackage } from './songs.ts'

// The agents' load_package (mcp.ts): the song package into the song, then the song into its drafts — Load from the
// package and Refresh drafts of the admin in one. Shown first (planPackageLoad); written on a second call that brings
// the plan's fingerprint (applyPackageLoad), so a yes is always about what was shown. The title is not changed here.

const NOW = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`

type Field = Exclude<keyof SongFields, 'title'>
const FIELDS: Field[] = ['description', 'tags', 'language', 'audioLanguage', 'hooks', 'videoTexts', 'comments', 'profile']

export interface PackageLoadPlan {
  song: string
  /** Of everything below: the write goes ahead only while the app and the package still make the same plan. */
  fingerprint: string
  /** The package's title when it is not the song's: reported, not changed (Eugene renames in the app). */
  titleInPackage: string | null
  /** The song's fields the package changes. */
  fields: Array<{ field: Field; from: unknown; to: unknown }>
  /** The drafts the new song changes (sent and published posts are never touched). */
  drafts: Array<{
    post: string
    platform: string
    name: string
    /** Not as its template made it from the song now: hand edits that the write replaces. */
    handEdited: boolean
    changes: Array<{ field: string; from: unknown; to: unknown }>
  }>
  /** The package's links the app does not have, or has another of (load_package adds the new ones). */
  links: Array<{ platform: string; change: 'new' | 'changed'; url: string | null }>
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

async function fingerprintOf(plan: Omit<PackageLoadPlan, 'fingerprint'>) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(plan)))
  return [...new Uint8Array(digest).slice(0, 8)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

function postChanges(post: Post, next: PostInput) {
  const changes: PackageLoadPlan['drafts'][number]['changes'] = []
  if (post.title !== next.title) changes.push({ field: 'title', from: post.title, to: next.title })
  if (post.description !== next.description) changes.push({ field: 'description', from: post.description, to: next.description })
  if (!same(post.tags, next.tags)) changes.push({ field: 'tags', from: post.tags, to: next.tags })
  for (const key of Object.keys(next.options)) {
    if (!same(post.options[key], next.options[key])) changes.push({ field: `options.${key}`, from: post.options[key] ?? null, to: next.options[key] })
  }
  return changes
}

/** The plan, and what the write needs: the song's new fields and each changing draft's new content. */
async function plan(env: Env, itemId: string): Promise<{ plan: PackageLoadPlan; fields: SongFields; next: Map<string, PostInput> } | string> {
  const read = await songPackage(env, itemId)
  if (!read) return 'No such song.'
  if (!read.folder) return 'The song has no Drive folder.'
  if (!read.package) {
    const errors = read.errors ? Object.entries(read.errors).map(([path, error]) => `${path || '(file)'}: ${error}`) : []
    return errors.length > 0 ? `${read.file?.name ?? 'The package'} cannot be used — ${errors.join('; ')}` : 'The song’s folder has no package.'
  }
  const db = env.DB
  const [song, posts, settings, { results: platforms }, { results: videos }] = await Promise.all([
    loadItem(db, itemId),
    songPosts(db, itemId),
    readSettings(db),
    db.prepare('SELECT id, label FROM platforms').all<{ id: string; label: string }>(),
    db
      .prepare('SELECT file_id, name, path, width, height, duration_ms FROM song_videos WHERE item_id = ?')
      .bind(itemId)
      .all<{ file_id: string; name: string; path: string; width: number | null; height: number | null; duration_ms: number | null }>(),
  ])
  if (!song) return 'No such song.'
  const labels = Object.fromEntries(platforms.map((platform) => [platform.id, platform.label]))

  const current: SongFields = {
    title: song.title,
    description: song.description,
    tags: song.tags,
    language: song.language ?? null,
    audioLanguage: song.audioLanguage ?? null,
    hooks: song.hooks ?? [],
    videoTexts: song.videoTexts ?? [],
    comments: song.comments ?? [],
    profile: song.profile ?? null,
  }
  const fields = { ...fromPackage(read.package, current), title: song.title }
  const nextSong = { ...song, ...fields }

  // A YouTube draft whose video is a Short is filled from the Shorts template (as Refresh drafts does).
  const isShort = (post: Post) => {
    if (post.platform !== 'youtube') return false
    const video = videos.find((entry) => entry.file_id === post.videoFileId) ?? videos.find((entry) => (entry.path ? `${entry.path}/${entry.name}` : entry.name) === post.videoName)
    return video !== undefined && isYoutubeShort({ name: video.name, width: video.width, height: video.height, durationSeconds: video.duration_ms === null ? null : video.duration_ms / 1000 }) === true
  }
  const next = new Map<string, PostInput>()
  const drafts: PackageLoadPlan['drafts'] = []
  for (const post of posts) {
    const spec = distributionPlatform(post.platform)
    if (post.status !== 'draft' || spec?.status !== 'available') continue
    const made = (from: typeof song) =>
      assemblePost({ song: songForVideo(from, post.videoName), platform: post.platform, settings, labels, currentOptions: post.options, short: isShort(post), clipKind: post.clipKind, hook: post.hook })
    const after = made(nextSong)
    const changes = postChanges(post, after)
    if (changes.length === 0) continue
    const before = made(song)
    const onPlatform = posts.filter((entry) => entry.platform === post.platform)
    drafts.push({
      post: post.id,
      platform: post.platform,
      name: onPlatform.length > 1 ? `${spec.label} · ${post.label || post.id.slice(0, 8)}` : spec.label,
      handEdited: post.title !== before.title || post.description !== before.description || !same(post.tags, before.tags),
      changes,
    })
    next.set(post.id, after)
  }

  const shown: Omit<PackageLoadPlan, 'fingerprint'> = {
    song: song.title,
    titleInPackage: read.package.song.title !== song.title ? read.package.song.title : null,
    fields: FIELDS.filter((field) => !same(current[field], fields[field])).map((field) => ({ field, from: current[field], to: fields[field] })),
    drafts,
    links: (read.links ?? []).flatMap((link) => (link.change === 'new' || link.change === 'changed' ? [{ platform: link.platform, change: link.change, url: link.url ?? null }] : [])),
  }
  return { plan: { ...shown, fingerprint: await fingerprintOf(shown) }, fields, next }
}

export async function planPackageLoad(env: Env, itemId: string): Promise<PackageLoadPlan | string> {
  const made = await plan(env, itemId)
  return typeof made === 'string' ? made : made.plan
}

/**
 * Writes what planPackageLoad showed, when it still makes the same plan: the song's fields, then the drafts but the
 * kept ones (`keep`: a post id, a platform or a draft's name). The links are the caller's (applyPackageLinks).
 */
export async function applyPackageLoad(
  env: Env,
  itemId: string,
  fingerprint: string,
  keep: string[],
  by: string,
): Promise<{ ok: true; plan: PackageLoadPlan; drafts: string[]; kept: string[]; refused: string[] } | { ok: false; error: string }> {
  const made = await plan(env, itemId)
  if (typeof made === 'string') return { ok: false, error: made }
  if (made.plan.fingerprint !== fingerprint) return { ok: false, error: 'The song, its drafts or its package changed since it was shown: show it again (without apply), then ask again.' }
  const db = env.DB
  const { fields } = made
  if (made.plan.fields.length > 0) {
    await db
      .prepare(`UPDATE items SET description = ?, tags = ?, language = ?, audio_language = ?, hooks = ?, video_texts = ?, comments = ?, profile = ?, updated_at = ${NOW} WHERE id = ?`)
      .bind(
        fields.description,
        JSON.stringify(fields.tags),
        fields.language,
        fields.audioLanguage,
        fields.hooks.length > 0 ? JSON.stringify(fields.hooks) : null,
        fields.videoTexts.length > 0 ? JSON.stringify(fields.videoTexts) : null,
        fields.comments.length > 0 ? JSON.stringify(fields.comments) : null,
        fields.profile,
        itemId,
      )
      .run()
  }
  const kept = (draft: PackageLoadPlan['drafts'][number]) => keep.some((entry) => [draft.post, draft.platform, draft.name.toLowerCase()].includes(entry.toLowerCase()))
  const written: string[] = []
  const refused: string[] = []
  for (const draft of made.plan.drafts) {
    if (kept(draft)) continue
    const input = validatePostInput(draft.platform, made.next.get(draft.post))
    if (!input.ok) {
      refused.push(`${draft.name}: ${Object.values(input.errors).join(' ')}`)
      continue
    }
    const { title, description, tags, options } = input.value
    await db
      .prepare(`UPDATE posts SET title = ?, description = ?, tags = ?, options = ?, updated_at = ${NOW} WHERE id = ? AND status = 'draft'`)
      .bind(title, description, JSON.stringify(tags), JSON.stringify(options), draft.post)
      .run()
    written.push(draft.name)
  }
  console.log(JSON.stringify({ message: 'Package loaded', item: itemId, fields: made.plan.fields.map((field) => field.field), drafts: written, by }))
  return { ok: true, plan: made.plan, drafts: written, kept: made.plan.drafts.filter(kept).map((draft) => draft.name), refused }
}
