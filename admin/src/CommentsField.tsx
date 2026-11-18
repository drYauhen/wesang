import { Button, IconButton, TextField } from '@wesang/ui'
import { COMMENT_MAX_CHARS, COMMENTS_MAX } from '@wesang/shared'

interface CommentsFieldProps {
  comments: string[]
  onChange: (comments: string[]) => void
  /** Clears the comments' errors (indexes shift on remove / move). */
  onRowsChange: () => void
}

/**
 * The song's first comments (We Sang tab): as many as it needs, discussed with Eugene before an agent writes them into
 * the package. Each post picks one (its Comment), Eugene posts and pins it.
 */
export function CommentsField({ comments, onChange, onRowsChange }: CommentsFieldProps) {
  const move = (index: number, by: -1 | 1) => {
    const next = [...comments]
    ;[next[index], next[index + by]] = [next[index + by], next[index]]
    onChange(next)
    onRowsChange()
  }

  return (
    <fieldset className="editor-links editor-comments">
      <legend className="field-group-legend">Comments</legend>
      <p className="editor-hint">
        First comments for the song’s posts: lived remarks, not marketing. Each post picks one; you post and pin it. Usually from the package, written with an agent after
        you agreed on them.
      </p>
      {comments.map((comment, index) => (
        <div className="editor-comment" key={index}>
          <TextField
            name={`comments.${index}`}
            label={`Comment ${index + 1}`}
            multiline
            value={comment}
            maxLength={COMMENT_MAX_CHARS}
            description={`${comment.trim().length} characters`}
            onChange={(text) => onChange(comments.map((other, i) => (i === index ? text : other)))}
          />
          <span className="editor-hook-actions">
            <IconButton aria-label={`Move comment ${index + 1} up`} isDisabled={index === 0} onPress={() => move(index, -1)}>
              ↑
            </IconButton>
            <Button
              variant="secondary"
              aria-label={`Remove comment ${index + 1}`}
              onPress={() => {
                onChange(comments.filter((_, i) => i !== index))
                onRowsChange()
              }}
            >
              Remove
            </Button>
          </span>
        </div>
      ))}
      <div className="editor-actions">
        <Button variant="secondary" isDisabled={comments.length >= COMMENTS_MAX} onPress={() => onChange([...comments, ''])}>
          Add comment
        </Button>
      </div>
    </fieldset>
  )
}
