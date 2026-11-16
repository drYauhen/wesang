import { useState } from 'react'
import {
  Autocomplete,
  Button as AriaButton,
  Dialog,
  DialogTrigger,
  Header,
  Label,
  ListBox,
  ListBoxItem,
  ListBoxSection,
  Popover as AriaPopover,
  Tag,
  TagGroup,
  TagList,
  Text,
  ToggleButton,
  ToggleButtonGroup,
  useFilter,
  type Key,
  type Selection,
} from 'react-aria-components'
import { cx } from '../../utils/cx'
import { Icon } from '../Icon'
import { SearchField } from '../SearchField'
import { TruncatedText } from '../TruncatedText'
import '../Form/Form.css'
import './TagField.css'

export interface TagFieldOption {
  tag: string
  /** The id of its group (`TagFieldProps.groups`); none or unknown: listed after the groups. */
  group?: string | null
  /** Other spellings that find it in the search. */
  aliases?: string[]
}

export interface TagFieldGroup {
  id: string
  name: string
}

export interface TagFieldProps {
  label: string
  /** The tags, in their order. */
  value: string[]
  onChange: (value: string[]) => void
  /** What the + offers (a library). A tag of `value` not among them is marked unknown. Omitted: nothing is marked. */
  options?: TagFieldOption[]
  /** The options' groups, in order: a chip each above the list (with how many of its tags are chosen) and a heading in it. */
  groups?: TagFieldGroup[]
  /** When two spellings are the same tag. Default: case and outer spaces aside. */
  tagKey?: (tag: string) => string
  /** Lets a typed tag not among the options be added ("Add “…”"). Default true. */
  allowsCustom?: boolean
  /** No more can be added past this many. */
  maxTags?: number
  description?: string
  errorMessage?: string
  className?: string
}

/** Options listed at once; the rest wait for typing (a library may have thousands). */
const SHOWN = 150
const CUSTOM = '\u0000custom'
const ALL = '\u0000all'
const defaultKey = (tag: string) => tag.trim().toLocaleLowerCase()

/**
 * Tags as pills: × (or Delete / Backspace on a focused pill) removes one; + opens a searchable list of the options,
 * narrowed by group, where a press adds or removes a tag and the list stays open for the next. A tag not among the
 * options is marked (a ? and "not in the library" for screen readers). The field never holds two spellings of one tag.
 */
export function TagField({
  label,
  value,
  onChange,
  options,
  groups = [],
  tagKey = defaultKey,
  allowsCustom = true,
  maxTags,
  description,
  errorMessage,
  className,
}: TagFieldProps) {
  const known = options ? new Set(options.map((option) => tagKey(option.tag))) : null
  const isFull = maxTags !== undefined && value.length >= maxTags

  const add = (tag: string) => {
    const text = tag.trim()
    if (!text || isFull || value.some((other) => tagKey(other) === tagKey(text))) return
    onChange([...value, text])
  }
  const remove = (keys: Set<Key>) => onChange(value.filter((tag) => !keys.has(tagKey(tag))))

  return (
    <TagGroup className={cx('ws-field ws-tag-field', className)} onRemove={remove}>
      <Label className="ws-field-label">{label}</Label>
      <div className="ws-tag-field-box" data-invalid={errorMessage ? true : undefined}>
        <TagList className="ws-tag-field-list" renderEmptyState={() => <span className="ws-tag-field-empty">None yet</span>}>
          {value.map((tag) => {
            const isUnknown = known !== null && !known.has(tagKey(tag))
            return (
              <Tag
                key={tagKey(tag)}
                id={tagKey(tag)}
                textValue={isUnknown ? `${tag}, not in the library` : tag}
                className="ws-tag-field-tag"
                data-unknown={isUnknown || undefined}
              >
                {isUnknown && (
                  <span className="ws-tag-field-unknown" aria-hidden="true">
                    ?
                  </span>
                )}
                <TruncatedText className="ws-tag-field-text">{tag}</TruncatedText>
                <AriaButton slot="remove" className="ws-tag-field-remove" aria-label={`Remove ${tag}`}>
                  <Icon name="close" />
                </AriaButton>
              </Tag>
            )
          })}
        </TagList>
        <DialogTrigger>
          <AriaButton className="ws-tag-field-add" aria-label={`Add to ${label}`} isDisabled={isFull && !options}>
            <Icon name="plus" />
          </AriaButton>
          <AriaPopover placement="bottom end" offset={4} className="ws-tag-field-popover">
            <Dialog aria-label={`Add to ${label}`} className="ws-tag-field-dialog">
              <TagPicker
                value={value}
                options={options ?? []}
                groups={groups}
                tagKey={tagKey}
                allowsCustom={allowsCustom}
                isFull={isFull}
                maxTags={maxTags}
                onAdd={add}
                onRemove={(tag) => remove(new Set([tagKey(tag)]))}
              />
            </Dialog>
          </AriaPopover>
        </DialogTrigger>
      </div>
      {(description || maxTags !== undefined) && (
        <Text slot="description" className="ws-field-description">
          {description}
          {description && maxTags !== undefined && ' '}
          {maxTags !== undefined && `${value.length} of ${maxTags}.`}
        </Text>
      )}
      {errorMessage && (
        <Text slot="errorMessage" className="ws-field-error">
          {errorMessage}
        </Text>
      )}
    </TagGroup>
  )
}

interface TagPickerProps {
  value: string[]
  options: TagFieldOption[]
  groups: TagFieldGroup[]
  tagKey: (tag: string) => string
  allowsCustom: boolean
  isFull: boolean
  maxTags?: number
  onAdd: (tag: string) => void
  onRemove: (tag: string) => void
}

function TagPicker({ value, options, groups, tagKey, allowsCustom, isFull, maxTags, onAdd, onRemove }: TagPickerProps) {
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<string>(ALL)
  const { contains } = useFilter({ sensitivity: 'base' })

  const chosen = new Set(value.map(tagKey))
  const typed = query.trim()
  const groupIds = new Set(groups.map((entry) => entry.id))
  const groupOf = (option: TagFieldOption) => (option.group && groupIds.has(option.group) ? option.group : null)
  const matches = (option: TagFieldOption) => !typed || contains(option.tag, typed) || (option.aliases ?? []).some((alias) => contains(alias, typed))
  const found = options.filter((option) => (group === ALL || groupOf(option) === group) && matches(option))
  const shown = found.slice(0, SHOWN)
  const canAddTyped =
    allowsCustom && typed !== '' && !chosen.has(tagKey(typed)) && !options.some((option) => tagKey(option.tag) === tagKey(typed))

  const sections = groups.length > 0 && group === ALL
  const byGroup = (id: string | null) => shown.filter((option) => groupOf(option) === id)
  const chosenIn = (id: string) => options.filter((option) => option.group === id && chosen.has(tagKey(option.tag))).length

  const item = (option: TagFieldOption) => (
    <ListBoxItem
      key={tagKey(option.tag)}
      id={tagKey(option.tag)}
      textValue={option.tag}
      className="ws-tag-field-option"
      isDisabled={isFull && !chosen.has(tagKey(option.tag))}
    >
      <span className="ws-tag-field-check" aria-hidden="true">
        <Icon name="check" />
      </span>
      <TruncatedText keepEnd={false}>{option.tag}</TruncatedText>
    </ListBoxItem>
  )

  /** A press toggles one option: what changed between the old and the new selection. */
  const onSelectionChange = (selection: Selection) => {
    if (selection === 'all') return
    if (selection.has(CUSTOM)) {
      onAdd(typed)
      setQuery('')
      return
    }
    for (const option of shown) {
      const key = tagKey(option.tag)
      if (selection.has(key) && !chosen.has(key)) onAdd(option.tag)
      if (!selection.has(key) && chosen.has(key)) onRemove(value.find((tag) => tagKey(tag) === key) ?? option.tag)
    }
  }

  return (
    <div className="ws-tag-field-picker">
      <Autocomplete inputValue={query} onInputChange={setQuery}>
        <SearchField label="Find a tag" isLabelHidden placeholder="Find a tag" autoFocus className="ws-tag-field-search" />
        {groups.length > 0 && (
          <ToggleButtonGroup
            aria-label="Group"
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[group]}
            onSelectionChange={(keys) => setGroup(String([...keys][0] ?? ALL))}
            className="ws-tag-field-groups"
          >
            <ToggleButton id={ALL} className="ws-tag-field-group">
              All
            </ToggleButton>
            {groups.map((entry) => {
              const count = chosenIn(entry.id)
              return (
                <ToggleButton key={entry.id} id={entry.id} className="ws-tag-field-group">
                  {entry.name}
                  {count > 0 && <span className="ws-tag-field-group-count">{count}</span>}
                </ToggleButton>
              )
            })}
          </ToggleButtonGroup>
        )}
        <ListBox
          aria-label="Tags"
          selectionMode="multiple"
          selectedKeys={[...chosen]}
          onSelectionChange={onSelectionChange}
          className="ws-tag-field-options"
          renderEmptyState={() => <p className="ws-tag-field-note">{typed ? 'Nothing matches.' : 'Nothing here yet.'}</p>}
        >
          {canAddTyped && (
            <ListBoxItem id={CUSTOM} textValue={`Add ${typed}`} className="ws-tag-field-option ws-tag-field-custom" isDisabled={isFull}>
              <Icon name="plus" />
              <span className="ws-tag-field-custom-text">
                Add “<TruncatedText keepEnd={false}>{typed}</TruncatedText>”
              </span>
            </ListBoxItem>
          )}
          {sections ? (
            <>
              {groups.map((entry) => {
                const list = byGroup(entry.id)
                return list.length === 0 ? null : (
                  <ListBoxSection key={entry.id} id={`group:${entry.id}`} className="ws-tag-field-section">
                    <Header className="ws-tag-field-heading">{entry.name}</Header>
                    {list.map(item)}
                  </ListBoxSection>
                )
              })}
              {byGroup(null).length > 0 && (
                <ListBoxSection id="group:none" className="ws-tag-field-section" aria-label="Other">
                  {byGroup(null).map(item)}
                </ListBoxSection>
              )}
            </>
          ) : (
            shown.map(item)
          )}
        </ListBox>
      </Autocomplete>
      {(found.length > shown.length || isFull) && (
        <p className="ws-tag-field-note" role="status">
          {isFull ? `At most ${maxTags} tags: remove one to add another.` : `${found.length - shown.length} more: type to narrow.`}
        </p>
      )}
    </div>
  )
}
