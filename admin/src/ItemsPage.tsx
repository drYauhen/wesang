import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { BrandIcon, Button, FilterChip, Icon, MenuItem, MenuSection, MenuSeparator, MoreMenu, SearchField, SortableList, SplitButton } from '@wesang/ui'
import { LINK_PLATFORMS, SONG_SOURCES, youtubeVideoId, type PostReach } from '@wesang/shared'
import { api, titleOf, type AdminItem } from './api'
import { ConfirmModal } from './ConfirmModal'
import { LinkPagesCheck } from './LinkPagesCheck'
import { NewSongDialog } from './NewSongDialog'
import { FILTER_PLATFORMS, matchesFilter, titleMatches, whyNotPublic, type ReachFilter } from './songFilters'
import { SongSummary } from './SongSummary'

interface ItemsPageProps {
  items: AdminItem[]
  /** The quick filters and the title search (both kept in the URL). */
  filter: ReachFilter
  query: string
  onViewChange: (next: { filter?: ReachFilter; query?: string }) => void
  onItemsChange: (items: AdminItem[]) => void
}

/**
 * The songs list. Editing and importing are their own routes (see routes.tsx). Profiles (the project's own accounts)
 * are not listed: they will be links in Settings → Profiles (see docs/ideas.md).
 */
export function ItemsPage({ items, filter, query, onViewChange, onItemsChange }: ItemsPageProps) {
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  // The item asked about stays while the modal closes (its title must not blink).
  const [deleting, setDeleting] = useState<AdminItem | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const navigate = useNavigate()
  const songs = items.filter((item) => item.kind === 'song')
  // Every post's visibility, for the filters (read again each time the list opens: a song's page may have changed it).
  const [reach, setReach] = useState<PostReach[] | null>(null)
  const [reachVersion, setReachVersion] = useState(0)
  useEffect(() => {
    api
      .postReach()
      .then(setReach)
      .catch((cause: Error) => setError(`Could not read the posts for the filters: ${cause.message}`))
  }, [reachVersion])
  // Link platforms whose pages are read (HyperFollow), with a page of some song: checked by request from here.
  const readPlatforms = LINK_PLATFORMS.filter((spec) => spec.reads && reach?.some((post) => post.platform === spec.id))
  const [checkingPages, setCheckingPages] = useState<string | null>(null)
  const filtering = Object.keys(filter).length > 0
  const searching = query.trim() !== ''
  const found = searching ? songs.filter((song) => titleMatches(titleOf(song), query)) : songs
  const visible = filtering ? (reach ? found.filter((song) => matchesFilter(reach, song.id, filter)) : []) : found
  const notPublicOn = Object.keys(filter).filter((platform) => filter[platform] === 'is-not')
  const missingFrames = items.filter(
    (item) => item.frameKeys.length === 0 && item.links.some((link) => youtubeVideoId(link.url)),
  ).length
  const missingSmallCovers = items.filter((item) => item.thumbnailKey && !item.coverSmallKey).length

  /** New song asks: from a Drive song folder (filled from it) or empty; then its page opens. */
  const [isNewSongOpen, setNewSongOpen] = useState(false)
  function onSongCreated(song: AdminItem) {
    onItemsChange([...items, song])
    navigate(`/items/${song.id}`)
  }

  async function backfillFrames() {
    setStatus('Fetching frames from YouTube…')
    try {
      const { filled, candidates } = await api.backfillFrames()
      onItemsChange(await api.items())
      setStatus(`Frames added to ${filled} of ${candidates} item${candidates === 1 ? '' : 's'}.`)
    } catch (cause) {
      setStatus(null)
      setError(cause instanceof Error ? cause.message : 'Could not fetch frames.')
    }
  }

  async function backfillSmallCovers() {
    setStatus('Making small covers…')
    try {
      const { filled, candidates } = await api.backfillSmallCovers()
      onItemsChange(await api.items())
      setStatus(`Small covers made for ${filled} of ${candidates} item${candidates === 1 ? '' : 's'}.`)
    } catch (cause) {
      setStatus(null)
      setError(cause instanceof Error ? cause.message : 'Could not make small covers.')
    }
  }

  async function reorder(next: AdminItem[]) {
    const previous = items
    const others = items.filter((item) => item.kind !== 'song')
    // Filtered, the rows shown move among the places they hold; the others stay where they are.
    const places = songs.flatMap((song, index) => (next.some((item) => item.id === song.id) ? [index] : []))
    const ordered = [...songs]
    places.forEach((place, index) => (ordered[place] = next[index]))
    onItemsChange([...others, ...ordered.map((item, sortOrder) => ({ ...item, sortOrder }))])
    try {
      await api.reorderItems(ordered.map((item) => item.id))
    } catch {
      onItemsChange(previous)
      setError('Could not save the new order.')
    }
  }

  async function togglePublished(item: AdminItem) {
    try {
      const saved = await api.setPublished(item.id, !item.isPublished)
      onItemsChange(items.map((candidate) => (candidate.id === saved.id ? saved : candidate)))
    } catch {
      setError(`Could not ${item.isPublished ? 'hide' : 'publish'} “${titleOf(item)}”.`)
    }
  }

  async function remove(item: AdminItem) {
    try {
      await api.deleteItem(item.id)
      onItemsChange(items.filter((candidate) => candidate.id !== item.id))
    } catch {
      setError(`Could not delete “${titleOf(item)}”.`)
    }
  }

  return (
    <section className="page">
      <div className="page-toolbar">
        {/* Narrows the list as you type (with the quick filters). */}
        <SearchField
          label="Find a song"
          isLabelHidden
          placeholder="Find a song"
          value={query}
          onChange={(next) => onViewChange({ query: next })}
          className="song-search"
        />
        <div className="song-filters" role="group" aria-label="Quick filters">
          {FILTER_PLATFORMS.map((platform) => (
            <FilterChip
              key={platform.id}
              value={filter[platform.id] ?? 'any'}
              onChange={(value) => {
                const rest = Object.fromEntries(Object.entries(filter).filter(([id]) => id !== platform.id))
                onViewChange({ filter: value === 'any' ? rest : { ...rest, [platform.id]: value } })
              }}
              labels={{ any: platform.label, is: `Public on ${platform.label}`, 'is-not': `Not public on ${platform.label}` }}
              icon={<BrandIcon brand={platform.id} />}
              // "Not public" first: the songs viewers cannot see there yet.
              cycle={['any', 'is-not', 'is']}
            />
          ))}
        </div>
        <div className="editor-actions">
          {missingFrames > 0 && (
            <Button variant="secondary" isDisabled={status?.endsWith('…')} onPress={backfillFrames}>
              Fetch missing frames ({missingFrames})
            </Button>
          )}
          {missingSmallCovers > 0 && (
            <Button variant="secondary" isDisabled={status?.endsWith('…')} onPress={backfillSmallCovers}>
              Make small covers ({missingSmallCovers})
            </Button>
          )}
          {readPlatforms.map((spec) => (
            <Button key={spec.id} variant="secondary" onPress={() => setCheckingPages(spec.id)}>
              Check {spec.label} pages…
            </Button>
          ))}
          {readPlatforms.map(
            (spec) =>
              checkingPages === spec.id && (
                <LinkPagesCheck
                  key={spec.id}
                  spec={spec}
                  items={items}
                  isOpen
                  onOpenChange={(isOpen) => setCheckingPages(isOpen ? spec.id : null)}
                  onChecked={() => setReachVersion((version) => version + 1)}
                />
              ),
          )}
          {/* From a Drive song folder or empty (the dialog asks), or started from a video already on a platform. */}
          <SplitButton
            onPress={() => setNewSongOpen(true)}
            menuLabel="New song from a platform"
            menu={SONG_SOURCES.filter((source) => !source.disabled).map((source) => (
              <MenuItem key={source.id} id={source.id} href={`/items/import/${source.id}`} textValue={`From ${source.label}`}>
                <BrandIcon brand={source.id} /> From {source.label}
              </MenuItem>
            ))}
          >
            New song
          </SplitButton>
          <NewSongDialog songs={items} isOpen={isNewSongOpen} onOpenChange={setNewSongOpen} onCreated={onSongCreated} />
        </div>
      </div>

      {status && (
        <p className="editor-hint" role="status">
          {status}
        </p>
      )}

      {error && <p className="editor-error" role="alert">{error}</p>}

      {(filtering || searching) && (
        <p className="song-filters-summary editor-hint" role="status">
          {!filtering || reach ? `${visible.length} of ${songs.length} songs` : 'Reading the posts…'}
          <Button variant="secondary" onPress={() => onViewChange({ filter: {}, query: '' })}>
            Show all
          </Button>
        </p>
      )}

      <SortableList
        aria-label="Songs"
        items={visible}
        getTextValue={(item) => titleOf(item)}
        onReorder={reorder}
        renderEmptyState={() => (
          <p className="editor-hint">{filtering && !reach ? '' : filtering || searching ? 'No song matches.' : 'Nothing here yet.'}</p>
        )}
        dependencies={[reach, filter, query]}
      >
        {(item) => (
          <>
            {/* The picture and the title open the item. */}
            <SongSummary song={item} href={`/items/${item.id}`}>
              {/* Filtered by "not public": why viewers cannot see it there. */}
              {reach &&
                notPublicOn.map((platform) => (
                  <span key={platform} className="row-reason">
                    <BrandIcon brand={platform} />
                    {whyNotPublic(reach, item.id, platform)}
                  </span>
                ))}
            </SongSummary>
            <MoreMenu
              aria-label={`${titleOf(item)} actions`}
              onAction={(key) => {
                if (key !== 'delete') return
                setDeleting(item)
                setIsDeleting(true)
              }}
            >
              {/* Hidden is a state of the item, not an action: a toggle. */}
              <MenuSection
                selectionMode="multiple"
                shouldCloseOnSelect
                selectedKeys={item.isPublished ? [] : ['hidden']}
                onSelectionChange={(keys) => {
                  const hidden = keys !== 'all' && keys.has('hidden')
                  if (hidden === item.isPublished) void togglePublished(item)
                }}
              >
                <MenuItem id="hidden" textValue="Hidden on the site">
                  Hidden on the site
                </MenuItem>
              </MenuSection>
              <MenuSeparator />
              <MenuSection>
                <MenuItem id="delete" textValue="Delete" isDanger>
                  <Icon name="trash" />
                  Delete…
                </MenuItem>
              </MenuSection>
            </MoreMenu>
          </>
        )}
      </SortableList>

      <ConfirmModal
        title={`Delete “${deleting ? titleOf(deleting) : ''}”?`}
        isOpen={isDeleting}
        onOpenChange={setIsDeleting}
        action="Delete"
        onConfirm={() => deleting && void remove(deleting)}
      >
        It goes from the admin and the site for good: its links, posts and their statistics, its videos’ binding and its images. Nothing is deleted on
        the platforms or on Google Drive.
      </ConfirmModal>
    </section>
  )
}
