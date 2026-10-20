import { BrandIcon, MenuItem, SplitButton } from '@wesang/ui'
import type { Item } from '@wesang/shared'

interface ItemLinksButtonProps {
  item: Item
  /** Called after any link was opened. */
  onLinkOpen?: () => void
}

/** "Open on <default platform>" plus a menu of the item's other platforms. */
export function ItemLinksButton({ item, onLinkOpen }: ItemLinksButtonProps) {
  const [main, ...others] = item.links
  if (!main) return <p className="item-details-meta">No links yet.</p>

  return (
    <SplitButton
      href={main.url}
      target="_blank"
      rel="noreferrer"
      menuLabel={`Other platforms for ${item.title}`}
      onPress={onLinkOpen}
      onAction={onLinkOpen}
      menu={
        others.length > 0 &&
        others.map((link) => (
          <MenuItem key={link.platform} id={link.platform} href={link.url} target="_blank" rel="noreferrer" textValue={link.label}>
            <BrandIcon brand={link.platform} />
            Open on {link.label} ↗
          </MenuItem>
        ))
      }
    >
      <BrandIcon brand={main.platform} />
      Open on {main.label} ↗
    </SplitButton>
  )
}
