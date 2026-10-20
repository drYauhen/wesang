import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Button } from '../Button'
import { DropZone, FileTrigger } from './DropZone'

const IMAGES = ['image/jpeg', 'image/png', 'image/webp']

const meta = {
  title: 'Forms/DropZone',
  component: DropZone,
  args: { acceptedTypes: IMAGES, onDropFiles: () => {} },
} satisfies Meta<typeof DropZone>

export default meta
type Story = StoryObj<typeof meta>

function Demo() {
  const [names, setNames] = useState<string[]>([])
  const take = (files: File[]) => setNames(files.map((file) => `${file.name} (${Math.round(file.size / 1024)} KB)`))
  return (
    <div style={{ display: 'grid', gap: 12, width: 280 }}>
      <DropZone acceptedTypes={IMAGES} onDropFiles={take} aria-label="Drop an image" style={{ padding: 32, textAlign: 'center' }}>
        Drop a JPEG, PNG or WebP here
      </DropZone>
      <FileTrigger acceptedFileTypes={IMAGES} onSelect={(list) => take(list ? [...list] : [])}>
        <Button variant="secondary">Or pick a file</Button>
      </FileTrigger>
      <span role="status">{names.join(', ') || 'No file yet'}</span>
    </div>
  )
}

/** Drop target plus a FileTrigger for click and keyboard users. */
export const WithFileTrigger: Story = { render: () => <Demo /> }
