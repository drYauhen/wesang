// Public data contract shared by the Worker API and the app. View-agnostic.

export const ITEM_KINDS = ['profile', 'clip'] as const
export type ItemKind = (typeof ITEM_KINDS)[number]

export function isItemKind(value: string): value is ItemKind {
  return (ITEM_KINDS as readonly string[]).includes(value)
}

export interface Item {
  id: string
  kind: ItemKind
  title: string
  description: string | null
  platform: string
  url: string
  /** Relative URL, served by the Worker. */
  thumbnailUrl: string | null
  /** ISO 8601 */
  publishedAt: string | null
  tags: string[]
  sortOrder: number
}

export interface ItemListResponse {
  items: Item[]
}

export interface ItemResponse {
  item: Item
}

export interface ErrorResponse {
  error: string
}
