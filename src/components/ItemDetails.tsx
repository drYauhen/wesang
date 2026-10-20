import { MenuItem, SplitButton } from '@wesang/ui'
import type { Item } from '../../shared/item.ts'

interface ItemDetailsProps {
  item: Item
  /** Called after any link was opened. */
  onLinkOpen?: () => void
}

/** Item card with link choice, e.g. popover content. */
export function ItemDetails({ item, onLinkOpen }: ItemDetailsProps) {
  const [main, ...others] = item.links
  const year = item.publishedAt ? new Date(item.publishedAt).getUTCFullYear() : null
  const meta = [year, ...item.tags.map((tag) => `#${tag}`)].filter(Boolean).join(' · ')

  return (
    <div className="item-details">
      <strong className="item-details-title">{item.title}</strong>
      {item.description && <p>{item.description}</p>}
      {meta && <p className="item-details-meta">{meta}</p>}

      {main ? (
        <SplitButton
          href={main.url}
          target="_blank"
          rel="noreferrer"
          menuLabel="Other platforms"
          onPress={onLinkOpen}
          onAction={onLinkOpen}
          menu={
            others.length > 0 &&
            others.map((link) => (
              <MenuItem key={link.platform} id={link.platform} href={link.url} target="_blank" rel="noreferrer">
                Open on {link.label} ↗
              </MenuItem>
            ))
          }
        >
          Open on {main.label} ↗
        </SplitButton>
      ) : (
        <p className="item-details-meta">No links yet.</p>
      )}
    </div>
  )
}
