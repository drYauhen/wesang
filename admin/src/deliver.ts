// Delivery of one video to one platform of a release. The video is either a
// local file (the browser sends it) or one of the song's videos on Google Drive
// (the browser only asks for chunk after chunk; the Worker reads each range from
// Drive and passes it on). A new platform = a branch here (+ its adapter in
// admin/worker/distribute/).

import type { Release, SongVideo } from '@wesang/shared'
import { api } from './api'
import { chunkedUpload } from './chunkedUpload'
import { resumableUpload } from './resumableUpload'

export interface Progress {
  state: 'waiting' | 'uploading' | 'done' | 'failed'
  fraction: number
  message?: string
  url?: string | null
}

/** What gets published: a file from the computer, or a video of the song on Drive. */
export type VideoSource = { kind: 'file'; file: File } | { kind: 'drive'; video: SongVideo }

type Update = (patch: Partial<Progress>) => void

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const sizeOf = (source: VideoSource) => (source.kind === 'file' ? source.file.size : (source.video.sizeBytes ?? 0))
const typeOf = (source: VideoSource) => (source.kind === 'file' ? source.file.type : source.video.mimeType) || 'video/mp4'

/** A Drive chunk call with a few retries (network, 5xx); a 4xx is final. */
async function relay<T>(call: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await call()
    } catch (error) {
      const status = (error as { status?: number }).status
      if ((status !== undefined && status < 500) || attempt >= 3) throw error
      await wait(1000 * 2 ** attempt)
    }
  }
}

function needsSize(source: VideoSource) {
  if (sizeOf(source) <= 0) throw new Error('Drive does not know the size of this file yet: try again in a minute.')
}

/** YouTube: a resumable session the Worker opened; the file goes in from the browser or, chunk by chunk, from Drive. */
async function toYoutube(release: Release, source: VideoSource, update: Update) {
  needsSize(source)
  const total = sizeOf(source)
  const { uploadUrl } = await api.youtubeSession(release.id, total, typeOf(source))
  update({ state: 'uploading', message: source.kind === 'drive' ? 'Moving from Google Drive…' : 'Uploading…' })
  let videoId: string | null = null
  if (source.kind === 'file') {
    videoId = (await resumableUpload(uploadUrl, source.file, (fraction) => update({ fraction }))).body.id ?? null
  } else {
    // 8 MiB: YouTube wants chunks in multiples of 256 KiB (but the last).
    const CHUNK = 8 * 1024 * 1024
    let start = 0
    while (videoId === null) {
      const end = Math.min(start + CHUNK, total)
      const answer = await relay(() => api.youtubeDriveChunk(release.id, { uploadUrl, fileId: source.video.fileId, start, end, total }))
      if ('done' in answer) videoId = answer.id
      else start = answer.next
      update({ fraction: Math.min(1, end / total) })
      if (!('done' in answer) && start >= total) throw new Error('YouTube has every byte but did not finish the video.')
    }
  }
  if (!videoId) throw new Error('YouTube did not return a video id.')
  const done = await api.releaseResult(release.id, 'youtube', { remoteId: videoId })
  const remote = done.release.targets.find((target) => target.platform === 'youtube')
  update({ state: 'done', fraction: 1, url: remote?.remoteUrl, message: `Uploaded. YouTube is processing it.${done.warning ? ` ${done.warning}` : ''}` })
}

/** TikTok: chunks to the upload URL (through the Worker either way), then a draft lands in the inbox. */
async function toTiktok(release: Release, source: VideoSource, update: Update) {
  needsSize(source)
  const total = sizeOf(source)
  const plan = await api.tiktokSession(release.id, total)
  update({ state: 'uploading', message: source.kind === 'drive' ? 'Moving from Google Drive…' : 'Uploading…' })
  if (source.kind === 'file') {
    const file = source.file
    await chunkedUpload(
      {
        ...plan,
        request: (_index, start, end) => ({
          url: `/api/releases/${release.id}/tiktok/chunk`,
          headers: {
            'content-type': file.type || 'video/mp4',
            'content-range': `bytes ${start}-${end - 1}/${file.size}`,
            'x-upload-url': plan.uploadUrl,
          },
        }),
      },
      file,
      (fraction) => update({ fraction }),
    )
  } else {
    for (let index = 0; index < plan.chunkCount; index++) {
      const start = index * plan.chunkSize
      // The remainder rides with the last chunk.
      const end = index === plan.chunkCount - 1 ? total : start + plan.chunkSize
      await relay(() => api.tiktokDriveChunk(release.id, { uploadUrl: plan.uploadUrl, fileId: source.video.fileId, start, end, total }))
      update({ fraction: end / total })
    }
  }
  update({ message: 'TikTok is processing it…' })
  // TikTok processes the file, then puts the draft in the inbox (usually seconds).
  for (let poll = 0; poll < 40; poll++) {
    await wait(3000)
    const { status, failReason } = await api.tiktokStatus(release.id)
    if (status === 'FAILED') throw new Error(`TikTok: ${failReason ?? 'failed'}`)
    if (status === 'SEND_TO_USER_INBOX' || status === 'PUBLISH_COMPLETE') {
      update({ state: 'done', fraction: 1, message: 'In the TikTok inbox. Open TikTok → notifications to post it.' })
      return
    }
  }
  update({ state: 'done', fraction: 1, message: 'Uploaded; TikTok is still processing. Check the inbox in a few minutes.' })
}

/** Instagram: parts into R2 (from the browser or from Drive), Instagram fetches the file, the Worker publishes once it is processed. */
async function toInstagram(release: Release, source: VideoSource, update: Update) {
  needsSize(source)
  const total = sizeOf(source)
  const plan = await api.instagramUpload(release.id, total, typeOf(source))
  update({ state: 'uploading', message: source.kind === 'drive' ? 'Moving from Google Drive…' : 'Uploading…' })
  let parts: Array<{ partNumber: number; etag: string }>
  if (source.kind === 'file') {
    const answers = await chunkedUpload(
      {
        ...plan,
        request: (index) => ({
          url: `/api/releases/${release.id}/instagram/part?${new URLSearchParams({ key: plan.key, uploadId: plan.uploadId, part: String(index + 1) })}`,
        }),
      },
      source.file,
      (fraction) => update({ fraction }),
    )
    parts = answers.map((text) => JSON.parse(text) as { partNumber: number; etag: string })
  } else {
    parts = []
    for (let index = 0; index < plan.chunkCount; index++) {
      const start = index * plan.chunkSize
      const end = Math.min(start + plan.chunkSize, total)
      parts.push(
        await relay(() =>
          api.instagramDrivePart(release.id, { key: plan.key, uploadId: plan.uploadId, part: index + 1, fileId: source.video.fileId, start, end }),
        ),
      )
      update({ fraction: end / total })
    }
  }
  await api.instagramContainer(release.id, { key: plan.key, uploadId: plan.uploadId, parts })
  update({ message: 'Instagram is processing it…' })
  // Instagram fetches and transcodes the video (usually under a minute), then we publish.
  for (let poll = 0; poll < 60; poll++) {
    await wait(5000)
    const { status, url } = await api.instagramStatus(release.id)
    if (status === 'PUBLISHED') {
      update({ state: 'done', fraction: 1, url, message: 'Published on Instagram.' })
      return
    }
  }
  throw new Error('Instagram is still processing after 5 minutes. Check the account; the Reel was not published.')
}

/** Facebook: the file to the Page's Reel upload in one request (through the Worker either way), then a draft, a schedule or a public Reel. */
async function toFacebook(release: Release, source: VideoSource, update: Update) {
  needsSize(source)
  const total = sizeOf(source)
  // One request per file (see FACEBOOK_LOCAL_MAX_BYTES in the Worker).
  if (source.kind === 'file' && total > 95 * 1024 * 1024) throw new Error('Over 95 MB: publish this file from Google Drive (the Worker streams it), or export it smaller.')
  const plan = await api.facebookSession(release.id, total)
  update({ state: 'uploading', message: source.kind === 'drive' ? 'Moving from Google Drive…' : 'Uploading…' })
  if (source.kind === 'file') {
    await chunkedUpload(
      {
        ...plan,
        request: (_index, start) => ({
          url: `/api/releases/${release.id}/facebook/chunk?${new URLSearchParams({ offset: String(start), total: String(total) })}`,
          headers: { 'content-type': 'application/octet-stream' },
        }),
      },
      source.file,
      (fraction) => update({ fraction }),
    )
  } else {
    for (let index = 0; index < plan.chunkCount; index++) {
      const start = index * plan.chunkSize
      const end = index === plan.chunkCount - 1 ? total : start + plan.chunkSize
      await relay(() => api.facebookDriveChunk(release.id, { fileId: source.video.fileId, start, end, total }))
      update({ fraction: end / total })
    }
  }
  await api.facebookFinish(release.id)
  update({ message: 'Facebook is processing it…' })
  for (let poll = 0; poll < 60; poll++) {
    await wait(5000)
    const { state, url } = await api.facebookStatus(release.id)
    if (state === 'processing') continue
    const message = {
      draft: 'A draft on the Facebook Page: publish it in Meta Business Suite.',
      scheduled: 'Scheduled on the Facebook Page.',
      published: 'Published on the Facebook Page.',
    }[state]
    update({ state: 'done', fraction: 1, url, message })
    return
  }
  update({ state: 'done', fraction: 1, message: 'Uploaded; Facebook is still processing. Check the Page in a few minutes.' })
}

const DELIVERIES: Record<string, (release: Release, source: VideoSource, update: Update) => Promise<void>> = {
  youtube: toYoutube,
  tiktok: toTiktok,
  instagram: toInstagram,
  facebook: toFacebook,
}

/** Sends the video to every target of the release, one after the other; a failure stays with its platform. */
export async function deliver(release: Release, source: VideoSource, update: (platform: string, patch: Partial<Progress>) => void) {
  for (const target of release.targets) {
    const onUpdate: Update = (patch) => update(target.platform, patch)
    try {
      const send = DELIVERIES[target.platform]
      if (!send) throw new Error('Not supported yet.')
      await send(release, source, onUpdate)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Upload failed.'
      onUpdate({ state: 'failed', message })
      await api.releaseResult(release.id, target.platform, { error: message }).catch(() => undefined)
    }
  }
}
