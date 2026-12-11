import { createLocalBackend } from './local'
import type { Backend } from './types'

export type BackendStatus =
  | { kind: 'supabase' }
  | { kind: 'local'; reason: 'forced' | 'not_configured' | 'auth' | 'schema' | 'network'; message?: string }

/**
 * Single backend instance for the app (live binding — reassigned by initBackend).
 * Supabase is used when configured and its schema is applied; otherwise the app
 * stays fully functional on the local adapter and explains why.
 *
 * Outside Figma Make, configure via VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
 * (VITE_BACKEND=local forces the local adapter).
 */
export let backend: Backend = createLocalBackend()
export let backendStatus: BackendStatus = { kind: 'local', reason: 'not_configured' }

let initPromise: Promise<BackendStatus> | null = null

export function initBackend(): Promise<BackendStatus> {
  initPromise ??= (async () => {
    const env = import.meta.env
    if (env.VITE_BACKEND === 'local') return (backendStatus = { kind: 'local', reason: 'forced' })
    const url = env.VITE_SUPABASE_URL as string | undefined
    const key = env.VITE_SUPABASE_ANON_KEY as string | undefined
    if (!url || !key) return backendStatus
    try {
      const { createSupabaseBackend } = await import('./supabase')
      backend = await createSupabaseBackend(url, key)
      return (backendStatus = { kind: 'supabase' })
    } catch (error) {
      const reason = (error as { reason?: 'auth' | 'schema' | 'network' }).reason ?? 'network'
      console.warn('[octopus-poker] Supabase unavailable, using local mode:', (error as Error).message)
      return (backendStatus = { kind: 'local', reason, message: (error as Error).message })
    }
  })()
  return initPromise
}

export { BackendError } from './types'
export type { Backend } from './types'
