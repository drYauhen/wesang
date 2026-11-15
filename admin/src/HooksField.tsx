import { Button, IconButton, Select, TextField } from '@wesang/ui'
import { HOOK_MAX_LENGTH, type SongHook } from '@wesang/shared'
import { useHookKinds } from './hookKinds'

interface HooksFieldProps {
  /** The fields' name prefix, as the errors have it: `hooks`, or a text for videos' `videoTexts.0.hooks`. */
  name?: string
  hooks: SongHook[]
  onChange: (hooks: SongHook[]) => void
  /** Clears the hooks' errors (indexes shift on remove / move). */
  onRowsChange: () => void
}

/**
 * The song's hooks (We Sang tab): additions to its title for the platforms, of kinds from the library's dictionary
 * (_WeSang/hook-kinds.json). Usually filled from the package; the first is a post's default.
 */
export function HooksField({ name = 'hooks', hooks, onChange, onRowsChange }: HooksFieldProps) {
  const dictionary = useHookKinds()
  const kinds = dictionary?.kinds ?? null
  const options = (current: string) => {
    const known = (kinds ?? []).map((kind) => ({ id: kind.id, label: kind.name }))
    // A kind the dictionary does not have (any more, or not readable now) stays visible.
    return current && !known.some((option) => option.id === current) ? [...known, { id: current, label: `${current} (not in the dictionary)` }] : known
  }
  const set = (index: number, patch: Partial<SongHook>) => onChange(hooks.map((hook, i) => (i === index ? { ...hook, ...patch } : hook)))

  return (
    <fieldset className="editor-links editor-hooks">
      <legend className="field-group-legend">Hooks</legend>
      <p className="editor-hint">
        Additions to the title for the platforms: a post’s title is its platform’s title template, by default <code className="package-code">{'{title} — {hook}'}</code>. The
        first is a post’s default; one per kind. Usually from the package.
      </p>
      {dictionary?.error && <p className="editor-error">The hook kinds could not be read: {dictionary.error}</p>}
      {dictionary && kinds?.length === 0 && <p className="editor-hint">No kinds yet: add them to _WeSang/hook-kinds.json.</p>}
      {hooks.map((hook, index) => (
        <div className="editor-hook" key={index}>
          <Select name={`${name}.${index}.kind`} label="Kind" options={options(hook.kind)} value={hook.kind || null} onChange={(kind) => set(index, { kind })} />
          <TextField
            name={`${name}.${index}.text`}
            label="Text"
            value={hook.text}
            maxLength={HOOK_MAX_LENGTH}
            onChange={(text) => set(index, { text })}
            description={kinds?.find((kind) => kind.id === hook.kind)?.purpose}
          />
          <span className="editor-hook-actions">
            {/* The first one cannot go higher; the button stays so the rows line up. */}
            <IconButton
              aria-label={`Move hook ${index + 1} up`}
              isDisabled={index === 0}
              onPress={() => {
                onChange([...hooks.slice(0, index - 1), hook, hooks[index - 1], ...hooks.slice(index + 1)])
                onRowsChange()
              }}
            >
              ↑
            </IconButton>
            <Button
              variant="secondary"
              aria-label={`Remove hook ${index + 1}`}
              onPress={() => {
                onChange(hooks.filter((_, i) => i !== index))
                onRowsChange()
              }}
            >
              Remove
            </Button>
          </span>
        </div>
      ))}
      <div className="editor-actions">
        <Button
          variant="secondary"
          isDisabled={!kinds || kinds.every((kind) => hooks.some((hook) => hook.kind === kind.id))}
          onPress={() => onChange([...hooks, { kind: kinds?.find((kind) => !hooks.some((hook) => hook.kind === kind.id))?.id ?? '', text: '' }])}
        >
          Add hook
        </Button>
      </div>
    </fieldset>
  )
}
