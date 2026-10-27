import { useState } from 'react'
import { Button, TextField } from '@wesang/ui'
import type { ReleaseStore } from '@wesang/shared'
import { api, type AdminItem } from './api'

const STORE_NAMES: Record<ReleaseStore['store'], string> = { deezer: 'Deezer', apple: 'Apple Music' }

interface ReleaseFieldProps {
  /** null: a new song (checking needs it saved). */
  item: AdminItem | null
  /** The form's values (saved with the song). */
  isrc: string | null
  upc: string | null
  onChange: (patch: { isrc?: string | null; upc?: string | null }) => void
  onItemChange: (item: AdminItem) => void
}

/**
 * The song's audio release: its codes, and whether the stores have it — each
 * store's answer with its small cover, kept from the last check (a quick sign
 * that the release is live and how its cover looks there).
 */
export function ReleaseField({ item, isrc, upc, onChange, onItemChange }: ReleaseFieldProps) {
  const [isChecking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const unsaved = (isrc ?? '') !== (item?.isrc ?? '') || (upc ?? '') !== (item?.upc ?? '')
  const check = item?.releaseCheck ?? null

  async function run() {
    if (!item) return
    setChecking(true)
    setError(null)
    try {
      onItemChange(await api.checkRelease(item.id))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not check.')
    } finally {
      setChecking(false)
    }
  }

  return (
    <fieldset className="release-field">
      <legend className="field-group-legend">Release</legend>
      <div className="editor-row">
        <TextField
          name="isrc"
          label="ISRC"
          description="Of the recording, from DistroKid (e.g. QT6HY2614304)."
          value={isrc ?? ''}
          onChange={(value) => onChange({ isrc: value.trim() || null })}
        />
        <TextField
          name="upc"
          label="UPC"
          description="Of the release, from DistroKid (12 digits)."
          inputMode="numeric"
          value={upc ?? ''}
          onChange={(value) => onChange({ upc: value.trim() || null })}
        />
      </div>
      <div className="editor-actions">
        <Button variant="secondary" onPress={() => void run()} isDisabled={!item || isChecking || unsaved || (!item.isrc && !item.upc)}>
          {isChecking ? 'Checking…' : 'Check the stores'}
        </Button>
        <span className="editor-hint">
          {unsaved
            ? 'Save first: the check asks about the saved codes.'
            : check
              ? `Checked ${new Date(check.checkedAt).toLocaleString()}.`
              : 'Deezer by ISRC, Apple Music by UPC.'}
        </span>
      </div>
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}
      {check && check.stores.length > 0 && (
        <ul className="release-stores" aria-label="Stores">
          {check.stores.map((store) => (
            <li key={store.store} className="release-store" data-found={store.found ? '' : undefined}>
              {store.coverUrl ? <img className="release-cover" src={store.coverUrl} alt="" /> : <span className="release-cover" />}
              <span className="release-store-text">
                <span className="row-title">
                  {STORE_NAMES[store.store]} {store.found ? '✓' : '✕'}
                </span>
                <span className="editor-hint">
                  {store.found
                    ? [store.title, store.artist].filter(Boolean).join(' · ')
                    : store.error
                      ? `Could not ask: ${store.error}`
                      : `Not found by ${store.by.toUpperCase()} (not live there yet, or another code).`}
                </span>
              </span>
              {store.url && (
                <a className="post-status-link" href={store.url} target="_blank" rel="noreferrer">
                  Open ↗
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  )
}
