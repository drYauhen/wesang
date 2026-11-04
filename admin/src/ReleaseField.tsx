import { useState } from 'react'
import { Button, Link, TextField, TruncatedText } from '@wesang/ui'
import { youtubeTrackId, youtubeTrackUrl, type AttentionNotice, type ReleaseCandidate, type ReleaseStore } from '@wesang/shared'
import { api, type AdminItem } from './api'
import { useAttention } from './attentionStore'
import { storeCoverAtSize } from './coverImage'

const STORE_NAMES: Record<ReleaseStore['store'], string> = { deezer: 'Deezer', apple: 'Apple Music' }


interface ReleaseFieldProps {
  /** null: a new song (checking needs it saved). */
  item: AdminItem | null
  /** The form's values (saved with the song). */
  isrc: string | null
  upc: string | null
  /** The song on YouTube: its Art Track's id, or a link as typed. */
  youtubeTrack: string | null
  onChange: (patch: { isrc?: string | null; upc?: string | null; youtubeTrack?: string | null }) => void
  onItemChange: (item: AdminItem) => void
}

/**
 * The song's audio release: its codes, and whether the stores have it — each
 * store's answer with its small cover, kept from the last check (a quick sign
 * that the release is live and how its cover looks there). Find codes looks for
 * the song among the artist's releases on Deezer and fills the codes in (to be
 * saved with the song); a store's cover can become the song's cover.
 */
export function ReleaseField({ item, isrc, upc, youtubeTrack, onChange, onItemChange }: ReleaseFieldProps) {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** null: not looked for yet. */
  const [candidates, setCandidates] = useState<ReleaseCandidate[] | null>(null)
  /** The label of the release chosen with Use these, shown until a check brings the stores' own line. */
  const [pickedCopyright, setPickedCopyright] = useState<string | null>(null)
  const unsaved = (isrc ?? '') !== (item?.isrc ?? '') || (upc ?? '') !== (item?.upc ?? '')
  // The song's own Attention notices, asked again whenever the song changes (saved, its stores checked): the bar at
  // the top reads the same copy, so both update at once.
  const notices: AttentionNotice[] = (useAttention([item]) ?? []).filter((notice) => notice.songId === item?.id)
  const check = item?.releaseCheck ?? null
  // One line for the song: every store gets it from DistroKid; Apple's has the ℗ and the year.
  const copyright = (store: ReleaseStore['store']) => check?.stores.find((candidate) => candidate.store === store)?.copyright
  const songCopyright = copyright('apple') ?? copyright('deezer') ?? pickedCopyright ?? ''

  async function run(label: string, action: () => Promise<unknown>) {
    setBusy(label)
    setError(null)
    try {
      await action()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Something went wrong.')
    } finally {
      setBusy(null)
    }
  }

  const checkStores = () => run('Checking…', async () => item && onItemChange(await api.checkRelease(item)))
  const findCodes = () => run('Looking…', async () => item && setCandidates(await api.findRelease(item.id)))
  const findTrack = () =>
    run('Looking on YouTube…', async () => {
      if (!item) return
      const { item: fresh, result } = await api.findYoutubeTrack(item.id)
      onItemChange(fresh)
      // The form keeps the found song (a later Save sends it, not the empty field).
      onChange({ youtubeTrack: fresh.youtubeTrack })
      if (result.ambiguous.length > 0) setError('Several videos of the Topic channel carry the title: paste the song’s link.')
      else if (result.found.length === 0) setError('Not on the Topic channel yet (YouTube takes a few days after the release).')
    })
  const trackId = youtubeTrack ? youtubeTrackId(youtubeTrack) : null
  const takeCover = (url: string) => run('Fetching the cover…', async () => item && onItemChange(await api.importCover(item.id, storeCoverAtSize(url))))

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
      <TextField
        name="youtubeTrack"
        label="Song on YouTube"
        description="Its Art Track: the video YouTube makes from the release (on the “- Topic” channel; YouTube Music plays the same). A link or its id. A long video’s description links to it ({song})."
        value={youtubeTrack ?? ''}
        onChange={(value) => onChange({ youtubeTrack: value.trim() || null })}
      />
      {trackId && (
        <Link variant="inline" href={youtubeTrackUrl(trackId)}>
          Open the song on YouTube
        </Link>
      )}
      <TextField
        name="copyright"
        label="Copyright"
        description="As the stores show it: the label the release went out under. Find codes brings Deezer’s label, Check the stores Apple’s full line."
        value={songCopyright}
        isReadOnly
      />
      <TextField
        name="submittedOn"
        label="Submitted to DistroKid"
        description="From the song's package (release.submittedOn), taken whenever the app reads it. The stores are expected within days of it."
        value={item?.releaseSubmittedOn ?? ''}
        placeholder="Not in the package"
        isReadOnly
      />
      {notices.length > 0 && (
        <ul className="release-attention" aria-label="Attention">
          {notices.map((notice) => (
            <li key={notice.keys.join(' ')} className="release-attention-item" data-kind={notice.kind}>
              {notice.message}
            </li>
          ))}
        </ul>
      )}
      <div className="editor-actions">
        <Button variant="secondary" onPress={() => void findCodes()} isDisabled={!item || busy !== null}>
          {busy === 'Looking…' ? busy : 'Find codes'}
        </Button>
        <Button variant="secondary" onPress={() => void findTrack()} isDisabled={!item || busy !== null || Boolean(item.youtubeTrack)}>
          {busy === 'Looking on YouTube…' ? busy : 'Find on YouTube'}
        </Button>
        <Button variant="secondary" onPress={() => void checkStores()} isDisabled={!item || busy !== null || unsaved || (!item.isrc && !item.upc)}>
          {busy === 'Checking…' ? busy : 'Check the stores'}
        </Button>
        <span className="editor-hint" role="status">
          {busy === 'Fetching the cover…'
            ? busy
            : unsaved
              ? 'Save first: the check asks about the saved codes.'
              : check
                ? `Checked ${new Date(check.checkedAt).toLocaleString()}.`
                : 'Find codes: the song on Deezer by its title. Check: Deezer by ISRC, Apple Music by UPC.'}
        </span>
      </div>
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}

      {candidates && (
        <div className="release-found">
          <p className="editor-hint">
            {candidates.length > 0
              ? 'On Deezer: choose the release to fill its codes in, then Save.'
              : `No release titled “${item?.title ?? ''}” among the artist’s releases on Deezer (not live there yet?).`}
          </p>
          {candidates.length > 0 && (
            <ul className="release-stores" aria-label="Releases found">
              {candidates.map((candidate) => (
                <li key={`${candidate.upc}-${candidate.isrc}`} className="release-store" data-found="">
                  {candidate.coverUrl ? <img className="release-cover" src={candidate.coverUrl} alt="" /> : <span className="release-cover" />}
                  <span className="release-store-text">
                    <TruncatedText>{[candidate.album, candidate.recordType, candidate.releaseDate].filter(Boolean).join(' · ')}</TruncatedText>
                    <span className="editor-hint">
                      {candidate.title !== candidate.album && `${candidate.title} · `}ISRC {candidate.isrc ?? '—'} · UPC {candidate.upc ?? '—'}
                      {candidate.copyright && ` · ${candidate.copyright}`}
                    </span>
                  </span>
                  <span className="release-store-actions">
                    <Button
                      variant="secondary"
                      onPress={() => {
                        onChange({ isrc: candidate.isrc, upc: candidate.upc })
                        setPickedCopyright(candidate.copyright)
                        setCandidates(null)
                      }}
                    >
                      Use these
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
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
              <span className="release-store-actions">
                {store.coverUrl && (
                  <Button variant="secondary" onPress={() => store.coverUrl && void takeCover(store.coverUrl)} isDisabled={busy !== null}>
                    Use as cover
                  </Button>
                )}
                {store.url && (
                  <Link variant="inline" className="post-status-link" href={store.url}>
                    Open
                  </Link>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  )
}
