import { DISTRIBUTION_PLATFORMS, type PostStats, type StatsMetric } from '@wesang/shared'

// The song's Statistics: per-day series derived from what was collected.
// YouTube has its own per-day numbers (Analytics); TikTok and Instagram only
// cumulative snapshots, so a day's number is the increase between the last
// snapshot of that day and the last one before it. A decrease (a platform's
// recount) shows as 0; the totals always come from the latest snapshot.

export type Period = 7 | 30 | 90 | 'all'
export type Grouping = 'day' | 'week'
export type Alignment = 'calendar' | 'publish'

/** The newest days may still change (YouTube 48–72 h, Instagram up to 48 h). */
const PROVISIONAL_DAYS = 3
const DAY_MS = 86_400_000

const toDay = (time: number) => new Date(time).toISOString().slice(0, 10)
const dayTime = (day: string) => Date.parse(`${day}T00:00:00Z`)
const addDays = (day: string, count: number) => toDay(dayTime(day) + count * DAY_MS)
const daysBetween = (from: string, to: string) => Math.round((dayTime(to) - dayTime(from)) / DAY_MS)

/** Colour slot of a platform: its place among the distribution platforms, the same in every chart. */
export const platformSlot = (platform: string) => DISTRIBUTION_PLATFORMS.findIndex((spec) => spec.id === platform) + 1 || 8

/** The day a post's history starts: its publish date, else the first day with numbers. */
export function startDay(post: PostStats): string | null {
  if (post.publishedAt) return post.publishedAt.slice(0, 10)
  const active = post.days.find((day) => (day.views ?? 0) > 0)
  return active?.day ?? post.days[0]?.day ?? post.snapshots[0]?.takenAt.slice(0, 10) ?? null
}

/** Day → that day's number for one post. Days without data are absent. */
export function dailyValues(post: PostStats, metric: StatsMetric): Map<string, number> {
  const start = startDay(post)
  const result = new Map<string, number>()
  if (post.days.length > 0) {
    for (const day of post.days) if (day[metric] !== null && (!start || day.day >= start)) result.set(day.day, day[metric])
    return result
  }
  // The last snapshot of each day is that day's closing total.
  const closing = new Map<string, number>()
  for (const snapshot of post.snapshots) if (snapshot[metric] !== null) closing.set(snapshot.takenAt.slice(0, 10), snapshot[metric])
  let previous: number | undefined
  for (const [day, total] of [...closing].sort(([a], [b]) => a.localeCompare(b))) {
    if (previous !== undefined) result.set(day, Math.max(0, total - previous))
    // The first snapshot holds everything before the collection: a day's number only when the post is that new.
    else if (post.publishedAt && post.publishedAt.slice(0, 10) >= day) result.set(day, total)
    previous = total
  }
  return result
}

/**
 * Name and colour slot of each post's line: the platform's name and slot; a
 * platform's further posts add their name ("TikTok · Teaser") and take the free
 * slots after the platforms' (the same post keeps its colour while the posts stay).
 */
export function seriesStyles(posts: PostStats[], platformLabel: (platform: string) => string): Map<string, { name: string; slot: number }> {
  const styles = new Map<string, { name: string; slot: number }>()
  let spare = DISTRIBUTION_PLATFORMS.length + 1
  const seen = new Map<string, number>()
  for (const post of posts) {
    const index = seen.get(post.platform) ?? 0
    seen.set(post.platform, index + 1)
    const many = posts.filter((other) => other.platform === post.platform).length > 1
    const name = many ? `${platformLabel(post.platform)} · ${post.label || `#${index + 1}`}` : platformLabel(post.platform)
    const slot = index === 0 ? platformSlot(post.platform) : spare <= 8 ? spare++ : platformSlot(post.platform)
    styles.set(post.id, { name, slot })
  }
  return styles
}

/** The latest total the platform reported (YouTube without snapshots: the sum of its days). */
export function latestTotal(post: PostStats, metric: StatsMetric): number | null {
  const last = post.snapshots.findLast((snapshot) => snapshot[metric] !== null)
  if (last) return last[metric]
  return post.days.length > 0 ? post.days.reduce((sum, day) => sum + (day[metric] ?? 0), 0) : null
}

export interface ChartSeries {
  /** The post. */
  id: string
  platform: string
  values: Array<number | null>
  provisional: boolean[]
}

export interface ChartData {
  labels: string[]
  series: ChartSeries[]
}

const dateLabel = (day: string) =>
  new Date(dayTime(day)).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })

/** Monday of the day's week. */
const weekStart = (day: string) => addDays(day, -((new Date(dayTime(day)).getUTCDay() + 6) % 7))

interface Position {
  label: string
  /** The real day of each post at this position (aligned: different per post). */
  day: (post: PostStats) => string | null
  /** Bucket for weeks. */
  week: string
  weekLabel: string
}

export function chartData(
  posts: PostStats[],
  options: {
    metric: StatsMetric
    period: Period
    grouping: Grouping
    alignment: Alignment
    today?: string
  },
): ChartData {
  const today = options.today ?? toDay(Date.now())
  const starts = posts.map(startDay).filter((day): day is string => day !== null)
  if (starts.length === 0) return { labels: [], series: [] }
  const firstStart = starts.reduce((a, b) => (a < b ? a : b))

  let positions: Position[]
  if (options.alignment === 'calendar') {
    const from = options.period === 'all' ? firstStart : addDays(today, -(options.period - 1))
    positions = Array.from({ length: daysBetween(from, today) + 1 }, (_, index) => {
      const day = addDays(from, index)
      return {
        label: dateLabel(day),
        day: () => day,
        week: weekStart(day),
        weekLabel: `Week of ${dateLabel(weekStart(day))}`,
      }
    })
  } else {
    const longest = Math.max(...starts.map((start) => daysBetween(start, today) + 1))
    const length = options.period === 'all' ? longest : Math.min(options.period, longest)
    positions = Array.from({ length }, (_, index) => ({
      label: `Day ${index + 1}`,
      day: (post: PostStats) => {
        const start = startDay(post)
        const day = start ? addDays(start, index) : null
        return day && day <= today ? day : null
      },
      week: String(Math.floor(index / 7)),
      weekLabel: `Week ${Math.floor(index / 7) + 1}`,
    }))
  }

  const provisionalFrom = addDays(today, -(PROVISIONAL_DAYS - 1))
  const perDay = posts.map((post) => {
    const daily = dailyValues(post, options.metric)
    return {
      id: post.id,
      platform: post.platform,
      values: positions.map((position) => {
        const day = position.day(post)
        return day ? (daily.get(day) ?? null) : null
      }),
      provisional: positions.map((position) => {
        const day = position.day(post)
        return day !== null && day >= provisionalFrom
      }),
    }
  })

  if (options.grouping === 'day')
    return {
      labels: positions.map((position) => position.label),
      series: perDay,
    }

  // Weeks: sums of the days with data; provisional when any of its days is.
  const weeks = [...new Set(positions.map((position) => position.week))]
  const members = weeks.map((week) => positions.flatMap((position, index) => (position.week === week ? [index] : [])))
  return {
    labels: members.map((indexes) => positions[indexes[0]].weekLabel),
    series: perDay.map((series) => ({
      id: series.id,
      platform: series.platform,
      values: members.map((indexes) => {
        const known = indexes.map((index) => series.values[index]).filter((value): value is number => value !== null)
        return known.length > 0 ? known.reduce((sum, value) => sum + value, 0) : null
      }),
      provisional: members.map((indexes) => indexes.some((index) => series.provisional[index])),
    })),
  }
}
