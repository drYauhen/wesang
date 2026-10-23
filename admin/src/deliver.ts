// Delivery of one video file to one platform of a release, from the browser.
// A new platform = a branch here (+ its adapter in admin/worker/distribute/).

import type { Release } from '@wesang/shared'
import { api } from './api'
import { chunkedUpload } from './chunkedUpload'
import { resumableUpload } from './resumableUpload'

export interface Progress {
  state: 'waiting' | 'uploading' | 'done' | 'failed'
  fraction: number
  message?: string
  url?: string | null
}

type Update = (patch: Partial<Progress>) => void

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** YouTube: the browser PUTs the file to a resumable session the Worker opened. */
async function toYoutube(release: Release, file: File, update: Update) {
  const { uploadUrl } = await api.youtubeSession(release.id, file.size, file.type)
  update({ state: 'uploading', message: 'Uploading…' })
  const { body } = await resumableUpload(uploadUrl, file, (fraction) => update({ fraction }))
  if (!body.id) throw new Error('YouTube did not return a video id.')
  const done = await api.releaseResult(release.id, 'youtube', { remoteId: body.id })
  const remote = done.release.targets.find((target) => target.platform === 'youtube')
  update({ state: 'done', fraction: 1, url: remote?.remoteUrl, message: 'Uploaded. YouTube is processing it.' })
}

/** TikTok: chunks through the Worker's relay, then a draft lands in the inbox. */
async function toTiktok(release: Release, file: File, update: Update) {
  const plan = await api.tiktokSession(release.id, file.size)
  update({ state: 'uploading', message: 'Uploading…' })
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

/** Instagram: parts into R2, Instagram fetches the file, the Worker publishes once it is processed. */
async function toInstagram(release: Release, file: File, update: Update) {
  const plan = await api.instagramUpload(release.id, file.size, file.type)
  update({ state: 'uploading', message: 'Uploading…' })
  const answers = await chunkedUpload(
    {
      ...plan,
      request: (index) => ({
        url: `/api/releases/${release.id}/instagram/part?${new URLSearchParams({ key: plan.key, uploadId: plan.uploadId, part: String(index + 1) })}`,
      }),
    },
    file,
    (fraction) => update({ fraction }),
  )
  const parts = answers.map((text) => JSON.parse(text) as { partNumber: number; etag: string })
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

const DELIVERIES: Record<string, (release: Release, file: File, update: Update) => Promise<void>> = {
  youtube: toYoutube,
  tiktok: toTiktok,
  instagram: toInstagram,
}

/** Sends the file to every target of the release, one after the other; a failure stays with its platform. */
export async function deliver(release: Release, file: File, update: (platform: string, patch: Partial<Progress>) => void) {
  for (const target of release.targets) {
    const onUpdate: Update = (patch) => update(target.platform, patch)
    try {
      const send = DELIVERIES[target.platform]
      if (!send) throw new Error('Not supported yet.')
      await send(release, file, onUpdate)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Upload failed.'
      onUpdate({ state: 'failed', message })
      await api.releaseResult(release.id, target.platform, { error: message }).catch(() => undefined)
    }
  }
}
