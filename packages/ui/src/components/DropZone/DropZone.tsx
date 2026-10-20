import {
  DropZone as AriaDropZone,
  isFileDropItem,
  type DropZoneProps as AriaDropZoneProps,
} from 'react-aria-components'
import { cx } from '../../utils/cx'
import './DropZone.css'

export interface DropZoneProps extends Omit<AriaDropZoneProps, 'className' | 'onDrop' | 'getDropOperation'> {
  /** Accepted MIME types, listed exactly, e.g. ['image/png', 'image/jpeg']. */
  acceptedTypes: string[]
  /** Called with the dropped files of an accepted type. */
  onDropFiles: (files: File[]) => void
  className?: string
}

/** Drop target for files. Pair with a `FileTrigger` inside for click / keyboard users. */
export function DropZone({ acceptedTypes, onDropFiles, className, ...props }: DropZoneProps) {
  return (
    <AriaDropZone
      {...props}
      className={cx('ws-dropzone', className)}
      getDropOperation={(types) => (acceptedTypes.some((type) => types.has(type)) ? 'copy' : 'cancel')}
      onDrop={async (event) => {
        const files = await Promise.all(
          event.items.filter(isFileDropItem).filter((item) => acceptedTypes.includes(item.type)).map((item) => item.getFile()),
        )
        if (files.length > 0) onDropFiles(files)
      }}
    />
  )
}

export { FileTrigger, type FileTriggerProps } from 'react-aria-components'
