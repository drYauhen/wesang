// Publishing cadence: a reminder per platform across all songs — nothing published for too long, or too much on one
// day. One rule for every platform, with an own one where a platform's rhythm differs (SoundCloud's 14-day window).
// Why these numbers: docs/posting-cadence.md.

import { DISTRIBUTION_PLATFORMS } from './distribute.ts'
import { LINK_PLATFORMS } from './links.ts'

/** 0 = off. */
export interface CadenceRule {
  /** Remind when nothing was published there for this many days. */
  remindAfterDays: number
  /** Warn when more than this many went out there on one day. */
  sameDayLimit: number
}

export interface CadenceSettings {
  /** Every platform's rule, unless it has its own. */
  defaults: CadenceRule
  /** A platform's own values over the defaults (absent = the default). */
  platforms: Record<string, Partial<CadenceRule>>
  /** A closed reminder stays hidden this long (in the browser that closed it). */
  snoozeHours: number
}

export const CADENCE_DAYS_MAX = 365
export const CADENCE_PER_DAY_MAX = 50
export const CADENCE_SNOOZE_MAX = 168

export const DEFAULT_CADENCE: CadenceSettings = {
  defaults: { remindAfterDays: 3, sameDayLimit: 2 },
  platforms: {
    // New uploads are recommended for 14 days; more than a track a day spends those windows together.
    soundcloud: { remindAfterDays: 14, sameDayLimit: 1 },
    // Follows the releases: Eugene's call, no reminder.
    hyperfollow: { remindAfterDays: 0, sameDayLimit: 0 },
  },
  snoozeHours: 4,
}

/** Every platform a reminder can be about: the ones we publish to, then the link platforms. */
export const CADENCE_PLATFORMS: Array<{ id: string; label: string }> = [
  ...DISTRIBUTION_PLATFORMS.filter((spec) => spec.status === 'available').map(({ id, label }) => ({ id, label })),
  ...LINK_PLATFORMS.map(({ id, label }) => ({ id, label })),
]

export const cadenceRule = (settings: CadenceSettings, platform: string): CadenceRule => ({ ...settings.defaults, ...settings.platforms[platform] })

const wholeIn = (value: unknown, max: number) => (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max ? value : null)

/** Stored or sent values checked; a bad one is an error at `cadence.<path>` (stored ones are only dropped: errors ignored). */
export function cadenceFrom(raw: unknown, errors: Record<string, string>): CadenceSettings {
  const given = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof CadenceSettings, unknown>>
  const result: CadenceSettings = { defaults: { ...DEFAULT_CADENCE.defaults }, platforms: { ...DEFAULT_CADENCE.platforms }, snoozeHours: DEFAULT_CADENCE.snoozeHours }
  const read = (value: unknown, max: number, path: string) => {
    if (value === undefined) return undefined
    const whole = wholeIn(value, max)
    if (whole === null) errors[`cadence.${path}`] = `A whole number from 0 to ${max}.`
    return whole ?? undefined
  }
  const defaults = (typeof given.defaults === 'object' && given.defaults !== null ? given.defaults : {}) as Partial<CadenceRule>
  result.defaults.remindAfterDays = read(defaults.remindAfterDays, CADENCE_DAYS_MAX, 'defaults.remindAfterDays') ?? result.defaults.remindAfterDays
  result.defaults.sameDayLimit = read(defaults.sameDayLimit, CADENCE_PER_DAY_MAX, 'defaults.sameDayLimit') ?? result.defaults.sameDayLimit
  result.snoozeHours = read(given.snoozeHours, CADENCE_SNOOZE_MAX, 'snoozeHours') ?? result.snoozeHours
  if (typeof given.platforms === 'object' && given.platforms !== null) {
    // Sent platforms replace the defaults' own values: a platform left out follows the defaults.
    result.platforms = {}
    const platforms = given.platforms as Record<string, Partial<CadenceRule>>
    for (const { id } of CADENCE_PLATFORMS) {
      const own = platforms[id]
      if (typeof own !== 'object' || own === null) continue
      const rule: Partial<CadenceRule> = {}
      const days = read(own.remindAfterDays, CADENCE_DAYS_MAX, `platforms.${id}.remindAfterDays`)
      const perDay = read(own.sameDayLimit, CADENCE_PER_DAY_MAX, `platforms.${id}.sameDayLimit`)
      if (days !== undefined) rule.remindAfterDays = days
      if (perDay !== undefined) rule.sameDayLimit = perDay
      if (Object.keys(rule).length > 0) result.platforms[id] = rule
    }
  }
  return result
}

/** What the reminder is computed from: per platform, its last publication and the ones of the last two days. */
export interface CadenceFacts {
  platforms: Array<{ platform: string; lastAt: string; recent: string[] }>
}

export interface CadenceNotice {
  /** Stable for what it says (`tiktok:gap`, `instagram:same-day`): closing hides that notice only. */
  id: string
  platform: string
  kind: 'gap' | 'same-day'
  message: string
}

const DAY_MS = 24 * 60 * 60 * 1000

/** The local calendar day (the admin's browser) of an instant. */
const localDay = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`

/**
 * The reminders now: only for platforms published to at least once (a platform never used says nothing). A gap is
 * counted in whole days since the last publication; "today" is the browser's local day.
 */
export function cadenceNotices(facts: CadenceFacts, settings: CadenceSettings, now = new Date()): CadenceNotice[] {
  const notices: CadenceNotice[] = []
  for (const { id, label } of CADENCE_PLATFORMS) {
    const fact = facts.platforms.find((candidate) => candidate.platform === id)
    if (!fact) continue
    const rule = cadenceRule(settings, id)
    const last = new Date(fact.lastAt)
    const days = Math.floor((now.getTime() - last.getTime()) / DAY_MS)
    if (rule.remindAfterDays > 0 && days >= rule.remindAfterDays) {
      notices.push({
        id: `${id}:gap`,
        platform: id,
        kind: 'gap',
        message: `Nothing on ${label} for ${days} days (last ${last.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}).`,
      })
    }
    const today = fact.recent.filter((at) => localDay(new Date(at)) === localDay(now) && new Date(at) <= now).length
    if (rule.sameDayLimit > 0 && today > rule.sameDayLimit) {
      notices.push({
        id: `${id}:same-day`,
        platform: id,
        kind: 'same-day',
        message: `${today} on ${label} today: ${rule.sameDayLimit} a day at most — spread the rest over the next days.`,
      })
    }
  }
  return notices
}
