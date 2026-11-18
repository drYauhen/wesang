import { writeSongsRegistry } from './drive/songs-registry.ts'
import { findComments } from './comments.ts'
import { syncPlaylists } from './playlists.ts'
import { findMissingCodes, findMissingTracks } from './release.ts'

// Work moved to an invocation of its own (the queue `admin-jobs`, wrangler.jsonc). On the Workers Free plan one
// invocation makes at most 50 subrequests — D1, R2 and Drive calls all count — so a step that already spent many (a
// song created from its folder, the daily pass) hands the rest over instead of running out midway. A batch runs each
// kind of job once, however many asked for it, and never two heavy ones: codes first, then the song on YouTube,
// the playlists, the comments, songs.json queued after them.

export type Job =
  | { kind: 'songs-registry'; by: string }
  /** Find codes by itself (findMissingCodes): these songs, or every song out without codes. */
  | { kind: 'find-codes'; by: string; songIds?: string[] }
  /** The song on YouTube by itself (findMissingTracks): these songs, or every song out without it. */
  | { kind: 'find-tracks'; by: string; songIds?: string[] }
  /** The YouTube playlists by role (syncPlaylists): what belongs there and is missing, added. */
  | { kind: 'playlists'; by: string }
  /** The channel's own comments under public YouTube posts the app knows none of (findComments). */
  | { kind: 'comments'; by: string }

/** `_WeSang/songs.json` again, written by the queue's own invocation within seconds. */
export async function queueSongsRegistry(env: Env, by: string) {
  await env.JOBS.send({ kind: 'songs-registry', by } satisfies Job)
}

/** Find codes for these songs (or every song out without codes) in the queue's own invocation; songs.json after. */
export async function queueFindCodes(env: Env, by: string, songIds?: string[]) {
  await env.JOBS.send({ kind: 'find-codes', by, songIds } satisfies Job)
}

/** The song on YouTube for these songs (or every song out without it) in the queue's own invocation; songs.json after. */
export async function queueFindTracks(env: Env, by: string, songIds?: string[]) {
  await env.JOBS.send({ kind: 'find-tracks', by, songIds } satisfies Job)
}

/** The YouTube playlists synced in the queue's own invocation. */
export async function queuePlaylists(env: Env, by: string) {
  await env.JOBS.send({ kind: 'playlists', by } satisfies Job)
}

/** The posts' first comments looked for in the queue's own invocation. */
export async function queueComments(env: Env, by: string) {
  await env.JOBS.send({ kind: 'comments', by } satisfies Job)
}

/** The song ids every job of a kind asked for; undefined when one asked for all. */
const songIdsOf = (jobs: Array<{ songIds?: string[] }>) => (jobs.every((job) => job.songIds) ? [...new Set(jobs.flatMap((job) => job.songIds ?? []))] : undefined)

export async function runJobs(batch: MessageBatch<Job>, env: Env) {
  const of = <K extends Job['kind']>(kind: K) => batch.messages.map((message) => message.body).filter((job): job is Extract<Job, { kind: K }> => job.kind === kind)
  const codes = of('find-codes')
  const tracks = of('find-tracks')
  const registry = of('songs-registry')
  const lists = of('playlists')
  const comments = of('comments')
  const by = (jobs: Job[]) => [...new Set(jobs.map((job) => job.by))]
  if (codes.length > 0) {
    const found = await findMissingCodes(env, songIdsOf(codes))
    console.log(JSON.stringify({ message: 'Job: find codes', by: by(codes), found: found.found, ambiguous: found.ambiguous }))
    // The other jobs of the batch wait for invocations of their own.
    if (tracks.length > 0) await env.JOBS.sendBatch(tracks.map((job) => ({ body: job })))
    if (lists.length > 0) await queuePlaylists(env, 'find-codes')
    if (comments.length > 0) await queueComments(env, 'find-codes')
    if (found.found.length > 0 || registry.length > 0) await queueSongsRegistry(env, 'find-codes')
  } else if (tracks.length > 0) {
    const found = await findMissingTracks(env, songIdsOf(tracks))
    console.log(JSON.stringify({ message: 'Job: find the song on YouTube', by: by(tracks), found: found.found, ambiguous: found.ambiguous }))
    // A track found belongs in the Discography playlist.
    if (found.found.length > 0 || lists.length > 0) await queuePlaylists(env, 'find-tracks')
    if (comments.length > 0) await queueComments(env, 'find-tracks')
    if (found.found.length > 0 || registry.length > 0) await queueSongsRegistry(env, 'find-tracks')
  } else if (lists.length > 0) {
    const result = await syncPlaylists(env)
    console.log(JSON.stringify({ message: 'Job: playlists', by: by(lists), ...result }))
    if (comments.length > 0) await queueComments(env, 'playlists')
    if (registry.length > 0) await queueSongsRegistry(env, 'playlists')
  } else if (comments.length > 0) {
    const result = await findComments(env)
    console.log(JSON.stringify({ message: 'Job: comments', by: by(comments), ...result }))
    if (result.found > 0 || registry.length > 0) await queueSongsRegistry(env, 'comments')
  } else if (registry.length > 0) {
    const result = await writeSongsRegistry(env)
    console.log(JSON.stringify({ message: 'Job: songs registry', by: by(registry), written: result.written, reason: result.reason }))
  }
  batch.ackAll()
}
