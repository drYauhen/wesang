import { useEffect, useState } from 'react'
import { Button, ToggleButton, ToggleButtonGroup } from '@wesang/ui'
import { api, type AdminItem, type Platform } from './api'
import { ItemsPage } from './ItemsPage'
import { PlatformsPage } from './PlatformsPage'
import { DistributePage } from './DistributePage'
import { SettingsPage } from './SettingsPage'

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; email: string; items: AdminItem[]; platforms: Platform[] }

type Page = 'items' | 'distribute' | 'platforms' | 'settings'

function App() {
  const [state, setState] = useState<State>({ status: 'loading' })
  // The OAuth callback comes back to /?page=settings&connect=<result>.
  const [page, setPage] = useState<Page>(() =>
    new URLSearchParams(window.location.search).get('page') === 'settings' ? 'settings' : 'items',
  )
  const [connectResult] = useState(() => new URLSearchParams(window.location.search).get('connect'))
  useEffect(() => {
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname)
  }, [])
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    Promise.all([api.me(), api.items(), api.platforms()])
      .then(([me, items, platforms]) => setState({ status: 'ready', email: me.email, items, platforms }))
      .catch((error: Error) => setState({ status: 'error', message: error.message }))
  }, [reloadKey])

  return (
    <main className="admin">
      <header className="admin-header">
        <h1>We Sang · Admin</h1>
        {state.status === 'ready' && (
          <>
            <ToggleButtonGroup
              aria-label="Section"
              selectionMode="single"
              disallowEmptySelection
              selectedKeys={[page]}
              onSelectionChange={(keys) => setPage([...keys][0] as Page)}
            >
              <ToggleButton id="items">Items</ToggleButton>
              <ToggleButton id="distribute">Distribute</ToggleButton>
              <ToggleButton id="platforms">Platforms</ToggleButton>
              <ToggleButton id="settings">Settings</ToggleButton>
            </ToggleButtonGroup>
            <span className="admin-user">
              {state.email}
              <span title={`Built ${__BUILD_INFO__.time}`}>
                {' · '}
                {__BUILD_INFO__.sha.slice(0, 7)}
                {__BUILD_INFO__.dirty && '-dirty'}
              </span>
            </span>
          </>
        )}
      </header>

      {state.status === 'loading' && <p>Loading…</p>}
      {state.status === 'error' && (
        <div className="page">
          <p className="editor-error" role="alert">
            {state.message === 'Unauthorized' ? 'Not signed in.' : state.message}
          </p>
          <Button
            variant="secondary"
            onPress={() => {
              setState({ status: 'loading' })
              setReloadKey((key) => key + 1)
            }}
          >
            Retry
          </Button>
        </div>
      )}
      {state.status === 'ready' && page === 'items' && (
        <ItemsPage
          items={state.items}
          platforms={state.platforms}
          onItemsChange={(items) => setState({ ...state, items })}
        />
      )}
      {state.status === 'ready' && page === 'distribute' && (
        <DistributePage
          onItemCreated={(item) =>
            setState((current) => (current.status === 'ready' ? { ...current, items: [...current.items.filter((i) => i.id !== item.id), item] } : current))
          }
        />
      )}
      {state.status === 'ready' && page === 'settings' && <SettingsPage connectResult={connectResult} />}
      {state.status === 'ready' && page === 'platforms' && (
        <PlatformsPage
          platforms={state.platforms}
          onPlatformsChange={(platforms) => setState({ ...state, platforms })}
        />
      )}
    </main>
  )
}

export default App
