// Site settings: edited in the admin, read by the public site without a redeploy.

import type { Validation } from './admin.ts'
import { DESCRIPTION_LINK_LINE_DEFAULT, DESCRIPTION_TEMPLATE_DEFAULT } from './description.ts'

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

export interface SiteSettings {
  wallFrameSpeed: FrameSpeedId
  /** Channel for the admin's YouTube import: a handle like '@wesang' or a channel id 'UC…'. */
  youtubeChannel: string | null
  /** Distribute description template: {title}, {body}, {links}. */
  descriptionTemplate: string
  /** One line of {links}: {label}, {url}. */
  descriptionLinkLine: string
}

/** Used for keys not stored yet, so an empty settings table means "all defaults". */
export const DEFAULT_SETTINGS: SiteSettings = {
  wallFrameSpeed: 'normal',
  youtubeChannel: null,
  descriptionTemplate: DESCRIPTION_TEMPLATE_DEFAULT,
  descriptionLinkLine: DESCRIPTION_LINK_LINE_DEFAULT,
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

/** Stored rows (key → JSON value) merged onto the defaults; unknown or invalid values are ignored. */
export function settingsFromRows(rows: Array<{ key: string; value: string }>): SiteSettings {
  const settings: SiteSettings = { ...DEFAULT_SETTINGS }
  for (const { key, value } of rows) {
    if (key === 'wallFrameSpeed') {
      const id = JSON.parse(value) as unknown
      if (typeof id === 'string' && FRAME_SPEEDS.some((speed) => speed.id === id)) settings.wallFrameSpeed = id as FrameSpeedId
    }
    if (key === 'youtubeChannel') {
      const channel = JSON.parse(value) as unknown
      settings.youtubeChannel = typeof channel === 'string' ? normalizeYoutubeChannel(channel) : null
    }
    if (key === 'descriptionTemplate' || key === 'descriptionLinkLine') {
      const text = JSON.parse(value) as unknown
      if (typeof text === 'string' && text.trim()) settings[key] = text
    }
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
  if (rawChannel && !youtubeChannel) errors.youtubeChannel = 'Use a handle like @wesang or a channel link.'
  const descriptionTemplate = typeof data.descriptionTemplate === 'string' ? data.descriptionTemplate.trim() : ''
  if (!descriptionTemplate.includes('{body}')) errors.descriptionTemplate = 'The template needs {body}: the text written for each video.'
  else if (descriptionTemplate.length > DESCRIPTION_TEMPLATE_MAX) errors.descriptionTemplate = `At most ${DESCRIPTION_TEMPLATE_MAX} characters.`
  const descriptionLinkLine = typeof data.descriptionLinkLine === 'string' ? data.descriptionLinkLine.trim() : ''
  if (!descriptionLinkLine.includes('{url}')) errors.descriptionLinkLine = 'A link line needs {url}.'
  else if (descriptionLinkLine.length > DESCRIPTION_LINK_LINE_MAX) errors.descriptionLinkLine = `At most ${DESCRIPTION_LINK_LINE_MAX} characters.`
  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return { ok: true, value: { wallFrameSpeed: speed as FrameSpeedId, youtubeChannel, descriptionTemplate, descriptionLinkLine } }
}
