import { useState } from 'react'
import { Button, Form, TextField } from '@wesang/ui'
import { defaultTemplate, distributionPlatform, renderDescription, renderTitle, SHORTS_TEMPLATE, type DescriptionTemplate, type OptionValues, type SiteSettings } from '@wesang/shared'
import { api } from './api'
import { PlatformField } from './platformFields'
import { optionDefaults } from './postOptions'

// Settings → Platforms → ⚙: what one platform needs to know — the project's
// account there (only that one can be connected), its description template and
// the options a new tab of the platform starts with.
// A new platform setting = a branch here, the field in SiteSettings.

/** The template example: a song with these links and tags. */
const EXAMPLE = {
  title: 'Neon Rain',
  hook: { kind: 'genre', text: 'an 80s synthwave night drive' },
  body: 'A city that never sleeps, and two people who never call.',
  tags: ['synthwave', 'neon rain'],
  links: [
    { platform: 'youtube', url: 'https://www.youtube.com/watch?v=…' },
    { platform: 'suno', url: 'https://suno.com/song/…' },
    { platform: 'instagram', url: 'https://www.instagram.com/reel/…' },
    { platform: 'tiktok', url: 'https://www.tiktok.com/@…/video/…' },
  ],
}

/** The account field of each platform: which SiteSettings key, how it is written. */
const ACCOUNT_FIELDS: Record<string, { key: 'youtubeChannel' | 'instagramAccount' | 'tiktokAccount' | 'facebookPage'; label: string; description: string; placeholder: string }> = {
  youtube: {
    key: 'youtubeChannel',
    label: 'Project channel',
    description: 'Handle (@we_sang), channel link or id (UC…). Only this channel can be connected; New song from YouTube lists it when YouTube is not connected.',
    placeholder: '@we_sang',
  },
  instagram: {
    key: 'instagramAccount',
    label: 'Project account',
    description: 'The account name (@hi_we_sang). Only this account can be connected.',
    placeholder: '@hi_we_sang',
  },
  tiktok: {
    key: 'tiktokAccount',
    label: 'Project account (display name)',
    description: 'The name TikTok shows (e.g. We Sang): our permissions do not include the @username. Only this account can be connected.',
    placeholder: 'We Sang',
  },
  facebook: {
    key: 'facebookPage',
    label: 'Project Page',
    description: 'The Page’s username (hi.wesang), link or id. Only this Page can be connected.',
    placeholder: 'hi.wesang',
  },
}

interface PlatformSettingsDialogProps {
  platform: string
  settings: SiteSettings
  labels: Record<string, string>
  onSaved: (settings: SiteSettings) => void
  close: () => void
}

export function PlatformSettingsDialog({ platform, settings, labels, onSaved, close }: PlatformSettingsDialogProps) {
  const spec = distributionPlatform(platform)
  const account = ACCOUNT_FIELDS[platform]
  const [accountValue, setAccountValue] = useState(account ? (settings[account.key] ?? '') : '')
  // YouTube has two: regular videos and Shorts (links are not clickable in Shorts).
  const templateKeys = (platform === 'youtube' ? [platform, SHORTS_TEMPLATE] : [platform]).filter((key) => settings.templates[key])
  const [templates, setTemplates] = useState<Record<string, DescriptionTemplate>>(() =>
    Object.fromEntries(templateKeys.map((key) => [key, settings.templates[key]])),
  )
  // A schedule is per post, never a default.
  const defaultFields = spec?.fields.filter((field) => field.type !== 'datetime') ?? []
  const [defaults, setDefaults] = useState<OptionValues>(() => (spec ? optionDefaults(spec, settings) : {}))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    setError(null)
    try {
      const next: SiteSettings = {
        ...settings,
        ...(account ? { [account.key]: accountValue.trim() || null } : {}),
        templates: { ...settings.templates, ...templates },
        ...(defaultFields.length > 0 ? { postDefaults: { ...settings.postDefaults, [platform]: defaults } } : {}),
      }
      onSaved(await api.updateSettings(next))
      close()
    } catch (cause) {
      const fields = (cause as { fields?: Record<string, string> }).fields
      if (fields && Object.keys(fields).length > 0) {
        // Field names here are `<template key>.template`, the server's `templates.<key>.template`.
        setErrors(
          Object.fromEntries(
            Object.entries(fields).map(([key, value]) => [key.replace(/^templates\./, '').replace(`postDefaults.${platform}.`, `targets.${platform}.`), value]),
          ),
        )
      } else setError(cause instanceof Error ? cause.message : 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  const clear = (key: string) => setErrors((current) => Object.fromEntries(Object.entries(current).filter(([name]) => name !== key)))

  return (
    <Form
      className="platform-settings"
      validationBehavior="aria"
      validationErrors={errors}
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      {account && (
        <>
          <h3 className="platform-settings-heading">Account</h3>
          <TextField
            name={account.key}
            label={account.label}
            description={account.description}
            placeholder={account.placeholder}
            value={accountValue}
            onChange={(value) => {
              setAccountValue(value)
              clear(account.key)
            }}
            autoFocus
          />
        </>
      )}

      {templateKeys.map((key) => (
        <TemplateFields
          key={key}
          templateKey={key}
          heading={key === SHORTS_TEMPLATE ? 'Description template: Shorts' : templateKeys.length > 1 ? 'Description template: videos' : 'Description template'}
          platformLabel={spec?.label ?? platform}
          value={templates[key]}
          onChange={(value) => setTemplates((now) => ({ ...now, [key]: value }))}
          labels={labels}
          more={settings.closingLines.full}
          clear={clear}
        />
      ))}

      {defaultFields.length > 0 && (
        <>
          <h3 className="platform-settings-heading">New tabs start with</h3>
          <p className="editor-hint">The options of a new {spec?.label ?? platform} tab; each post can still change them.</p>
          <div className="distribute-switches">
            {defaultFields
              .filter((field) => field.type === 'boolean')
              .map((field) => (
                <PlatformField key={field.id} platform={platform} field={field} value={defaults[field.id] ?? null} onChange={(value) => setDefaults((now) => ({ ...now, [field.id]: value }))} />
              ))}
          </div>
          <div className="distribute-fields">
            {defaultFields
              .filter((field) => field.type !== 'boolean')
              .map((field) => (
                <PlatformField key={field.id} platform={platform} field={field} value={defaults[field.id] ?? null} onChange={(value) => setDefaults((now) => ({ ...now, [field.id]: value }))} />
              ))}
          </div>
        </>
      )}

      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}
      <div className="editor-actions">
        <Button type="submit" isDisabled={isSaving}>
          {isSaving ? 'Saving…' : 'Save'}
        </Button>
        <Button variant="secondary" onPress={close} isDisabled={isSaving}>
          Cancel
        </Button>
      </div>
    </Form>
  )
}

interface TemplateFieldsProps {
  /** A platform, or SHORTS_TEMPLATE. */
  templateKey: string
  heading: string
  platformLabel: string
  value: DescriptionTemplate
  onChange: (value: DescriptionTemplate) => void
  labels: Record<string, string>
  /** The example's {more}: the whole song's closing line. */
  more: string
  clear: (key: string) => void
}

/** One description template: its text, its link line, Use the default, an example. */
function TemplateFields({ templateKey, heading, platformLabel, value, onChange, labels, more, clear }: TemplateFieldsProps) {
  const isShorts = templateKey === SHORTS_TEMPLATE
  // The Shorts template is YouTube's: it leaves out the same links.
  const target = isShorts ? 'youtube' : templateKey
  const spec = distributionPlatform(target)
  const fallback = defaultTemplate(templateKey)
  return (
    <>
      <h3 className="platform-settings-heading">{heading}</h3>
      <p className="editor-hint">
        {isShorts
          ? 'For a video YouTube makes a Short (vertical or square, up to 3 minutes): links in its description are not clickable, so by default the closing line for what the clip is ({more}) replaces them. Tags stay in their own field.'
          : `A writing aid: “Fill from the song”, “+ Platform” and “Refresh drafts” build a ${platformLabel} text from it. After that the text is just text.`}
      </p>
      <TextField
        name={`${templateKey}.title`}
        label="Title with a hook"
        description={`{title}: the song's title. {hook}: the post's hook (We Sang tab → Hooks). A post without a hook has the title alone. ${
          spec?.text.title ? 'Goes to the title field.' : 'Becomes {title} below.'
        }`}
        value={value.title}
        onChange={(title) => {
          onChange({ ...value, title })
          clear(`${templateKey}.title`)
        }}
      />
      <TextField
        name={`${templateKey}.template`}
        label="Template"
        description="{body}: the song's text. {song}: “Full song: …”, the song on YouTube (its Art Track; nothing when not found). {links}: one line per link of the song (never this platform's own). {more}: the closing line for what the clip is (Settings → Calls to action). {hashtags}: the song's tags as #hashtags. {title}: the title, with the post's hook (the field above)."
        multiline
        value={value.template}
        onChange={(template) => {
          onChange({ ...value, template })
          clear(`${templateKey}.template`)
        }}
      />
      <TextField
        name={`${templateKey}.linkLine`}
        label="Link line"
        description="{label}: the platform name. {url}: the link."
        value={value.linkLine}
        onChange={(linkLine) => {
          onChange({ ...value, linkLine })
          clear(`${templateKey}.linkLine`)
        }}
      />
      {(value.template !== fallback.template || value.linkLine !== fallback.linkLine || value.title !== fallback.title) && (
        <div className="editor-actions">
          <Button variant="secondary" onPress={() => onChange(fallback)}>
            Use the default
          </Button>
          <span className="editor-hint">
            {isShorts || spec?.text.linksClickable === false ? 'Links are not clickable here: the default leaves them out.' : ''}
            {spec && !spec.text.title ? ' No title field here: the default starts with the title.' : ''}
          </span>
        </div>
      )}
      <div>
        <p className="editor-hint">Example (a song on YouTube, Suno, Instagram and TikTok, tags “synthwave, neon rain”, hook “{EXAMPLE.hook.text}”):</p>
        {spec?.text.title && <pre className="description-preview">{renderTitle(value.title, EXAMPLE.title, EXAMPLE.hook)}</pre>}
        <pre className="description-preview">
          {renderDescription({ template: value.template, linkLine: value.linkLine, ...EXAMPLE, title: renderTitle(value.title, EXAMPLE.title, EXAMPLE.hook), labels, more, target })}
        </pre>
      </div>
    </>
  )
}
