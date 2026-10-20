import { useEffect, useState } from 'react'
import { DEFAULT_SETTINGS, type SettingsResponse, type SiteSettings } from '@wesang/shared'

// One request per page load, shared by every component that asks.
let request: Promise<SiteSettings> | null = null

function loadSettings(): Promise<SiteSettings> {
  request ??= fetch('/api/settings')
    .then((res) => (res.ok ? (res.json() as Promise<SettingsResponse>) : Promise.reject(new Error(`HTTP ${res.status}`))))
    .then((data) => data.settings)
    .catch(() => DEFAULT_SETTINGS)
  return request
}

/** Site settings from the admin. Defaults right away, the stored values once loaded. */
export function useSettings(): SiteSettings {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS)
  useEffect(() => {
    let current = true
    void loadSettings().then((loaded) => current && setSettings(loaded))
    return () => {
      current = false
    }
  }, [])
  return settings
}
