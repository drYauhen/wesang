import {
  aspectLabel,
  fileExtension,
  formatBytes,
  formatSeconds,
  isYoutubeShort,
  PLATFORM_REQUIREMENTS,
  requirementsFor,
  videoProblems,
  type DriveImage,
  type DriveVideo,
  type Post,
  type SongVideo,
} from '@wesang/shared'
import { driveThumbnailUrl } from './api'
import type { LocalFacts, VideoSource } from './deliver'

// What a Drive video is, in words, and what does not fit where (from the compatibility registry).

/** "16:9 · 3:42 min · 1920×1080 · 410 MB" — whatever Drive knows. */
export function facts(video: DriveVideo): string {
  return [
    video.width && video.height ? aspectLabel(video.width, video.height) : null,
    video.durationSeconds !== null ? formatSeconds(Math.round(video.durationSeconds)) : null,
    video.width && video.height ? `${video.width}×${video.height}` : null,
    video.sizeBytes !== null ? formatBytes(video.sizeBytes) : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

export const fullName = (video: DriveVideo) => (video.path ? `${video.path}/${video.name}` : video.name)

const factsForCheck = (video: DriveVideo) => ({
  sizeBytes: video.sizeBytes ?? undefined,
  durationSeconds: video.durationSeconds ?? undefined,
  width: video.width ?? undefined,
  height: video.height ?? undefined,
  container: fileExtension(video.name) || undefined,
})

/** What does not fit one platform ([] = fits, as far as the registry and the known facts tell). */
export function problemsFor(video: DriveVideo, platform: string): string[] {
  const requirements = requirementsFor(platform)
  return requirements ? videoProblems(factsForCheck(video), requirements) : []
}

/** What does not fit one platform, for a Drive video or a local file (the facts the browser could read). */
export function sourceProblems(source: VideoSource, platform: string): string[] {
  if (source.kind === 'drive') return problemsFor(source.video, platform)
  const requirements = requirementsFor(platform)
  if (!requirements) return []
  return videoProblems(
    {
      sizeBytes: source.file.size,
      durationSeconds: source.facts?.durationSeconds,
      width: source.facts?.width,
      height: source.facts?.height,
      container: fileExtension(source.file.name) || undefined,
    },
    requirements,
  )
}

/** Length and frame size of a local video file, read by the browser from its metadata; null when it cannot play the format. */
export function readLocalFacts(file: File): Promise<LocalFacts | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    const done = (facts: LocalFacts | null) => {
      URL.revokeObjectURL(url)
      video.removeAttribute('src')
      resolve(facts)
    }
    video.preload = 'metadata'
    video.onloadedmetadata = () =>
      done(Number.isFinite(video.duration) && video.videoWidth ? { durationSeconds: video.duration, width: video.videoWidth, height: video.videoHeight } : null)
    video.onerror = () => done(null)
    video.src = url
  })
}

/**
 * A post's default label from its video's name: the free marks after the role,
 * without the aspect ("Starlight [Video, Teaser, 9x16].mp4" → "Teaser"); see media-kit/app/contract.md.
 */
export function labelFromVideo(name: string): string {
  const inside = /\[([^\]]*)\]/.exec(name)?.[1]
  if (!inside) return ''
  return inside
    .split(',')
    .map((part) => part.trim())
    .slice(1)
    .filter((mark) => mark && !/^\d+x\d+$/i.test(mark))
    .join(' · ')
}

/** The file name of what a publish sends. */
export const sourceName = (source: VideoSource) => (source.kind === 'file' ? source.file.name : fullName(source.video))

/** Whether YouTube makes this video a Short (see `isYoutubeShort`); a local file by the facts the browser read. */
export const sourceIsShort = (source: VideoSource) =>
  isYoutubeShort(
    source.kind === 'drive'
      ? source.video
      : { name: source.file.name, width: source.facts?.width ?? null, height: source.facts?.height ?? null, durationSeconds: source.facts?.durationSeconds ?? null },
  ) === true

/** Per platform of the registry, what does not fit. */
export function compatibility(video: DriveVideo): Array<{ platform: string; problems: string[] }> {
  return Object.values(PLATFORM_REQUIREMENTS)
    .map((requirements) => ({ platform: requirements.label, problems: videoProblems(factsForCheck(video), requirements) }))
    .filter((entry) => entry.problems.length > 0)
}

/** A post's video among the song's videos: by its Drive id, or — older posts — by the name it was saved with. */
export const postVideo = (post: Post, videos: SongVideo[]) =>
  videos.find((video) => video.fileId === post.videoFileId) ?? (post.videoName ? videos.find((video) => fullName(video) === post.videoName) : undefined)

/** A picture's size and proportions ("2160 × 3840 · 9:16"). */
export const pictureFacts = (picture: DriveImage) =>
  picture.width && picture.height ? `${picture.width} × ${picture.height} · ${aspectLabel(picture.width, picture.height)}` : 'Drive has no size yet'

/** Drive's small picture of a video cover. */
export const coverThumbnail = (cover: DriveImage) => driveThumbnailUrl({ fileId: cover.fileId, modifiedTime: cover.modifiedTime ?? '' })
