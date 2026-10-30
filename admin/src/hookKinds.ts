import { useEffect, useState } from 'react'
import type { HookKind, SongHook } from '@wesang/shared'
import { api } from './api'

/** The library's hook kinds, read once per visit (null while loading or when Drive cannot be read). */
let kindsRequest: Promise<{ kinds: HookKind[] | null; error?: string }> | null = null
export function useHookKinds() {
  const [result, setResult] = useState<{ kinds: HookKind[] | null; error?: string } | null>(null)
  useEffect(() => {
    let alive = true
    kindsRequest ??= api.hookKinds().catch((cause: Error) => {
      kindsRequest = null
      return { kinds: null, error: cause.message }
    })
    void kindsRequest.then((loaded) => alive && setResult(loaded))
    return () => {
      alive = false
    }
  }, [])
  return result
}

/** A hook as the admin shows it: "Story: she's not answering, for a reason". */
export const hookLabel = (hook: SongHook, kinds: HookKind[] | null) => `${kinds?.find((kind) => kind.id === hook.kind)?.name ?? hook.kind}: ${hook.text}`
