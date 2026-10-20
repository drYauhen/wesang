import { useEffect, useState } from 'react'
import { Button } from '@wesang/ui'
import type { Item, ItemListResponse } from '../shared/item.ts'
import { BuildInfo } from './BuildInfo'

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; items: Item[] }

function App() {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/items', { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json() as Promise<ItemListResponse>
      })
      .then((data) => setState({ status: 'ready', items: data.items }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: 'error' })
      })
    return () => controller.abort()
  }, [reloadKey])

  return (
    <>
      <main className="app">
        <h1>We Sang</h1>
        <p>Songs, clips and links. A disco ball is on its way.</p>

        {state.status === 'loading' && <p>Loading…</p>}
        {state.status === 'error' && (
          <div className="app-actions">
            <p>Could not load links.</p>
            <Button variant="secondary" onPress={() => setReloadKey((key) => key + 1)}>
              Retry
            </Button>
          </div>
        )}
        {state.status === 'ready' &&
          (state.items.length === 0 ? (
            <p>Nothing here yet.</p>
          ) : (
            <ul className="item-list">
              {state.items.map((item) => (
                <li key={item.id}>
                  <a href={item.url} target="_blank" rel="noreferrer">
                    {item.title}
                  </a>
                  <span>
                    {item.kind} · {item.platform}
                  </span>
                </li>
              ))}
            </ul>
          ))}
      </main>
      <BuildInfo />
    </>
  )
}

export default App
