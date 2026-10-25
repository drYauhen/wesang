import type { Item } from '@wesang/shared'
import { ItemLinksButton } from './ItemLinksButton'

interface ItemDetailsProps {
  item: Item
  /** Called after any link was opened. */
  onLinkOpen?: () => void
}

/** Item card with cover and link choice, e.g. popover content. */
export function ItemDetails({ item, onLinkOpen }: ItemDetailsProps) {
  const year = item.publishedAt ? new Date(item.publishedAt).getUTCFullYear() : null
  const meta = [year, ...item.tags.map((tag) => `#${tag}`)].filter(Boolean).join(' · ')

  return (
    <div className="item-details" data-has-cover={item.thumbnailUrl ? '' : undefined}>
      {item.thumbnailUrl && <img className="item-details-cover" src={item.thumbnailUrl} alt="" />}
      <div className="item-details-body">
        <strong className="item-details-title">{item.title}</strong>
        {item.description && <p className="item-details-description">{item.description}</p>}
        {meta && <p className="item-details-meta">{meta}</p>}
      </div>
      <ItemLinksButton item={item} onLinkOpen={onLinkOpen} />
    </div>
  )
}
