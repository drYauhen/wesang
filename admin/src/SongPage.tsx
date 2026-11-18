import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { BrandIcon, Button, Icon, MenuButton, MenuItem, Tab, TabList, TabPanel, Tabs, Thumbnail, TruncatedText, VisuallyHidden } from '@wesang/ui'
import { assemblePost, DISTRIBUTION_PLATFORMS, songForVideo, LINK_PLATFORMS, linkPlatform, type Connection, type LinkPlatformSpec, type Post, type SiteSettings } from '@wesang/shared'
import { api, smallCoverUrl, titleOf, type AdminItem, type Platform } from './api'
import { ItemEditor } from './ItemEditor'
import { LinkDialog, LinkPanel } from './LinkPanel'
import { PostPanel } from './PostPanel'
import { postName } from './postOptions'
import { RefreshDraftsButton } from './RefreshDrafts'
import { UnsavedGuard } from './UnsavedGuard'
import { SongStatsButton } from './SongStatsDialog'
import { titleMatches } from './songFilters'
import { SongSummary } from './SongSummary'

/** Tab of the song's own record: how it shows on the We Sang site. */
const SITE_TAB = 'site'

const ORDER = [...DISTRIBUTION_PLATFORMS, ...LINK_PLATFORMS].map((spec) => spec.id)

interface SongPageProps {
  song: AdminItem
  /** Selected tab from the URL: a platform id; undefined = the We Sang tab. */
  tab: string | undefined
  /** Selected post of that platform from the URL; undefined = its newest. */
  postId: string | undefined
  platforms: Platform[]
  /** All songs, in the list's order: the title switches to another one. */
  songs: AdminItem[]
  onSongChange: (song: AdminItem) => void
  onClose: () => void
}

/**
 * The song editor: the We Sang tab (the song's own record) on the left, opened
 * by default; one tab per platform the song is on (or prepared for) on the right,
 * and inside it one sub-tab per post there (a song may have several posts on a
 * platform: another video, a teaser…). "+ Platform" prepares the first post on a
 * new platform, "+ <Platform> post" another one on this platform. Every panel stays mounted,
 * so unsaved edits survive a switch; a tab with unsaved edits shows a dot, and
 * leaving the song with any asks first.
 */
export function SongPage({ song, tab, postId, platforms, songs, onSongChange, onClose }: SongPageProps) {
  const navigate = useNavigate()
  const [posts, setPosts] = useState<Post[] | null>(null)
  const [settings, setSettings] = useState<SiteSettings | null>(null)
  const [connections, setConnections] = useState<Connection[]>([])
  const [error, setError] = useState<string | null>(null)
  const [addingLink, setAddingLink] = useState<LinkPlatformSpec | null>(null)

  // Unsaved edits per panel (the song's, each post's). The ref is read when a navigation is checked (it can happen in the same tick as a save).
  const [dirty, setDirty] = useState<Record<string, boolean>>({})
  const dirtyRef = useRef<Record<string, boolean>>({})
  const markDirty = useCallback((key: string, isDirty: boolean) => {
    if (Boolean(dirtyRef.current[key]) === isDirty) return
    dirtyRef.current = { ...dirtyRef.current, [key]: isDirty }
    setDirty(dirtyRef.current)
  }, [])
  // Bumped per panel by a refresh or a save: only those start again from what is saved.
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

  /** Platform → its posts, oldest first; platforms in the spec's order. */
  const byPlatform = useMemo(() => {
    const groups = new Map<string, Post[]>()
    for (const platform of ORDER) {
      const list = (posts ?? []).filter((post) => post.platform === platform)
      if (list.length > 0) groups.set(platform, list)
    }
    return groups
  }, [posts])
  const labels = useMemo(() => Object.fromEntries(platforms.map((platform) => [platform.id, platform.label])), [platforms])
  const connected = new Set(connections.map((connection) => connection.platform))
  const selected = tab && byPlatform.has(tab) ? tab : SITE_TAB
  const addable = DISTRIBUTION_PLATFORMS.filter((spec) => spec.status === 'available' && !byPlatform.has(spec.id))
  const addableLinks = LINK_PLATFORMS.filter((spec) => !byPlatform.has(spec.id))
  const path = (key: string, post?: string) => `/items/${song.id}/${key}${post ? `/${post}` : ''}`
  const platformLabel = (platform: string) => labels[platform] ?? platform
  const panelLabel = (key: string) => {
    if (key === SITE_TAB) return 'We Sang'
    const post = posts?.find((candidate) => candidate.id === key)
    if (!post) return key
    return `${platformLabel(post.platform)} ${postName(post, byPlatform.get(post.platform)?.indexOf(post) ?? 0)}`
  }
  /**
   * The song again after a link platform's page came in (+ Platform, the package's links): the server added the song's
   * link (site) too, and the We Sang form merges a new link in only from the song it is given — else its Save would drop it.
   */
  const refreshSong = () =>
    api
      .item(song.id)
      .then(onSongChange)
      .catch(() => undefined)
  const replacePost = (next: Post) => setPosts((current) => [...(current ?? []).filter((post) => post.id !== next.id), next].sort((a, b) => a.createdAt.localeCompare(b.createdAt)))

  /** A new draft on a platform, filled from the saved song (the master record), as Refresh drafts would. */
  async function newPost(platform: string) {
    try {
      const draft = settings
        ? assemblePost({ song: songForVideo(song, null), platform, settings, labels, currentOptions: null })
        : { title: '', description: '', tags: [], options: {} }
      const created = await api.createPost(song.id, platform, draft)
      replacePost(created)
      navigate(path(platform, created.id))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not add the post.')
    }
  }

  const dirtyMark = (isDirty: boolean | undefined) =>
    isDirty && (
      <>
        <span className="tab-dirty" aria-hidden="true">
          ●
        </span>
        <VisuallyHidden>(unsaved changes)</VisuallyHidden>
      </>
    )

  const statusMark = (post: Post) => (
    <span className="tab-status" data-status={post.status}>
      {linkPlatform(post.platform) && post.visibility === 'gone' ? '✕' : post.status === 'published' ? '✓' : post.status === 'sent' ? 'sent' : 'draft'}
    </span>
  )

  return (
    <section className="page song-page">
      <div className="song-heading">
        <h2 className="song-title">
          {/* The title switches to another song (asking first when something is unsaved). */}
          <MenuButton
            label={
              <>
                <Thumbnail src={smallCoverUrl(song)} />
                <TruncatedText>{titleOf(song)}</TruncatedText>
              </>
            }
            aria-label={`${titleOf(song)}: switch to another song`}
            className="song-switch"
            popoverClassName="song-switch-menu"
            search={{ label: 'Find a song', filter: titleMatches }}
            disabledKeys={[song.id]}
            onAction={(key) => navigate(`/items/${String(key)}`)}
          >
            {songs.map((other) => (
              <MenuItem key={other.id} id={other.id} textValue={titleOf(other)} className="song-switch-item">
                <SongSummary song={other} />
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
                for (const post of updated) markDirty(post.id, false)
                setPosts((current) => [...(current ?? []).filter((post) => !updated.some((next) => next.id === post.id)), ...updated].sort((a, b) => a.createdAt.localeCompare(b.createdAt)))
                bump(updated.map((post) => post.id))
                if (updated[0]) navigate(path(updated[0].platform, updated[0].id))
              }}
            />
          )}
          {posts?.some((post) => post.status === 'published' && !linkPlatform(post.platform)) && <SongStatsButton song={song} labels={labels} />}
          {addable.length + addableLinks.length > 0 && (
            <MenuButton
              label="+ Platform"
              aria-label="Prepare the song for another platform"
              onAction={(key) => {
                const link = linkPlatform(String(key))
                if (link) setAddingLink(link)
                else void newPost(String(key))
              }}
            >
              {addable.map((spec) => (
                <MenuItem key={spec.id} id={spec.id} textValue={spec.label}>
                  <BrandIcon brand={spec.id} /> {spec.label}
                  {!connected.has(spec.id) && ' (not connected)'}
                </MenuItem>
              ))}
              {addableLinks.map((spec) => (
                <MenuItem key={spec.id} id={spec.id} textValue={spec.label}>
                  <BrandIcon brand={spec.id} /> {spec.label} ({spec.multiple ? 'a post’s link' : 'a link'})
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
            {/* Icons only, each named by a tooltip (and for screen readers): the song's own record first, then the platforms. */}
            <Tab id={SITE_TAB} href={path(SITE_TAB)} tooltip="We Sang: the song">
              <Icon name="home" className="song-tab-icon" />
              <VisuallyHidden>We Sang</VisuallyHidden>
              {dirtyMark(dirty[SITE_TAB])}
            </Tab>
            {[...byPlatform].map(([platform, list]) => (
              <Tab key={platform} id={platform} href={path(platform)} tooltip={platformLabel(platform)}>
                <BrandIcon brand={platform} className="song-tab-icon" />
                <VisuallyHidden>{platformLabel(platform)}</VisuallyHidden>
                {list.length > 1 ? <span className="tab-status">{list.length}</span> : statusMark(list[0])}
                {dirtyMark(list.some((post) => dirty[post.id]))}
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
              onPostsChange={(changed) => {
                changed.forEach(replacePost)
                void refreshSong()
              }}
              onSaved={(saved) => {
                // Saved: stay on the song (Close leaves); the form starts again from what is saved.
                markDirty(SITE_TAB, false)
                onSongChange(saved)
                bump([SITE_TAB])
              }}
            />
          </TabPanel>
          {[...byPlatform].map(([platform, list]) => {
            // The post from the URL, else the newest.
            const current = list.find((post) => post.id === postId)?.id ?? list[list.length - 1].id
            const link = linkPlatform(platform)
            if (link?.multiple) {
              // Several posts (X): a tab each, as the platforms we publish to, and + for the next one.
              return (
                <TabPanel key={platform} id={platform} shouldForceMount>
                  <Tabs selectedKey={current}>
                    <div className="post-tabs-row">
                      <TabList aria-label={`${link.label} posts`} className="post-tabs">
                        {list.map((post, index) => (
                          <Tab key={post.id} id={post.id} href={path(platform, post.id)}>
                            <TruncatedText className="post-tab-name">{postName(post, index)}</TruncatedText>
                            {statusMark(post)}
                          </Tab>
                        ))}
                      </TabList>
                      <Button variant="secondary" onPress={() => setAddingLink(link)} aria-label={`Another ${link.label} post of this song`}>
                        + <BrandIcon brand={platform} /> {link.label} post
                      </Button>
                    </div>
                    {list.map((post) => (
                      <TabPanel key={post.id} id={post.id} shouldForceMount>
                        <LinkPanel
                          spec={link}
                          post={post}
                          isActive={selected === platform && current === post.id}
                          onPostChange={replacePost}
                          onRemoved={() => {
                            setPosts((all) => (all ?? []).filter((candidate) => candidate.id !== post.id))
                            void refreshSong()
                            navigate(path(list.length > 1 ? platform : SITE_TAB), { replace: true })
                          }}
                        />
                      </TabPanel>
                    ))}
                  </Tabs>
                </TabPanel>
              )
            }
            if (link) {
              return (
                <TabPanel key={platform} id={platform} shouldForceMount>
                  <LinkPanel
                    spec={link}
                    post={list[0]}
                    isActive={selected === platform}
                    onPostChange={replacePost}
                    onRemoved={() => {
                      setPosts((all) => (all ?? []).filter((candidate) => candidate.id !== list[0].id))
                      navigate(path(SITE_TAB), { replace: true })
                    }}
                  />
                </TabPanel>
              )
            }
            return (
              <TabPanel key={platform} id={platform} shouldForceMount>
                <Tabs selectedKey={current}>
                  <div className="post-tabs-row">
                    <TabList aria-label={`${platformLabel(platform)} posts`} className="post-tabs">
                      {list.map((post, index) => (
                        <Tab key={post.id} id={post.id} href={path(platform, post.id)}>
                          <TruncatedText className="post-tab-name">{postName(post, index)}</TruncatedText>
                          {statusMark(post)}
                          {dirtyMark(dirty[post.id])}
                        </Tab>
                      ))}
                    </TabList>
                    {/* Names its platform: a post on this one, not a new platform (that is "+ Platform"). */}
                    <Button variant="secondary" onPress={() => void newPost(platform)} aria-label={`Another ${platformLabel(platform)} post of this song`}>
                      + <BrandIcon brand={platform} /> {platformLabel(platform)} post
                    </Button>
                  </div>
                  {list.map((post) => (
                    <TabPanel key={post.id} id={post.id} shouldForceMount>
                      <PostPanel
                        // A new state from the server (published, a link) re-reads the fields.
                        key={`${post.id}-${post.status}-${versions[post.id] ?? 0}`}
                        song={song}
                        post={post}
                        songPosts={posts ?? []}
                        labels={labels}
                        settings={settings}
                        isConnected={connected.has(platform)}
                        isActive={selected === platform && current === post.id}
                        onDirtyChange={(value) => markDirty(post.id, value)}
                        onPostChange={replacePost}
                        onSongChange={onSongChange}
                        onRemoved={() => {
                          markDirty(post.id, false)
                          setPosts((all) => (all ?? []).filter((candidate) => candidate.id !== post.id))
                          const rest = list.filter((candidate) => candidate.id !== post.id)
                          navigate(rest.length > 0 ? path(platform, rest[rest.length - 1].id) : path(SITE_TAB), { replace: true })
                        }}
                      />
                    </TabPanel>
                  ))}
                </Tabs>
              </TabPanel>
            )
          })}
        </Tabs>
      )}

      {addingLink && (
        <LinkDialog
          spec={addingLink}
          title={addingLink.multiple ? `Add a ${addingLink.label} post` : `Add the ${addingLink.label} link`}
          withLabel={addingLink.multiple}
          isOpen
          onOpenChange={(isOpen) => !isOpen && setAddingLink(null)}
          guess={addingLink.songPages ? () => api.guessLink(song.id, addingLink.id) : undefined}
          onSave={async (url, label) => {
            const created = await api.addLink(song.id, addingLink.id, url, addingLink.multiple ? label : undefined)
            replacePost(created)
            void refreshSong()
            navigate(path(addingLink.id, created.id))
          }}
        />
      )}

      <UnsavedGuard
        unsaved={() =>
          Object.entries(dirtyRef.current)
            .filter(([, value]) => value)
            .map(([key]) => panelLabel(key))
        }
        subject={`“${titleOf(song)}”`}
        stays={(next) => next.pathname.startsWith(`/items/${song.id}`)}
      />
    </section>
  )
}
