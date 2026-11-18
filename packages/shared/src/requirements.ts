// The compatibility registry: what each platform we publish to accepts. The data
// lives in registry/platform-requirements.json (checked by its JSON Schema and by
// `npm run registry:check`); it is updated by an audit in the repo ("audit the
// platforms": re-read the sources, update numbers and verifiedAt, commit), never
// edited in the admin.

import registry from './registry/platform-requirements.json' with { type: 'json' }

export interface RequirementNumber {
  value: number
  /** Key of the platform's `sources`. */
  source: string
  note?: string
}

export interface RequirementList {
  value: string[]
  source: string
  note?: string
}

export interface RequirementRange {
  min?: RequirementNumber
  max?: RequirementNumber
}

export interface PlatformRequirements {
  label: string
  /** YYYY-MM-DD of the last audit. */
  verifiedAt: string
  reviewEveryMonths: number
  sources: Record<string, { title: string; url: string }>
  /** Base units: bytes, seconds, pixels, frames per second, megabits per second; aspect ratio = width / height. */
  video: {
    sizeBytes?: RequirementRange
    durationSeconds?: RequirementRange
    width?: RequirementRange
    height?: RequirementRange
    aspectRatio?: RequirementRange
    frameRate?: RequirementRange
    bitrateMbps?: RequirementRange
    containers?: RequirementList
    videoCodecs?: RequirementList
    audio?: RequirementList
  }
  text: {
    titleChars?: RequirementNumber
    descriptionChars?: RequirementNumber
    descriptionBytes?: RequirementNumber
    tagsTotalChars?: RequirementNumber
    hashtags?: RequirementNumber
    mentions?: RequirementNumber
    /** A comment under a post (a first, pinned comment). */
    commentChars?: RequirementNumber
  }
  publishing?: {
    postsPerDay?: RequirementNumber
    uploadsPerMinute?: RequirementNumber
    pendingDraftsPerDay?: RequirementNumber
  }
  /** Limits that apply only in some cases (an account state, a kind of video). */
  conditions?: Array<{ when: string; rule: string; source: string }>
  notes?: string[]
}

/** Platform id → its requirements. Typed by assignment: a JSON shape that drifts from the types fails the typecheck. */
export const PLATFORM_REQUIREMENTS: Record<string, PlatformRequirements> = registry.platforms

export const requirementsFor = (platform: string): PlatformRequirements | undefined => PLATFORM_REQUIREMENTS[platform]

/** When the next audit of a platform is due, and whether that date has passed. */
export function reviewStatus(requirements: PlatformRequirements, now = new Date()): { dueAt: string; isDue: boolean } {
  const due = new Date(`${requirements.verifiedAt}T00:00:00Z`)
  due.setUTCMonth(due.getUTCMonth() + requirements.reviewEveryMonths)
  return { dueAt: due.toISOString().slice(0, 10), isDue: now.getTime() >= due.getTime() }
}

/** What a video file is (as Drive or the browser knows it). Unknown facts are skipped by the check. */
export interface VideoFacts {
  sizeBytes?: number
  durationSeconds?: number
  width?: number
  height?: number
  frameRate?: number
  /** File extension, e.g. 'mp4'. */
  container?: string
}

const SIZE_UNITS = [
  [1e9, 'GB'],
  [1e6, 'MB'],
  [1e3, 'KB'],
] as const

/** 300000000 → "300 MB". */
export function formatBytes(bytes: number): string {
  const [size, unit] = SIZE_UNITS.find(([size]) => bytes >= size) ?? [1, 'B']
  return `${Number((bytes / size).toFixed(bytes / size < 10 ? 1 : 0))} ${unit}`
}

/** 900 → "15 min", 43200 → "12 h", 3 → "3 s". */
export function formatSeconds(seconds: number): string {
  if (seconds >= 3600 && seconds % 3600 === 0) return `${seconds / 3600} h`
  if (seconds >= 60 && seconds % 60 === 0) return `${seconds / 60} min`
  if (seconds >= 60) return `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')} min`
  return `${seconds} s`
}

/** Why a video does not fit a platform: [] when it fits (as far as the known facts tell). */
export function videoProblems(facts: VideoFacts, requirements: PlatformRequirements): string[] {
  const { video } = requirements
  const problems: string[] = []
  const check = (value: number | undefined, range: RequirementRange | undefined, show: (n: number) => string, what: string) => {
    if (value === undefined || !range) return
    if (range.max && value > range.max.value) problems.push(`${what} ${show(value)} is over ${show(range.max.value)}`)
    if (range.min && value < range.min.value) problems.push(`${what} ${show(value)} is under ${show(range.min.value)}`)
  }
  check(facts.sizeBytes, video.sizeBytes, formatBytes, 'size')
  check(facts.durationSeconds, video.durationSeconds, formatSeconds, 'length')
  check(facts.width, video.width, (n) => `${n}px`, 'width')
  check(facts.height, video.height, (n) => `${n}px`, 'height')
  check(facts.frameRate, video.frameRate, (n) => `${n} fps`, 'frame rate')
  if (facts.width && facts.height) check(facts.width / facts.height, video.aspectRatio, (n) => n.toFixed(2), 'aspect ratio')
  if (facts.container && video.containers && !video.containers.value.includes(facts.container.toLowerCase())) {
    problems.push(`.${facts.container} is not accepted (${video.containers.value.join(', ')})`)
  }
  return problems
}
