// Attention: what should have happened by now and did not (docs/briefs/2026-11-03-something-wrong.md). Unlike the
// publishing reminder (a nudge), each notice is something broken: a store late after the release was submitted, a
// HyperFollow page still missing or unfinished, a link page gone. One kind is a task, not a problem: page-ready — all a
// finished HyperFollow page needs is there (every store, a public YouTube video, a description for the bio), the page
// is not finished yet: time to finish it. Computed here from what the app knows, so the
// admin's bar, songs.json and the agents' song_status say the same. A notice goes by itself once fixed, or when
// Eugene marks it known (by its keys, kept on the server).

import type { ReleaseCheck } from './admin.ts'
import { LINK_PLATFORMS, linkPlatform, isCompletePage, type PageReading } from './links.ts'
import { COMMENT_API_PLATFORMS } from './comments.ts'
import { PLAYLIST_ROLES, type PlaylistGap } from './playlists.ts'

export interface AttentionSettings {
  /** Days after the release was submitted before a missing store or page is a problem. */
  graceDays: number
}

export const DEFAULT_ATTENTION: AttentionSettings = { graceDays: 5 }
export const ATTENTION_GRACE_MAX = 90

/** Stored or sent values checked; a bad one is an error at `attention.<field>`. */
export function attentionFrom(raw: unknown, errors: Record<string, string>): AttentionSettings {
  const given = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof AttentionSettings, unknown>>
  const days = given.graceDays
  if (days === undefined) return { ...DEFAULT_ATTENTION }
  if (typeof days === 'number' && Number.isInteger(days) && days >= 1 && days <= ATTENTION_GRACE_MAX) return { graceDays: days }
  errors['attention.graceDays'] = `A whole number from 1 to ${ATTENTION_GRACE_MAX}.`
  return { ...DEFAULT_ATTENTION }
}

/** What the rules need to know of a song. */
export interface AttentionSong {
  id: string
  title: string
  isrc: string | null
  upc: string | null
  /** release.submittedOn from its package (YYYY-MM-DD). */
  submittedOn: string | null
  releaseCheck: ReleaseCheck | null
  /** The song's Art Track on YouTube (items.youtube_track): found = it is on YouTube Music. */
  youtubeTrack: string | null
  /** Its link platforms' published posts. */
  links: Array<{ platform: string; label?: string; url?: string | null; visibility: string | null; checkedAt: string | null; reading: PageReading | null }>
  /** The song has a description (the HyperFollow page's bio comes from it). */
  hasDescription: boolean
  /** Its published YouTube videos: the one for the HyperFollow page is a public one, the whole song first. */
  youtube: Array<{ videoId: string; visibility: string | null; wholeSong: boolean }>
  /** Its videos missing from their YouTube playlists as of the last sync (playlists.ts). */
  playlistGaps?: PlaylistGap[]
  /** Its published posts on the platforms we publish to, for their first comments (comments.ts). */
  posts?: Array<{ id: string; platform: string; label: string; visibility: string | null; publishedAt: string | null; commentsOff: boolean; commented: boolean }>
  /** How many first comments the song has to choose from. */
  comments?: number
}

export type AttentionKind = 'store-late' | 'page-link' | 'page-double' | 'page-late' | 'page-gone' | 'page-ready' | 'no-date' | 'playlist-missing' | 'comment-missing'

/** The kinds that are tasks (something to do now that it can be done), not problems. */
export const ATTENTION_TASKS: AttentionKind[] = ['page-ready', 'comment-missing']

export interface AttentionNotice {
  kind: AttentionKind
  songId: string
  title: string
  message: string
  /** What it is about, one key a store or page (`store-late:<song>:deezer`): Known marks these. */
  keys: string[]
}

/** Where the clock starts: the day the release was submitted, else the earliest release date a store reports. */
export function releaseStart(song: Pick<AttentionSong, 'submittedOn' | 'releaseCheck'>): { day: string; from: 'package' | 'stores' } | null {
  if (song.submittedOn) return { day: song.submittedOn, from: 'package' }
  const dates = (song.releaseCheck?.stores ?? []).flatMap((store) => (store.found && store.releaseDate ? [store.releaseDate] : [])).sort()
  return dates.length > 0 ? { day: dates[0], from: 'stores' } : null
}

/** Whole days from a YYYY-MM-DD day to now's (UTC) day. */
export function daysSince(day: string, now: Date): number {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  return Math.floor((today - Date.parse(day)) / 86_400_000)
}

/** Past the grace period: waiting is over, a missing store or page is a problem (and is asked about less often). */
export function isOverdue(song: Pick<AttentionSong, 'submittedOn' | 'releaseCheck'>, settings: AttentionSettings, now: Date): boolean {
  const start = releaseStart(song)
  return start !== null && daysSince(start.day, now) > settings.graceDays
}

const HYPERFOLLOW = 'hyperfollow'

/** Hours a post is public before its missing comment is a task: time to post it by hand, and for the daily pass to find it. */
export const COMMENT_WAIT_HOURS = 12

const PLATFORM_NAMES: Record<string, string> = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram', facebook: 'Facebook' }
/**
 * The expected stores asked directly, by the HyperFollow page's store ids: true / false = the store has the release or
 * not, undefined = not asked (or no answer). The rest (Amazon Music: no public API) is known only from the page's links.
 */
const STORE_CHECKS: Record<string, (song: AttentionSong) => boolean | undefined> = {
  deezer: (song) => codeCheck(song, 'deezer'),
  applemusic: (song) => codeCheck(song, 'apple'),
  // One catalog: Apple's answer covers the iTunes Store too.
  itunes: (song) => codeCheck(song, 'apple'),
  // An Art Track not found yet may still be there (no search, or not indexed): no answer, the page's link decides.
  youtubemusic: (song) => (song.youtubeTrack ? true : undefined),
}

function codeCheck(song: AttentionSong, store: 'deezer' | 'apple'): boolean | undefined {
  return song.releaseCheck?.stores.find((entry) => entry.store === store && !entry.error)?.found
}

const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const list = (labels: string[]) => labels.join(', ')

/** A song's notices, the known keys left out (a notice whose keys are all known goes). */
export function songAttention(song: AttentionSong, settings: AttentionSettings, known: ReadonlySet<string>, now: Date): AttentionNotice[] {
  const notices: AttentionNotice[] = []
  const add = (kind: AttentionKind, message: (labels: string[]) => string, parts: Array<{ key: string; label: string }>) => {
    const open = parts.filter((part) => !known.has(part.key))
    if (open.length > 0) notices.push({ kind, songId: song.id, title: song.title, message: message(open.map((part) => part.label)), keys: open.map((part) => part.key) })
  }
  const key = (kind: AttentionKind, part: string) => `${kind}:${song.id}:${part}`

  // A page gone: at once, no grace.
  for (const link of song.links) {
    if (link.visibility !== 'gone') continue
    const spec = linkPlatform(link.platform)
    const label = spec?.label ?? link.platform
    const checked = link.checkedAt ? ` (checked ${day(link.checkedAt)})` : ''
    if (spec?.multiple) {
      // One of several posts (X): its own key, `x/<the post's id>`, so another post gone later is told too.
      const post = link.url?.split('/').filter(Boolean).at(-1) ?? ''
      add('page-gone', () => `The ${label} post${link.label ? ` “${link.label}”` : ''} is gone${checked}.`, [{ key: key('page-gone', `${link.platform}/${post}`), label }])
      continue
    }
    add('page-gone', () => `The ${label} page is gone${checked}.`, [{ key: key('page-gone', link.platform), label }])
  }

  // A video YouTube refused to put in its playlist (one not added yet is the next sync's: not a problem).
  for (const gap of song.playlistGaps ?? []) {
    if (!gap.reason) continue
    const what = gap.role === 'discography' ? 'The song’s Art Track' : `The video youtu.be/${gap.videoId}`
    const role = PLAYLIST_ROLES.find((entry) => entry.id === gap.role)?.label ?? gap.role
    add('playlist-missing', () => `${what} is not in the ${role} playlist “${gap.playlist}”: ${gap.reason}`, [{ key: key('playlist-missing', `${gap.role}/${gap.videoId}`), label: '' }])
  }

  // A task: a post public for a while without its first comment (the daily pass finds the account's own where it can).
  for (const post of song.posts ?? []) {
    if (post.commented || post.commentsOff || post.visibility !== 'public' || !post.publishedAt) continue
    if (now.getTime() - Date.parse(post.publishedAt) < COMMENT_WAIT_HOURS * 3_600_000) continue
    const name = `${PLATFORM_NAMES[post.platform] ?? post.platform} post${post.label ? ` “${post.label}”` : ''}`
    const none = song.comments ? '' : ' The song has no comments yet: write them with an agent (the package’s song.comments).'
    // YouTube, Instagram, Facebook: the daily pass finds the account's own comment; on TikTok the app cannot see it.
    const then = COMMENT_API_PLATFORMS.includes(post.platform) ? 'the next morning the app finds it by itself' : 'then mark it posted on its tab'
    add('comment-missing', () => `The ${name} is out without its first comment: post and pin one; ${then}.${none}`, [{ key: key('comment-missing', post.id), label: '' }])
  }

  const hyperfollow = song.links.find((link) => link.platform === HYPERFOLLOW)
  const reading = hyperfollow && hyperfollow.visibility !== 'gone' ? hyperfollow.reading : null
  const { missing, unknown, unlinked, distributorDone } = storesOf(song, reading, key)
  // A store linked twice: at once, no grace (ours added before DistroKid's own came).
  add(
    'page-double',
    (labels) => `The HyperFollow page links ${list(labels)} twice: remove ours, keep DistroKid's.`,
    (reading?.doubled ?? []).map((id) => ({ key: key('page-double', id), label: linkPlatform(HYPERFOLLOW)?.reads?.stores.find((store) => store.id === id)?.label ?? id })),
  )
  // A task, whatever the clock says: everything a finished page needs is there.
  const ready = pageReady(song, reading, missing.length === 0 && unknown === 0, unlinked)
  if (ready) add('page-ready', () => ready, [{ key: key('page-ready', 'page'), label: '' }])

  const start = releaseStart(song)
  if (!start) {
    // Released (codes, or a page) but no day to count from: a quiet note, not a problem.
    if (song.isrc || song.upc || hyperfollow) add('no-date', () => 'No submission day: write release.submittedOn in the package.', [{ key: key('no-date', 'day'), label: '' }])
    return notices
  }
  const days = daysSince(start.day, now)
  const since = `${days} days since ${start.from === 'package' ? 'it was submitted' : 'the release date'}`

  // A page that is ready to finish is a task (above), not a problem as well.
  if (!ready && days > settings.graceDays) {
    if (!hyperfollow) add('page-late', () => `${since}: no HyperFollow page.`, [{ key: key('page-late', 'page'), label: '' }])
    // While DistroKid is still adding its links the page is left alone: its late link says so (store-late).
    else if (hyperfollow.visibility !== 'gone' && (!reading || (distributorDone && !isCompletePage(reading)))) {
      const lacks = !reading ? 'never read' : [reading.videoId === null && 'no video', reading.bio === null && 'no bio'].filter(Boolean).join(' and ')
      add('page-late', () => `${since}: the HyperFollow page is not finished (${lacks}).`, [{ key: key('page-late', 'page'), label: '' }])
    }
  }
  if (days <= settings.graceDays) return notices
  // DistroKid's own links late: something to look at in DistroKid, never to add by hand (it would add its own too).
  add('store-late', (labels) => `${since}: DistroKid has not put ${list(labels)} on the HyperFollow page — check the release in DistroKid; do not add it by hand.`, missing.filter((part) => part.byDistributor))
  add('store-late', (labels) => `${since}: not on ${list(labels)}.`, missing.filter((part) => !part.byDistributor))
  // Our links wait until DistroKid is done with the page; a page ready to finish says them in its task.
  if (distributorDone && !ready) add('page-link', (labels) => `The HyperFollow page has no link to ${list(labels)}, though the store has the release.`, unlinked)
  return notices
}

type Part = { key: string; label: string; byDistributor?: boolean }

/**
 * Each expected store: the store's own answer where it is asked (STORE_CHECKS), else the page's links. `unlinked`: our
 * links to add (the store has it, the page has no link; DistroKid's own are only ever waited for). `distributorDone`:
 * every link DistroKid adds is on the page — the page is ours to edit.
 */
function storesOf(
  song: AttentionSong,
  reading: PageReading | null,
  key: (kind: AttentionKind, part: string) => string,
): { missing: Part[]; unknown: number; unlinked: Part[]; distributorDone: boolean } {
  const expected = linkPlatform(HYPERFOLLOW)?.reads?.stores ?? []
  const missing: Part[] = []
  const unlinked: Part[] = []
  let unknown = 0
  for (const store of expected) {
    const found = STORE_CHECKS[store.id]?.(song)
    const onPage = reading ? reading.stores.includes(store.id) : null
    if (store.byDistributor && onPage === false) missing.push({ key: key('store-late', store.id), label: store.label, byDistributor: true })
    else if (found === undefined ? onPage === false : !found) missing.push({ key: key('store-late', store.id), label: store.label })
    else if (found === undefined && onPage === null) unknown++
    else if (found && onPage === false) unlinked.push({ key: key('page-link', store.id), label: store.label })
  }
  const distributorDone = reading !== null && expected.every((store) => !store.byDistributor || reading.stores.includes(store.id))
  return { missing, unknown, unlinked, distributorDone }
}

const HIDDEN = ['private', 'unlisted', 'scheduled', 'processing', 'inbox', 'draft', 'restricted', 'gone']

/**
 * The page-ready task's message, or null: the release is in every store (DistroKid's links all on the page), the song
 * has a public YouTube video and a description, and its HyperFollow page (there, read) lacks the video, shows another
 * one, or lacks the bio. Our missing store links go into the same edit.
 */
function pageReady(song: AttentionSong, reading: PageReading | null, inEveryStore: boolean, unlinked: Part[]): string | null {
  if (!reading || !inEveryStore || !song.hasDescription) return null
  const shown = song.youtube.filter((video) => !HIDDEN.includes(video.visibility ?? ''))
  const video = shown.find((entry) => entry.wholeSong) ?? shown[0]
  if (!video) return null
  const videoMissing = !shown.some((entry) => entry.videoId === reading.videoId)
  const todo = [videoMissing && `the video (youtu.be/${video.videoId})`, reading.bio === null && 'the bio (from the description)'].filter(Boolean)
  if (todo.length === 0) return null
  if (unlinked.length > 0) todo.push(`the ${list(unlinked.map((part) => part.label))} link${unlinked.length > 1 ? 's' : ''} (from songs.json → release)`)
  const adds = todo.length > 1 ? `${todo.slice(0, -1).join(', ')} and ${todo.at(-1)}` : todo[0]
  return `Ready to finish its HyperFollow page: in every store, with a YouTube video and a description. Add ${adds}.`
}

export function attentionNotices(songs: AttentionSong[], settings: AttentionSettings, known: ReadonlySet<string>, now: Date): AttentionNotice[] {
  return songs.flatMap((song) => songAttention(song, settings, known, now))
}

/** The link platforms whose posts the rules read. */
export const ATTENTION_PLATFORMS = LINK_PLATFORMS.map((spec) => spec.id)

export interface AttentionResponse {
  notices: AttentionNotice[]
  graceDays: number
}

/** A key marked known, as Settings → Attention lists it (Show again takes it back). */
export interface KnownAttention {
  key: string
  kind: AttentionKind
  songId: string
  /** The song's title now ('' when the song is gone). */
  title: string
  /** The store or page it is about (`deezer`, `hyperfollow`; `page` / `day` for a song-wide one). */
  part: string
  /** When it was marked. */
  at: string
}
