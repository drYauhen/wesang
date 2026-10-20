import { BrandIcon } from '@wesang/ui'
import type { ViewProps } from '../types'

export default function ListView({ items }: ViewProps) {
  return (
    <ul className="item-list">
      {items.map((item) => (
        <li key={item.id}>
          <span className="item-list-title">{item.title}</span>
          <span className="item-list-links">
            {item.links.map((link) => (
              <a key={link.platform} href={link.url} target="_blank" rel="noreferrer">
                <BrandIcon brand={link.platform} />
                {link.label}
              </a>
            ))}
          </span>
        </li>
      ))}
    </ul>
  )
}
