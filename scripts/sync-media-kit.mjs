// Copies the media kit (media-kit/ + the package schema) into the Drive root folder (WeSang_Media)
// through Google Drive for desktop. Writes only files that changed, in place (they keep their
// Drive file ids); never deletes — files in _WeSang/ that the kit no longer has are listed
// (except _WeSang/images/: Eugene's own identity images, not part of the kit).
//   npm run media-kit:sync [-- --dry-run]
// The root: $WESANG_MEDIA, else the one ~/Library/CloudStorage/GoogleDrive-*/My Drive/WeSang_Media.
import { existsSync, readdirSync } from 'node:fs'
import { copyFile, mkdir, readFile, readdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, relative } from 'node:path'

const repo = join(import.meta.dirname, '..')
const kit = join(repo, 'media-kit')
const extra = { '_WeSang/schema/song-package.schema.json': join(repo, 'packages/shared/src/package/song-package.schema.json') }
const dryRun = process.argv.includes('--dry-run')

function findRoot() {
  if (process.env.WESANG_MEDIA) return process.env.WESANG_MEDIA
  const cloud = join(homedir(), 'Library/CloudStorage')
  const found = existsSync(cloud)
    ? readdirSync(cloud)
        .filter((name) => name.startsWith('GoogleDrive-'))
        .map((name) => join(cloud, name, 'My Drive/WeSang_Media'))
        .filter((path) => existsSync(path))
    : []
  if (found.length !== 1) throw new Error(`Found ${found.length} WeSang_Media folders under ${cloud}; set WESANG_MEDIA.`)
  return found[0]
}

async function files(dir) {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true })
  return entries.filter((entry) => entry.isFile() && entry.name !== '.DS_Store').map((entry) => join(entry.parentPath, entry.name))
}

const root = findRoot()
const sources = Object.fromEntries((await files(kit)).map((path) => [relative(kit, path), path]))
Object.assign(sources, extra)

for (const [path, source] of Object.entries(sources)) {
  const target = join(root, path)
  const next = await readFile(source)
  const current = existsSync(target) ? await readFile(target) : null
  if (current?.equals(next)) continue
  console.log(`${current ? 'update' : 'create'} ${path}`)
  if (dryRun) continue
  await mkdir(dirname(target), { recursive: true })
  await copyFile(source, target)
}

const stray = existsSync(join(root, '_WeSang')) ? (await files(join(root, '_WeSang'))).map((path) => relative(root, path)).filter((path) => !(path in sources) && !path.startsWith('_WeSang/images/')) : []
for (const path of stray) console.log(`not in the kit (left as is): ${path}`)
console.log(`${dryRun ? 'Dry run: ' : ''}${root}`)
