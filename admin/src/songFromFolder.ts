import { cleanComments, cleanVideoTexts, coversByName, type AdminItem, type DriveFolderContents, type DriveImage } from '@wesang/shared'
import type { ToastContent } from '@wesang/ui'
import { api } from './api'
import { COVER_SIZE, shrinkCover } from './coverImage'

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`
const pixels = (image: DriveImage) => (image.width && image.height ? `${image.width} × ${image.height}` : 'size unknown')

/**
 * New song → From a Drive folder: everything the folder gives, in one go. The song
 * (hidden) from its package — title, description, tags, languages —, bound to the
 * folder with all its videos, and its `[Cover]` picture as the cover (brought to the
 * stored size in the browser). Where a choice was made without asking (several covers,
 * several videos, no package…), a warning says what to check. A step that fails after
 * the song exists does not undo it: it is reported, the song stays.
 */
export async function songFromFolder(contents: DriveFolderContents): Promise<{ song: AdminItem; notices: ToastContent[] }> {
  const { folder, package: pkg, videos } = contents
  const notices: ToastContent[] = []
  const filled: string[] = []

  const song = pkg.package?.song
  if (!pkg.file) notices.push({ variant: 'warning', title: 'No package in the folder', description: `Title from the folder name; fill the rest by hand, or add ${folder.name}.json and Load from the package.` })
  else if (pkg.errors) {
    const first = Object.entries(pkg.errors)[0]
    notices.push({ variant: 'warning', title: `${pkg.file.name} cannot be used`, description: `${first?.[0] ? `${first[0]}: ` : ''}${first?.[1] ?? ''} — title from the folder name.` })
  }

  let item = await api.createItem({
    kind: 'song',
    isPublished: false,
    title: song?.title ?? folder.name,
    description: song?.description ?? null,
    publishedAt: null,
    tags: song?.tags ?? [],
    links: [],
    language: song?.language ?? null,
    audioLanguage: song?.audioLanguage ?? null,
    hooks: song?.hooks ?? [],
    videoTexts: cleanVideoTexts(pkg.package?.videoTexts ?? []),
    comments: cleanComments(song?.comments ?? []),
    profile: song?.profile ?? null,
  })
  if (song) {
    filled.push('title')
    if (song.description) filled.push('description')
    if (song.tags?.length) filled.push(plural(song.tags.length, 'tag'))
  }

  try {
    // All the folder's videos take part (the post picks one), each with the covers named for it; a master or an outtake is unchecked in Edit files….
    const covers = coversByName(videos, contents.videoCovers)
    await api.bindSongVideos(item.id, folder.id, videos.map((video) => video.fileId), covers)
    if (videos.length > 0) filled.push(plural(videos.length, 'video'))
    const used = new Set(Object.values(covers).flat())
    if (used.size > 0) filled.push(plural(used.size, 'video cover'))
    const orphans = contents.videoCovers.filter((cover) => !used.has(cover.fileId))
    if (orphans.length > 0) {
      notices.push({ variant: 'warning', title: `${plural(orphans.length, 'video cover')} named for no video`, description: `${orphans.map((cover) => cover.name).join(', ')}: not bound. A cover goes with the videos its marks name ([CoverVideo, 9x16] → any 9x16 video); bind it by hand in Edit files….` })
    }
    if (videos.length === 0) notices.push({ title: 'No videos in the folder yet', description: 'The folder is bound: add the clips to it, then Edit files….' })
    if (videos.length > 1) {
      notices.push({ variant: 'warning', title: `${plural(videos.length, 'video')} bound`, description: `${videos.map((video) => video.name).join(', ')}. Uncheck in Edit files… any that is not for publishing.` })
    }
  } catch (cause) {
    notices.push({ variant: 'warning', title: 'The folder could not be bound', description: cause instanceof Error ? cause.message : String(cause) })
    return { song: item, notices: [summary(folder.name, filled), ...notices] }
  }

  const covers = contents.covers
  const cover = covers[0]
  if (!cover) notices.push({ title: 'No cover in the folder', description: `No picture named “${folder.name} [Cover]…”. Upload one in Cover, or use a store’s.` })
  else {
    if (covers.length > 1) {
      notices.push({ variant: 'warning', title: `${plural(covers.length, 'cover')} in the folder`, description: `Took “${cover.name}” (${covers.map((other) => other.name).join(', ')}). Check the cover.` })
    }
    if (cover.width && cover.height && (cover.width !== cover.height || cover.width < COVER_SIZE)) {
      notices.push({ variant: 'warning', title: 'The cover is not a square of at least 1024 px', description: `“${cover.name}” is ${pixels(cover)}.` })
    }
    try {
      item = await api.uploadCover(item.id, await shrinkCover(await api.driveCoverFile(item.id, cover)))
      filled.push(`cover ${pixels(cover)}`)
    } catch (cause) {
      notices.push({ variant: 'warning', title: 'The cover could not be set', description: cause instanceof Error ? cause.message : String(cause) })
    }
  }

  return { song: item, notices: [summary(folder.name, filled), ...notices] }
}

const summary = (folder: string, filled: string[]): ToastContent => ({
  title: `New song from “${folder}”`,
  description: filled.length > 0 ? `Filled: ${filled.join(', ')}. Hidden until you publish it.` : 'Nothing could be filled from the folder.',
})
