import { BrandIcon } from '@wesang/ui'
import type { Item } from '@wesang/shared'

/** Short, non-interactive item description, e.g. tooltip content. */
export function ItemSummary({ item }: { item: Item }) {
  const year = item.publishedAt ? new Date(item.publishedAt).getUTCFullYear() : null

  return (
    <div className="item-summary">
      <strong>{item.title}</strong>
      {item.description && <span className="item-summary-description">{item.description}</span>}
      {(item.links.length > 0 || year) && (
        <span className="item-summary-meta">
          {item.links.map((link) => (
            <BrandIcon key={link.platform} brand={link.platform} label={link.label} />
          ))}
          {year && <span>{year}</span>}
        </span>
      )}
    </div>
  )
}
