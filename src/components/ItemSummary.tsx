import type { Item } from '../../shared/item.ts'
import { platformLabel } from '../data/platforms'

/** Short, non-interactive item description, e.g. tooltip content. */
export function ItemSummary({ item }: { item: Item }) {
  const year = item.publishedAt ? new Date(item.publishedAt).getUTCFullYear() : null

  return (
    <div className="item-summary">
      <strong>{item.title}</strong>
      {item.description && <span>{item.description}</span>}
      <span className="item-summary-meta">
        Opens on {platformLabel(item.platform)} ↗{year && ` · ${year}`}
      </span>
    </div>
  )
}
