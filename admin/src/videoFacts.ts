import {
  aspectLabel,
  fileExtension,
  formatBytes,
  formatSeconds,
  PLATFORM_REQUIREMENTS,
  requirementsFor,
  videoProblems,
  type DriveVideo,
} from '@wesang/shared'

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

/** Per platform of the registry, what does not fit. */
export function compatibility(video: DriveVideo): Array<{ platform: string; problems: string[] }> {
  return Object.values(PLATFORM_REQUIREMENTS)
    .map((requirements) => ({ platform: requirements.label, problems: videoProblems(factsForCheck(video), requirements) }))
    .filter((entry) => entry.problems.length > 0)
}
