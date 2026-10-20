import type { Item } from '../../shared/item.ts'

/** Short, non-interactive item description, e.g. tooltip content. */
export function ItemSummary({ item }: { item: Item }) {
  const year = item.publishedAt ? new Date(item.publishedAt).getUTCFullYear() : null
  const meta = [item.links.map((link) => link.label).join(', '), year].filter(Boolean).join(' · ')

  return (
    <div className="item-summary">
      <strong>{item.title}</strong>
      {item.description && <span>{item.description}</span>}
      {meta && <span className="item-summary-meta">{meta}</span>}
    </div>
  )
}
