import { useEffect, useState } from 'react'
import { Button, Checkbox, Modal, TruncatedText } from '@wesang/ui'
import { linkPlatform, type PackageLinkChange, type Post, type SongHook, type SongPackage, type SongPackageResponse } from '@wesang/shared'
import { hookLabel } from './hookKinds'
import { api } from './api'

// We Sang tab → "Load from the package…": the song package (<song>.json in the
// bound Drive folder) into the song's form. It only fills the fields — the
// edits are unsaved until Save, like typing them; the platforms are not touched
// (they are refreshed from the saved song).

export interface SongFields {
  title: string
  description: string | null
  tags: string[]
  language: string | null
  audioLanguage: string | null
  hooks: SongHook[]
}

const sameList = (a: string[], b: string[]) => a.join('\n') === b.join('\n')
const short = (text: string | null) => (text ? (text.length > 80 ? `${text.slice(0, 80)}…` : text) : '(empty)')

/** The form's values the package would change; fields it leaves out keep the form's. */
export function fromPackage(pkg: SongPackage, current: SongFields): SongFields {
  return {
    title: pkg.song.title,
    description: pkg.song.description ?? current.description,
    tags: pkg.song.tags ?? current.tags,
    language: pkg.song.language ?? current.language,
    audioLanguage: pkg.song.audioLanguage ?? current.audioLanguage,
    hooks: pkg.song.hooks ?? current.hooks,
  }
}

const CHANGES: Record<PackageLinkChange['change'], string> = {
  new: 'New: added to the song',
  same: 'The same page',
  changed: 'Another page than the song’s',
  'not-in-package': 'Only in the song, not in the package: kept',
}

/**
 * The package's links (link platforms: HyperFollow…) against the song's. Not form fields: applied at once, by the
 * server reading the package again. A new one is added; a changed one only when ticked; none removed.
 */
function PackageLinks({ songId, changes, onApplied }: { songId: string; changes: PackageLinkChange[]; onApplied: (posts: Post[]) => void }) {
  const [replace, setReplace] = useState<string[]>([])
  const [isApplying, setApplying] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const added = changes.filter((change) => change.change === 'new')
  const willApply = added.length + replace.length

  async function apply() {
    setApplying(true)
    setError(null)
    try {
      const posts = await api.applyPackageLinks(songId, replace)
      onApplied(posts)
      setResult(posts.length > 0 ? `Applied: ${posts.map((post) => linkPlatform(post.platform)?.label ?? post.platform).join(', ')}.` : 'Nothing to apply any more.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not apply the links.')
    } finally {
      setApplying(false)
    }
  }

  return (
    <div className="package-links">
      <h3 className="link-log-heading">Links</h3>
      <ul className="package-links-list">
        {changes.map((change) => {
          const label = linkPlatform(change.platform)?.label ?? change.platform
          return (
            <li key={change.platform} className="package-links-row">
              <span>
                <strong>{label}</strong> · {CHANGES[change.change]}
              </span>
              {change.change === 'changed' ? (
                <>
                  <TruncatedText className="package-links-url">{`Song: ${change.current ?? ''}`}</TruncatedText>
                  <TruncatedText className="package-links-url">{`Package: ${change.url ?? ''}`}</TruncatedText>
                  {result === null && (
                    <Checkbox
                      isSelected={replace.includes(change.platform)}
                      onChange={(selected) => setReplace((now) => (selected ? [...now, change.platform] : now.filter((platform) => platform !== change.platform)))}
                    >
                      Replace the song’s with the package’s
                    </Checkbox>
                  )}
                </>
              ) : (
                <TruncatedText className="package-links-url">{change.url ?? change.current ?? ''}</TruncatedText>
              )}
            </li>
          )
        })}
      </ul>
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}
      {result ? (
        <p className="editor-hint" role="status">
          {result}
        </p>
      ) : (
        willApply > 0 && (
          <div className="editor-actions">
            <Button variant="secondary" onPress={() => void apply()} isDisabled={isApplying}>
              {isApplying ? 'Applying…' : `Apply ${willApply} link${willApply === 1 ? '' : 's'}`}
            </Button>
          </div>
        )
      )}
    </div>
  )
}

function LoadDialog({
  songId,
  current,
  onFill,
  onLinksApplied,
  close,
}: {
  songId: string
  current: SongFields
  onFill: (fields: SongFields) => void
  onLinksApplied: (posts: Post[]) => void
  close: () => void
}) {
  const [loaded, setLoaded] = useState<SongPackageResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api
      .songPackage(songId)
      .then(setLoaded)
      .catch((cause: Error) => setError(cause.message))
  }, [songId])

  const next = loaded?.package ? fromPackage(loaded.package, current) : null
  const lines = next
    ? [
        next.title !== current.title && `Title: ${short(current.title)} → ${short(next.title)}`,
        next.description !== current.description && `Description: ${short(next.description)}`,
        !sameList(next.tags, current.tags) && `Tags: ${next.tags.join(', ') || '(none)'}`,
        next.language !== current.language && `Language: ${next.language ?? '(not set)'}`,
        next.audioLanguage !== current.audioLanguage && `Audio language: ${next.audioLanguage ?? '(not set)'}`,
        JSON.stringify(next.hooks) !== JSON.stringify(current.hooks) &&
          `Hooks: ${next.hooks.map((hook) => hookLabel(hook, loaded?.hookKinds ?? null)).join(' · ') || '(none)'}`,
      ].filter((line): line is string => Boolean(line))
    : []

  return (
    <div className="package-dialog">
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}
      {!loaded && !error && <p className="editor-hint">Reading the song folder…</p>}
      {loaded && !loaded.folder && <p className="editor-hint">No Google Drive folder is bound to this song yet: Videos → Bind a Drive folder.</p>}
      {loaded?.folder && !loaded.file && (
        <p className="editor-hint">
          No package in <strong>{loaded.folder.name}</strong>: expected <code className="package-code">{loaded.folder.name}.json</code> (_WeSang/app/contract.md).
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
      {loaded?.hookKindsError && <p className="editor-error">Hook kinds not checked: {loaded.hookKindsError}</p>}
      {next && loaded?.file && (
        <>
          <p className="editor-hint">
            <strong>{loaded.file.name}</strong> · changed {new Date(loaded.file.modifiedTime).toLocaleString()}
            {loaded.package?.updatedBy && ` · by ${loaded.package.updatedBy}`}
          </p>
          {lines.length > 0 ? (
            <ul className="post-check-list">
              {lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : (
            <p className="editor-hint">The form already says what the package says.</p>
          )}
          <p className="editor-hint">Fills the form only: check it, then Save. The platform tabs follow the saved song (Refresh drafts from the song).</p>
        </>
      )}
      {loaded?.links && loaded.links.length > 0 && <PackageLinks songId={songId} changes={loaded.links} onApplied={onLinksApplied} />}
      <div className="editor-actions">
        {next && lines.length > 0 && (
          <Button
            onPress={() => {
              onFill(next)
              close()
            }}
          >
            Fill the form
          </Button>
        )}
        <Button variant="secondary" onPress={close}>
          {next && lines.length > 0 ? 'Cancel' : 'Close'}
        </Button>
      </div>
    </div>
  )
}

interface PackageLoadModalProps {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  songId: string
  current: SongFields
  onFill: (fields: SongFields) => void
  /** The package's links applied: the posts added or changed. */
  onLinksApplied: (posts: Post[]) => void
}

/** The We Sang tab's "Load from the package…" (a saved song: the package lives in its bound folder); opened from the tab's ⋯ menu. */
export function PackageLoadModal({ isOpen, onOpenChange, songId, current, onFill, onLinksApplied }: PackageLoadModalProps) {
  return (
    <Modal title="Load from the song package" size="lg" isOpen={isOpen} onOpenChange={onOpenChange}>
      {({ close }) => <LoadDialog songId={songId} current={current} onFill={onFill} onLinksApplied={onLinksApplied} close={close} />}
    </Modal>
  )
}
