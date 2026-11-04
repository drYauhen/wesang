import { writeSongsRegistry } from './drive/songs-registry.ts'
import { findMissingCodes } from './release.ts'

// Work moved to an invocation of its own (the queue `admin-jobs`, wrangler.jsonc). On the Workers Free plan one
// invocation makes at most 50 subrequests — D1, R2 and Drive calls all count — so a step that already spent many (a
// song created from its folder, the daily pass) hands the rest over instead of running out midway. A batch runs each
// kind of job once, however many asked for it, and never two heavy ones: codes first, songs.json queued after them.

export type Job =
  | { kind: 'songs-registry'; by: string }
  /** Find codes by itself (findMissingCodes): these songs, or every song out without codes. */
  | { kind: 'find-codes'; by: string; songIds?: string[] }

/** `_WeSang/songs.json` again, written by the queue's own invocation within seconds. */
export async function queueSongsRegistry(env: Env, by: string) {
  await env.JOBS.send({ kind: 'songs-registry', by } satisfies Job)
}

/** Find codes for these songs (or every song out without codes) in the queue's own invocation; songs.json after. */
export async function queueFindCodes(env: Env, by: string, songIds?: string[]) {
  await env.JOBS.send({ kind: 'find-codes', by, songIds } satisfies Job)
}

export async function runJobs(batch: MessageBatch<Job>, env: Env) {
  const of = <K extends Job['kind']>(kind: K) => batch.messages.map((message) => message.body).filter((job): job is Extract<Job, { kind: K }> => job.kind === kind)
  const codes = of('find-codes')
  const registry = of('songs-registry')
  const by = (jobs: Job[]) => [...new Set(jobs.map((job) => job.by))]
  if (codes.length > 0) {
    const ids = codes.every((job) => job.songIds) ? [...new Set(codes.flatMap((job) => job.songIds ?? []))] : undefined
    const found = await findMissingCodes(env, ids)
    console.log(JSON.stringify({ message: 'Job: find codes', by: by(codes), found: found.found, ambiguous: found.ambiguous }))
    if (found.found.length > 0 || registry.length > 0) await queueSongsRegistry(env, 'find-codes')
  } else if (registry.length > 0) {
    const result = await writeSongsRegistry(env)
    console.log(JSON.stringify({ message: 'Job: songs registry', by: by(registry), written: result.written, reason: result.reason }))
  }
  batch.ackAll()
}
