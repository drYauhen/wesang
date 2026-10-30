import { useEffect, useState } from 'react'
import { BrandIcon, Button, DialogTrigger, IconButton, LinkButton, MenuItem, Modal, MoreMenu, SortableList } from '@wesang/ui'
import { distributionPlatform, type Connection, type SiteSettings } from '@wesang/shared'
import { api, type Platform } from './api'
import { ConfirmModal } from './ConfirmModal'
import { PlatformSettingsDialog } from './PlatformSettingsDialog'
import { RequirementsTable } from './RequirementsTable'
import { PLATFORMS_WITH_SETTINGS } from './platformSettings'

const RESULT_TEXT: Record<string, string> = {
  youtube: 'YouTube connected.',
  'error:access_denied': 'Google sign-in was cancelled.',
  'error:state': 'The sign-in expired or came from elsewhere. Try again.',
  'error:no-refresh-token': 'Google gave no long-lived access. Remove the app at myaccount.google.com/permissions and connect again.',
  'error:missing-client': 'GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET secrets are missing on the admin Worker.',
  'error:token': 'Google refused the sign-in code. Check the OAuth client settings.',
  'error:no-channel': 'That Google sign-in has no YouTube channel. Connect again and choose the We Sang channel.',
  tiktok: 'TikTok connected.',
  'error:tiktok:access_denied': 'TikTok sign-in was cancelled.',
  'error:tiktok:state': 'The sign-in expired or came from elsewhere. Try again.',
  'error:tiktok:missing-client': 'TIKTOK_CLIENT_KEY / TIKTOK_CLIENT_SECRET secrets are missing on the admin Worker.',
  instagram: 'Instagram connected.',
  'error:instagram:user_denied': 'Instagram sign-in was cancelled.',
  'error:instagram:state': 'The sign-in expired or came from elsewhere. Try again.',
  'error:instagram:missing-client': 'INSTAGRAM_APP_ID / INSTAGRAM_APP_SECRET secrets are missing on the admin Worker.',
  'error:instagram:token':
    'Instagram refused the sign-in. Check the app id / secret and the redirect URI; in development mode the account must be an accepted Instagram tester.',
  facebook: 'Facebook connected.',
  'error:facebook:access_denied': 'Facebook sign-in was cancelled.',
  'error:facebook:user_denied': 'Facebook sign-in was cancelled.',
  'error:facebook:state': 'The sign-in expired or came from elsewhere. Try again.',
  'error:facebook:missing-client': 'FACEBOOK_APP_SECRET (secret) or FACEBOOK_APP_ID / FACEBOOK_CONFIG_ID (vars) are missing on the admin Worker.',
  'error:facebook:token': 'Facebook refused the sign-in code. Check the app secret and the redirect URI of the Facebook Login configuration.',
  'error:facebook:choose-page': 'That sign-in manages several Pages: set the project Page in Facebook ⚙ first, then connect again.',
  'error:facebook:no-pages': 'No Page came with that sign-in. Connect again and tick the We Sang Page in Facebook’s dialog.',
  'error:tiktok:token': 'TikTok refused the sign-in code. Check the app keys and the redirect URI (sandbox: the account must be a target user).',
}

function resultText(result: string): string {
  // error:wrong-channel:<the channel that signed in>
  if (result.startsWith('error:wrong-channel:')) {
    return `That sign-in is the YouTube channel “${result.slice('error:wrong-channel:'.length)}”, not the project's channel (Settings → Platforms → YouTube ⚙). Nothing was changed. Connect again and choose the We Sang channel in Google's chooser.`
  }
  // error:wrong-account:<the account that signed in> (Instagram, TikTok)
  if (result.startsWith('error:wrong-account:')) {
    return `That sign-in is the account “${result.slice('error:wrong-account:'.length)}”, not the project's account (⚙ of the platform below). Nothing was changed. Connect again with the We Sang account.`
  }
  // error:facebook:no-page:<the project Page>
  if (result.startsWith('error:facebook:no-page:')) {
    return `The Page “${result.slice('error:facebook:no-page:'.length)}” (Facebook ⚙) did not come with that sign-in, or you do not manage it. Connect again and tick it in Facebook’s dialog.`
  }
  return RESULT_TEXT[result] ?? `Could not connect (${result}).`
}

interface PlatformsBlockProps {
  platforms: Platform[]
  onPlatformsChange: (platforms: Platform[]) => void
  /** OAuth callback result from /settings?connect=… */
  connectResult: string | null
  /** For the platforms' own settings (⚙). */
  settings: SiteSettings | null
  onSettingsChange: (settings: SiteSettings) => void
}

/**
 * Settings block: every platform in one list. Its order is the global priority
 * (the first platform a song links to is its default button on the site); the
 * platforms the admin publishes to carry their connection here as well.
 */
export function PlatformsBlock({ platforms, onPlatformsChange, connectResult, settings, onSettingsChange }: PlatformsBlockProps) {
  const [connections, setConnections] = useState<Connection[] | null>(null)
  const [message, setMessage] = useState<string | null>(connectResult ? resultText(connectResult) : null)
  // The platform asked about stays while the modal closes.
  const [disconnecting, setDisconnecting] = useState<Platform | null>(null)
  const [isDisconnecting, setIsDisconnecting] = useState(false)

  useEffect(() => {
    api
      .connections()
      .then(setConnections)
      .catch((error: Error) => setMessage(error.message))
  }, [])

  const labels = Object.fromEntries(platforms.map((platform) => [platform.id, platform.label]))

  async function reorder(next: Platform[]) {
    const previous = platforms
    onPlatformsChange(next.map((platform, sortOrder) => ({ ...platform, sortOrder })))
    try {
      await api.reorderPlatforms(next.map((platform) => platform.id))
    } catch {
      onPlatformsChange(previous)
      setMessage('Could not save the new order.')
    }
  }

  async function disconnect(platform: string) {
    try {
      await api.disconnect(platform)
      setConnections((current) => current?.filter((connection) => connection.platform !== platform) ?? null)
      setMessage('Disconnected.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not disconnect.')
    }
  }

  return (
    <>
      <div className="settings-heading-row">
        <h2 className="settings-heading">Platforms</h2>
        <DialogTrigger>
          <Button variant="secondary">Requirements</Button>
          <Modal title="Platform requirements" size="lg">
            {({ close }) => (
              <>
                <RequirementsTable />
                <div className="editor-actions">
                  <Button variant="secondary" onPress={close}>
                    Close
                  </Button>
                </div>
              </>
            )}
          </Modal>
        </DialogTrigger>
      </div>
      <p className="editor-hint">
        Drag to set the priority: the first platform a song links to is its default button on the site. The ones the admin
        publishes to are connected here.
      </p>
      {message && (
        <p className="editor-hint" role="status">
          {message}
        </p>
      )}
      <SortableList
        className="platform-order"
        aria-label="Platforms"
        items={platforms}
        // The rows show the connections, which arrive after the list.
        dependencies={[connections, settings]}
        getTextValue={(platform) => platform.label}
        onReorder={reorder}
      >
        {(platform) => {
          const spec = distributionPlatform(platform.id)
          const connection = connections?.find((candidate) => candidate.platform === platform.id)
          return (
            <>
              <BrandIcon brand={platform.id} />
              <span className="row-title">{platform.label}</span>
              {spec && (
                <span className="platform-connection">
                  <span className="editor-hint">
                    {spec.status === 'planned'
                      ? 'Publishing planned'
                      : connections === null
                        ? '…'
                        : connection
                        ? `Connected${connection.accountName ? ` as ${connection.accountName}` : ''}`
                        : 'Not connected'}
                  </span>
                  {spec.status === 'available' &&
                    connections &&
                    (connection ? (
                      <MoreMenu
                        aria-label={`${platform.label} connection actions`}
                        onAction={(key) => {
                          if (key !== 'disconnect') return
                          setDisconnecting(platform)
                          setIsDisconnecting(true)
                        }}
                      >
                        <MenuItem id="disconnect" textValue="Disconnect" isDanger>
                          Disconnect…
                        </MenuItem>
                      </MoreMenu>
                    ) : (
                      // Full page navigation: the OAuth flow leaves the app and comes back.
                      <LinkButton variant="secondary" href={`/api/oauth/${spec.oauth}/start`} aria-label={`Connect ${platform.label}`}>
                        Connect
                      </LinkButton>
                    ))}
                </span>
              )}
              {PLATFORMS_WITH_SETTINGS.has(platform.id) && settings && (
                <DialogTrigger>
                  <IconButton aria-label={`${platform.label} settings`}>
                    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                      <path
                        d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm7.4-2.5a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.4 7.4 0 0 0-1.7-1L15 3.5h-4l-.3 2.5a7.4 7.4 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.4 7.4 0 0 0 1.7 1l.3 2.5h4l.3-2.5a7.4 7.4 0 0 0 1.7-1l2.4 1 2-3.4-2-1.6Z"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </IconButton>
                  <Modal title={`${platform.label} settings`}>
                    {({ close }) => (
                      <PlatformSettingsDialog platform={platform.id} settings={settings} labels={labels} onSaved={onSettingsChange} close={close} />
                    )}
                  </Modal>
                </DialogTrigger>
              )}
            </>
          )
        }}
      </SortableList>

      <ConfirmModal
        title={`Disconnect ${disconnecting?.label ?? ''}?`}
        isOpen={isDisconnecting}
        onOpenChange={setIsDisconnecting}
        action="Disconnect"
        onConfirm={() => disconnecting && void disconnect(disconnecting.id)}
      >
        The admin’s access is revoked: no publishing there, and no checks or statistics that need the account, until you connect again. What is already on{' '}
        {disconnecting?.label} stays.
      </ConfirmModal>
    </>
  )
}
