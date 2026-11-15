import { useEffect, useMemo, useState } from 'react'
import { BrandIcon, Button, Checkbox, DialogTrigger, Modal } from '@wesang/ui'
import { assemblePost, DISTRIBUTION_PLATFORMS, isYoutubeShort, songForVideo, type PlatformSpec, type Post, type PostInput, type SiteSettings, type SongVideo } from '@wesang/shared'
import { api, type AdminItem } from './api'
import { postName } from './postOptions'
import { postVideo } from './videoFacts'

// "Refresh drafts from the song": the saved song (the We Sang tab, the master
// record) into its drafts — every draft post, and a first post on platforms the
// song is not on yet —, chosen per row and shown before it is applied. Sent /
// published posts are never touched.

const AVAILABLE = DISTRIBUTION_PLATFORMS.filter((spec) => spec.status === 'available')

const sameList = (a: string[], b: string[]) => a.join('\n') === b.join('\n')
const short = (text: string) => (text.length > 80 ? `${text.slice(0, 80)}…` : text) || '(empty)'

function changes(current: Post | null, next: PostInput, fieldLabel: (id: string) => string): string[] {
  if (!current) return ['new post']
  const lines: string[] = []
  if (current.title !== next.title) lines.push(`title: ${short(current.title)} → ${short(next.title)}`)
  if (current.description !== next.description) lines.push('text: rewritten from the song')
  if (!sameList(current.tags, next.tags)) lines.push(`tags: ${next.tags.join(', ') || '(none)'}`)
  const options = Object.keys(next.options).filter((key) => JSON.stringify(current.options[key] ?? null) !== JSON.stringify(next.options[key] ?? null))
  if (options.length > 0) lines.push(`settings: ${options.map(fieldLabel).join(', ')}`)
  return lines
}

/** One draft to refresh, or a first post to create (`current` null). */
interface Row {
  key: string
  spec: PlatformSpec
  name: string
  current: Post | null
  locked: boolean
  next: PostInput
  lines: string[]
}

interface RefreshDraftsProps {
  song: AdminItem
  posts: Post[]
  settings: SiteSettings
  labels: Record<string, string>
  /** Panels with unsaved edits, by key: the song's (then it is not the saved one yet) and the posts' (by id: replaced). */
  dirty: Record<string, boolean>
  /** The key of the song's own tab in `dirty`. */
  songTab: string
  onApplied: (posts: Post[]) => void
  close: () => void
}

function RefreshDialog({ song, posts, settings, labels, dirty, songTab, onApplied, close }: RefreshDraftsProps) {
  const [chosen, setChosen] = useState<Set<string> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isApplying, setApplying] = useState(false)
  // The song's videos: a YouTube draft whose video is a Short is filled from the Shorts template.
  const [videos, setVideos] = useState<SongVideo[]>([])
  useEffect(() => {
    api
      .songVideos(song.id)
      .then((response) => setVideos(response.videos))
      .catch(() => undefined)
  }, [song.id])

  const rows = useMemo(() => {
    const isShort = (post: Post) => {
      const video = postVideo(post, videos)
      return post.platform === 'youtube' && video !== undefined && isYoutubeShort(video) === true
    }
    return AVAILABLE.flatMap((spec): Row[] => {
      const fieldLabel = (id: string) => spec.fields.find((field) => field.id === id)?.label ?? id
      const onPlatform = posts.filter((post) => post.platform === spec.id)
      // Not on this platform yet: a first post, opt-in.
      if (onPlatform.length === 0) {
        const next = assemblePost({ song: songForVideo(song, null), platform: spec.id, settings, labels, currentOptions: null })
        return [{ key: `new:${spec.id}`, spec, name: spec.label, current: null, locked: false, next, lines: changes(null, next, fieldLabel) }]
      }
      return onPlatform.map((current, index) => {
        // The post's own video takes its text for videos (marks in the name), as the tab does.
        const next = assemblePost({ song: songForVideo(song, current.videoName), platform: spec.id, settings, labels, currentOptions: current.options, short: isShort(current), clipKind: current.clipKind, hook: current.hook })
        const name = onPlatform.length > 1 ? `${spec.label} · ${postName(current, index)}` : spec.label
        return { key: current.id, spec, name, current, locked: current.status !== 'draft', next, lines: changes(current, next, fieldLabel) }
      })
    })
  }, [song, posts, settings, labels, videos])

  // Preselected: the drafts that change. New posts are opt-in.
  const selected = chosen ?? new Set(rows.filter((row) => row.current?.status === 'draft' && row.lines.length > 0).map((row) => row.key))
  const toggle = (key: string, on: boolean) => {
    const next = new Set(selected)
    if (on) next.add(key)
    else next.delete(key)
    setChosen(next)
  }
  const applicable = rows.filter((row) => selected.has(row.key) && !row.locked && row.lines.length > 0)

  async function apply() {
    setApplying(true)
    setError(null)
    try {
      const saved: Post[] = []
      for (const row of applicable) {
        saved.push(row.current ? await api.savePost(song.id, row.current.id, row.next) : await api.createPost(song.id, row.spec.id, row.next))
      }
      onApplied(saved)
      close()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not apply.')
    } finally {
      setApplying(false)
    }
  }

  return (
    <div className="package-dialog">
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}
      {dirty[songTab] && (
        <p className="editor-error" role="alert">
          The We Sang tab has unsaved edits: the drafts are made from the saved song. Save it first to include them.
        </p>
      )}
      <p className="editor-hint">
        From the saved song (title, description, tags, languages, links) through each platform’s template (Settings → Platforms → ⚙). Only drafts
        are filled; nothing is published.
      </p>
      <ul className="import-list">
        {rows.map(({ key, spec, name, current, locked, lines }) => (
          <li key={key} className="import-row">
            <Checkbox isSelected={selected.has(key) && !locked} isDisabled={locked || lines.length === 0} onChange={(on) => toggle(key, on)}>
              <span className="import-text">
                <span className="row-title">
                  <BrandIcon brand={spec.id} /> {name}
                </span>
                <span className="editor-hint">
                  {locked ? `${current!.status === 'sent' ? 'Sent' : 'Published'}: not touched.` : lines.length > 0 ? lines.join(' · ') : 'Already as the song says.'}
                  {!locked && current && dirty[current.id] && ' · ⚠ its unsaved edits are replaced'}
                </span>
              </span>
            </Checkbox>
          </li>
        ))}
      </ul>
      <div className="editor-actions">
        <Button onPress={() => void apply()} isDisabled={isApplying || applicable.length === 0}>
          {isApplying ? 'Applying…' : `Apply (${applicable.length})`}
        </Button>
        <Button variant="secondary" onPress={close} isDisabled={isApplying}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

/** The song page's "Refresh drafts…": new and existing drafts from the saved song. */
export function RefreshDraftsButton(props: Omit<RefreshDraftsProps, 'close'>) {
  return (
    <DialogTrigger>
      <Button variant="secondary">Refresh drafts…</Button>
      <Modal title={`Drafts from “${props.song.title}”`} size="lg">
        {({ close }) => <RefreshDialog {...props} close={close} />}
      </Modal>
    </DialogTrigger>
  )
}
