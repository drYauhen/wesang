// Folder profiles (docs/profiles.md): what a folder — a song's package — is, and what follows from it. A registry that
// is part of the app (profiles/profiles.json, checked by `npm run profiles:check`), synced to Drive for the agents,
// read-only there. A package names its profile in song.profile; none = the registry's default. The app stores it on
// the song; which behaviours follow it is built area by area (brief 2026-11-27-media-kits).

import registry from './profiles/profiles.json' with { type: 'json' }

export const PROFILE_LEADS = ['song', 'video'] as const
export const PROFILE_MUSIC = ['song', 'score', 'none'] as const
export const PROFILE_RELEASES = ['expected', 'never'] as const
export const PROFILE_COVERS = ['expected', 'thumb', 'none'] as const

export interface FolderProfile {
  id: string
  name: string
  /** When to choose it. */
  when: string
  /** What the texts, tags and hooks describe. */
  lead: (typeof PROFILE_LEADS)[number]
  music: (typeof PROFILE_MUSIC)[number]
  release: (typeof PROFILE_RELEASES)[number]
  /** The folder's square picture: expected = a [Cover], the release's art; thumb = a [Cover, Thumb], only the app's thumbnail, desirable; none = no square picture. Video covers stay optional either way. */
  cover: (typeof PROFILE_COVERS)[number]
  /** Platform ids that do not apply. */
  platformsOff: string[]
  /** Rules for the agent writing the package. */
  writing: { description: string; tags: string; hooks: string }
}

export interface ProfileRegistry {
  version: 1
  default: string
  profiles: FolderProfile[]
}

export const PROFILE_REGISTRY = registry as ProfileRegistry
export const DEFAULT_PROFILE = PROFILE_REGISTRY.default

export const folderProfile = (id: string | null | undefined): FolderProfile | undefined => PROFILE_REGISTRY.profiles.find((profile) => profile.id === (id || DEFAULT_PROFILE))

/** A folder's profile id as stored (null = the default). */
export const profileIdOf = (id: string | null | undefined) => id || DEFAULT_PROFILE

export const isProfileId = (value: unknown): value is string => typeof value === 'string' && PROFILE_REGISTRY.profiles.some((profile) => profile.id === value)

/** Why a profile id cannot be taken (null = it can). */
export const profileError = (value: unknown): string | null =>
  isProfileId(value) ? null : `Not a profile of the registry (${PROFILE_REGISTRY.profiles.map((profile) => profile.id).join(', ')}).`
