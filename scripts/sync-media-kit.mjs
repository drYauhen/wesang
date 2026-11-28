// Copies the app's part of the media library — media-kit/app/ + the package and tag library schemas, the folder profiles — into
// WeSang_Media/_WeSang/app/ through Google Drive for desktop. Writes nothing outside that folder:
// the rest of _WeSang/ and the root README are the library's own, edited in place.
// Writes only files that changed, in place (they keep their Drive file ids); never deletes.
// A file changed on Drive since the last sync (its hash differs from .sync-manifest.json) is a
// conflict: left as it is and reported; --force overwrites it.
//   npm run media-kit:sync [-- --dry-run] [-- --force]
// The root: $WESANG_MEDIA, else the one ~/Library/CloudStorage/GoogleDrive-*/My Drive/WeSang_Media.
import { createHash } from 'node:crypto'
import { existsSync, readdirSync } from 'node:fs'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, relative } from 'node:path'

const repo = join(import.meta.dirname, '..')
const kit = join(repo, 'media-kit/app')
const extra = {
  'song-package.schema.json': join(repo, 'packages/shared/src/package/song-package.schema.json'),
  'tag-library.schema.json': join(repo, 'packages/shared/src/tag-library.schema.json'),
  'profiles.json': join(repo, 'packages/shared/src/profiles/profiles.json'),
  'profile-registry.schema.json': join(repo, 'packages/shared/src/profiles/profile-registry.schema.json'),
}
const MANIFEST = '.sync-manifest.json'
const dryRun = process.argv.includes('--dry-run')
const force = process.argv.includes('--force')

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

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')

const target = join(findRoot(), '_WeSang/app')
const sources = Object.fromEntries((await files(kit)).map((path) => [relative(kit, path), path]))
Object.assign(sources, extra)

const manifestPath = join(target, MANIFEST)
/** path → hash of what the last sync wrote. */
const manifest = existsSync(manifestPath) ? JSON.parse(await readFile(manifestPath, 'utf8')) : {}
let conflicts = 0

for (const [path, source] of Object.entries(sources)) {
  const file = join(target, path)
  const next = await readFile(source)
  const current = existsSync(file) ? await readFile(file) : null
  if (current?.equals(next)) {
    manifest[path] = hash(next)
    continue
  }
  if (current && manifest[path] !== hash(current) && !force) {
    console.log(`CONFLICT ${path}: changed on Drive since the last sync — left as is (--force overwrites)`)
    conflicts++
    continue
  }
  console.log(`${current ? 'update' : 'create'} ${path}`)
  if (dryRun) continue
  await mkdir(join(file, '..'), { recursive: true })
  await writeFile(file, next)
  manifest[path] = hash(next)
}

const stray = existsSync(target) ? (await files(target)).map((path) => relative(target, path)).filter((path) => path !== MANIFEST && !(path in sources)) : []
for (const path of stray) console.log(`not in the repo (left as is): ${path}`)
if (!dryRun) {
  await mkdir(target, { recursive: true })
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
}
console.log(`${dryRun ? 'Dry run: ' : ''}${target}${conflicts ? ` — ${conflicts} conflict(s)` : ''}`)
if (conflicts) process.exitCode = 1
