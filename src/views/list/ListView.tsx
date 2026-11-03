import { BrandIcon, Link } from '@wesang/ui'
import type { ViewProps } from '../types'

export default function ListView({ items }: ViewProps) {
  return (
    <ul className="item-list">
      {items.map((item) => (
        <li key={item.id} className="item-list-row">
          <span className="item-list-title">{item.title}</span>
          <span className="item-list-links">
            {item.links.map((link) => (
              <Link key={link.platform} className="item-list-link" href={link.url} externalMark={false}>
                <BrandIcon brand={link.platform} />
                {link.label}
              </Link>
            ))}
          </span>
        </li>
      ))}
    </ul>
  )
}
