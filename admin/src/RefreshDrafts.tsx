import { useMemo, useState } from 'react'
import { BrandIcon, Button, Checkbox, DialogTrigger, Modal } from '@wesang/ui'
import { assemblePost, DISTRIBUTION_PLATFORMS, type Post, type PostInput, type SiteSettings } from '@wesang/shared'
import { api, type AdminItem } from './api'

// "Refresh drafts from the song": the saved song (the We Sang tab, the master
// record) into its platforms' drafts — new tabs too —, chosen per platform and
// shown before it is applied. Sent / published posts are never touched.

const AVAILABLE = DISTRIBUTION_PLATFORMS.filter((spec) => spec.status === 'available')

const sameList = (a: string[], b: string[]) => a.join('\n') === b.join('\n')
const short = (text: string) => (text.length > 80 ? `${text.slice(0, 80)}…` : text) || '(empty)'

function changes(current: Post | null, next: PostInput, fieldLabel: (id: string) => string): string[] {
  if (!current) return ['new tab']
  const lines: string[] = []
  if (current.title !== next.title) lines.push(`title: ${short(current.title)} → ${short(next.title)}`)
  if (current.description !== next.description) lines.push('text: rewritten from the song')
  if (!sameList(current.tags, next.tags)) lines.push(`tags: ${next.tags.join(', ') || '(none)'}`)
  const options = Object.keys(next.options).filter((key) => JSON.stringify(current.options[key] ?? null) !== JSON.stringify(next.options[key] ?? null))
  if (options.length > 0) lines.push(`settings: ${options.map(fieldLabel).join(', ')}`)
  return lines
}

interface RefreshDraftsProps {
  song: AdminItem
  posts: Post[]
  settings: SiteSettings
  labels: Record<string, string>
  /** Tabs with unsaved edits: the song's (then it is not the saved one yet) and the drafts' (replaced). */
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

  const rows = useMemo(
    () =>
      AVAILABLE.map((spec) => {
        const current = posts.find((post) => post.platform === spec.id) ?? null
        const locked = current !== null && current.status !== 'draft'
        const next = assemblePost({ song, platform: spec.id, settings, labels, currentOptions: current?.options ?? null })
        const fieldLabel = (id: string) => spec.fields.find((field) => field.id === id)?.label ?? id
        return { spec, current, locked, next, lines: changes(current, next, fieldLabel) }
      }),
    [song, posts, settings, labels],
  )

  // Preselected: the drafts that change. New tabs are opt-in.
  const selected = chosen ?? new Set(rows.filter((row) => row.current?.status === 'draft' && row.lines.length > 0).map((row) => row.spec.id))
  const toggle = (key: string, on: boolean) => {
    const next = new Set(selected)
    if (on) next.add(key)
    else next.delete(key)
    setChosen(next)
  }
  const applicable = rows.filter((row) => selected.has(row.spec.id) && !row.locked && row.lines.length > 0)

  async function apply() {
    setApplying(true)
    setError(null)
    try {
      const saved: Post[] = []
      for (const row of applicable) saved.push(await api.savePost(song.id, row.spec.id, row.next))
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
        {rows.map(({ spec, current, locked, lines }) => (
          <li key={spec.id} className="import-row">
            <Checkbox isSelected={selected.has(spec.id) && !locked} isDisabled={locked || lines.length === 0} onChange={(on) => toggle(spec.id, on)}>
              <span className="import-text">
                <span className="row-title">
                  <BrandIcon brand={spec.id} /> {spec.label}
                </span>
                <span className="editor-hint">
                  {locked ? `${current!.status === 'sent' ? 'Sent' : 'Published'}: not touched.` : lines.length > 0 ? lines.join(' · ') : 'Already as the song says.'}
                  {!locked && dirty[spec.id] && ' · ⚠ its unsaved edits are replaced'}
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
