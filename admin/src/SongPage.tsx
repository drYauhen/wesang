import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { BrandIcon, MenuButton, MenuItem, Tab, TabList, TabPanel, Tabs, VisuallyHidden } from '@wesang/ui'
import { assemblePost, DISTRIBUTION_PLATFORMS, type Connection, type Post, type SiteSettings } from '@wesang/shared'
import { api, titleOf, type AdminItem, type Platform } from './api'
import { ItemEditor } from './ItemEditor'
import { PostPanel } from './PostPanel'
import { RefreshDraftsButton } from './RefreshDrafts'
import { UnsavedGuard } from './UnsavedGuard'
import { SongStatsButton } from './SongStatsDialog'

/** Tab of the song's own record: how it shows on the We Sang site. */
const SITE_TAB = 'site'

const ORDER = DISTRIBUTION_PLATFORMS.map((spec) => spec.id)

interface SongPageProps {
  song: AdminItem
  /** Selected tab from the URL; undefined = the We Sang tab. */
  tab: string | undefined
  platforms: Platform[]
  /** All songs, in the list's order: the title switches to another one. */
  songs: AdminItem[]
  onSongChange: (song: AdminItem) => void
  onClose: () => void
}

/**
 * The song editor: the We Sang tab (the song's own record) on the left, opened
 * by default; one tab per platform the song is on (or prepared for) on the right;
 * "+ Platform" prepares another one. Every tab stays mounted, so unsaved edits
 * survive a switch; a tab with unsaved edits shows a dot, and leaving the song
 * with any asks first.
 */
export function SongPage({ song, tab, platforms, songs, onSongChange, onClose }: SongPageProps) {
  const navigate = useNavigate()
  const [posts, setPosts] = useState<Post[] | null>(null)
  const [settings, setSettings] = useState<SiteSettings | null>(null)
  const [connections, setConnections] = useState<Connection[]>([])
  const [error, setError] = useState<string | null>(null)

  // Unsaved edits per tab. The ref is read when a navigation is checked (it can happen in the same tick as a save).
  const [dirty, setDirty] = useState<Record<string, boolean>>({})
  const dirtyRef = useRef<Record<string, boolean>>({})
  const markDirty = useCallback((key: string, isDirty: boolean) => {
    if (Boolean(dirtyRef.current[key]) === isDirty) return
    dirtyRef.current = { ...dirtyRef.current, [key]: isDirty }
    setDirty(dirtyRef.current)
  }, [])
  // Bumped per tab by a package update: only the tabs it changed start again from what is saved.
  const [versions, setVersions] = useState<Record<string, number>>({})
  const bump = (keys: string[]) => setVersions((now) => ({ ...now, ...Object.fromEntries(keys.map((key) => [key, (now[key] ?? 0) + 1])) }))

  useEffect(() => {
    api
      .posts(song.id)
      .then(setPosts)
      .catch((cause: Error) => setError(cause.message))
    api.settings().then(setSettings).catch(() => undefined)
    api.connections().then(setConnections).catch(() => undefined)
  }, [song.id])

  const sorted = useMemo(() => [...(posts ?? [])].sort((a, b) => ORDER.indexOf(a.platform) - ORDER.indexOf(b.platform)), [posts])
  const labels = useMemo(() => Object.fromEntries(platforms.map((platform) => [platform.id, platform.label])), [platforms])
  const connected = new Set(connections.map((connection) => connection.platform))
  const selected = tab && sorted.some((post) => post.platform === tab) ? tab : SITE_TAB
  const addable = DISTRIBUTION_PLATFORMS.filter((spec) => spec.status === 'available' && !sorted.some((post) => post.platform === spec.id))
  const path = (key: string) => `/items/${song.id}/${key}`
  const tabLabel = (key: string) => (key === SITE_TAB ? 'We Sang' : (labels[key] ?? key))
  const replacePost = (next: Post) =>
    setPosts((current) => [...(current ?? []).filter((post) => post.platform !== next.platform), next])

  async function addPlatform(platform: string) {
    try {
      // Filled from the saved song (the master record), as Refresh drafts would.
      const draft = settings
        ? assemblePost({ song, platform, settings, labels, currentOptions: null })
        : { title: '', description: '', tags: [], options: {} }
      replacePost(await api.savePost(song.id, platform, draft))
      navigate(path(platform))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not add the platform.')
    }
  }

  const dirtyMark = (key: string) =>
    dirty[key] && (
      <>
        <span className="tab-dirty" aria-hidden="true">
          ●
        </span>
        <VisuallyHidden>(unsaved changes)</VisuallyHidden>
      </>
    )

  return (
    <section className="page song-page">
      <div className="song-heading">
        <h2 className="song-title">
          {/* The title switches to another song (asking first when something is unsaved). */}
          <MenuButton
            label={titleOf(song)}
            aria-label={`${titleOf(song)}: switch to another song`}
            className="song-switch"
            disabledKeys={[song.id]}
            onAction={(key) => navigate(`/items/${String(key)}`)}
          >
            {songs.map((other) => (
              <MenuItem key={other.id} id={other.id} textValue={titleOf(other)}>
                {titleOf(other)}
                {!other.isPublished && <span className="song-switch-hidden"> · hidden</span>}
              </MenuItem>
            ))}
          </MenuButton>
        </h2>
        <div className="editor-actions">
          {settings && posts && (
            <RefreshDraftsButton
              song={song}
              posts={posts}
              settings={settings}
              labels={labels}
              dirty={dirty}
              songTab={SITE_TAB}
              onApplied={(updated) => {
                for (const post of updated) markDirty(post.platform, false)
                setPosts((current) => [...(current ?? []).filter((post) => !updated.some((next) => next.platform === post.platform)), ...updated])
                bump(updated.map((post) => post.platform))
                if (updated[0]) navigate(path(updated[0].platform))
              }}
            />
          )}
          {sorted.some((post) => post.status === 'published') && <SongStatsButton song={song} labels={labels} />}
          {addable.length > 0 && (
            <MenuButton label="+ Platform" aria-label="Prepare the song for another platform" onAction={(key) => void addPlatform(String(key))}>
              {addable.map((spec) => (
                <MenuItem key={spec.id} id={spec.id} textValue={spec.label}>
                  <BrandIcon brand={spec.id} /> {spec.label}
                  {!connected.has(spec.id) && ' (not connected)'}
                </MenuItem>
              ))}
            </MenuButton>
          )}
        </div>
      </div>
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}

      {posts && (
        <Tabs selectedKey={selected}>
          <TabList aria-label="Song and platforms" className="song-tabs">
            {/* The song's own record first; the platforms keep to the right (margin on this tab). */}
            <Tab id={SITE_TAB} href={path(SITE_TAB)} className="song-tab-site">
              We Sang
              {dirtyMark(SITE_TAB)}
            </Tab>
            {sorted.map((post) => (
              <Tab key={post.platform} id={post.platform} href={path(post.platform)}>
                <BrandIcon brand={post.platform} /> {labels[post.platform] ?? post.platform}
                <span className="tab-status" data-status={post.status}>
                  {post.status === 'published' ? '✓' : post.status === 'sent' ? 'sent' : 'draft'}
                </span>
                {dirtyMark(post.platform)}
              </Tab>
            ))}
          </TabList>

          <TabPanel id={SITE_TAB} shouldForceMount>
            <ItemEditor
              key={versions[SITE_TAB] ?? 0}
              showHeading={false}
              item={song}
              defaultKind="song"
              platforms={platforms}
              onCancel={onClose}
              onItemChange={onSongChange}
              onDirtyChange={(value) => markDirty(SITE_TAB, value)}
              onSaved={(saved) => {
                // Saved: stay on the song (Close leaves); the form starts again from what is saved.
                markDirty(SITE_TAB, false)
                onSongChange(saved)
                bump([SITE_TAB])
              }}
            />
          </TabPanel>
          {sorted.map((post) => (
            <TabPanel key={post.platform} id={post.platform} shouldForceMount>
              <PostPanel
                // A new state from the server (published, a link) re-reads the fields.
                key={`${post.platform}-${post.status}-${versions[post.platform] ?? 0}`}
                song={song}
                post={post}
                labels={labels}
                settings={settings}
                isConnected={connected.has(post.platform)}
                isActive={selected === post.platform}
                onDirtyChange={(value) => markDirty(post.platform, value)}
                onPostChange={replacePost}
                onSongChange={onSongChange}
                onRemoved={() => {
                  markDirty(post.platform, false)
                  setPosts((current) => (current ?? []).filter((candidate) => candidate.platform !== post.platform))
                  navigate(path(SITE_TAB), { replace: true })
                }}
              />
            </TabPanel>
          ))}
        </Tabs>
      )}

      <UnsavedGuard
        unsaved={() =>
          Object.entries(dirtyRef.current)
            .filter(([, value]) => value)
            .map(([key]) => tabLabel(key))
        }
        subject={`“${titleOf(song)}”`}
        stays={(next) => next.pathname.startsWith(`/items/${song.id}`)}
      />
    </section>
  )
}
