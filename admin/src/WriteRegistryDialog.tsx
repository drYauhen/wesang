import { useState } from 'react'
import { Button, Modal, ProgressBar } from '@wesang/ui'
import { distributionPlatform } from '@wesang/shared'
import { api, type StatsSummary } from './api'

type Step =
  | { name: 'ask' }
  | { name: 'collecting' }
  | { name: 'collected'; summary: StatsSummary }
  | { name: 'writing'; summary: StatsSummary | null }
  | { name: 'done'; message: string }
  | { name: 'failed'; message: string; summary: StatsSummary | null }

interface WriteRegistryDialogProps {
  onOpenChange: (isOpen: boolean) => void
  /** What the write ended with, for the row under the button. */
  onDone: (message: string) => void
}

const summaryLines = (summary: StatsSummary) =>
  Object.entries(summary).map(
    ([platform, entry]) =>
      `${entry.error ? '⚠' : '✓'} ${distributionPlatform(platform)?.label ?? platform}: ${entry.collected} of ${entry.posts}${entry.error ? ` — ${entry.error}` : ''}`,
  )

/**
 * Write now for `_WeSang/songs.json`: first offers a fresh statistics run (it records which posts are still visible),
 * shows it, then offers the write; or writes what there is. Mounted per opening (starts at the question).
 */
export function WriteRegistryDialog({ onOpenChange, onDone }: WriteRegistryDialogProps) {
  const [step, setStep] = useState<Step>({ name: 'ask' })
  const isBusy = step.name === 'collecting' || step.name === 'writing'

  async function collect() {
    setStep({ name: 'collecting' })
    try {
      const { summary } = await api.collectStats()
      setStep({ name: 'collected', summary })
    } catch (cause) {
      setStep({ name: 'failed', message: `Statistics not collected: ${cause instanceof Error ? cause.message : 'something went wrong'}.`, summary: null })
    }
  }

  async function write(summary: StatsSummary | null) {
    setStep({ name: 'writing', summary })
    try {
      const result = await api.writeSongsRegistry()
      const message = result.written ? `✓ Written: ${result.songs} songs.` : (result.reason ?? 'Not written.')
      setStep({ name: 'done', message })
      onDone(message)
    } catch (cause) {
      setStep({ name: 'failed', message: `Not written: ${cause instanceof Error ? cause.message : 'something went wrong'}.`, summary })
    }
  }

  const summary = 'summary' in step ? step.summary : null

  return (
    // Not closable while a request runs: its answer would have nowhere to go.
    <Modal title="Write songs.json" isOpen onOpenChange={(isOpen) => !isBusy && onOpenChange(isOpen)} isDismissable={!isBusy}>
      {({ close }) => (
        <div className="registry-dialog">
          {step.name === 'ask' && (
            <p className="editor-hint">
              Collect the statistics first? The run checks every published post, so the file says which are still visible, as of now. It takes a few
              seconds; without it, the file is written from what was last collected.
            </p>
          )}
          {step.name === 'collecting' && <ProgressBar label="Collecting the statistics…" isIndeterminate />}
          {step.name === 'writing' && <ProgressBar label="Writing songs.json…" isIndeterminate />}
          {summary && (
            <div className="registry-dialog-summary" role="status">
              <span>Statistics collected:</span>
              {summaryLines(summary).map((line) => (
                <span key={line} className="editor-hint">
                  {line}
                </span>
              ))}
            </div>
          )}
          {step.name === 'collected' && <p className="editor-hint">Write songs.json now?</p>}
          {step.name === 'done' && <p role="status">{step.message}</p>}
          {step.name === 'failed' && (
            <p className="editor-error" role="alert">
              {step.message}
            </p>
          )}

          <div className="editor-actions">
            {step.name === 'ask' && (
              <>
                <Button onPress={() => void collect()}>Collect, then write</Button>
                <Button variant="secondary" onPress={() => void write(null)}>
                  Write as it is
                </Button>
                <Button variant="secondary" onPress={close}>
                  Cancel
                </Button>
              </>
            )}
            {step.name === 'collected' && (
              <>
                <Button onPress={() => void write(step.summary)}>Write now</Button>
                <Button variant="secondary" onPress={close}>
                  Cancel
                </Button>
              </>
            )}
            {step.name === 'failed' && (
              <>
                <Button variant="secondary" onPress={() => void write(step.summary)}>
                  {step.message.startsWith('Not written') ? 'Try again' : 'Write as it is'}
                </Button>
                <Button variant="secondary" onPress={close}>
                  Close
                </Button>
              </>
            )}
            {step.name === 'done' && <Button onPress={close}>Close</Button>}
          </div>
        </div>
      )}
    </Modal>
  )
}
