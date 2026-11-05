import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { LinkButton } from '@wesang/ui'
import type { ItemKind } from '@wesang/shared'
import { useAdmin } from './adminData'
import { titleOf, type AdminItem } from './api'
import { ItemEditor } from './ItemEditor'
import { ItemsPage } from './ItemsPage'
import { SongPage } from './SongPage'
import { SourcePage } from './SourcePage'
import { UnsavedGuard } from './UnsavedGuard'
import { SettingsPage } from './SettingsPage'
import { readFilter, writeFilter } from './songFilters'

// Route screens: connect the pages to the shared admin data and the URL. The route table is in router.tsx.

const kindParam = (params: URLSearchParams): ItemKind => (params.get('kind') === 'profile' ? 'profile' : 'song')

/** Adds or replaces one item in the shared list. */
function useUpsert() {
  const { setItems } = useAdmin()
  return (saved: AdminItem) =>
    setItems((items) => (items.some((item) => item.id === saved.id) ? items.map((item) => (item.id === saved.id ? saved : item)) : [...items, saved]))
}

export function ItemsRoute() {
  const { items, setItems } = useAdmin()
  const [params, setParams] = useSearchParams()
  const filter = readFilter(params)
  const query = params.get('q') ?? ''
  return (
    <ItemsPage
      items={items}
      filter={filter}
      query={query}
      onViewChange={(next) => {
        const q = next.query ?? query
        setParams({ ...writeFilter(next.filter ?? filter), ...(q ? { q } : {}) }, { replace: true })
      }}
      onItemsChange={(next) => setItems(() => next)}
    />
  )
}

export function ItemEditorRoute() {
  const { id = 'new', tab, post } = useParams()
  const [params] = useSearchParams()
  const { items, platforms } = useAdmin()
  const navigate = useNavigate()
  const upsert = useUpsert()
  const item = id === 'new' ? null : items.find((candidate) => candidate.id === id)
  // The editor's unsaved edits (a ref: read when a navigation is checked) and its version (bumped by Save).
  const dirty = useRef(false)
  const [, setDirty] = useState(false)
  const [version, setVersion] = useState(0)

  if (item === undefined) {
    return (
      <section className="page">
        <p className="editor-error" role="alert">
          This item does not exist (any more).
        </p>
        <LinkButton variant="secondary" href="/">
          Back to the list
        </LinkButton>
      </section>
    )
  }
  if (item?.kind === 'song') {
    return (
      <SongPage
        key={item.id}
        song={item}
        tab={tab}
        postId={post}
        platforms={platforms}
        songs={items.filter((candidate) => candidate.kind === 'song')}
        onSongChange={upsert}
        onClose={() => navigate('/')}
      />
    )
  }
  return (
    <>
      <ItemEditor
        // A new item becomes /items/<id> after saving: the editor remounts with the saved item; Save keeps it open.
        key={`${id}-${version}`}
        item={item}
        defaultKind={kindParam(params)}
        platforms={platforms}
        onCancel={() => navigate('/')}
        onItemChange={upsert}
        onDirtyChange={(value) => {
          dirty.current = value
          setDirty(value)
        }}
        onSaved={(saved) => {
          // Saved: not dirty any more, before the navigation is checked.
          dirty.current = false
          setDirty(false)
          upsert(saved)
          if (item) setVersion((value) => value + 1)
          else navigate(`/items/${saved.id}`, { replace: true })
        }}
      />
      <UnsavedGuard unsaved={() => (dirty.current ? [item ? titleOf(item) : 'the new item'] : [])} subject={item ? `“${titleOf(item)}”` : 'the new item'} />
    </>
  )
}

export function SourceRoute() {
  const { platform = 'youtube' } = useParams()
  const navigate = useNavigate()
  const upsert = useUpsert()
  return (
    <SourcePage
      key={platform}
      platform={platform}
      onClose={() => navigate('/')}
      onCreated={(song) => {
        upsert(song)
        navigate(`/items/${song.id}/${platform}`)
      }}
    />
  )
}

export function SettingsRoute() {
  const { platforms, setPlatforms } = useAdmin()
  const [params, setParams] = useSearchParams()
  // The OAuth callbacks come back to /settings?connect=<result>: show it once, then clean the URL.
  const [connectResult] = useState(() => params.get('connect'))
  useEffect(() => {
    if (params.has('connect')) setParams({}, { replace: true })
  }, [params, setParams])
  return <SettingsPage platforms={platforms} onPlatformsChange={setPlatforms} connectResult={connectResult} />
}
