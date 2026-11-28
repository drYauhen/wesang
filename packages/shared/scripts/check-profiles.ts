// npm run profiles:check — the folder profiles registry is one the app can follow: every field there with a value the
// app knows, ids unique and stable-looking, the default present, the platforms real, and no profile contradicting
// itself (music that is never released cannot expect a release; a release page cannot apply without a release; a
// release needs its cover).
// The JSON Schema checks the shape in the editor; this checks it against the app.

import { DISTRIBUTION_PLATFORMS } from '../src/distribute.ts'
import { LINK_PLATFORMS } from '../src/links.ts'
import { PROFILE_LEADS, PROFILE_MUSIC, PROFILE_REGISTRY, PROFILE_RELEASES, PROFILE_COVERS } from '../src/profiles.ts'

const problems: string[] = []
const platforms = new Set([...DISTRIBUTION_PLATFORMS.map((spec) => spec.id), ...LINK_PLATFORMS.map((spec) => spec.id)])
/** Link platforms that only exist for a released song. */
const RELEASE_PAGES = ['hyperfollow']
const FIELDS = ['id', 'name', 'when', 'lead', 'music', 'release', 'cover', 'platformsOff', 'writing']

const registry = PROFILE_REGISTRY as unknown as Record<string, unknown>
for (const key of Object.keys(registry)) if (!['$schema', 'version', 'default', 'profiles'].includes(key)) problems.push(`unknown field "${key}"`)
if (PROFILE_REGISTRY.version !== 1) problems.push('version 1 expected')
const ids = new Set<string>()
for (const [index, profile] of PROFILE_REGISTRY.profiles.entries()) {
  const at = profile.id || `profiles[${index}]`
  for (const key of Object.keys(profile)) if (!FIELDS.includes(key)) problems.push(`${at}: unknown field "${key}"`)
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(profile.id ?? '')) problems.push(`${at}: id must be a slug`)
  if (ids.has(profile.id)) problems.push(`${at}: id used twice`)
  ids.add(profile.id)
  if (!profile.name?.trim()) problems.push(`${at}: name missing`)
  if (!profile.when?.trim()) problems.push(`${at}: when missing`)
  if (!PROFILE_LEADS.includes(profile.lead)) problems.push(`${at}: lead "${profile.lead}" (${PROFILE_LEADS.join(' / ')})`)
  if (!PROFILE_MUSIC.includes(profile.music)) problems.push(`${at}: music "${profile.music}" (${PROFILE_MUSIC.join(' / ')})`)
  if (!PROFILE_RELEASES.includes(profile.release)) problems.push(`${at}: release "${profile.release}" (${PROFILE_RELEASES.join(' / ')})`)
  if (!PROFILE_COVERS.includes(profile.cover)) problems.push(`${at}: cover "${profile.cover}" (${PROFILE_COVERS.join(' / ')})`)
  if (!Array.isArray(profile.platformsOff)) problems.push(`${at}: platformsOff must be a list`)
  else for (const id of profile.platformsOff) if (!platforms.has(id)) problems.push(`${at}: unknown platform "${id}"`)
  for (const key of ['description', 'tags', 'hooks'] as const) if (!profile.writing?.[key]?.trim()) problems.push(`${at}: writing.${key} missing`)
  // Contradictions.
  if (profile.music !== 'song' && profile.release === 'expected') problems.push(`${at}: music "${profile.music}" is never released, so release must be "never"`)
  if (profile.release === 'expected' && profile.cover !== 'expected') problems.push(`${at}: a release needs its art, so cover must be "expected"`)
  if (profile.release === 'never') for (const page of RELEASE_PAGES) if (!profile.platformsOff?.includes(page)) problems.push(`${at}: no release, so ${page} (a release page) must be in platformsOff`)
  if (profile.music === 'none' && !profile.platformsOff?.includes('soundcloud')) problems.push(`${at}: no music, so soundcloud must be in platformsOff`)
}
if (!ids.has(PROFILE_REGISTRY.default)) problems.push(`default "${PROFILE_REGISTRY.default}" is not a profile`)
const fallback = PROFILE_REGISTRY.profiles.find((profile) => profile.id === PROFILE_REGISTRY.default)
if (fallback && (fallback.lead !== 'song' || fallback.release !== 'expected' || fallback.cover !== 'expected' || fallback.platformsOff.length > 0)) problems.push('the default profile must behave as every song did before profiles: lead song, release expected, cover expected, no platform off')

if (problems.length > 0) {
  console.error(problems.map((problem) => `✖ ${problem}`).join('\n'))
  process.exit(1)
}
console.log(`Profiles OK: ${[...ids].join(', ')} (default ${PROFILE_REGISTRY.default})`)
