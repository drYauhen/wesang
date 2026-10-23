// Public data contract shared by the Worker API and the app. View-agnostic.

export const ITEM_KINDS = ['profile', 'song'] as const
export type ItemKind = (typeof ITEM_KINDS)[number]

export function isItemKind(value: string): value is ItemKind {
  return (ITEM_KINDS as readonly string[]).includes(value)
}

export interface ItemLink {
  /** Platform id, e.g. 'youtube'. */
  platform: string
  /** Display name, e.g. 'YouTube'. */
  label: string
  url: string
}

export interface Item {
  id: string
  kind: ItemKind
  title: string
  description: string | null
  /**
   * Already in priority order: per-item override first, then the global
   * platform priority. `links[0]` is the default link. May be empty.
   */
  links: ItemLink[]
  /** Relative URL, served by the Worker. */
  thumbnailUrl: string | null
  /** Natural pixel size of the thumbnail, when known (lets layouts reserve space). */
  thumbnailWidth: number | null
  thumbnailHeight: number | null
  /** Hover preview: still frames shown in turn (relative URLs, may be empty). */
  previewFrames: string[]
  /** Hover preview video (muted loop); overrides the frames when set. */
  previewVideoUrl: string | null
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
  /** Per-field validation messages (422), keyed like `title` or `links.0.url`. */
  fields?: Partial<Record<string, string>>
}
