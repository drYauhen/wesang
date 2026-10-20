import type { ComponentType, LazyExoticComponent } from 'react'
import type { Item } from '../../shared/item.ts'

/** Every view gets the same data and decides how to show it. */
export interface ViewProps {
  items: Item[]
}

export interface ViewDefinition {
  id: string
  label: string
  component: LazyExoticComponent<ComponentType<ViewProps>>
}
