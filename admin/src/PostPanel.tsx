import { useEffect, useRef, useState } from 'react'
import { BrandIcon, Button, Checkbox, Form, Icon, Link, MenuItem, MenuSeparator, Modal, MoreMenu, ProgressBar, Select, StickyActions, TextField } from '@wesang/ui'
import {
  assemblePost,
  CLIP_KINDS,
  DEFAULT_CLIP_KIND,
  NO_HOOK,
  postHook,
  renderTitle,
  songForVideo,
  templateKey,
  TITLE_TEMPLATE_DEFAULT,
  titleLine,
  distributionPlatform,
  isYoutubeShort,
  parseTags,
  publicAtOnce,
  validateRelease,
  VIDEO_COVER_PLATFORMS,
  type ClipKind,
  type FieldErrors,
  type OptionValues,
  type Post,
  type PostCheck,
  type Release,
  type ReleaseInput,
  type SiteSettings,
  type SongVideo,
} from '@wesang/shared'
import { api, ApiError, type AdminItem } from './api'
import { deliver, type Progress, type VideoSource } from './deliver'
import { hookLabel, useHookKinds } from './hookKinds'
import { CopyButton, PlatformField } from './platformFields'
import { optionDefaults, optionSummary } from './postOptions'
import { ReleaseHistory } from './ReleaseHistory'
import { PostComment } from './PostComment'
import { PostFinder } from './PostFinder'
import { INFO_TIMEOUT, toasts } from './toasts'
import { coverMismatch, VideoCoverChoice } from './VideoCoverChoice'
import { VideoSourcePicker } from './VideoSourcePicker'
import { labelFromVideo, postVideo, problemsFor, sourceIsShort, sourceName, sourceProblems } from './videoFacts'

/** Checks kept for a while: switching tabs back and forth does not ask the platform again. */
const CHECK_TTL_MS = 10 * 60_000
const checkCache = new Map<string, PostCheck>()
const cachedCheck = (key: string) => {
  const hit = checkCache.get(key)
  return hit && Date.now() - Date.parse(hit.checkedAt) < CHECK_TTL_MS ? hit : null
}

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString() : '')

/** What to do in the platform's app that its API cannot do for us; ticks are only a reminder (not saved). */
function AppSteps({ platform, steps }: { platform: string; steps: string[] }) {
  const [done, setDone] = useState<Set<number>>(new Set())
  return (
    <fieldset className="app-steps">
      <legend className="field-group-legend">In the {platform} app, before posting</legend>
      {steps.map((step, index) => (
        <Checkbox
          key={step}
          isSelected={done.has(index)}
          onChange={(on) =>
            setDone((now) => {
              const next = new Set(now)
              if (on) next.add(index)
              else next.delete(index)
              return next
            })
          }
        >
          {step}
        </Checkbox>
      ))}
    </fieldset>
  )
}

interface PostPanelProps {
  song: AdminItem
  post: Post
  /** The song's posts (where each comment is already used). */
  songPosts?: Post[]
  labels: Record<string, string>
  settings: SiteSettings | null
  isConnected: boolean
  onPostChange: (post: Post) => void
  onSongChange: (song: AdminItem) => void
  onRemoved: () => void
  /** The tab is the selected one. Panels stay mounted (unsaved edits survive a switch); their requests wait for the first visit. */
  isActive: boolean
  /** Told whether the tab holds changes not saved yet. */
  onDirtyChange: (dirty: boolean) => void
}

/**
 * One song on one platform. A draft: its own text (exactly what goes out; "Fill from the song" writes it from the song) and options,
 * the file and Publish. Sent / published: what went out, read-only where the
 * platform cannot change it any more.
 */
export function PostPanel({ song, post, songPosts = [], labels, settings, isConnected, onPostChange, onSongChange, onRemoved, isActive, onDirtyChange }: PostPanelProps) {
  // Requests (history, the platform check, the song's Drive videos) start on the first visit.
  const [visited, setVisited] = useState(isActive)
  if (isActive && !visited) setVisited(true)
  const spec = distributionPlatform(post.platform)!
  const isDraft = post.status === 'draft'
  const [label, setLabel] = useState(post.label)
  const [title, setTitle] = useState(post.title)
  const [description, setDescription] = useState(post.description)
  const [tagsText, setTagsText] = useState(post.tags.join(', '))
  const [options, setOptions] = useState<OptionValues>(() => ({ ...optionDefaults(spec), ...post.options }))
  const [errors, setErrors] = useState<FieldErrors>({})
  const [message, setMessage] = useState<string | null>(null)
  const [source, setSource] = useState<VideoSource | null>(null)
  /** One of the video's covers to go with it (Drive file id); null: none, the platform's own frame. */
  const [coverId, setCoverId] = useState<string | null>(post.coverFileId)
  const takesCover = VIDEO_COVER_PLATFORMS.has(post.platform)
  const sourceVideo = source?.kind === 'drive' ? source.video : null
  /** What the clip is: the template's closing line follows it. */
  const [clipKind, setClipKind] = useState<ClipKind>(post.clipKind ?? DEFAULT_CLIP_KIND)
  /** Chosen here: a video's name no longer guesses it. */
  const kindChosen = useRef(post.clipKind !== null)
  /** The song's hook in the title: a kind, NO_HOOK, or null = the song's first. */
  const [hook, setHook] = useState<string | null>(post.hook)
  const hookKinds = useHookKinds()?.kinds ?? null
  /** The song's videos on Drive (We Sang tab → Videos), still there; null while loading. */
  const [videos, setVideos] = useState<SongVideo[] | null>(null)
  /** The post's own video among them (saved with the draft, kept when it went out). */
  const ownVideo = videos ? postVideo(post, videos) : undefined
  /**
   * YouTube makes the post's video a Short: its text follows the Shorts template. A draft goes by the chosen
   * video; a post that went out by the video as YouTube reports it (stored by the check), else the file it was sent from.
   */
  const shape = isDraft ? null : (post.remoteVideo ?? ownVideo ?? null)
  const isShort = post.platform === 'youtube' && (source ? sourceIsShort(source) : shape !== null && isYoutubeShort({ name: '', ...shape }) === true)
  /** The song as this post's video takes it: its text for that video (marks in the name), else the song's own. */
  const text = songForVideo(song, source ? sourceName(source) : post.videoName)
  /** A publish waiting for a second yes: it goes public at once, or the video does not fit. */
  const [confirming, setConfirming] = useState<{ input: ReleaseInput; live: string | null; problems: string[]; cover: string | null } | null>(null)
  const [progress, setProgress] = useState<Progress | null>(null)
  const [history, setHistory] = useState<Release[]>([])
  const [historyVersion, setHistoryVersion] = useState(0)
  const [remoteUrl, setRemoteUrl] = useState('')
  const [isForgetting, setForgetting] = useState(false)
  const [isReverting, setReverting] = useState(false)
  const [isRemovingDraft, setRemovingDraft] = useState(false)
  const [isDeletingRemote, setDeletingRemote] = useState(false)
  /** A published post being changed (platforms with editableAfterPublish). */
  const [isEditing, setEditing] = useState(false)
  const [isWorking, setWorking] = useState(false)
  const isBusy = progress?.state === 'uploading' || progress?.state === 'waiting' || isWorking
  const isEditable = isDraft || isEditing
  /** Delete on the platform: YouTube, while connected. */
  const canDeleteRemote = post.status === 'published' && post.platform === 'youtube' && isConnected
  // A new status or an update (updatedAt) means a new check.
  const checkKey = `${song.id}:${post.id}:${post.status}:${post.updatedAt}`
  const [check, setCheck] = useState<PostCheck | { error: string } | null>(() => cachedCheck(checkKey))
  const [checkVersion, setCheckVersion] = useState(0)
  /** Back to a draft: a sent post, or a published one the platform says is gone (the server asks it again). */
  const canGoBack = post.status === 'sent' || (post.status === 'published' && check !== null && 'state' in check && check.state === 'missing')
  // The latest callbacks, without making the check depend on functions that are new on every render.
  const editing = useRef(isEditing)
  editing.current = isEditing
  const postChanged = useRef(onPostChange)
  const songChanged = useRef(onSongChange)
  useEffect(() => {
    postChanged.current = onPostChange
    songChanged.current = onSongChange
  })

  // The song's videos, once per song; a draft then preselects its own one, else the first that fits the platform.
  const videosLoaded = useRef<(usable: SongVideo[]) => void>(() => undefined)
  useEffect(() => {
    if (!visited) return
    let alive = true
    api
      .songVideos(song.id)
      .then((data) => alive && videosLoaded.current(data.videos.filter((video) => !video.missing)))
      .catch(() => alive && setVideos([]))
    return () => {
      alive = false
    }
  }, [song.id, visited])

  // This platform's uploads of the song; reloaded after a publish.
  useEffect(() => {
    if (!visited) return
    api
      .releases(song.id)
      // Uploads for this post (older ones, before targets knew their post: this platform's).
      .then((all) => setHistory(all.filter((release) => release.targets.some((target) => (target.postId ? target.postId === post.id : target.platform === post.platform)))))
      .catch(() => undefined)
  }, [song.id, post.id, post.platform, historyVersion, visited])

  // A post that left: compare it with the platform and the connected account.
  useEffect(() => {
    if (post.status === 'draft' || !visited) return
    // "Check again" (version > 0) always asks; otherwise a recent result is enough.
    if (checkVersion === 0 && cachedCheck(checkKey)) return
    let current = true
    api
      .checkPost(song.id, post.id)
      .then((result) => {
        checkCache.set(checkKey, result)
        if (current) setCheck(result)
        // The check moved the post on (a draft found public): show it as it is now, and the song with its new link.
        if (current && result.post) {
          postChanged.current(result.post)
          // Its settings too (a visibility changed on the platform by hand), unless they are being edited.
          const taken = result.post.options
          if (!editing.current) setOptions({ ...optionDefaults(spec), ...taken })
          void api
            .items()
            .then((items) => items.find((candidate) => candidate.id === song.id))
            .then((fresh) => fresh && songChanged.current(fresh))
            .catch(() => undefined)
        }
      })
      .catch((error: Error) => current && setCheck({ error: error.message }))
    return () => {
      current = false
    }
  }, [song.id, post.id, post.status, checkVersion, checkKey, visited])

  async function adopt() {
    setWorking(true)
    try {
      const adopted = await api.adoptPost(song.id, post.id)
      setTitle(adopted.title)
      setDescription(adopted.description)
      setTagsText(adopted.tags.join(', '))
      setOptions({ ...optionDefaults(spec), ...adopted.options })
      onPostChange(adopted)
      setCheckVersion((version) => version + 1)
      setMessage(`Took ${spec.label}'s version: title, description (without the template's link lines), tags and settings.`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not read the video.')
    } finally {
      setWorking(false)
    }
  }

  // Unsaved = an editable tab whose fields differ from the post as saved.
  const isDirty =
    label.trim() !== post.label ||
    (isDraft && clipKind !== (post.clipKind ?? DEFAULT_CLIP_KIND)) ||
    (isDraft && takesCover && coverId !== post.coverFileId) ||
    (isEditable && hook !== post.hook) ||
    (isEditable &&
    (title !== post.title ||
      description !== post.description ||
      tagsText !== post.tags.join(', ') ||
      JSON.stringify(options) !== JSON.stringify({ ...optionDefaults(spec), ...post.options })))
  useEffect(() => {
    onDirtyChange(isDirty)
  }, [isDirty, onDirtyChange])

  // Platforms with hashtags in the text keep no separate tags.
  const tags = spec.text.tags === 'field' ? parseTags(tagsText) : []
  /** The fields before the last "Fill from the song", for Undo. */
  const [beforeFill, setBeforeFill] = useState<{ title: string; description: string; tagsText: string; options: OptionValues } | null>(null)

  /**
   * The tab from the saved song — the one mechanism of "+ Platform" and "Refresh drafts" (assemblePost): the
   * title, the template's text with the song's links and #hashtags, tags where they are a field, the languages.
   */
  function fillFromSong() {
    if (!settings) return
    setBeforeFill({ title, description, tagsText, options })
    const next = assemblePost({ song: text, platform: post.platform, settings, labels, currentOptions: options, short: isShort, clipKind, hook })
    setTitle(next.title)
    setDescription(next.description)
    setTagsText(next.tags.join(', '))
    setOptions(next.options)
    setMessage(
      `Filled from the saved song${text.videoText ? ` (its text for videos “${text.videoText.label}”)` : ''} through the ${spec.label} template (Settings → Platforms → ⚙). Edit it freely: it goes out as it is.`,
    )
  }

  /**
   * Another video: on YouTube a Short and a regular video have their own templates. A text still as the
   * other template made it follows the new one; a text edited by hand stays.
   */
  function chooseSource(next: VideoSource | null) {
    setSource(next)
    // A cover belongs to its video: another video (or a file from the computer) drops one it does not have.
    if (next && coverId && !(next.kind === 'drive' && next.video.covers.some((cover) => cover.fileId === coverId))) setCoverId(null)
    // A video marked Teaser ("[Video, Teaser, 9x16]") is a teaser of the song, until the tab says otherwise.
    const kind = !kindChosen.current && next ? (/\bteaser\b/i.test(sourceName(next)) ? 'song-teaser' : DEFAULT_CLIP_KIND) : clipKind
    if (kind !== clipKind) setClipKind(kind)
    follow({ short: next !== null && sourceIsShort(next), kind, video: next ? sourceName(next) : null })
  }

  /** What the clip is: a draft saves it with Save draft, a post that went out at once (ours, nothing is sent). */
  async function chooseKind(kind: ClipKind) {
    kindChosen.current = true
    setClipKind(kind)
    follow({ kind })
    if (isDraft) return
    try {
      onPostChange(await api.savePost(song.id, post.id, { clipKind: kind }))
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save what the clip is.')
    }
  }
  /**
   * Another hook: a quick edit of the title — it is rewritten at once (the title field, or the title line of a caption),
   * whatever was typed there. Saved with the post: Save draft, or Update for a post that went out (only while editing).
   */
  const titleTemplate = settings?.templates[templateKey(post.platform, isShort)]?.title ?? TITLE_TEMPLATE_DEFAULT
  const chosenHook = hook ?? text.hooks[0]?.kind ?? NO_HOOK
  /**
   * The hook the title field actually has: the choice, unless the title is another hook's (a draft made before the song
   * had hooks is the bare title) — so picking the hook it lacks rewrites it. A title edited by hand shows the choice.
   */
  const shownHook =
    !spec.text.title || title === renderTitle(titleTemplate, song.title, postHook(text.hooks, hook))
      ? chosenHook
      : ([...text.hooks.map((entry) => entry.kind), NO_HOOK].find((kind) => title === renderTitle(titleTemplate, song.title, postHook(text.hooks, kind))) ?? chosenHook)
  function chooseHook(next: string) {
    const before = renderTitle(titleTemplate, song.title, postHook(text.hooks, hook))
    const after = renderTitle(titleTemplate, song.title, postHook(text.hooks, next))
    setHook(next)
    if (spec.text.title) {
      setTitle(after)
      return
    }
    // A caption: its title line, wherever the template put it — written as a sentence (titleLine), so the full stop
    // the old hook got goes with it and a hook ending in ? ! … gets none. A line edited without it: the bare title.
    const [from, to] = description.includes(titleLine(before)) ? [titleLine(before), titleLine(after)] : [before, after]
    if (description.includes(from)) setDescription(description.replace(from, to))
    else setMessage(`The caption no longer has the title “${before}”: put “${after}” in yourself.`)
  }
  useEffect(() => {
    videosLoaded.current = (usable) => {
      setVideos(usable)
      if (!isDraft) return
      const preselected = postVideo(post, usable) ?? usable.find((video) => problemsFor(video, post.platform).length === 0)
      if (preselected) chooseSource({ kind: 'drive', video: preselected })
    }
  })

  /**
   * Another video, kind of clip or hook: on YouTube a Short and a regular video have their own templates, the closing line
   * follows what the clip is, the title its hook, and another video may take another of the song's texts for videos.
   * A title and text still as the template made them follow; edited by hand, they stay.
   */
  function follow(next: { short?: boolean; kind?: ClipKind; video?: string | null }) {
    if (!settings || !isEditable) return
    const short = post.platform === 'youtube' && (next.short ?? isShort)
    const kind = next.kind ?? clipKind
    const nextText = next.video === undefined ? text : songForVideo(song, next.video)
    const otherText = nextText.videoText !== text.videoText
    if (short === isShort && kind === clipKind && !otherText) return
    const filled = (from: typeof text, asShort: boolean, asKind: ClipKind) =>
      assemblePost({ song: from, platform: post.platform, settings, labels, currentOptions: options, short: asShort, clipKind: asKind, hook })
    const before = filled(text, isShort, clipKind)
    const after = filled(nextText, short, kind)
    const followsTitle = title === before.title && after.title !== title
    const followsText = description === before.description && after.description !== description
    if (followsTitle) setTitle(after.title)
    if (followsText) setDescription(after.description)
    if (!followsTitle && !followsText) return
    setMessage(
      otherText
        ? `This video takes ${nextText.videoText ? `the song’s text for videos “${nextText.videoText.label}”` : 'the song’s own text'}: the text follows.`
        : short !== isShort
        ? short
          ? 'A Short: the text follows the Shorts template (links are not clickable in Shorts).'
          : 'A regular video: the text follows the videos template, with the links.'
        : `${CLIP_KINDS.find((entry) => entry.id === kind)?.label}: the closing line follows (Settings → Calls to action).`,
    )
  }

  /** Saves the draft with its chosen video (Refresh drafts reads its shape); `extra`: what a publish adds (the label from the video). */
  async function save(extra: { label?: string; videoName?: string | null; videoFileId?: string | null } = {}): Promise<Post | null> {
    setMessage(null)
    try {
      const saved = await api.savePost(song.id, post.id, {
        title,
        description,
        tags,
        options,
        label: label.trim(),
        ...(source ? { videoName: sourceName(source), videoFileId: source.kind === 'drive' ? source.video.fileId : null } : {}),
        ...(takesCover ? { coverFileId: coverId } : {}),
        clipKind,
        hook,
        ...extra,
      })
      setErrors({})
      onPostChange(saved)
      return saved
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fields)
      setMessage(error instanceof Error ? error.message : 'Could not save.')
      return null
    }
  }

  async function publish() {
    if (!source) {
      setMessage(`Choose the video for ${spec.label}.`)
      return
    }
    const result = validateRelease({
      // Platforms without a title (TikTok, Instagram) still log the song's.
      title: spec.text.title ? title : song.title,
      description,
      tags,
      targets: { [post.platform]: options },
      itemId: song.id,
      posts: { [post.platform]: post.id },
    })
    if (!result.ok) {
      // Keys match the field names (title, description, targets.<platform>.<field>).
      setErrors(result.errors)
      setMessage('Check the fields above.')
      return
    }
    const live = publicAtOnce(post.platform, result.value.targets[post.platform] ?? {})
    const problems = sourceProblems(source, post.platform)
    const cover = takesCover && sourceVideo && coverId ? coverMismatch(sourceVideo, coverId) : null
    if (live || problems.length > 0 || cover) {
      setConfirming({ input: result.value, live, problems, cover })
      return
    }
    await send(result.value, source)
  }

  /** Saves the tab, then uploads the video as one release. */
  async function send(input: ReleaseInput, video: VideoSource) {
    // No label yet: the video's marks name the post ("Teaser").
    const named = label.trim() || labelFromVideo(sourceName(video))
    if (named !== label) setLabel(named)
    if (!(await save({ label: named, videoName: sourceName(video), videoFileId: video.kind === 'drive' ? video.video.fileId : null }))) return

    let release: Release
    try {
      release = (await api.createRelease(input)).release
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not start.')
      return
    }
    setProgress({ state: 'waiting', fraction: 0 })
    await deliver(release, video, (_platform, patch) => setProgress((current) => ({ ...(current ?? { state: 'waiting', fraction: 0 }), ...patch })))

    // The post (status, link) and the song (its new link) changed on the server.
    const [posts, items] = await Promise.all([api.posts(song.id).catch(() => []), api.items().catch(() => [])])
    const fresh = posts.find((candidate) => candidate.id === post.id)
    if (fresh) onPostChange(fresh)
    const freshSong = items.find((candidate) => candidate.id === song.id)
    if (freshSong) onSongChange(freshSong)
    setHistoryVersion((version) => version + 1)
  }

  /** A sent post posted in the app, or a draft published by hand: its link (pasted, or a found video's with its id). */
  async function saveLink(found?: { url: string; remoteId: string; caption: string }) {
    if (found) {
      onPostChange(await api.savePost(song.id, post.id, { remoteUrl: found.url, remoteId: found.remoteId, caption: found.caption }))
      await refreshSong()
      return
    }
    try {
      onPostChange(await api.savePost(song.id, post.id, { remoteUrl }))
      const freshSong = (await api.items().catch(() => [])).find((candidate) => candidate.id === song.id)
      if (freshSong) onSongChange(freshSong)
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fields)
      setMessage(error instanceof Error ? error.message : 'Could not save the link.')
    }
  }

  /** The song as the server has it now (a link added or gone). */
  async function refreshSong() {
    const fresh = (await api.items().catch(() => [])).find((candidate) => candidate.id === song.id)
    if (fresh) onSongChange(fresh)
  }

  /** A sent post that never showed up, or a published one gone from the platform: a draft again, published again from here. */
  async function backToDraft() {
    setWorking(true)
    try {
      const draft = await api.savePost(song.id, post.id, { status: 'draft' })
      await refreshSong()
      // The tab starts again as a draft (a new status re-reads it): the news goes in a toast.
      toasts.add({ title: `${spec.label}: a draft again`, description: `Choose the video and publish on ${spec.label} once more.` }, { timeout: INFO_TIMEOUT })
      onPostChange(draft)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not make it a draft.')
    } finally {
      setWorking(false)
    }
  }

  /** Deletes the video on the platform for good; the tab comes back a draft with its text. */
  async function deleteRemote() {
    setWorking(true)
    setMessage(null)
    try {
      const draft = await api.deleteRemotePost(song.id, post.id)
      await refreshSong()
      toasts.add({ title: `Deleted on ${spec.label}`, description: 'The tab is a draft again with the same text: choose a video to publish a new one.' }, { timeout: INFO_TIMEOUT })
      onPostChange(draft)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : `Could not delete it on ${spec.label}.`)
    } finally {
      setWorking(false)
    }
  }

  /** Start editing a published post from what the platform has now (its options above all). */
  async function startEditing() {
    setWorking(true)
    setMessage(null)
    try {
      const remote = await api.remotePost(song.id, post.id)
      setOptions({ ...optionDefaults(spec), ...remote.options })
      if (!title) setTitle(remote.title)
      if (tags.length === 0) setTagsText(remote.tags.join(', '))
      setEditing(true)
      const unread = (remote.unknown ?? []).map((key) => spec.fields.find((field) => field.id === key)?.label ?? key)
      setMessage(
        `Current settings loaded from ${spec.label}. The text below is yours; the links are added again by the template.${
          unread.length > 0 ? ` ${spec.label} does not report ${unread.join(', ')}: shown as it was sent from here — check it before Update.` : ''
        }`,
      )
    } catch (error) {
      setMessage(error instanceof Error ? error.message : `Could not read the video from ${spec.label}.`)
    } finally {
      setWorking(false)
    }
  }

  function cancelEditing() {
    setHook(post.hook)
    setTitle(post.title)
    setDescription(post.description)
    setTagsText(post.tags.join(', '))
    setOptions({ ...optionDefaults(spec), ...post.options })
    setErrors({})
    setMessage(null)
    setEditing(false)
  }

  async function update() {
    setWorking(true)
    setMessage(null)
    try {
      let updated = await api.updatePost(song.id, post.id, { title, description, tags, options })
      // The hook that made the title is ours: kept with what went out.
      if (hook !== post.hook) updated = await api.savePost(song.id, post.id, { hook })
      setErrors({})
      setEditing(false)
      onPostChange(updated)
      setCheckVersion((version) => version + 1)
      setMessage(`Updated on ${spec.label}.`)
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fields)
      setMessage(error instanceof Error ? error.message : 'Could not update.')
    } finally {
      setWorking(false)
    }
  }

  /** The label of a post that went out (drafts save it with Save draft). */
  async function saveOwn() {
    try {
      onPostChange(await api.savePost(song.id, post.id, { label: label.trim() }))
      setMessage('Saved.')
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fields)
      setMessage(error instanceof Error ? error.message : 'Could not save the label.')
    }
  }

  async function showOnSite() {
    try {
      await api.showOnSite(song.id, post.id)
      const fresh = (await api.items().catch(() => [])).find((candidate) => candidate.id === song.id)
      if (fresh) onSongChange(fresh)
      setMessage(`The song’s ${spec.label} link on the site is this post now.`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not change the link.')
    }
  }

  async function remove(forget = false) {
    try {
      await api.deletePost(song.id, post.id, forget)
      onRemoved()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not remove.')
    }
  }

  return (
    <Form className="editor post-panel" validationBehavior="aria" validationErrors={errors as Record<string, string>} onSubmit={(event) => event.preventDefault()}>
      <div className="post-status" data-status={post.status}>
        <BrandIcon brand={post.platform} />
        {post.status === 'published' && (
          <span>
            Published {day(post.publishedAt)}
            {post.remoteUrl && (
              <>
                {' · '}
                <Link variant="inline" className="post-status-link" href={post.remoteUrl}>
                  Open on {spec.label}
                </Link>
              </>
            )}
          </span>
        )}
        {post.status === 'sent' && (
          <span>
            {spec.sent?.status ?? 'Sent'} {day(post.publishedAt)}. {spec.sent?.next}
          </span>
        )}
        {post.status === 'draft' && <span>Not published yet.</span>}
        {post.videoName && <span className="editor-hint"> · {post.videoName}</span>}
        {isDraft && text.videoText && <span className="editor-hint"> · text for videos: {text.videoText.label}</span>}
        {/* The rare and dangerous actions, out of sight; each asks first. */}
        <span className="post-more">
          <MoreMenu
            aria-label={`${spec.label} post actions`}
            disabledKeys={isBusy ? ['refresh-draft', 'back-to-draft', 'delete-remote', 'forget', 'remove-draft'] : [...(canDeleteRemote ? [] : ['delete-remote']), ...(settings ? [] : ['refresh-draft'])]}
            onAction={(key) => {
              if (key === 'refresh-draft') {
                fillFromSong()
                // The panel's message is far below the menu.
                toasts.add({ title: 'Draft refreshed from the song', description: 'Not saved yet: Save draft keeps it, Undo brings the old text back.' }, { timeout: INFO_TIMEOUT })
              }
              if (key === 'back-to-draft') setReverting(true)
              if (key === 'delete-remote') setDeletingRemote(true)
              if (key === 'forget') setForgetting(true)
              if (key === 'remove-draft') setRemovingDraft(true)
            }}
          >
            {canGoBack && (
              <MenuItem id="back-to-draft" textValue="Back to draft">
                Back to draft…
              </MenuItem>
            )}
            {post.status === 'published' && post.platform === 'youtube' && !canGoBack && (
              <MenuItem id="delete-remote" textValue="Delete on YouTube" isDanger>
                <Icon name="trash" />
                Delete on {spec.label}…
              </MenuItem>
            )}
            {isDraft && (
              <MenuItem id="refresh-draft" textValue="Refresh draft">
                Refresh draft
              </MenuItem>
            )}
            {isDraft && <MenuSeparator />}
            {isDraft ? (
              <MenuItem id="remove-draft" textValue="Remove draft" isDanger>
                <Icon name="trash" />
                Remove draft…
              </MenuItem>
            ) : (
              <MenuItem id="forget" textValue="Remove from the song" isDanger>
                <Icon name="trash" />
                Remove from the song…
              </MenuItem>
            )}
          </MoreMenu>
        </span>
      </div>

      {song.kind === 'song' && <PostComment song={song} post={post} posts={songPosts} onPostChange={onPostChange} />}

      {/* The label is ours: a post that went out still saves it, with the button beside it (a draft: Save draft). */}
      <div className="post-label-row">
        <TextField
          name="label"
          label="Label"
          description={`Yours, to tell the song’s ${spec.label} posts apart (e.g. Teaser); never sent. Empty: taken from the video’s marks on publish.`}
          value={label}
          onChange={setLabel}
        />
        {!isDraft && (
          <Button className="editor-inline-action" onPress={() => void saveOwn()} isDisabled={isBusy || label.trim() === post.label}>
            Save
          </Button>
        )}
      </div>

      <Select
        name="clipKind"
        label="What this clip is"
        description={`Ours: the template’s closing line follows it where links are not clickable (Settings → Calls to action). The song’s text never says it.${
          isDraft ? '' : ' Saved at once; the text changes only with Edit.'
        }`}
        options={CLIP_KINDS.map((kind) => ({ id: kind.id, label: kind.label }))}
        value={clipKind}
        isDisabled={isBusy}
        onChange={(id) => void chooseKind(id as ClipKind)}
      />

      {(text.hooks.length > 0 || (hook !== null && hook !== NO_HOOK)) && (
        <Select
          name="hook"
          label="Hook in the title"
          description={`The song’s addition to the title (We Sang tab → Hooks), through the title template (Settings → Platforms → ⚙). Choosing one rewrites the title.${
            isDraft ? '' : isEditing ? ' Saved with Update.' : spec.editableAfterPublish ? ' Edit to change it.' : ` It cannot change on ${spec.label} any more.`
          }`}
          options={[
            ...text.hooks.map((entry, index) => ({ id: entry.kind, label: `${hookLabel(entry, hookKinds)}${index === 0 ? ' (default)' : ''}` })),
            // A kind the song no longer has stays visible (its title would go without it).
            ...(hook && hook !== NO_HOOK && !text.hooks.some((entry) => entry.kind === hook) ? [{ id: hook, label: `${hook} (not in the song any more)` }] : []),
            { id: NO_HOOK, label: 'No hook: the title alone' },
          ]}
          value={shownHook}
          isDisabled={isBusy || !isEditable}
          onChange={chooseHook}
        />
      )}

      {!isDraft && (
        <div className="post-check" data-state={check && 'state' in check ? check.state : 'checking'} role="status">
          {check === null ? (
            <span>Checking on {spec.label}…</span>
          ) : 'error' in check ? (
            <span>Could not check: {check.error}</span>
          ) : (
            <>
              <span>
                {{ ok: '✓', changed: '≠', missing: '✕', 'other-account': '⚠', waiting: '…', unchecked: '–' }[check.state]} {check.message}{' '}
                <span className="editor-hint">({new Date(check.checkedAt).toLocaleTimeString()})</span>
              </span>
              {check.differences.length > 0 && (
                <ul className="post-check-list">
                  {check.differences.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              )}
              {check.state === 'missing' && <span className="editor-hint">To publish it again: ⋯ → Back to draft…</span>}
              {check.state === 'changed' && post.platform === 'youtube' && !isEditing && (
                <div className="editor-actions">
                  <Button variant="secondary" onPress={adopt} isDisabled={isBusy}>
                    Take YouTube's version
                  </Button>
                </div>
              )}
            </>
          )}
          <Button
            variant="secondary"
            onPress={() => {
              setCheck(null)
              setCheckVersion((version) => version + 1)
            }}
            isDisabled={isBusy}
          >
            Check again
          </Button>
        </div>
      )}

      {!isDraft && !isEditing && (
        <div className="editor-actions">
          {spec.editableAfterPublish && post.status === 'published' && (
            <Button variant="secondary" onPress={startEditing} isDisabled={isBusy || !isConnected}>
              {isWorking ? 'Reading…' : 'Edit'}
            </Button>
          )}
          {post.status === 'published' && post.remoteUrl && !song.links.some((link) => link.url === post.remoteUrl) && (
            <Button variant="secondary" onPress={() => void showOnSite()} isDisabled={isBusy}>
              Show this one on the site
            </Button>
          )}
          <span className="editor-hint">
            {spec.editableAfterPublish
              ? `What is on ${spec.label}. Edit changes it there.`
              : `What went out to ${spec.label}. It cannot be changed there through the API.`}
          </span>
        </div>
      )}

      {isEditable && (
        <div className="editor-actions">
          <Button variant="secondary" onPress={fillFromSong} isDisabled={!settings}>
            Fill from the song
          </Button>
          {beforeFill !== null && (
            <Button
              variant="secondary"
              onPress={() => {
                setTitle(beforeFill.title)
                setDescription(beforeFill.description)
                setTagsText(beforeFill.tagsText)
                setOptions(beforeFill.options)
                setBeforeFill(null)
                setMessage(null)
              }}
            >
              Undo
            </Button>
          )}
          <span className="editor-hint">
            Replaces {spec.text.title ? 'the title, ' : ''}the text{spec.text.tags === 'field' ? ', the tags' : ''} from the saved We Sang tab, as “+ Platform” and
            “Refresh drafts” do
            {post.platform === 'youtube'
              ? isShort
                ? ', with the Shorts template (the video is a Short)'
                : !source && !shape
                  ? isDraft
                    ? ', with the videos template (no video chosen)'
                    : ', with the videos template (the video’s format is not known yet: it comes with the check)'
                  : ', with the videos template'
              : ''}
            .
          </span>
        </div>
      )}

      {spec.text.title && <TextField name="title" label="Title" value={title} onChange={setTitle} isReadOnly={!isEditable} />}
      <TextField
        name="description"
        label={spec.text.body}
        description={`${description.length}${spec.limits.description ? ` / ${spec.limits.description}` : ''} characters · exactly what goes to ${spec.label}${spec.text.tags === 'hashtags' ? ', #hashtags included' : ''}.`}
        multiline
        value={description}
        onChange={setDescription}
        isReadOnly={!isEditable}
      />
      {post.platform === 'tiktok' && description && <CopyButton text={description} label="Copy caption" />}
      {spec.text.tags === 'field' && (
        <TextField name="tags" label="Tags" description="Comma separated." value={tagsText} onChange={setTagsText} isReadOnly={!isEditable} />
      )}

      {spec.fields.length > 0 &&
        (isEditable ? (
          // Switches in one row, then the fields with a label and a hint.
          <>
            {[
              // Editing a published post: only what the platform can still change.
              spec.fields.filter((field) => field.type === 'boolean' && !(isEditing && field.uploadOnly)),
              spec.fields.filter((field) => field.type !== 'boolean' && !(isEditing && field.uploadOnly)),
            ].map(
              (group, index) =>
                group.length > 0 && (
                  <div key={index} className={index === 0 ? 'distribute-switches' : 'distribute-fields'}>
                    {group.map((field) => (
                      <PlatformField
                        key={field.id}
                        platform={post.platform}
                        field={field}
                        value={options[field.id] ?? null}
                        onChange={(value) => setOptions((current) => ({ ...current, [field.id]: value }))}
                      />
                    ))}
                  </div>
                ),
            )}
          </>
        ) : (
          <ul className="post-options">
            {optionSummary(spec, post.options).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ))}

      {spec.appSteps && (isDraft || post.status === 'sent') && <AppSteps platform={spec.label} steps={spec.appSteps} />}

      {visited && spec.findable && (isDraft || post.status === 'sent') && (
        <PostFinder post={post} label={spec.label} onTake={(candidate) => saveLink(candidate)} />
      )}

      {(isDraft || post.status === 'sent') && (
        <div className="editor-field-with-action">
          <TextField
            name="remoteUrl"
            label={`${spec.label} link`}
            description={
              isDraft
                ? `Published it on ${spec.label} yourself? Paste the link: the tab becomes published, the song links to it on the site.`
                : 'Posted it in the app? Paste the link: the song links to it on the site.'
            }
            placeholder={spec.sent?.linkExample}
            value={remoteUrl}
            onChange={setRemoteUrl}
          />
          <div className="editor-actions">
            <Button variant="secondary" isDisabled={!remoteUrl.trim()} onPress={() => void saveLink()}>
              Save link
            </Button>
          </div>
        </div>
      )}

      {isDraft && (
        <>
          {visited && <VideoSourcePicker platform={post.platform} platformLabel={spec.label} videos={videos} value={source} onChange={chooseSource} isDisabled={isBusy} />}
          {visited && takesCover && <VideoCoverChoice video={sourceVideo} platformLabel={spec.label} value={coverId} onChange={setCoverId} isDisabled={isBusy} />}
          {spec.note && <p className="editor-hint">{spec.note}</p>}
          {!isConnected && <p className="editor-error">Connect {spec.label} in Settings first.</p>}
        </>
      )}

      {progress && (
        <div className="distribute-progress" data-state={progress.state}>
          <ProgressBar
            label={progress.message ?? 'Waiting…'}
            value={Math.round(progress.fraction * 100)}
            isIndeterminate={progress.state === 'waiting'}
          />
          {progress.url && (
            <Link variant="inline" className="distribute-progress-link" href={progress.url}>
              Open on {spec.label}
            </Link>
          )}
        </div>
      )}

      {message && (
        <p className="editor-hint" role="status">
          {message}
        </p>
      )}

      {isEditing && (
        <StickyActions>
          <Button onPress={update} isDisabled={isBusy} isDirty={isDirty && !isBusy}>
            {isWorking ? 'Updating…' : `Update on ${spec.label}`}
          </Button>
          <Button variant="secondary" onPress={cancelEditing} isDisabled={isBusy}>
            Cancel
          </Button>
        </StickyActions>
      )}

      {isDraft && (
        <StickyActions>
          <Button onPress={publish} isDisabled={isBusy || !isConnected}>
            {isBusy ? 'Publishing…' : `Publish on ${spec.label}`}
          </Button>
          <Button variant="secondary" onPress={() => void save().then((saved) => saved && setMessage('Saved.'))} isDisabled={isBusy} isDirty={isDirty && !isBusy}>
            Save draft
          </Button>
        </StickyActions>
      )}

      <Modal
        title={
          confirming?.live
            ? `Publish on ${spec.label} now?`
            : confirming?.problems.length
              ? `Publish a video that does not fit ${spec.label}?`
              : 'Publish with a cover of other proportions?'
        }
        isOpen={confirming !== null}
        onOpenChange={(isOpen) => !isOpen && setConfirming(null)}
      >
        {({ close }) =>
          confirming && (
            <>
              {confirming.live && <p className="confirm-text">It goes public at once, not to drafts. {confirming.live}</p>}
              {confirming.problems.length > 0 && (
                <p className="editor-error">
                  ⚠ The video does not fit {spec.label}: {confirming.problems.join('; ')}. {spec.label} will likely refuse it.
                </p>
              )}
              {confirming.cover && (
                <p className="editor-error">
                  ⚠ The cover does not have the video&rsquo;s proportions: {confirming.cover}. {spec.label} may crop it or show it framed.
                </p>
              )}
              <div className="editor-actions">
                <Button
                  onPress={() => {
                    const { input } = confirming
                    close()
                    if (source) void send(input, source)
                  }}
                >
                  {confirming.problems.length > 0 || confirming.cover ? 'Publish anyway' : 'Publish now'}
                </Button>
                {/* Cancel is the safe default. */}
                <Button variant="secondary" autoFocus onPress={close}>
                  Cancel
                </Button>
              </div>
            </>
          )
        }
      </Modal>

      <Modal title={`Remove this ${spec.label} post from the song?`} isOpen={isForgetting} onOpenChange={setForgetting}>
        {({ close }) => (
          <>
            <p className="confirm-text">
              It stays on {spec.label}: only the admin forgets it, with its statistics here. Delete it on {spec.label} yourself if it should go. The song’s
              link on the site stays (change it in the We Sang tab).
            </p>
            <div className="editor-actions">
              <Button
                onPress={() => {
                  close()
                  void remove(true)
                }}
              >
                Remove from the song
              </Button>
              <Button variant="secondary" autoFocus onPress={close}>
                Cancel
              </Button>
            </div>
          </>
        )}
      </Modal>

      <Modal title={`Make this ${spec.label} post a draft again?`} isOpen={isReverting} onOpenChange={setReverting}>
        {({ close }) => (
          <>
            <p className="confirm-text">
              {post.status === 'sent'
                ? `For a post that never showed up on ${spec.label}: the tab becomes a draft with the same text, to publish again. What was sent stays on ${spec.label} if it got there (delete it there if it shows up later); the tab no longer follows it.`
                : `${spec.label} no longer has this post: the tab becomes a draft with the same text, to publish again (a new post there). The song’s link to the old one and its statistics here go.`}
            </p>
            <div className="editor-actions">
              <Button
                onPress={() => {
                  close()
                  void backToDraft()
                }}
              >
                Back to draft
              </Button>
              <Button variant="secondary" autoFocus onPress={close}>
                Cancel
              </Button>
            </div>
          </>
        )}
      </Modal>

      <Modal title={`Delete this video on ${spec.label}?`} isOpen={isDeletingRemote} onOpenChange={setDeletingRemote}>
        {({ close }) => (
          <>
            <p className="confirm-text">
              It is deleted on {spec.label} for good, with its views, likes and comments; this cannot be undone. The tab becomes a draft with the same text, to
              publish a new video; the song’s link to this one and its statistics here go.
            </p>
            <div className="editor-actions">
              <Button
                onPress={() => {
                  close()
                  void deleteRemote()
                }}
              >
                Delete on {spec.label}
              </Button>
              <Button variant="secondary" autoFocus onPress={close}>
                Cancel
              </Button>
            </div>
          </>
        )}
      </Modal>

      <Modal title="Remove this draft?" isOpen={isRemovingDraft} onOpenChange={setRemovingDraft}>
        {({ close }) => (
          <>
            <p className="confirm-text">The draft’s text and settings go; nothing was sent to {spec.label}.</p>
            <div className="editor-actions">
              <Button
                onPress={() => {
                  close()
                  void remove()
                }}
              >
                Remove draft
              </Button>
              <Button variant="secondary" autoFocus onPress={close}>
                Cancel
              </Button>
            </div>
          </>
        )}
      </Modal>

      <ReleaseHistory releases={history} />
    </Form>
  )
}
