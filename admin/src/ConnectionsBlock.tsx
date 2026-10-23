import { useEffect, useState } from 'react'
import { BrandIcon, Button, LinkButton } from '@wesang/ui'
import { DISTRIBUTION_PLATFORMS, type Connection } from '@wesang/shared'
import { api } from './api'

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
  'error:tiktok:token': 'TikTok refused the sign-in code. Check the app keys and the redirect URI (sandbox: the account must be a target user).',
}

function resultText(result: string): string {
  // error:wrong-channel:<the channel that signed in>
  if (result.startsWith('error:wrong-channel:')) {
    return `That sign-in is the YouTube channel “${result.slice('error:wrong-channel:'.length)}”, not the project's channel (Settings → YouTube import). Nothing was changed. Connect again and choose the We Sang channel in Google's chooser.`
  }
  return RESULT_TEXT[result] ?? `Could not connect (${result}).`
}

/** Accounts the song tabs publish to. */
export function ConnectionsBlock({ connectResult }: { connectResult: string | null }) {
  const [connections, setConnections] = useState<Connection[] | null>(null)
  const [message, setMessage] = useState<string | null>(connectResult ? resultText(connectResult) : null)

  useEffect(() => {
    api
      .connections()
      .then(setConnections)
      .catch((error: Error) => setMessage(error.message))
  }, [])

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
      <h2 className="settings-heading">Connected accounts</h2>
      <p className="editor-hint">Used by Distribute to create videos on the platforms.</p>
      <ul className="connections">
        {DISTRIBUTION_PLATFORMS.map((platform) => {
          const connection = connections?.find((candidate) => candidate.platform === platform.id)
          return (
            <li key={platform.id} data-planned={platform.status === 'planned' ? '' : undefined}>
              <BrandIcon brand={platform.id} />
              <span className="row-title">{platform.label}</span>
              <span className="editor-hint">
                {platform.status === 'planned'
                  ? 'Planned'
                  : connection
                    ? `Connected${connection.accountName ? ` as ${connection.accountName}` : ''}`
                    : 'Not connected'}
              </span>
              {platform.status === 'available' &&
                connections &&
                (connection ? (
                  <Button variant="secondary" onPress={() => disconnect(platform.id)}>
                    Disconnect
                  </Button>
                ) : (
                  // Full page navigation: the OAuth flow leaves the app and comes back.
                  <LinkButton variant="secondary" href={`/api/oauth/${platform.oauth}/start`}>
                    Connect
                  </LinkButton>
                ))}
            </li>
          )
        })}
      </ul>
      {message && (
        <p className="editor-hint" role="status">
          {message}
        </p>
      )}
    </>
  )
}
