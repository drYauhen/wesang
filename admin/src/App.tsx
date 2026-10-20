import { useEffect, useState } from 'react'

type Me = { status: 'loading' } | { status: 'unauthorized' } | { status: 'ready'; email: string }

function App() {
  const [me, setMe] = useState<Me>({ status: 'loading' })

  useEffect(() => {
    fetch('/api/me')
      .then(async (res) => (res.ok ? setMe({ status: 'ready', ...(await res.json()) }) : setMe({ status: 'unauthorized' })))
      .catch(() => setMe({ status: 'unauthorized' }))
  }, [])

  return (
    <main className="admin">
      <header className="admin-header">
        <h1>We Sang · Admin</h1>
        {me.status === 'ready' && <span className="admin-user">{me.email}</span>}
      </header>
      {me.status === 'loading' && <p>Loading…</p>}
      {me.status === 'unauthorized' && <p>Not signed in.</p>}
      {me.status === 'ready' && <p>Items editor comes next.</p>}
    </main>
  )
}

export default App
