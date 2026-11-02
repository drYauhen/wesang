import { Hono } from 'hono'
import { settingsFromRows, type DriveStatus, type ErrorResponse } from '@wesang/shared'
import type { AccessVariables } from '../access.ts'
import { DriveError, DriveNotConfiguredError, rootFolders, serviceAccount } from './google-drive.ts'
import { writeSongsRegistry } from './songs-registry.ts'

export const drive = new Hono<{ Bindings: Env; Variables: AccessVariables }>()

async function rootId(db: D1Database) {
  const { results } = await db.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>()
  return settingsFromRows(results).driveRootFolder
}

/** Writes `_WeSang/songs.json` now (also once a day, after the HyperFollow pages): only when what it says changed. */
drive.post('/songs-registry', async (c) => {
  try {
    return c.json(await writeSongsRegistry(c.env))
  } catch (error) {
    return c.json<ErrorResponse>({ error: error instanceof Error ? error.message : String(error) }, error instanceof DriveNotConfiguredError ? 412 : 502)
  }
})

/** What Settings shows: the service account to share with, the root folder and whether it can be read. */
drive.get('/status', async (c) => {
  const account = serviceAccount(c.env)
  const root = await rootId(c.env.DB)
  const status: DriveStatus = { serviceAccountEmail: account?.client_email ?? null, rootFolderId: root, root: null, folderCount: null, error: null }
  if (!account) status.error = 'The GOOGLE_DRIVE_SERVICE_ACCOUNT secret is missing on the admin Worker.'
  else if (!root) status.error = 'Set the root folder (⚙).'
  else {
    try {
      const { root: folder, folders } = await rootFolders(c.env, root)
      status.root = { id: folder.id, name: folder.name }
      status.folderCount = folders.length
    } catch (error) {
      status.error =
        error instanceof DriveError && /not shared|not found/i.test(error.message)
          ? `No access to the folder: share it with ${account.client_email} (Viewer).`
          : error instanceof Error
            ? error.message
            : String(error)
    }
  }
  return c.json<{ status: DriveStatus }>({ status })
})

/** The songs' folders: the root folder's direct subfolders. */
drive.get('/folders', async (c) => {
  const root = await rootId(c.env.DB)
  if (!root) return c.json<ErrorResponse>({ error: 'Set the Google Drive root folder in Settings first.' }, 412)
  try {
    const { folders } = await rootFolders(c.env, root)
    return c.json({ folders })
  } catch (error) {
    const status = error instanceof DriveNotConfiguredError ? 412 : 502
    return c.json<ErrorResponse>({ error: error instanceof Error ? error.message : String(error) }, status)
  }
})
