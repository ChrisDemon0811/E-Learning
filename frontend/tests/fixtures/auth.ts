import { expect, type Page } from '@playwright/test'
import type { Profile, Role } from '../../src/features/auth/types'

// Browser transport fixtures only. They never create accounts on hosted Supabase.
// Backend tests separately verify real cryptographic signatures and claims.
export async function mockAuth(page: Page, role: Role = 'HOC_VIEN') {
  const user = {
    id: '00000000-0000-4000-8000-000000000001',
    aud: 'authenticated',
    role: 'authenticated',
    email: 'browser@example.invalid',
    email_confirmed_at: '2026-12-13T00:00:00Z',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: { ho_ten: 'Người dùng kiểm thử', role: 'ADMIN' },
    identities: [],
    created_at: '2026-12-13T00:00:00Z',
    is_anonymous: false,
  }
  const profile: Profile = {
    id: user.id,
    email: user.email,
    full_name: 'Người dùng kiểm thử',
    role,
    account_status: 'HOAT_DONG',
    avatar_url: null,
    level: null,
    learning_goal: null,
    academic_degree: null,
    specialty: null,
    biography: null,
  }
  const state = {
    locked: false,
    failProfile: false,
    invalidLogin: false,
    passwordUpdates: 0,
    refreshes: 0,
    signupData: null as Record<string, unknown> | null,
  }
  const session = () => {
    const now = Math.floor(Date.now() / 1000)
    const encode = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url')
    const access_token = `${encode({ alg: 'ES256', kid: 'browser-fixture' })}.${encode({
      sub: user.id,
      exp: now + 3600,
      iat: now,
      role: 'authenticated',
    })}.test-signature`
    return {
      access_token,
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: now + 3600,
      refresh_token: 'browser-fixture-refresh',
      user,
    }
  }
  await page.route('https://*.supabase.co/auth/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204 })
    if (url.pathname.endsWith('/token')) {
      if (url.searchParams.get('grant_type') === 'refresh_token') state.refreshes++
      if (state.invalidLogin)
        return route.fulfill({
          status: 400,
          json: {
            code: 'invalid_credentials',
            error_code: 'invalid_credentials',
            msg: 'sensitive upstream body',
          },
        })
      return route.fulfill({ json: session() })
    }
    if (url.pathname.endsWith('/signup')) {
      state.signupData = request.postDataJSON() as Record<string, unknown>
      return route.fulfill({ json: { ...user, identities: [] } })
    }
    if (url.pathname.endsWith('/recover')) return route.fulfill({ json: {} })
    if (url.pathname.endsWith('/logout')) return route.fulfill({ status: 204 })
    if (url.pathname.endsWith('/user')) {
      if (request.method() === 'PUT') state.passwordUpdates++
      return route.fulfill({ json: user })
    }
    throw new Error(`Unhandled Auth fixture path: ${url.pathname}`)
  })
  await page.route('**/api/v1/me', async (route) => {
    if (!route.request().headers().authorization?.startsWith('Bearer '))
      throw new Error('Profile must use user JWT')
    if (state.failProfile)
      return route.fulfill({
        status: 503,
        json: { error: { code: 'DEPENDENCY_UNAVAILABLE', message: 'private upstream' } },
      })
    if (state.locked)
      return route.fulfill({
        status: 403,
        json: { error: { code: 'ACCOUNT_LOCKED', message: 'locked' } },
      })
    if (route.request().method() === 'PATCH') {
      const update = route.request().postDataJSON() as Record<string, unknown>
      expect(Object.keys(update).sort()).toEqual([
        'biography',
        'full_name',
        'learning_goal',
        'level',
      ])
      Object.assign(profile, update)
    }
    return route.fulfill({ json: profile })
  })
  if (role === 'ADMIN')
    await page.route('**/api/v1/admin/**', (route) =>
      route.fulfill({
        json: {
          total: 0,
          active: 0,
          locked: 0,
          by_role: [
            { role: 'ADMIN', count: 0 },
            { role: 'GIANG_VIEN', count: 0 },
            { role: 'HOC_VIEN', count: 0 },
          ],
        },
      }),
    )
  if (role === 'GIANG_VIEN')
    await page.route('**/api/v1/instructor/**', (route) =>
      route.fulfill({ json: { items: [], total: 0, page: 1, page_size: 20 } }),
    )
  async function login() {
    await page.goto('/dang-nhap')
    await page.getByLabel('Email', { exact: true }).fill(user.email)
    await page.getByLabel('Mật khẩu', { exact: true }).fill('BrowserFixture-Only-2026')
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await expect(page).toHaveURL(
      role === 'ADMIN' ? '/quan-tri' : role === 'GIANG_VIEN' ? '/giang-day' : '/hoc-tap',
    )
  }
  return { state, profile, login }
}
