import type { ReactNode } from 'react'
import {
  Button,
  DropIndicator,
  GridList,
  GridListItem,
  useDragAndDrop,
  type Key,
} from 'react-aria-components'
import { cx } from '../../utils/cx'
import './SortableList.css'

export interface SortableListProps<T extends { id: string }> {
  'aria-label': string
  items: T[]
  /** Plain-text name of an item (drag preview, screen readers). */
  getTextValue: (item: T) => string
  /** Row content. Interactive children (buttons) are allowed. */
  children: (item: T) => ReactNode
  /** Called with the items in their new order. */
  onReorder: (items: T[]) => void
  renderEmptyState?: () => ReactNode
  /** Values the rows depend on besides `items` (rows are cached until one of these or `items` changes). */
  dependencies?: ReadonlyArray<unknown>
  className?: string
}

/** Moves `keys` before or after `target`, keeping their relative order. */
function move<T extends { id: string }>(items: T[], keys: Set<Key>, target: Key, position: 'before' | 'after' | 'on') {
  const moving = items.filter((item) => keys.has(item.id))
  const rest = items.filter((item) => !keys.has(item.id))
  const index = rest.findIndex((item) => item.id === target)
  if (index === -1) return items
  const at = position === 'after' ? index + 1 : index
  return [...rest.slice(0, at), ...moving, ...rest.slice(at)]
}

/**
 * Reorderable list: drag with a mouse or touch, or with the keyboard
 * (focus the handle, Enter, arrows, Enter).
 */
export function SortableList<T extends { id: string }>({
  items,
  getTextValue,
  children,
  onReorder,
  renderEmptyState,
  dependencies,
  className,
  ...props
}: SortableListProps<T>) {
  const { dragAndDropHooks } = useDragAndDrop({
    getItems: (keys) =>
      [...keys].map((key) => {
        const item = items.find((candidate) => candidate.id === key)
        return { 'text/plain': item ? getTextValue(item) : String(key) }
      }),
    onReorder: (event) => onReorder(move(items, event.keys, event.target.key, event.target.dropPosition)),
    renderDropIndicator: (target) => <DropIndicator target={target} className="ws-sortable-drop" />,
  })

  return (
    <GridList
      {...props}
      items={items}
      dependencies={dependencies}
      dragAndDropHooks={dragAndDropHooks}
      renderEmptyState={renderEmptyState}
      className={cx('ws-sortable', className)}
    >
      {(item) => (
        <GridListItem id={item.id} textValue={getTextValue(item)} className="ws-sortable-item">
          <Button slot="drag" className="ws-sortable-handle" aria-label={`Move ${getTextValue(item)}`}>
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path d="M6 3h.01M10 3h.01M6 8h.01M10 8h.01M6 13h.01M10 13h.01" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </Button>
          <div className="ws-sortable-content">{children(item)}</div>
        </GridListItem>
      )}
    </GridList>
  )
}
