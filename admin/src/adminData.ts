import { useOutletContext } from 'react-router'
import type { AdminItem, Platform } from './api'

/** What the admin shell (App) shares with every route. */
export interface AdminData {
  items: AdminItem[]
  platforms: Platform[]
  setItems: (update: (items: AdminItem[]) => AdminItem[]) => void
  setPlatforms: (platforms: Platform[]) => void
}

export const useAdmin = () => useOutletContext<AdminData>()
