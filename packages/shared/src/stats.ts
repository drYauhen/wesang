// Statistics of a song's posts (admin): what was collected, as stored. The
// per-day series are derived in the admin when shown.

export interface StatsCounts {
  views: number | null
  likes: number | null
  comments: number | null
  shares: number | null
}

export type StatsMetric = keyof StatsCounts

/** A post's cumulative totals as the platform reported them at `takenAt`. */
export interface StatsSnapshot extends StatsCounts {
  takenAt: string
  saves: number | null
  reach: number | null
}

/** YouTube's own number for one day (Pacific time), from YouTube Analytics. */
export interface StatsDay extends StatsCounts {
  day: string
}

export interface PostStats {
  /** The post (a song may have several on one platform). */
  id: string
  platform: string
  /** The post's label ('' = none). */
  label: string
  publishedAt: string | null
  remoteUrl: string | null
  snapshots: StatsSnapshot[]
  /** YouTube only; empty elsewhere. */
  days: StatsDay[]
}

export interface SongStatsResponse {
  posts: PostStats[]
}
