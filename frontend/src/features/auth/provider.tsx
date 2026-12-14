import { useCallback, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { AuthContext, type AuthContextValue } from './context'
import { getSupabase } from './supabase'
import { isProfile, type Profile } from './types'
import { ApiError, requestJson } from '@/shared/api/client'

type Resolution = {
  key: string
  profile: Profile | null
  status: 'authenticated' | 'anonymous' | 'blocked' | 'error'
  message: string | null
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [initialized, setInitialized] = useState(false)
  const [startupError, setStartupError] = useState<string | null>(null)
  const [recovery, setRecovery] = useState(false)
  const [revision, setRevision] = useState(0)
  const [resolution, setResolution] = useState<Resolution | null>(null)
  const token = session?.access_token
  const key = `${token ?? ''}:${revision}`
  const refreshProfile = useCallback(() => {
    if (startupError) window.location.reload()
    else setRevision((value) => value + 1)
  }, [startupError])

  useEffect(() => {
    let active = true
    let hadEvent = false
    let unsubscribe: (() => void) | undefined
    void Promise.resolve()
      .then(() => {
        if (!active) return
        const supabase = getSupabase()
        const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
          if (!active) return
          hadEvent = true
          setSession(nextSession)
          setStartupError(null)
          setInitialized(true)
          if (event === 'PASSWORD_RECOVERY') setRecovery(true)
          if (event === 'SIGNED_OUT') setRecovery(false)
          // Do not await Supabase operations inside onAuthStateChange (SDK lock).
        })
        unsubscribe = () => data.subscription.unsubscribe()
        return supabase.auth.getSession().then(({ data, error }) => {
          if (!active || hadEvent) return
          if (error) setStartupError('Không thể khôi phục phiên. Vui lòng đăng nhập lại.')
          setSession(data.session)
          setInitialized(true)
        })
      })
      .catch(() => {
        if (active) {
          setStartupError(
            'Chưa thể kết nối dịch vụ xác thực. Vui lòng kiểm tra cấu hình và tải lại trang.',
          )
          setInitialized(true)
        }
      })
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [])

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    void requestJson('/me', isProfile, { token, signal: controller.signal })
      .then((profile) => {
        if (!controller.signal.aborted)
          setResolution({ key, profile, status: 'authenticated', message: null })
      })
      .catch(async (error: unknown) => {
        if (controller.signal.aborted) return
        if (error instanceof ApiError && error.status === 401) {
          try {
            const { data, error: refreshError } = await getSupabase().auth.refreshSession()
            if (
              !controller.signal.aborted &&
              !refreshError &&
              data.session &&
              data.session.access_token !== token
            )
              return
          } catch {
            /* Refresh failed: resolve as signed out; never trust the old token. */
          }
        }
        if (controller.signal.aborted) return
        const status =
          error instanceof ApiError && error.code === 'ACCOUNT_LOCKED'
            ? 'blocked'
            : error instanceof ApiError && error.status === 401
              ? 'anonymous'
              : 'error'
        setResolution({
          key,
          profile: null,
          status,
          message:
            error instanceof ApiError
              ? error.message
              : 'Chưa thể xác minh hồ sơ. Vui lòng thử lại.',
        })
      })
    return () => controller.abort()
  }, [token, key])

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible' && token) refreshProfile()
    }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [refreshProfile, token])

  async function signOut() {
    const { error } = await getSupabase().auth.signOut()
    if (error) throw new Error('Chưa thể đăng xuất. Vui lòng kiểm tra kết nối và thử lại.')
    setSession(null)
    setResolution(null)
    setRecovery(false)
  }
  // Rechecking the same verified token must not unmount and erase a course draft on focus.
  // A different token still loads afresh; a locked/error response still closes protected routes.
  const sameVerifiedSession = Boolean(
    token && resolution?.key.startsWith(`${token}:`) && resolution.status === 'authenticated',
  )
  const status =
    !initialized || (token && resolution?.key !== key && !sameVerifiedSession)
      ? 'loading'
      : startupError
        ? 'error'
        : !session
          ? 'anonymous'
          : (resolution?.status ?? 'loading')
  const value: AuthContextValue = {
    status,
    session,
    profile: status === 'authenticated' ? (resolution?.profile ?? null) : null,
    message: startupError ?? resolution?.message ?? null,
    recovery,
    refreshProfile,
    signOut,
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
