import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/features/auth/context'
import { ApiError, requestJson } from '@/shared/api/client'

export function useApiData<T>(
  path: string,
  validate: (v: unknown) => v is T,
  query: Record<string, string | number | undefined> = {},
) {
  const { session, refreshProfile } = useAuth()
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<{ key: string; data?: T; error?: string }>()
  const token = session?.access_token
  const serialized = JSON.stringify(query)
  const key = `${path}:${token}:${serialized}:${revision}`
  const reload = useCallback(() => setRevision((v) => v + 1), [])
  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    void requestJson(path, validate, {
      token,
      query: JSON.parse(serialized) as Record<string, string | number | undefined>,
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key, data })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setResult({
          key,
          error: error instanceof ApiError ? error.message : 'Chưa thể tải dữ liệu.',
        })
        if (error instanceof ApiError && (error.status === 401 || error.status === 403))
          refreshProfile()
      })
    return () => controller.abort()
  }, [path, token, serialized, key, validate, refreshProfile])
  return {
    data: result?.key === key ? result.data : undefined,
    error: result?.key === key ? result.error : undefined,
    loading: result?.key !== key,
    reload,
  }
}

export const dateLabel = (value: string) =>
  new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh' }).format(
    new Date(value),
  )
