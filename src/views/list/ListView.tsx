import { platformLabel } from '../../data/platforms'
import type { ViewProps } from '../types'

export default function ListView({ items }: ViewProps) {
  return (
    <ul className="item-list">
      {items.map((item) => (
        <li key={item.id}>
          <a href={item.url} target="_blank" rel="noreferrer">
            {item.title}
          </a>
          <span>
            {item.kind} · {platformLabel(item.platform)}
          </span>
        </li>
      ))}
    </ul>
  )
}
