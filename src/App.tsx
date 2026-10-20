import { useState } from 'react'
import { Button } from '@wesang/ui'
import { BuildInfo } from './BuildInfo'

function App() {
  const [apiName, setApiName] = useState<string | null>(null)

  return (
    <>
      <main className="app">
        <h1>We Sang</h1>
        <p>Songs, clips and links. A disco ball is on its way.</p>
        <div className="app-actions">
          <Button
            onPress={() =>
              fetch('/api/')
                .then((res) => res.json())
                .then((data: { name: string }) => setApiName(data.name))
            }
          >
            Ping API
          </Button>
          <Button variant="secondary" onPress={() => setApiName(null)}>
            Reset
          </Button>
        </div>
        {apiName && <p>API says: {apiName}</p>}
      </main>
      <BuildInfo />
    </>
  )
}

export default App
