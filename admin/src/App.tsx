import { useEffect, useState } from 'react'
import { Outlet, useHref, useLocation, useNavigate, type NavigateOptions } from 'react-router'
import { Button, RouterProvider, ToggleButton, ToggleButtonGroup } from '@wesang/ui'
import type { AdminData } from './adminData'
import { api, type AdminItem, type Platform } from './api'

// Admin shell: loads the items and platforms once, renders the section switch
// and the current route below it. Routes get the data through useAdmin() (adminData.ts).

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; email: string; items: AdminItem[]; platforms: Platform[] }

type Section = 'items' | 'distribute' | 'settings'

const SECTION_PATHS: Record<Section, string> = { items: '/', distribute: '/distribute', settings: '/settings' }

const sectionOf = (pathname: string): Section =>
  pathname.startsWith('/distribute') ? 'distribute' : pathname.startsWith('/settings') ? 'settings' : 'items'

export function App() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [state, setState] = useState<State>({ status: 'loading' })
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    Promise.all([api.me(), api.items(), api.platforms()])
      .then(([me, items, platforms]) => setState({ status: 'ready', email: me.email, items, platforms }))
      .catch((error: Error) => setState({ status: 'error', message: error.message }))
  }, [reloadKey])

  const data: AdminData | null =
    state.status === 'ready'
      ? {
          items: state.items,
          platforms: state.platforms,
          setItems: (update) => setState((current) => (current.status === 'ready' ? { ...current, items: update(current.items) } : current)),
          setPlatforms: (platforms) => setState((current) => (current.status === 'ready' ? { ...current, platforms } : current)),
        }
      : null

  return (
    // Links of the design system navigate through React Router; API paths (OAuth starts) are real page loads.
    <RouterProvider
      navigate={(to: string, options?: NavigateOptions) => (to.startsWith('/api/') ? window.location.assign(to) : navigate(to, options))}
      useHref={useHref}
    >
      <main className="admin">
        <header className="admin-header">
          <h1>We Sang · Admin</h1>
          {state.status === 'ready' && (
            <>
              <ToggleButtonGroup
                aria-label="Section"
                selectionMode="single"
                disallowEmptySelection
                selectedKeys={[sectionOf(pathname)]}
                onSelectionChange={(keys) => navigate(SECTION_PATHS[[...keys][0] as Section])}
              >
                <ToggleButton id="items">Items</ToggleButton>
                <ToggleButton id="distribute">Distribute</ToggleButton>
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
        {data && <Outlet context={data} />}
      </main>
    </RouterProvider>
  )
}
