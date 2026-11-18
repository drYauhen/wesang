import { useEffect, useState } from 'react'
import { Button, Form, Link, TextField, TruncatedText } from '@wesang/ui'
import { DEFAULT_ATTENTION, linkPlatform, PLAYLIST_ROLES, type KnownAttention, type SiteSettings } from '@wesang/shared'
import { api } from './api'
import { setAttention, useAttention } from './attentionStore'

/** What a known key is about, in words. */
function knownLabel(entry: KnownAttention): string {
  const store = linkPlatform('hyperfollow')?.reads?.stores.find((spec) => spec.id === entry.part)?.label ?? entry.part
  switch (entry.kind) {
    case 'store-late':
      return `Late in ${store}`
    case 'page-link':
      return `No ${store} link on the HyperFollow page`
    case 'page-double':
      return `${store} twice on the HyperFollow page`
    case 'page-late':
      return 'HyperFollow page missing or unfinished'
    case 'page-ready':
      return 'HyperFollow page ready to finish'
    case 'page-gone':
      return entry.part.includes('/')
        ? `${linkPlatform(entry.part.split('/')[0])?.label ?? entry.part} post gone`
        : `${linkPlatform(entry.part)?.label ?? entry.part} page gone`
    case 'no-date':
      return 'No submission day'
    case 'comment-missing':
      return 'A post without its first comment'
    case 'playlist-missing':
      return `Not in the ${PLAYLIST_ROLES.find((role) => role.id === entry.part.split('/')[0])?.label ?? entry.part} playlist`
  }
}

/** The lines marked Known, don't show: each can be shown again (it comes back while still true). */
function KnownList() {
  const [known, setKnown] = useState<KnownAttention[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Asked again whenever the notices change (a line marked known in the bar while this page is open).
  const notices = useAttention([])

  useEffect(() => {
    let current = true
    api
      .knownAttention()
      .then((list) => current && setKnown(list))
      .catch((cause: unknown) => current && setError(cause instanceof Error ? cause.message : 'Could not load the hidden lines.'))
    return () => {
      current = false
    }
  }, [notices])

  async function showAgain(keys: string[]) {
    setBusy(keys.join(' '))
    setError(null)
    try {
      setAttention((await api.showAttentionAgain(keys)).notices)
      setKnown((list) => list?.filter((entry) => !keys.includes(entry.key)) ?? null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not show it again.')
    } finally {
      setBusy(null)
    }
  }

  if (!known) return error ? <p className="editor-error" role="alert">{error}</p> : null
  return (
    <div className="attention-known">
      <p className="editor-hint">
        {known.length === 0 ? 'Nothing hidden: every line that is still true shows in the bar.' : 'Hidden with Known, don’t show. Show again brings a line back while it is still true:'}
      </p>
      {known.length > 0 && (
        <ul className="attention-known-list">
          {known.map((entry) => (
            <li key={entry.key} className="attention-known-item">
              <Link href={`/items/${entry.songId}`} className="attention-known-song">
                <TruncatedText>{entry.title || '(song gone)'}</TruncatedText>
              </Link>
              <span className="attention-known-what">
                {knownLabel(entry)} · hidden {new Date(entry.at).toLocaleDateString()}
              </span>
              <Button variant="secondary" onPress={() => void showAgain([entry.key])} isDisabled={busy !== null}>
                {busy === entry.key ? 'Showing…' : 'Show again'}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {known.length > 1 && (
        <div className="editor-actions">
          <Button variant="secondary" onPress={() => void showAgain(known.map((entry) => entry.key))} isDisabled={busy !== null}>
            Show all again
          </Button>
        </div>
      )}
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

interface AttentionBlockProps {
  settings: SiteSettings | null
  onSettingsChange: (settings: SiteSettings) => void
}

/** Settings → Attention: how long after the release was submitted a missing store or page becomes a problem. */
export function AttentionBlock({ settings, onSettingsChange }: AttentionBlockProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setSaving] = useState(false)
  if (!settings) return null
  const saved = String(settings.attention.graceDays)
  const current = draft ?? saved

  async function save(graceDays: number) {
    if (!settings) return
    setSaving(true)
    setError(null)
    try {
      onSettingsChange(await api.updateSettings({ ...settings, attention: { graceDays } }))
      setDraft(null)
      setErrors({})
    } catch (cause) {
      const fields = (cause as { fields?: Record<string, string> }).fields
      if (fields?.['attention.graceDays']) setErrors({ graceDays: fields['attention.graceDays'] })
      else setError(cause instanceof Error ? cause.message : 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <h2 className="settings-heading">Attention</h2>
      <p className="editor-hint">
        A bar at the top of the admin for what should have happened by now and did not: a store still without the release, a HyperFollow page missing
        or unfinished, a page gone. Counted from the day the release was submitted (release.submittedOn in the song’s package), else the stores’ release
        date. Past this, the daily pass asks about a missing store or page weekly instead of daily.
      </p>
      <Form
        className="attention-form"
        validationBehavior="aria"
        validationErrors={errors}
        onSubmit={(event) => {
          event.preventDefault()
          void save(current.trim() === '' ? Number.NaN : Number(current.trim()))
        }}
      >
        <TextField
          name="graceDays"
          label="Wait (days)"
          description="After the submission, before a missing store or page is a problem."
          inputMode="numeric"
          value={current}
          onChange={(value) => {
            setDraft(value)
            setErrors({})
          }}
        />
        {error && (
          <p className="editor-error" role="alert">
            {error}
          </p>
        )}
        <div className="editor-actions">
          <Button type="submit" isDisabled={isSaving || current === saved}>
            {isSaving ? 'Saving…' : 'Save'}
          </Button>
          {saved !== String(DEFAULT_ATTENTION.graceDays) && (
            <Button variant="secondary" onPress={() => void save(DEFAULT_ATTENTION.graceDays)} isDisabled={isSaving}>
              Use the default ({DEFAULT_ATTENTION.graceDays})
            </Button>
          )}
          {draft !== null && (
            <Button variant="secondary" onPress={() => setDraft(null)} isDisabled={isSaving}>
              Cancel
            </Button>
          )}
        </div>
      </Form>
      <KnownList />
    </>
  )
}
