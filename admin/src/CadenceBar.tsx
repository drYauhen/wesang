import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { Banner } from '@wesang/ui'
import { cadenceNotices, type CadenceFacts, type CadenceNotice, type CadenceSettings } from '@wesang/shared'
import { api } from './api'

// The publishing reminder (docs/posting-cadence.md): per platform across all songs, nothing for too long or too much
// today. Asked again on every page change and when the tab comes back into focus. Closing hides what it said for the
// settings' snooze hours, in this browser (a new notice still shows).

const SNOOZE_KEY = 'ws-admin:cadence-snooze'

function snoozed(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(SNOOZE_KEY) ?? '{}') as Record<string, number>
  } catch {
    return {}
  }
}

function snooze(ids: string[], hours: number) {
  const now = Date.now()
  // Expired entries go with every write.
  const kept = Object.fromEntries(Object.entries(snoozed()).filter(([, until]) => until > now))
  for (const id of ids) kept[id] = now + hours * 60 * 60 * 1000
  try {
    localStorage.setItem(SNOOZE_KEY, JSON.stringify(kept))
  } catch {
    // No storage: closed for this page view only.
  }
}

export function CadenceBar() {
  const { pathname } = useLocation()
  const [state, setState] = useState<{ facts: CadenceFacts; rules: CadenceSettings; at: number } | null>(null)
  const [version, setVersion] = useState(0)
  const [closed, setClosed] = useState<string[]>([])

  useEffect(() => {
    let current = true
    Promise.all([api.cadence(), api.settings()])
      .then(([facts, settings]) => current && setState({ facts, rules: settings.cadence, at: Date.now() }))
      // A reminder that cannot be computed is just not shown.
      .catch(() => undefined)
    return () => {
      current = false
    }
  }, [pathname, version])

  useEffect(() => {
    const again = () => document.visibilityState === 'visible' && setVersion((value) => value + 1)
    document.addEventListener('visibilitychange', again)
    return () => document.removeEventListener('visibilitychange', again)
  }, [])

  if (!state) return null
  // As of when the facts came (asked again on every page change and return to the tab).
  const hidden = snoozed()
  const notices: CadenceNotice[] = cadenceNotices(state.facts, state.rules, new Date(state.at)).filter(
    (notice) => !closed.includes(notice.id) && !(hidden[notice.id] > state.at),
  )
  if (notices.length === 0) return null

  const close = () => {
    const ids = notices.map((notice) => notice.id)
    snooze(ids, state.rules.snoozeHours)
    setClosed((current) => [...current, ...ids])
  }

  return (
    <Banner
      className="cadence-bar"
      variant="warning"
      title={notices.length === 1 ? notices[0].message : 'Publishing reminders'}
      onClose={close}
      closeLabel={`Hide for ${state.rules.snoozeHours} hours`}
    >
      {notices.length > 1 && (
        <ul className="cadence-bar-list">
          {notices.map((notice) => (
            <li key={notice.id} className="cadence-bar-item">
              {notice.message}
            </li>
          ))}
        </ul>
      )}
    </Banner>
  )
}
