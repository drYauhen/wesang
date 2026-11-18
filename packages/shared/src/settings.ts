// Site settings: edited in the admin, read by the public site without a redeploy.

import type { Validation } from './admin.ts'
import { attentionFrom, DEFAULT_ATTENTION, type AttentionSettings } from './attention.ts'
import { cadenceFrom, DEFAULT_CADENCE, type CadenceSettings } from './cadence.ts'
import { CLIP_KINDS, CLOSING_LINE_MAX, DEFAULT_CLOSING_LINES, type ClipKind } from './clip.ts'
import { DESCRIPTION_LINK_LINE_DEFAULT } from './description.ts'
import { TITLE_TEMPLATE_DEFAULT } from './hooks.ts'
import { checkOptions, DISTRIBUTION_PLATFORMS, distributionPlatform, type OptionValues } from './distribute.ts'
import { DEFAULT_PLAYLISTS, playlistSettingsFrom, type PlaylistSettings } from './playlists.ts'

/** Wall hover preview speed: how long each frame stays and how long the cross-fade takes. */
export const FRAME_SPEEDS = [
  { id: 'very-fast', label: 'Very fast', intervalMs: 400, fadeMs: 150 },
  { id: 'fast', label: 'Fast', intervalMs: 600, fadeMs: 200 },
  { id: 'normal', label: 'Normal', intervalMs: 900, fadeMs: 300 },
  { id: 'slow', label: 'Slow', intervalMs: 1300, fadeMs: 400 },
  { id: 'very-slow', label: 'Very slow', intervalMs: 1800, fadeMs: 500 },
] as const

export type FrameSpeedId = (typeof FRAME_SPEEDS)[number]['id']
export type FrameSpeed = (typeof FRAME_SPEEDS)[number]

export function frameSpeed(id: string): FrameSpeed {
  return FRAME_SPEEDS.find((speed) => speed.id === id) ?? FRAME_SPEEDS[2]
}

/** A platform's description template (used by assemblePost: Fill from the song, + Platform, Refresh drafts). */
export interface DescriptionTemplate {
  /** {title}, {body}, {song}, {links}, {hashtags}, {more}. */
  template: string
  /** One line of {links}: {label}, {url}. */
  linkLine: string
  /** The post's title from the song's: {title}, {hook} (used only when the post has a hook). The title field, or {title} of a caption. */
  title: string
}

export const TITLE_TEMPLATE_MAX = 100

export interface SiteSettings {
  wallFrameSpeed: FrameSpeedId
  /** The project's YouTube channel: a handle like '@we_sang' or a channel id 'UC…'. Only this one can be connected. */
  youtubeChannel: string | null
  /** The project's Instagram account, '@name'. Only this one can be connected. */
  instagramAccount: string | null
  /** The project's TikTok account by display name (our scopes do not give the @username). Only this one can be connected. */
  tiktokAccount: string | null
  /** The project's Facebook Page: its username ('hi.wesang') or numeric id. Only this Page can be connected. */
  facebookPage: string | null
  /** Description template per platform we publish to. */
  templates: Record<string, DescriptionTemplate>
  /** {more}: the closing line by what the clip is, where links are not clickable. */
  closingLines: Record<ClipKind, string>
  /** The project's artist on Deezer (numeric id): Find codes looks for the song among its releases. */
  deezerArtist: string | null
  /** The artist's "- Topic" channel on YouTube (UC… id), where the releases' Art Tracks live: a song is found there by its title. */
  youtubeTopicChannel: string | null
  /** The channel's playlists by role: the app adds the songs' videos and Art Tracks to them (playlists.ts). */
  youtubePlaylists: PlaylistSettings
  /** Google Drive folder id of the songs' root folder (shared with the service account). */
  driveRootFolder: string | null
  /** Per platform: the options a new tab starts with (over the platform's own defaults). */
  postDefaults: Record<string, OptionValues>
  /** The publishing reminder's rules (docs/posting-cadence.md). */
  cadence: CadenceSettings
  /** When a late store or page becomes a problem (docs/admin.md → Attention). */
  attention: AttentionSettings
}

/** What the public site may know: only what it uses. */
export interface PublicSettings {
  wallFrameSpeed: FrameSpeedId
}

export const publicSettings = (settings: SiteSettings): PublicSettings => ({ wallFrameSpeed: settings.wallFrameSpeed })

export interface PublicSettingsResponse {
  settings: PublicSettings
}

/** The profile line templates had written out before {more} (2026-10-29); a stored template with it reads as {more}. */
const LEGACY_PROFILE_LINE = 'More songs and videos on my profile.'

/**
 * The default template from what the platform's text is: no title field → the title opens the text;
 * links clickable → the song's links, else the closing line for what the clip is ({more}); tags as hashtags → they close it,
 * on YouTube too: its tags field plays a minimal role, real hashtags live in the text (up to three show by the title).
 * The song's own text ({body}) never carries links or calls to action: they belong here.
 */
export function defaultTemplate(platform: string): DescriptionTemplate {
  // YouTube Shorts: a title field and a tags field like any YouTube video, but links in the text are not clickable.
  if (platform === SHORTS_TEMPLATE) return { template: '{body}\n\n{more}\n\n{hashtags}', linkLine: DESCRIPTION_LINK_LINE_DEFAULT, title: TITLE_TEMPLATE_DEFAULT }
  const text = distributionPlatform(platform)?.text
  // {song}: the song on YouTube — a YouTube video's description sends the viewer to it, staying on YouTube.
  const parts = [text && !text.title ? '{title}' : null, '{body}', platform === 'youtube' ? '{song}' : null, text?.linksClickable === false ? '{more}' : '{links}', text?.tags === 'hashtags' || platform === 'youtube' ? '{hashtags}' : null]
  return { template: parts.filter(Boolean).join('\n\n'), linkLine: DESCRIPTION_LINK_LINE_DEFAULT, title: TITLE_TEMPLATE_DEFAULT }
}

/** Platforms with a template: the ones we publish to. */
export const TEMPLATE_PLATFORMS = DISTRIBUTION_PLATFORMS.filter((spec) => spec.status === 'available').map((spec) => spec.id)

/** YouTube's second template, for a video YouTube makes a Short (`isYoutubeShort`). */
export const SHORTS_TEMPLATE = 'youtube-shorts'

/** Every template: one per platform, plus YouTube Shorts. */
export const TEMPLATE_KEYS = [...TEMPLATE_PLATFORMS, SHORTS_TEMPLATE]

/** The template a post is filled from: YouTube's Shorts one for a Short. */
export const templateKey = (platform: string, short = false) => (platform === 'youtube' && short ? SHORTS_TEMPLATE : platform)

/** Used for keys not stored yet, so an empty settings table means "all defaults". */
export const DEFAULT_SETTINGS: SiteSettings = {
  wallFrameSpeed: 'normal',
  youtubeChannel: null,
  instagramAccount: null,
  tiktokAccount: null,
  facebookPage: null,
  deezerArtist: null,
  youtubeTopicChannel: null,
  youtubePlaylists: DEFAULT_PLAYLISTS,
  driveRootFolder: null,
  postDefaults: {},
  templates: Object.fromEntries(TEMPLATE_KEYS.map((key) => [key, defaultTemplate(key)])),
  closingLines: { ...DEFAULT_CLOSING_LINES },
  cadence: DEFAULT_CADENCE,
  attention: DEFAULT_ATTENTION,
}

export const DESCRIPTION_TEMPLATE_MAX = 2000
export const DESCRIPTION_LINK_LINE_MAX = 200

const CHANNEL = /^@[\w.-]{3,30}$|^UC[\w-]{22}$/

/** '@wesang', 'wesang', a channel URL or 'UC…' → '@wesang' / 'UC…'; null if not recognisable. */
export function normalizeYoutubeChannel(value: string): string | null {
  let text = value.trim()
  const fromUrl = text.match(/youtube\.com\/(?:channel\/(UC[\w-]{22})|(@[\w.-]+))/)
  if (fromUrl) text = fromUrl[1] ?? fromUrl[2]
  if (!text.startsWith('@') && !text.startsWith('UC')) text = `@${text}`
  return CHANNEL.test(text) ? text : null
}

export interface SettingsResponse {
  settings: SiteSettings
}

/** '@Name', 'name', an instagram.com link → '@name'; null if not recognisable. */
export function normalizeInstagramAccount(value: string): string | null {
  let text = value.trim()
  const fromUrl = text.match(/instagram\.com\/([\w.]+)/)
  if (fromUrl) text = fromUrl[1]
  text = text.replace(/^@/, '')
  return /^[\w.]{1,30}$/.test(text) ? `@${text.toLowerCase()}` : null
}

/** 'hi.wesang', '@hi.wesang', a facebook.com link or a numeric Page id → 'hi.wesang' / the id; null if not recognisable. */
export function normalizeFacebookPage(value: string): string | null {
  let text = value.trim()
  const fromUrl = text.match(/facebook\.com\/(?:profile\.php\?id=(\d+)|([\w.]+))/)
  if (fromUrl) text = fromUrl[1] ?? fromUrl[2]
  text = text.replace(/^@/, '')
  // Usernames: letters, digits and dots, at least 5 characters.
  return /^\d{5,}$/.test(text) || /^[a-z\d.]{5,50}$/i.test(text) ? text.toLowerCase() : null
}

/** A Deezer artist link (deezer.com/<lang>/artist/<id>) or a bare id → the id; null if not recognisable. */
export function normalizeDeezerArtist(value: string): string | null {
  const text = value.trim()
  const id = text.match(/deezer\.com\/(?:[a-z]{2}\/)?artist\/(\d+)/)?.[1] ?? text
  return /^\d{1,15}$/.test(id) ? id : null
}

/** A channel link (youtube.com/channel/UC…) or a bare UC… id → the id; null if not recognisable. */
export function normalizeYoutubeChannelId(value: string): string | null {
  const text = value.trim()
  const id = text.match(/youtube\.com\/channel\/(UC[\w-]{22})/)?.[1] ?? text
  return /^UC[\w-]{22}$/.test(id) ? id : null
}

/** A folder link (https://drive.google.com/drive/folders/<id>?…) or a bare id → the id; null if not recognisable. */
export function normalizeDriveFolder(value: string): string | null {
  const text = value.trim()
  const id = text.match(/\/folders\/([\w-]+)/)?.[1] ?? text.match(/[?&]id=([\w-]+)/)?.[1] ?? text
  return /^[\w-]{10,}$/.test(id) ? id : null
}

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''

/** Defaults per platform we publish to, checked like a post's options; a schedule is never a default. Errors: `postDefaults.<platform>.<field>`. */
function postDefaultsFrom(raw: unknown, errors: Record<string, string>): Record<string, OptionValues> {
  const given = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const result: Record<string, OptionValues> = {}
  for (const platform of TEMPLATE_PLATFORMS) {
    const spec = distributionPlatform(platform)
    if (!spec || given[platform] === undefined) continue
    const values = checkOptions(spec, given[platform], `postDefaults.${platform}`, errors)
    for (const field of spec.fields) if (field.type === 'datetime') delete values[field.id]
    result[platform] = values
  }
  return result
}

/**
 * Earlier default templates (Oct 2026): before titles and link clickability shaped them, before the
 * profile line, and YouTube's before its hashtags and its {song}. A stored template equal to one of them was never chosen.
 */
const previousDefaults = (platform: string) =>
  platform === SHORTS_TEMPLATE
    ? ['{body}\n\n{more}']
    : distributionPlatform(platform)?.text.tags === 'hashtags'
    ? ['{body}\n\n{links}\n\n{hashtags}', '{title}\n\n{body}\n\n{hashtags}']
    : platform === 'youtube'
    ? ['{body}\n\n{links}', '{body}\n\n{links}\n\n{hashtags}']
    : ['{body}\n\n{links}']

/** Stored rows (key → JSON value) merged onto the defaults; unknown or invalid values are ignored. */
export function settingsFromRows(rows: Array<{ key: string; value: string }>): SiteSettings {
  const settings: SiteSettings = { ...DEFAULT_SETTINGS, templates: { ...DEFAULT_SETTINGS.templates }, closingLines: { ...DEFAULT_SETTINGS.closingLines } }
  const parsed = Object.fromEntries(rows.map(({ key, value }) => [key, JSON.parse(value) as unknown]))
  if (typeof parsed.wallFrameSpeed === 'string' && FRAME_SPEEDS.some((speed) => speed.id === parsed.wallFrameSpeed)) {
    settings.wallFrameSpeed = parsed.wallFrameSpeed as FrameSpeedId
  }
  if (typeof parsed.youtubeChannel === 'string') settings.youtubeChannel = normalizeYoutubeChannel(parsed.youtubeChannel)
  if (typeof parsed.instagramAccount === 'string') settings.instagramAccount = normalizeInstagramAccount(parsed.instagramAccount)
  if (isText(parsed.tiktokAccount)) settings.tiktokAccount = parsed.tiktokAccount.trim()
  if (typeof parsed.facebookPage === 'string') settings.facebookPage = normalizeFacebookPage(parsed.facebookPage)
  if (typeof parsed.deezerArtist === 'string') settings.deezerArtist = normalizeDeezerArtist(parsed.deezerArtist)
  if (typeof parsed.youtubeTopicChannel === 'string') settings.youtubeTopicChannel = normalizeYoutubeChannelId(parsed.youtubeTopicChannel)
  if (typeof parsed.driveRootFolder === 'string') settings.driveRootFolder = normalizeDriveFolder(parsed.driveRootFolder)
  settings.youtubePlaylists = playlistSettingsFrom(parsed.youtubePlaylists, {})
  settings.postDefaults = postDefaultsFrom(parsed.postDefaults, {})
  settings.cadence = cadenceFrom(parsed.cadence, {})
  settings.attention = attentionFrom(parsed.attention, {})
  // Before templates per platform there was one for all (descriptionTemplate / descriptionLinkLine). Every settings save
  // wrote it, so only a template that differs from the old defaults was really chosen: then it is the starting point.
  const OLD_DEFAULTS = ['{body}\n\n{links}', '{body}\n\n{links}\n\n{hashtags}', DESCRIPTION_LINK_LINE_DEFAULT]
  const chosen = (value: unknown) => (isText(value) && !OLD_DEFAULTS.includes(value) ? value : null)
  const legacy = chosen(parsed.descriptionTemplate)
  const legacyLine = chosen(parsed.descriptionLinkLine)
  const stored = (typeof parsed.templates === 'object' && parsed.templates !== null ? parsed.templates : {}) as Record<string, Partial<DescriptionTemplate>>
  for (const platform of TEMPLATE_KEYS) {
    const own = stored[platform]
    // The Shorts template came after the single one: never its starting point.
    const old = platform === SHORTS_TEMPLATE ? null : legacy
    // Before {more} (2026-10-29) the profile line was written out: it is {more} now, whatever the clip.
    const text = isText(own?.template) ? own.template.replaceAll(LEGACY_PROFILE_LINE, '{more}') : null
    settings.templates[platform] = {
      // A stored template still equal to one of the platform's previous defaults was never chosen: the current default applies.
      template: text && !previousDefaults(platform).includes(text) ? text : (old ?? settings.templates[platform].template),
      linkLine: isText(own?.linkLine) ? own.linkLine : (legacyLine ?? settings.templates[platform].linkLine),
      title: isText(own?.title) ? own.title : settings.templates[platform].title,
    }
  }
  const lines = (typeof parsed.closingLines === 'object' && parsed.closingLines !== null ? parsed.closingLines : {}) as Record<string, unknown>
  for (const kind of CLIP_KINDS) {
    const line = lines[kind.id]
    if (isText(line)) settings.closingLines[kind.id] = line.trim()
  }
  return settings
}

export function validateSettings(raw: unknown): Validation<SiteSettings> {
  const data = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const speed = data.wallFrameSpeed
  const errors: Record<string, string> = {}
  if (typeof speed !== 'string' || !FRAME_SPEEDS.some((preset) => preset.id === speed)) {
    errors.wallFrameSpeed = 'Choose one of the speeds.'
  }
  const rawChannel = typeof data.youtubeChannel === 'string' ? data.youtubeChannel.trim() : ''
  const youtubeChannel = rawChannel ? normalizeYoutubeChannel(rawChannel) : null
  if (rawChannel && !youtubeChannel) errors.youtubeChannel = 'Use a handle like @we_sang or a channel link.'
  const rawInstagram = typeof data.instagramAccount === 'string' ? data.instagramAccount.trim() : ''
  const instagramAccount = rawInstagram ? normalizeInstagramAccount(rawInstagram) : null
  if (rawInstagram && !instagramAccount) errors.instagramAccount = 'Use the account name, like @hi_we_sang.'
  const tiktokAccount = typeof data.tiktokAccount === 'string' && data.tiktokAccount.trim() ? data.tiktokAccount.trim().slice(0, 60) : null
  const rawFacebook = typeof data.facebookPage === 'string' ? data.facebookPage.trim() : ''
  const facebookPage = rawFacebook ? normalizeFacebookPage(rawFacebook) : null
  if (rawFacebook && !facebookPage) errors.facebookPage = 'Use the Page’s username (hi.wesang), its link or its id.'
  const rawDeezer = typeof data.deezerArtist === 'string' ? data.deezerArtist.trim() : ''
  const deezerArtist = rawDeezer ? normalizeDeezerArtist(rawDeezer) : null
  if (rawDeezer && !deezerArtist) errors.deezerArtist = 'Paste the artist’s Deezer link (deezer.com/artist/…) or its id.'
  const rawTopic = typeof data.youtubeTopicChannel === 'string' ? data.youtubeTopicChannel.trim() : ''
  const youtubeTopicChannel = rawTopic ? normalizeYoutubeChannelId(rawTopic) : null
  if (rawTopic && !youtubeTopicChannel) errors.youtubeTopicChannel = 'Paste the channel’s link (youtube.com/channel/UC…) or its UC… id.'
  const rawDrive = typeof data.driveRootFolder === 'string' ? data.driveRootFolder.trim() : ''
  const driveRootFolder = rawDrive ? normalizeDriveFolder(rawDrive) : null
  if (rawDrive && !driveRootFolder) errors.driveRootFolder = 'Paste the folder link (drive.google.com/drive/folders/…) or its id.'

  const rawTemplates = (typeof data.templates === 'object' && data.templates !== null ? data.templates : {}) as Record<string, Partial<DescriptionTemplate>>
  const templates: Record<string, DescriptionTemplate> = {}
  for (const platform of TEMPLATE_KEYS) {
    const given = rawTemplates[platform] ?? defaultTemplate(platform)
    const template = typeof given.template === 'string' ? given.template.trim() : ''
    const linkLine = typeof given.linkLine === 'string' ? given.linkLine.trim() : ''
    const title = typeof given.title === 'string' ? given.title.trim() : TITLE_TEMPLATE_DEFAULT
    const key = `templates.${platform}`
    if (!template.includes('{body}')) errors[`${key}.template`] = 'The template needs {body}: the song’s text.'
    else if (template.length > DESCRIPTION_TEMPLATE_MAX) errors[`${key}.template`] = `At most ${DESCRIPTION_TEMPLATE_MAX} characters.`
    if (!linkLine.includes('{url}')) errors[`${key}.linkLine`] = 'A link line needs {url}.'
    else if (linkLine.length > DESCRIPTION_LINK_LINE_MAX) errors[`${key}.linkLine`] = `At most ${DESCRIPTION_LINK_LINE_MAX} characters.`
    if (!title.includes('{title}') || !title.includes('{hook}')) errors[`${key}.title`] = 'The title template needs {title} and {hook}.'
    else if (title.length > TITLE_TEMPLATE_MAX) errors[`${key}.title`] = `At most ${TITLE_TEMPLATE_MAX} characters.`
    templates[platform] = { template, linkLine, title }
  }
  const rawLines = (typeof data.closingLines === 'object' && data.closingLines !== null ? data.closingLines : {}) as Record<string, unknown>
  const closingLines = { ...DEFAULT_CLOSING_LINES }
  for (const kind of CLIP_KINDS) {
    const given = rawLines[kind.id]
    if (given === undefined) continue
    const line = typeof given === 'string' ? given.trim() : ''
    if (!line) errors[`closingLines.${kind.id}`] = 'Write the line (Use the defaults brings it back).'
    else if (line.length > CLOSING_LINE_MAX) errors[`closingLines.${kind.id}`] = `At most ${CLOSING_LINE_MAX} characters.`
    else closingLines[kind.id] = line
  }
  const youtubePlaylists = playlistSettingsFrom(data.youtubePlaylists, errors)
  const postDefaults = postDefaultsFrom(data.postDefaults, errors)
  const cadence = cadenceFrom(data.cadence, errors)
  const attention = attentionFrom(data.attention, errors)
  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return {
    ok: true,
    value: { wallFrameSpeed: speed as FrameSpeedId, youtubeChannel, instagramAccount, tiktokAccount, facebookPage, deezerArtist, youtubeTopicChannel, youtubePlaylists, templates, closingLines, driveRootFolder, postDefaults, cadence, attention },
  }
}
