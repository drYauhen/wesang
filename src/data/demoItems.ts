import type { Item, ItemLink } from '@wesang/shared'

// Placeholder content shown until the API has songs (removed in roadmap step 6).
// Thumbnails are generated SVG data URLs, so they go through the same
// thumbnailUrl -> texture path as real images.

const PALETTE = ['#ff3d9a', '#2de2e6', '#ffd166', '#8a5cff', '#ff7a45', '#3dff9a']
const SONG_COUNT = 24
const LINKS: Record<string, ItemLink> = {
  youtube: { platform: 'youtube', label: 'YouTube', url: 'https://www.youtube.com/' },
  tiktok: { platform: 'tiktok', label: 'TikTok', url: 'https://www.tiktok.com/' },
  suno: { platform: 'suno', label: 'Suno', url: 'https://suno.com/' },
  instagram: { platform: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/' },
  spotify: { platform: 'spotify', label: 'Spotify', url: 'https://open.spotify.com/' },
  shorts: { platform: 'youtube-shorts', label: 'YouTube Shorts', url: 'https://www.youtube.com/shorts' },
  facebook: { platform: 'facebook', label: 'Facebook', url: 'https://www.facebook.com/' },
  x: { platform: 'x', label: 'X', url: 'https://x.com/' },
}

// Already in default priority order, like the API returns them. Varied on purpose:
// some songs are everywhere, some miss YouTube, some have a single link.
const LINK_SETS: ItemLink[][] = [
  [LINKS.youtube, LINKS.tiktok, LINKS.suno, LINKS.instagram, LINKS.spotify],
  [LINKS.youtube],
  [LINKS.tiktok, LINKS.suno, LINKS.shorts],
  [LINKS.youtube, LINKS.suno, LINKS.facebook, LINKS.x],
  [LINKS.suno],
  [LINKS.instagram, LINKS.x],
]

// Mixed proportions, like real video stills: 16:9, 9:16, 3:4, 1:1, 4:5.
const SIZES: Array<[number, number]> = [
  [512, 288],
  [512, 910],
  [512, 683],
  [512, 512],
  [512, 640],
]

function demoSize(index: number): [number, number] {
  return SIZES[(index * 7) % SIZES.length]
}

function thumbnail(index: number, frame = 0): string {
  const [w, h] = demoSize(index)
  const a = PALETTE[index % PALETTE.length]
  const b = PALETTE[(index * 3 + 1) % PALETTE.length]
  const c = PALETTE[(index * 5 + 2) % PALETTE.length]
  const angle = (index * 47 + frame * 120) % 360
  const cx = w * (0.25 + ((index * 83 + frame * 17) % 50) / 100)
  const cy = h * (0.25 + ((index * 59 + frame * 23) % 50) / 100)
  const r = Math.min(w, h) * (0.18 + ((index * 37) % 18) / 100)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs><linearGradient id="g" gradientTransform="rotate(${angle} .5 .5)"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="#0d0b14"/></linearGradient></defs>
<rect width="${w}" height="${h}" fill="url(#g)"/>
<circle cx="${cx}" cy="${cy}" r="${r}" fill="${b}" opacity=".75"/>
<circle cx="${w - cx}" cy="${h - cy / 2}" r="${r * 0.6}" fill="${c}" opacity=".6"/>
<text x="${w / 2}" y="${h / 2 + 40}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="120" font-weight="700" fill="#fff">${String(index + 1).padStart(2, '0')}</text>
</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

export const DEMO_ITEMS: Item[] = [
  ...['youtube', 'tiktok', 'suno'].map(
    (platform, index): Item => ({
      id: `demo-profile-${platform}`,
      kind: 'profile',
      title: `We Sang on ${LINKS[platform].label}`,
      description: null,
      links: [LINKS[platform]],
      thumbnailUrl: null,
      thumbnailWidth: null,
      thumbnailHeight: null,
      previewFrames: [],
      previewVideoUrl: null,
      publishedAt: null,
      tags: [],
      sortOrder: index,
    }),
  ),
  ...Array.from(
    { length: SONG_COUNT },
    (_, index): Item => ({
      id: `demo-song-${index + 1}`,
      kind: 'song',
      title: `Demo song ${String(index + 1).padStart(2, '0')}`,
      description: 'Placeholder song',
      links: LINK_SETS[index % LINK_SETS.length],
      thumbnailUrl: thumbnail(index),
      thumbnailWidth: demoSize(index)[0],
      thumbnailHeight: demoSize(index)[1],
      // Three variations of the cover stand in for frames from the video.
      previewFrames: [1, 2, 3].map((frame) => thumbnail(index, frame)),
      previewVideoUrl: null,
      publishedAt: new Date(Date.UTC(2026, 0, 1 + index * 9)).toISOString(),
      tags: ['demo'],
      sortOrder: index,
    }),
  ),
]
