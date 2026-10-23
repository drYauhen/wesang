import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { LinkButton } from '@wesang/ui'
import type { ItemKind } from '@wesang/shared'
import { useAdmin } from './adminData'
import type { AdminItem } from './api'
import { ImportPage } from './ImportPage'
import { ItemEditor } from './ItemEditor'
import { ItemsPage } from './ItemsPage'
import { PublishPage } from './PublishPage'
import { SettingsPage } from './SettingsPage'

// Route screens: connect the pages to the shared admin data and the URL. The route table is in router.tsx.

const listPath = (kind: ItemKind) => (kind === 'profile' ? '/?kind=profile' : '/')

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
  return (
    <ItemsPage
      items={items}
      kind={kindParam(params)}
      onKindChange={(kind) => setParams(kind === 'profile' ? { kind } : {}, { replace: true })}
      onItemsChange={(next) => setItems(() => next)}
    />
  )
}

export function ItemEditorRoute() {
  const { id = 'new' } = useParams()
  const [params] = useSearchParams()
  const { items, platforms } = useAdmin()
  const navigate = useNavigate()
  const upsert = useUpsert()
  const item = id === 'new' ? null : items.find((candidate) => candidate.id === id)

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
  return (
    <ItemEditor
      // A new item becomes /items/<id> after saving: the editor remounts with the saved item.
      key={id}
      item={item}
      defaultKind={kindParam(params)}
      platforms={platforms}
      onCancel={() => navigate(listPath(item?.kind ?? kindParam(params)))}
      onItemChange={upsert}
      onSaved={(saved) => {
        upsert(saved)
        // A new item stays open so a cover can be added; edits go back to the list.
        if (item) navigate(listPath(saved.kind))
        else navigate(`/items/${saved.id}`, { replace: true })
      }}
    />
  )
}

export function ImportRoute() {
  const navigate = useNavigate()
  const upsert = useUpsert()
  return <ImportPage onClose={() => navigate('/')} onImported={upsert} />
}

export function PublishRoute() {
  const { id } = useParams()
  const { items, platforms } = useAdmin()
  const upsert = useUpsert()
  const song = items.find((candidate) => candidate.id === id && candidate.kind === 'song')
  if (!song) {
    return (
      <section className="page">
        <p className="editor-error" role="alert">
          This song does not exist (any more).
        </p>
        <LinkButton variant="secondary" href="/">
          Back to the list
        </LinkButton>
      </section>
    )
  }
  return <PublishPage song={song} platforms={platforms} onSongChange={upsert} />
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
