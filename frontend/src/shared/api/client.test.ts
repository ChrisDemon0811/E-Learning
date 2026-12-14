import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, getJson, requestJson, resolveApiBaseUrl } from './client'
import { isHealth, isReadiness } from './health'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('API configuration', () => {
  it('uses the FastAPI versioned URL by default', () => {
    expect(resolveApiBaseUrl()).toBe('http://127.0.0.1:8000/api/v1')
  })
  it.each([
    'javascript:alert(1)',
    'https://user:secret@example.com/api/v1',
    'https://example.com/api/v1?key=secret',
    'https://example.com/api/v1#token',
    'http://localhost:8000',
    '',
  ])('rejects invalid URL %s', (value) => {
    expect(() => resolveApiBaseUrl(value)).toThrow(ApiError)
  })
})

describe('HTTP contract', () => {
  it('encodes search query separately from route and sends only the caller token', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ status: 'ok', service: 'e-learning-backend', version: '0.1.0' }),
        ),
      )
    vi.stubGlobal('fetch', fetchMock)
    await requestJson('/admin/users', isHealth, {
      token: 'fixture-user-token',
      query: { search: 'a+b@example.invalid & role=ADMIN', page: 2 },
    })
    const target = new URL(fetchMock.mock.calls[0]?.[0] as string)
    expect(target.pathname).toBe('/api/v1/admin/users')
    expect(target.searchParams.get('search')).toBe('a+b@example.invalid & role=ADMIN')
    expect(target.searchParams.has('role')).toBe(false)
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      headers: { Authorization: 'Bearer fixture-user-token' },
      credentials: 'omit',
      cache: 'no-store',
    })
  })
  it.each(['constructor', '__proto__', 'toString'])(
    'does not treat prototype property %s as an allowed error code',
    async (code) => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(
          new Response(JSON.stringify({ error: { code, message: 'private detail' } }), {
            status: 409,
          }),
        ),
      )
      await expect(getJson('/health', isHealth)).rejects.toMatchObject({
        code: 'HTTP_ERROR',
        message: 'Dịch vụ hiện chưa sẵn sàng. Vui lòng thử lại.',
      })
    },
  )
  it('reads real health shape and omits credentials', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ status: 'ok', service: 'e-learning-backend', version: '0.1.0' }),
        ),
      )
    vi.stubGlobal('fetch', fetchMock)
    await expect(getJson('/health', isHealth)).resolves.toMatchObject({ status: 'ok' })
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://127.0.0.1:8000/api/v1/health')
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: 'GET',
      credentials: 'omit',
      headers: { Accept: 'application/json' },
    })
  })
  it('does not expose raw upstream errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('private-error-data', {
          status: 503,
          headers: { 'x-request-id': 'test-request' },
        }),
      ),
    )
    try {
      await getJson('/health', isHealth)
      throw new Error('Expected rejection')
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError)
      expect(error).toMatchObject({ code: 'HTTP_ERROR', status: 503, requestId: 'test-request' })
      expect((error as Error).message).not.toContain('private-error-data')
    }
  })
  it.each([
    {},
    { status: 'ok', service: 'other', version: '1' },
    { status: 'ok', service: 'e-learning-backend', version: 1 },
  ])('rejects malformed health response', async (data) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(data))))
    await expect(getJson('/health', isHealth)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })
  it('rejects non-JSON responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>unavailable</html>')))
    await expect(getJson('/health', isHealth)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })
  it('handles offline state', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('private URL')))
    await expect(getJson('/health', isHealth)).rejects.toMatchObject({ code: 'NETWORK_ERROR' })
  })
  it('cancels a request without rendering a stale failure', async () => {
    const controller = new AbortController()
    controller.abort()
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('cancelled', 'AbortError')))
    await expect(getJson('/health', isHealth, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    })
  })
  it('uses a bounded timeout', async () => {
    vi.useFakeTimers()
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () =>
              reject(new DOMException('timeout', 'AbortError')),
            )
          }),
      ),
    )
    const result = expect(getJson('/health', isHealth)).rejects.toMatchObject({ code: 'TIMEOUT' })
    await vi.advanceTimersByTimeAsync(8000)
    await result
  })
  it('does not allow arbitrary URL paths', async () => {
    await expect(getJson('//evil.test', isHealth)).rejects.toMatchObject({ code: 'INVALID_PATH' })
  })
  it('allows protected round trips past the public probe deadline without retry', async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn(
      (_url, init: RequestInit) =>
        new Promise<Response>((resolve, reject) => {
          const task = setTimeout(
            () =>
              resolve(
                new Response(
                  JSON.stringify({ status: 'ok', service: 'e-learning-backend', version: '0.1.0' }),
                ),
              ),
            12000,
          )
          init.signal?.addEventListener('abort', () => {
            clearTimeout(task)
            reject(new DOMException('timeout', 'AbortError'))
          })
        }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const result = requestJson('/me', isHealth, { token: 'fixture-user-token' })
    await vi.advanceTimersByTimeAsync(12000)
    await expect(result).resolves.toMatchObject({ status: 'ok' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it('validates readiness instead of assuming success from HTTP 200', () => {
    expect(isReadiness({ status: 'ready', checks: { supabase: 'ok' } })).toBe(true)
    expect(isReadiness({ status: 'ready', checks: { supabase: 'error' } })).toBe(false)
  })
})
