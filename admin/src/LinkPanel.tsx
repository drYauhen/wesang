import { useEffect, useRef, useState } from 'react'
import { Button, Form, Icon, Link, MenuItem, Modal, MoreMenu, Skeleton, TextField, TruncatedText } from '@wesang/ui'
import { pageReading, SOURCE_LABELS, type LinkGuess, type LinkLogEntry, type LinkPlatformSpec, type PageReading, type Post, type PostCheck } from '@wesang/shared'
import { api, ApiError } from './api'
import { ConfirmModal } from './ConfirmModal'

const day = (iso: string) => new Date(iso).toLocaleDateString()

/** Checks ask a page outside: a recent answer is enough until Check again. */
const CHECK_CACHE_MS = 10 * 60_000
const checkCache = new Map<string, PostCheck>()
const cachedCheck = (key: string) => {
  const check = checkCache.get(key)
  return check && Date.now() - Date.parse(check.checkedAt) < CHECK_CACHE_MS ? check : null
}

const ACTIONS: Record<LinkLogEntry['action'], string> = { known: 'Known', added: 'Added', changed: 'Changed', removed: 'Removed' }

interface LinkDialogProps {
  spec: LinkPlatformSpec
  title: string
  /** The link so far (Change link); empty for a new one. */
  current?: string
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  onSave: (url: string, label: string) => Promise<void>
  /** A new post of a platform of several (X): its label too. */
  withLabel?: boolean
  /** Add link: the song's page guessed from its title and asked (mounted per opening: asked once). */
  guess?: () => Promise<LinkGuess>
}

/** Takes a link platform's page: Add link (+ Platform, the page found by its title when it is there) and Change link. */
export function LinkDialog({ spec, title, current = '', isOpen, onOpenChange, onSave, guess, withLabel = false }: LinkDialogProps) {
  const [url, setUrl] = useState(current)
  const [label, setLabel] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [isSaving, setSaving] = useState(false)
  const [found, setFound] = useState<LinkGuess | { error: string } | null>(null)
  const [isGuessing, setGuessing] = useState(Boolean(guess))
  // Asked once per opening (the dialog is mounted per opening), not again when the parent renders.
  const ask = useRef(guess)

  useEffect(() => {
    if (!ask.current) return
    let current = true
    ask.current()
      .then((result) => {
        if (!current) return
        setFound(result)
        // Found: filled in, unless something was typed meanwhile.
        if (result.found === 'yes' && result.url) setUrl((typed) => typed.trim() || result.url!)
      })
      .catch((cause: Error) => current && setFound({ error: cause.message }))
      .finally(() => current && setGuessing(false))
    return () => {
      current = false
    }
  }, [])

  async function save(close: () => void) {
    setSaving(true)
    setErrors({})
    try {
      await onSave(url, label)
      close()
    } catch (cause) {
      setErrors(
        cause instanceof ApiError && Object.keys(cause.fields).length > 0
          ? (cause.fields as Record<string, string>)
          : { url: cause instanceof Error ? cause.message : 'Could not save the link.' },
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={title} isOpen={isOpen} onOpenChange={onOpenChange}>
      {({ close }) => (
        <Form
          validationBehavior="aria"
          validationErrors={errors}
          onSubmit={(event) => {
            event.preventDefault()
            void save(close)
          }}
        >
          {(isGuessing || found) && (
            <p className="editor-hint" role="status">
              {isGuessing
                ? `Looking for the song on ${spec.label} by its title…`
                : found && 'error' in found
                  ? `Could not look for it: ${found.error}`
                  : found?.found === 'yes'
                    ? `✓ Found on ${spec.label}: Save adds it.`
                    : found?.found === 'no'
                      ? `Not at ${found.url}: paste the song's link.`
                      : `Could not tell${found?.url ? ` whether ${found.url} is there` : ''}${found?.reason ? ` (${found.reason})` : ''}: paste the link.`}
            </p>
          )}
          <TextField
            name="url"
            label="Link"
            description={`Like ${spec.linkExample}`}
            value={url}
            onChange={(value) => {
              setUrl(value)
              setErrors({})
            }}
            autoFocus
          />
          {withLabel && (
            <TextField
              name="label"
              label="Label"
              description={`Which clip it is (e.g. Teaser), to tell the song’s ${spec.label} posts apart.`}
              value={label}
              onChange={(value) => {
                setLabel(value)
                setErrors({})
              }}
            />
          )}
          <div className="editor-actions">
            <Button type="submit" isDisabled={isSaving || url.trim() === '' || url.trim() === current}>
              Save
            </Button>
            <Button variant="secondary" onPress={close}>
              Cancel
            </Button>
          </div>
        </Form>
      )}
    </Modal>
  )
}

/** What the page held when last read (HyperFollow): its video, its bio, its stores against the expected ones. */
function PageSummary({ spec, reading }: { spec: LinkPlatformSpec; reading: PageReading | null }) {
  const expected = spec.reads?.stores ?? []
  const others = reading ? reading.stores.filter((id) => !expected.some((store) => store.id === id)) : []
  return (
    <div className="link-page">
      <h3 className="link-log-heading">On the page</h3>
      {reading === null ? (
        <p className="editor-hint">Not read yet: Check again reads it.</p>
      ) : (
        <dl className="link-page-list">
          <dt className="link-page-term">Video</dt>
          <dd className="link-page-value">
            {reading.videoId ? (
              <Link variant="inline" className="post-status-link" href={`https://www.youtube.com/watch?v=${reading.videoId}`}>
                {reading.videoId}
              </Link>
            ) : (
              <span className="link-page-none">None</span>
            )}
          </dd>
          <dt className="link-page-term">Bio</dt>
          <dd className="link-page-value">{reading.bio ?? <span className="link-page-none">None</span>}</dd>
          <dt className="link-page-term">Stores</dt>
          <dd className="link-page-value">
            <ul className="link-page-stores">
              {expected.map((store) => {
                const linked = reading.stores.includes(store.id)
                const twice = reading.doubled.includes(store.id)
                return (
                  <li key={store.id} className="link-page-store" data-missing={linked && !twice ? undefined : true}>
                    {twice ? '×2' : linked ? '✓' : '✕'} {store.label}
                  </li>
                )
              })}
              {others.map((id) => (
                <li key={id} className="link-page-store">
                  + {id}
                </li>
              ))}
            </ul>
          </dd>
        </dl>
      )}
      {reading && <p className="editor-hint">Read {new Date(reading.readAt).toLocaleString()}</p>}
    </div>
  )
}

interface LinkPanelProps {
  spec: LinkPlatformSpec
  post: Post
  isActive: boolean
  onPostChange: (post: Post) => void
  onRemoved: () => void
}

/**
 * A song on a link platform (no API of ours): where the page is, how it came, whether it is still there, and what
 * happened to the link. Nothing to edit but the link itself.
 */
export function LinkPanel({ spec, post, isActive, onPostChange, onRemoved }: LinkPanelProps) {
  const [visited, setVisited] = useState(isActive)
  if (isActive && !visited) setVisited(true)
  const checkKey = `${post.id}:${post.remoteUrl}`
  const [check, setCheck] = useState<PostCheck | { error: string } | null>(() => cachedCheck(checkKey))
  const [checkVersion, setCheckVersion] = useState(0)
  const [log, setLog] = useState<LinkLogEntry[] | null>(null)
  const [logFailed, setLogFailed] = useState(false)
  const [isChanging, setChanging] = useState(false)
  const [isRemoving, setRemoving] = useState(false)
  const [label, setLabel] = useState(post.label)
  const [labelError, setLabelError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  // The latest callback, without making the check depend on a function that is new on every render.
  const postChanged = useRef(onPostChange)
  useEffect(() => {
    postChanged.current = onPostChange
  })

  const isChecked = spec.check !== 'none'

  useEffect(() => {
    if (!visited || !isChecked) return
    if (checkVersion === 0 && cachedCheck(checkKey)) return
    let current = true
    api
      .checkPost(post.itemId, post.id)
      .then((result) => {
        checkCache.set(checkKey, result)
        if (!current) return
        setCheck(result)
        // A read page is kept with the post.
        if (result.post) postChanged.current(result.post)
      })
      .catch((error: Error) => current && setCheck({ error: error.message }))
    return () => {
      current = false
    }
  }, [post.itemId, post.id, checkKey, checkVersion, visited, isChecked])

  useEffect(() => {
    if (!visited) return
    let current = true
    api
      .linkLog(post.itemId, post.id)
      .then((entries) => current && setLog(entries))
      .catch(() => current && setLogFailed(true))
    return () => {
      current = false
    }
  }, [post.itemId, post.id, post.remoteUrl, visited])

  /** A post of a platform of several (X): its label, ours. */
  async function saveLabel() {
    setLabelError(null)
    try {
      onPostChange(await api.savePost(post.itemId, post.id, { label: label.trim() }))
      setNote('Label saved.')
    } catch (cause) {
      setLabelError(cause instanceof ApiError ? (cause.fields.label ?? cause.message) : cause instanceof Error ? cause.message : 'Could not save the label.')
    }
  }

  async function showOnSite() {
    try {
      await api.showOnSite(post.itemId, post.id)
      setNote(`The song’s ${spec.label} link on the site is this post now.`)
    } catch (cause) {
      setNote(cause instanceof Error ? cause.message : 'Could not change the link.')
    }
  }

  async function remove() {
    try {
      await api.deletePost(post.itemId, post.id, true)
      onRemoved()
    } catch (cause) {
      setCheck({ error: cause instanceof Error ? cause.message : 'Could not remove the link.' })
    }
  }

  return (
    <div className="editor link-panel">
      <div className="post-status">
        <span>
          Added {post.publishedAt ? day(post.publishedAt) : ''} {SOURCE_LABELS[post.source]}
          {post.remoteUrl && (
            <>
              {' · '}
              <Link variant="inline" className="post-status-link" href={post.remoteUrl}>
                Open on {spec.label}
              </Link>
            </>
          )}
        </span>
        <span className="post-more">
          <MoreMenu
            aria-label={`${spec.label} link actions`}
            onAction={(key) => {
              if (key === 'change') setChanging(true)
              if (key === 'site') void showOnSite()
              if (key === 'remove') setRemoving(true)
            }}
          >
            <MenuItem id="change" textValue="Change link">
              Change link…
            </MenuItem>
            {spec.multiple && (
              <MenuItem id="site" textValue="Show this post on the site">
                Show this post on the site
              </MenuItem>
            )}
            <MenuItem id="remove" textValue="Remove from the song" isDanger>
              <Icon name="trash" />
              Remove from the song…
            </MenuItem>
          </MoreMenu>
        </span>
      </div>

      {spec.multiple && (
        <Form
          validationBehavior="aria"
          validationErrors={labelError ? { label: labelError } : {}}
          onSubmit={(event) => {
            event.preventDefault()
            void saveLabel()
          }}
        >
          <div className="post-label-row">
            <TextField
              name="label"
              label="Label"
              description={`Yours, to tell the song’s ${spec.label} posts apart (e.g. Teaser).`}
              value={label}
              onChange={(value) => {
                setLabel(value)
                setLabelError(null)
              }}
            />
            <Button type="submit" className="editor-inline-action" isDisabled={label.trim() === post.label}>
              Save
            </Button>
          </div>
        </Form>
      )}
      {note && (
        <p className="editor-hint" role="status">
          {note}
        </p>
      )}

      <p className="editor-hint">
        Made outside the app: kept here, {spec.multiple ? 'the first one shown on the site (⋯ to show another)' : 'shown on the site'},{' '}
        {!isChecked
          ? `never checked (${spec.label} cannot be asked whether a post is there)`
          : spec.reads
            ? 'checked once a day while unfinished (no video or no bio), else only here or with Check pages… on the songs list'
            : 'checked with the statistics'}
        . There is nothing to publish.
      </p>

      {isChecked && (
      <div className="post-check" data-state={check && 'state' in check ? check.state : 'checking'} role="status">
        {check === null ? (
          <span>Checking on {spec.label}…</span>
        ) : 'error' in check ? (
          <span>Could not check: {check.error}</span>
        ) : (
          <>
            <span>
              {{ ok: '✓', changed: '≠', missing: '✕', 'other-account': '⚠', waiting: '…', unchecked: '–' }[check.state]} {check.message}{' '}
              <span className="editor-hint">({new Date(check.checkedAt).toLocaleTimeString()})</span>
            </span>
            {check.differences.length > 0 && (
              <ul className="post-check-list">
                {check.differences.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            )}
          </>
        )}
        <Button
          variant="secondary"
          onPress={() => {
            setCheck(null)
            setCheckVersion((version) => version + 1)
          }}
        >
          Check again
        </Button>
      </div>
      )}

      {spec.reads && <PageSummary spec={spec} reading={pageReading(post.options)} />}

      <div className="link-log" aria-busy={log === null && !logFailed}>
        <h3 className="link-log-heading">History</h3>
        {logFailed ? (
          <p className="editor-hint">The history did not load.</p>
        ) : log === null ? (
          <Skeleton shape="text" className="link-log-skeleton" />
        ) : (
          <ul className="link-log-list">
            {log.map((entry) => (
              <li key={entry.id} className="link-log-row">
                <span className="link-log-when">
                  {day(entry.at)} · {ACTIONS[entry.action]}
                  {entry.source && ` ${SOURCE_LABELS[entry.source]}`}
                  {entry.addedBy && ` (${entry.addedBy})`}
                </span>
                <TruncatedText className="link-log-url">{entry.newUrl ?? entry.oldUrl ?? ''}</TruncatedText>
              </li>
            ))}
          </ul>
        )}
      </div>

      <LinkDialog
        spec={spec}
        title={`Change the ${spec.label} link`}
        current={post.remoteUrl ?? ''}
        isOpen={isChanging}
        onOpenChange={setChanging}
        onSave={async (url) => {
          const changed = await api.changeLink(post.itemId, post.id, url)
          setCheck(null)
          onPostChange(changed)
        }}
      />
      <ConfirmModal title={`Remove the ${spec.label} link from the song?`} isOpen={isRemoving} onOpenChange={setRemoving} action="Remove from the song" onConfirm={() => void remove()}>
        {spec.multiple ? 'This post’s tab goes (the site shows the song’s next post, if any).' : 'The tab and the song’s link on the site go.'} The page stays on {spec.label}, and the history keeps the link.
      </ConfirmModal>
    </div>
  )
}
