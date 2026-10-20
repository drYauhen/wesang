import type { Item } from '../../shared/item.ts'

// Placeholder content shown until the API has clips (removed in roadmap step 6).
// Thumbnails are generated SVG data URLs, so they go through the same
// thumbnailUrl -> texture path as real images.

const PALETTE = ['#ff3d9a', '#2de2e6', '#ffd166', '#8a5cff', '#ff7a45', '#3dff9a']
const CLIP_COUNT = 24
const PLATFORMS = ['youtube', 'youtube', 'tiktok', 'suno']

function thumbnail(index: number): string {
  const a = PALETTE[index % PALETTE.length]
  const b = PALETTE[(index * 3 + 1) % PALETTE.length]
  const c = PALETTE[(index * 5 + 2) % PALETTE.length]
  const angle = (index * 47) % 360
  const cx = 120 + ((index * 83) % 280)
  const cy = 140 + ((index * 59) % 240)
  const r = 90 + ((index * 37) % 90)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
<defs><linearGradient id="g" gradientTransform="rotate(${angle} .5 .5)"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="#0d0b14"/></linearGradient></defs>
<rect width="512" height="512" fill="url(#g)"/>
<circle cx="${cx}" cy="${cy}" r="${r}" fill="${b}" opacity=".75"/>
<circle cx="${512 - cx}" cy="${512 - cy / 2}" r="${r * 0.6}" fill="${c}" opacity=".6"/>
<text x="256" y="380" text-anchor="middle" font-family="system-ui, sans-serif" font-size="120" font-weight="700" fill="#fff">${String(index + 1).padStart(2, '0')}</text>
</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

export const DEMO_ITEMS: Item[] = [
  ...['youtube', 'tiktok', 'suno'].map(
    (platform, index): Item => ({
      id: `demo-profile-${platform}`,
      kind: 'profile',
      title: `We Sang on ${platform}`,
      description: null,
      platform,
      url: `https://www.${platform}.com/`,
      thumbnailUrl: null,
      publishedAt: null,
      tags: [],
      sortOrder: index,
    }),
  ),
  ...Array.from(
    { length: CLIP_COUNT },
    (_, index): Item => ({
      id: `demo-clip-${index + 1}`,
      kind: 'clip',
      title: `Demo song ${String(index + 1).padStart(2, '0')}`,
      description: 'Placeholder clip',
      platform: PLATFORMS[index % PLATFORMS.length],
      url: 'https://www.youtube.com/',
      thumbnailUrl: thumbnail(index),
      publishedAt: new Date(Date.UTC(2026, 0, 1 + index * 9)).toISOString(),
      tags: ['demo'],
      sortOrder: index,
    }),
  ),
]
