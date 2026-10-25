import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { BrandIcon, MenuButton, MenuItem, Tab, TabList, TabPanel, Tabs } from '@wesang/ui'
import { DISTRIBUTION_PLATFORMS, type Connection, type Post, type SiteSettings } from '@wesang/shared'
import { api, type AdminItem, type Platform } from './api'
import { ItemEditor } from './ItemEditor'
import { PostPanel, type TextSource } from './PostPanel'

/** Tab of the song's own record: how it shows on the We Sang site. */
const SITE_TAB = 'site'

const ORDER = DISTRIBUTION_PLATFORMS.map((spec) => spec.id)

interface SongPageProps {
  song: AdminItem
  /** Selected tab from the URL; undefined = the first post (YouTube first), else the site. */
  tab: string | undefined
  platforms: Platform[]
  onSongChange: (song: AdminItem) => void
  onClose: () => void
}

/**
 * The song editor: one tab per platform the song is on (or prepared for),
 * then the We Sang site tab, and "+ Platform" to prepare another one.
 */
export function SongPage({ song, tab, platforms, onSongChange, onClose }: SongPageProps) {
  const navigate = useNavigate()
  const [posts, setPosts] = useState<Post[] | null>(null)
  const [settings, setSettings] = useState<SiteSettings | null>(null)
  const [connections, setConnections] = useState<Connection[]>([])
  const [error, setError] = useState<string | null>(null)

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
  const selected = tab && (tab === SITE_TAB || sorted.some((post) => post.platform === tab)) ? tab : (sorted[0]?.platform ?? SITE_TAB)
  const addable = DISTRIBUTION_PLATFORMS.filter((spec) => spec.status === 'available' && !sorted.some((post) => post.platform === spec.id))
  const path = (key: string) => `/items/${song.id}/${key}`

  const sources = (except: string): TextSource[] => [
    ...sorted
      .filter((post) => post.platform !== except && (post.title || post.description || post.tags.length > 0))
      .map((post) => ({
        id: post.platform,
        label: labels[post.platform] ?? post.platform,
        title: post.title || song.title,
        description: post.description,
        tags: post.tags,
      })),
    { id: SITE_TAB, label: 'We Sang (the song)', title: song.title, description: song.description ?? '', tags: song.tags },
  ]

  const replacePost = (next: Post) =>
    setPosts((current) => [...(current ?? []).filter((post) => post.platform !== next.platform), next])

  async function addPlatform(platform: string) {
    try {
      // An empty draft; "Copy from" fills it.
      replacePost(await api.savePost(song.id, platform, { title: '', description: '', tags: [], options: {} }))
      navigate(path(platform))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not add the platform.')
    }
  }

  return (
    <section className="page song-page">
      <div className="song-heading">
        <h2 className="song-title">{song.title}</h2>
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
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}

      {posts && (
        <Tabs selectedKey={selected}>
          <TabList aria-label="Platform">
            {sorted.map((post) => (
              <Tab key={post.platform} id={post.platform} href={path(post.platform)}>
                <BrandIcon brand={post.platform} /> {labels[post.platform] ?? post.platform}
                <span className="tab-status" data-status={post.status}>
                  {post.status === 'published' ? '✓' : post.status === 'sent' ? 'sent' : 'draft'}
                </span>
              </Tab>
            ))}
            <Tab id={SITE_TAB} href={path(SITE_TAB)}>
              We Sang
            </Tab>
          </TabList>

          {sorted.map((post) => (
            <TabPanel key={post.platform} id={post.platform}>
              <PostPanel
                // A new state from the server (published, a link) re-reads the fields.
                key={`${post.platform}-${post.status}`}
                song={song}
                post={post}
                sources={sources(post.platform)}
                labels={labels}
                settings={settings}
                isConnected={connected.has(post.platform)}
                onPostChange={replacePost}
                onSongChange={onSongChange}
                onRemoved={() => {
                  setPosts((current) => (current ?? []).filter((candidate) => candidate.platform !== post.platform))
                  navigate(path(SITE_TAB), { replace: true })
                }}
              />
            </TabPanel>
          ))}
          <TabPanel id={SITE_TAB}>
            <ItemEditor
              showHeading={false}
              item={song}
              defaultKind="song"
              platforms={platforms}
              onCancel={onClose}
              onItemChange={onSongChange}
              onSaved={(saved) => {
                onSongChange(saved)
                onClose()
              }}
            />
          </TabPanel>
        </Tabs>
      )}
    </section>
  )
}
