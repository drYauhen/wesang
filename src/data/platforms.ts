const PLATFORM_LABELS: Record<string, string> = {
  youtube: 'YouTube',
  tiktok: 'TikTok',
  suno: 'Suno',
  instagram: 'Instagram',
  spotify: 'Spotify',
}

export function platformLabel(platform: string): string {
  return PLATFORM_LABELS[platform] ?? platform
}
