import { useEffect, useState } from 'react'
import { DEFAULT_SETTINGS, publicSettings, type PublicSettings, type PublicSettingsResponse } from '@wesang/shared'

const DEFAULTS = publicSettings(DEFAULT_SETTINGS)

// One request per page load, shared by every component that asks.
let request: Promise<PublicSettings> | null = null

function loadSettings(): Promise<PublicSettings> {
  request ??= fetch('/api/settings')
    .then((res) => (res.ok ? (res.json() as Promise<PublicSettingsResponse>) : Promise.reject(new Error(`HTTP ${res.status}`))))
    .then((data) => data.settings)
    .catch(() => DEFAULTS)
  return request
}

/** The site's settings from the admin (only the public ones). Defaults right away, the stored values once loaded. */
export function useSettings(): PublicSettings {
  const [settings, setSettings] = useState(DEFAULTS)
  useEffect(() => {
    let current = true
    void loadSettings().then((loaded) => current && setSettings(loaded))
    return () => {
      current = false
    }
  }, [])
  return settings
}
