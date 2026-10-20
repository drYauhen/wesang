import { lazy } from 'react'
import type { ViewDefinition } from './types'

// Add a view: create src/views/<id>/ with a default-exported component
// taking ViewProps, then register it here. Views are code-split.
export const VIEWS = [
  { id: 'list', label: 'List', component: lazy(() => import('./list/ListView')) },
] as const satisfies readonly ViewDefinition[]

export type ViewId = (typeof VIEWS)[number]['id']

export const DEFAULT_VIEW: ViewId = 'list'

export function isViewId(value: string | null): value is ViewId {
  return VIEWS.some((view) => view.id === value)
}

export function getView(id: ViewId): ViewDefinition {
  return VIEWS.find((view) => view.id === id) ?? VIEWS[0]
}
