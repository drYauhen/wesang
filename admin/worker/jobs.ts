import { writeSongsRegistry } from './drive/songs-registry.ts'

// Work moved to an invocation of its own (the queue `admin-jobs`, wrangler.jsonc). On the Workers Free plan one
// invocation makes at most 50 subrequests — D1, R2 and Drive calls all count — so a step that already spent many (a
// song created from its folder, the daily pass) hands the last one over instead of running out midway. A batch runs
// each kind of job once, however many asked for it.

export type Job = { kind: 'songs-registry'; by: string }

/** `_WeSang/songs.json` again, written by the queue's own invocation within seconds. */
export async function queueSongsRegistry(env: Env, by: string) {
  await env.JOBS.send({ kind: 'songs-registry', by } satisfies Job)
}

export async function runJobs(batch: MessageBatch<Job>, env: Env) {
  const kinds = new Set(batch.messages.map((message) => message.body.kind))
  if (kinds.has('songs-registry')) {
    const result = await writeSongsRegistry(env)
    console.log(JSON.stringify({ message: 'Job: songs registry', by: [...new Set(batch.messages.map((message) => message.body.by))], written: result.written, reason: result.reason }))
  }
  batch.ackAll()
}
