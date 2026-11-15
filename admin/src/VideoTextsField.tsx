import { Button, TextField } from '@wesang/ui'
import { LIMITS, VIDEO_TEXT_LABEL_MAX, type FieldErrors, type VideoText } from '@wesang/shared'
import { HooksField } from './HooksField'

interface VideoTextsFieldProps {
  texts: VideoText[]
  onChange: (texts: VideoText[]) => void
  /** The form's errors: a text's own (`videoTexts.0`) and the list's are shown here, its fields' by the form. */
  errors: FieldErrors
  /** Clears the texts' errors (indexes shift on remove). */
  onRowsChange: () => void
}

/** A comma list as typed: pieces kept (spaces inside a tag stay), the leading space after a comma dropped. */
const pieces = (text: string) => text.split(',').map((piece) => piece.replace(/^\s+/, ''))

/** The texts as the API takes them: marks and tags without the empty pieces a trailing comma leaves. */
export const tidyVideoTexts = (texts: VideoText[]): VideoText[] =>
  texts.map((text) => ({ ...text, marks: text.marks.map((mark) => mark.trim()).filter(Boolean), tags: text.tags.map((tag) => tag.trim()).filter(Boolean) }))

/**
 * The song's texts for its videos (We Sang tab): when a clip tells a story of its own, its posts take this text
 * instead of the song's — the one whose marks are all in the video's name. Usually from the package.
 */
export function VideoTextsField({ texts, onChange, errors, onRowsChange }: VideoTextsFieldProps) {
  const set = (index: number, patch: Partial<VideoText>) => onChange(texts.map((text, i) => (i === index ? { ...text, ...patch } : text)))

  return (
    <fieldset className="editor-links editor-video-texts">
      <legend className="field-group-legend">Texts for videos</legend>
      <p className="editor-hint">
        The description, tags and hooks above are about the song itself: the site, SoundCloud, HyperFollow. When a clip tells a story of its own, give its
        videos a text here: a post takes the one whose marks are all in its video’s name (<code className="package-code">[Video, Teaser, 9x16]</code>), the
        most marks first; none fits — the song’s. Empty fields are the song’s. Usually from the package.
      </p>
      {errors.videoTexts && <p className="editor-error">{errors.videoTexts}</p>}
      {texts.map((text, index) => (
        <div className="editor-video-text" key={index}>
          <div className="editor-row">
            <TextField
              name={`videoTexts.${index}.label`}
              label="Label"
              description="Yours, to tell them apart; never sent."
              value={text.label}
              maxLength={VIDEO_TEXT_LABEL_MAX}
              onChange={(label) => set(index, { label })}
            />
            <TextField
              name={`videoTexts.${index}.marks`}
              label="Marks"
              description="Of the video names, comma separated (Teaser, 9x16). Empty: every video."
              value={text.marks.join(', ')}
              onChange={(value) => set(index, { marks: pieces(value).filter((mark, i, all) => mark || i === all.length - 1) })}
            />
          </div>
          <TextField
            name={`videoTexts.${index}.description`}
            label="Description"
            multiline
            maxLength={LIMITS.description}
            value={text.description ?? ''}
            onChange={(description) => set(index, { description })}
          />
          <TextField
            name={`videoTexts.${index}.tags`}
            label="Tags"
            description="Comma separated. Empty: the song’s."
            value={text.tags.join(', ')}
            onChange={(value) => set(index, { tags: pieces(value).filter((tag, i, all) => tag || i === all.length - 1) })}
          />
          <HooksField name={`videoTexts.${index}.hooks`} hooks={text.hooks} onChange={(hooks) => set(index, { hooks })} onRowsChange={onRowsChange} />
          {errors[`videoTexts.${index}`] && <p className="editor-error">{errors[`videoTexts.${index}`]}</p>}
          <div className="editor-actions">
            <Button
              variant="secondary"
              aria-label={`Remove the text for videos ${text.label || index + 1}`}
              onPress={() => {
                onChange(texts.filter((_, i) => i !== index))
                onRowsChange()
              }}
            >
              Remove
            </Button>
          </div>
        </div>
      ))}
      <div className="editor-actions">
        <Button variant="secondary" onPress={() => onChange([...texts, { label: '', marks: [], description: null, tags: [], hooks: [] }])}>
          Add a text for videos
        </Button>
      </div>
    </fieldset>
  )
}
