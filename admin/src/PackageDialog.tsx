import { useEffect, useMemo, useState } from 'react'
import { BrandIcon, Button, Checkbox, DialogTrigger, Modal } from '@wesang/ui'
import {
  assemblePost,
  DISTRIBUTION_PLATFORMS,
  type Post,
  type PostInput,
  type SiteSettings,
  type SongPackageResponse,
} from '@wesang/shared'
import { api, type AdminItem } from './api'

// "Update from the package": the song package (<song>.json in the bound Drive
// folder) into the song and its drafts — one way, chosen per part, shown before
// it is applied. Sent / published posts are never touched.

const AVAILABLE = DISTRIBUTION_PLATFORMS.filter((spec) => spec.status === 'available')

const sameList = (a: string[], b: string[]) => a.join('\n') === b.join('\n')
const short = (text: string) => (text.length > 80 ? `${text.slice(0, 80)}…` : text) || '(empty)'

interface Change {
  /** What changes, one line each. */
  lines: string[]
}

function postChanges(current: Post | null, next: PostInput, labels: (id: string) => string): Change {
  if (!current) return { lines: ['new tab'] }
  const lines: string[] = []
  if (current.title !== next.title) lines.push(`title: ${short(current.title)} → ${short(next.title)}`)
  if (current.description !== next.description) lines.push('text: rewritten from the package')
  if (!sameList(current.tags, next.tags)) lines.push(`tags: ${next.tags.join(', ') || '(none)'}`)
  const options = Object.keys(next.options).filter((key) => JSON.stringify(current.options[key] ?? null) !== JSON.stringify(next.options[key] ?? null))
  if (options.length > 0) lines.push(`settings: ${options.map(labels).join(', ')}`)
  return { lines }
}

interface PackageDialogProps {
  song: AdminItem
  posts: Post[]
  settings: SiteSettings
  labels: Record<string, string>
  /** Tabs with unsaved edits (their edits are replaced when updated). */
  dirty: Record<string, boolean>
  onApplied: (song: AdminItem, posts: Post[]) => void
  close: () => void
}

function PackageDialog({ song, posts, settings, labels, dirty, onApplied, close }: PackageDialogProps) {
  const [loaded, setLoaded] = useState<SongPackageResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [chosen, setChosen] = useState<Set<string> | null>(null)
  const [isApplying, setApplying] = useState(false)

  useEffect(() => {
    api
      .songPackage(song.id)
      .then(setLoaded)
      .catch((cause: Error) => setError(cause.message))
  }, [song.id])

  const pkg = loaded?.package ?? null
  const songNext = pkg && {
    title: pkg.song.title,
    description: pkg.song.description ?? song.description,
    tags: pkg.song.tags ?? song.tags,
  }
  const songLines = songNext
    ? [
        songNext.title !== song.title ? `title: ${short(song.title)} → ${short(songNext.title)}` : null,
        (songNext.description ?? '') !== (song.description ?? '') ? 'description: replaced' : null,
        !sameList(songNext.tags, song.tags) ? `tags: ${songNext.tags.join(', ') || '(none)'}` : null,
      ].filter((line): line is string => line !== null)
    : []

  const rows = useMemo(() => {
    if (!pkg) return []
    return AVAILABLE.map((spec) => {
      const current = posts.find((post) => post.platform === spec.id) ?? null
      const locked = current !== null && current.status !== 'draft'
      // The text uses the song's links as they are (the package does not hold links).
      const next = assemblePost({ pkg, platform: spec.id, settings, links: song.links, labels, currentOptions: current?.options ?? null })
      const fieldLabel = (id: string) => spec.fields.find((field) => field.id === id)?.label ?? id
      return { spec, current, locked, next, change: postChanges(current, next, fieldLabel) }
    })
  }, [pkg, posts, settings, song.links, labels])

  // Preselected: the song when it changes, and the drafts that change. New tabs are opt-in.
  const selected =
    chosen ??
    new Set([
      ...(songLines.length > 0 ? ['site'] : []),
      ...rows.filter((row) => row.current?.status === 'draft' && row.change.lines.length > 0).map((row) => row.spec.id),
    ])
  const toggle = (key: string, on: boolean) => {
    const next = new Set(selected)
    if (on) next.add(key)
    else next.delete(key)
    setChosen(next)
  }

  async function apply() {
    if (!pkg || !songNext) return
    setApplying(true)
    setError(null)
    try {
      let saved = song
      if (selected.has('site')) {
        saved = await api.updateItem(song.id, {
          kind: song.kind,
          isPublished: song.isPublished,
          title: songNext.title,
          description: songNext.description,
          publishedAt: song.publishedAt,
          tags: songNext.tags,
          links: song.links,
        })
      }
      const updated: Post[] = []
      for (const row of rows) {
        if (!selected.has(row.spec.id) || row.locked) continue
        updated.push(await api.savePost(song.id, row.spec.id, row.next))
      }
      onApplied(saved, updated)
      close()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not apply.')
    } finally {
      setApplying(false)
    }
  }

  const count = [...selected].filter((key) => key === 'site' || rows.some((row) => row.spec.id === key && !row.locked)).length

  return (
    <div className="package-dialog">
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}
      {!loaded && !error && <p className="editor-hint">Reading the song folder…</p>}
      {loaded && !loaded.folder && <p className="editor-hint">No Google Drive folder is bound to this song yet: We Sang tab → Videos → Bind a Drive folder.</p>}
      {loaded?.folder && !loaded.file && (
        <p className="editor-hint">
          No package in <strong>{loaded.folder.name}</strong>: expected <code className="package-code">{loaded.folder.name}.json</code> (docs/song-package.md).
        </p>
      )}
      {loaded?.errors && (
        <div className="editor-error" role="alert">
          <p className="package-error-title">{loaded.file?.name} cannot be used:</p>
          <ul className="post-check-list">
            {Object.entries(loaded.errors).map(([path, message]) => (
              <li key={path}>
                {path && <code className="package-code">{path}</code>} {message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {pkg && loaded?.file && songNext && (
        <>
          <p className="editor-hint">
            <strong>{loaded.file.name}</strong> · changed {new Date(loaded.file.modifiedTime).toLocaleString()}
            {pkg.updatedBy && ` · by ${pkg.updatedBy}`}. Only drafts are filled; nothing is published.
          </p>

          <ul className="import-list">
            <li className="import-row">
              <Checkbox isSelected={selected.has('site')} isDisabled={songLines.length === 0} onChange={(on) => toggle('site', on)}>
                <span className="import-text">
                  <span className="row-title">We Sang (the song)</span>
                  <span className="editor-hint">{songLines.length > 0 ? songLines.join(' · ') : 'Already as in the package.'}</span>
                </span>
              </Checkbox>
            </li>
            {rows.map(({ spec, current, locked, change }) => (
              <li key={spec.id} className="import-row">
                <Checkbox
                  isSelected={selected.has(spec.id) && !locked}
                  isDisabled={locked || change.lines.length === 0}
                  onChange={(on) => toggle(spec.id, on)}
                >
                  <span className="import-text">
                    <span className="row-title">
                      <BrandIcon brand={spec.id} /> {spec.label}
                    </span>
                    <span className="editor-hint">
                      {locked
                        ? `${current!.status === 'sent' ? 'Sent' : 'Published'}: not touched.`
                        : change.lines.length > 0
                          ? change.lines.join(' · ')
                          : 'Already as in the package.'}
                      {!locked && dirty[spec.id] && ' · ⚠ its unsaved edits are replaced'}
                    </span>
                  </span>
                </Checkbox>
              </li>
            ))}
          </ul>
          <p className="editor-hint">Texts follow each platform’s template (Settings → Platforms → ⚙) unless the package gives a platform its own.</p>
        </>
      )}

      <div className="editor-actions">
        {pkg && (
          <Button onPress={() => void apply()} isDisabled={isApplying || count === 0}>
            {isApplying ? 'Applying…' : `Apply (${count})`}
          </Button>
        )}
        <Button variant="secondary" onPress={close} isDisabled={isApplying}>
          {pkg ? 'Cancel' : 'Close'}
        </Button>
      </div>
    </div>
  )
}

/** The song page's "Update from the package…" button and its dialog. */
export function PackageButton(props: Omit<PackageDialogProps, 'close'>) {
  return (
    <DialogTrigger>
      <Button variant="secondary">Update from the package…</Button>
      <Modal title={`Song package · ${props.song.title}`} size="lg">
        {({ close }) => <PackageDialog {...props} close={close} />}
      </Modal>
    </DialogTrigger>
  )
}
