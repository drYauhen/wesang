import { Suspense } from 'react'
import { Button } from '@wesang/ui'
import { BuildInfo } from './BuildInfo'
import { DEMO_ITEMS } from './data/demoItems'
import { useItems } from './data/useItems'
import { getView } from './views/registry'
import { useViewParam } from './views/useViewParam'
import { ViewSwitcher } from './views/ViewSwitcher'

function App() {
  const itemsState = useItems()
  const [viewId, setViewId] = useViewParam()
  const View = getView(viewId).component

  // Until real songs with thumbnails exist, show demo content (roadmap step 6 removes this).
  const realItems = itemsState.status === 'ready' ? itemsState.items : []
  const isDemo =
    itemsState.status === 'ready' && !realItems.some((item) => item.kind === 'song' && item.thumbnailUrl)
  const items = isDemo ? DEMO_ITEMS : realItems

  return (
    <>
      <div className="app">
        <header className="app-header">
          <h1 className="app-title">We Sang</h1>
          <ViewSwitcher value={viewId} onChange={setViewId} />
        </header>

        <main className="app-view">
          {itemsState.status === 'loading' && <p className="app-status">Loading…</p>}
          {itemsState.status === 'error' && (
            <div className="app-status">
              <p className="app-status-text">Could not load links.</p>
              <Button variant="secondary" onPress={itemsState.reload}>
                Retry
              </Button>
            </div>
          )}
          {itemsState.status === 'ready' && (
            <Suspense fallback={<p className="app-status">Loading view…</p>}>
              <View items={items} />
            </Suspense>
          )}
        </main>
      </div>
      <BuildInfo isDemo={isDemo} />
    </>
  )
}

export default App
