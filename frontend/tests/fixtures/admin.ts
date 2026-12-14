import { expect, type Page } from '@playwright/test'
import { mockAuth } from './auth'
import type { Category, UserDetail } from '../../src/features/administration/contracts'
import { roleLabels } from '../../src/features/auth/types'

// Test-only transport fixtures. No hosted users/categories are seeded by browser tests.
export async function mockAdmin(page: Page) {
  const auth = await mockAuth(page, 'ADMIN')
  const users: UserDetail[] = [
    { ...auth.profile, created_at: '2026-12-13T00:00:00Z' },
    ...Array.from({ length: 24 }, (_, i): UserDetail => ({
      ...auth.profile,
      id: `00000000-0000-4000-8000-${String(i + 2).padStart(12, '0')}`,
      full_name: `Fixture người dùng ${String(i + 1).padStart(2, '0')}`,
      email: `fixture-${i + 1}@example.invalid`,
      role: i % 3 === 0 ? 'GIANG_VIEN' : 'HOC_VIEN',
      account_status: i === 23 ? 'BI_KHOA' : 'HOAT_DONG',
      created_at: '2026-12-13T00:00:00Z',
    })),
  ]
  const fields: Category[] = [
    { id: 1, name: 'Fixture lĩnh vực đang dùng', description: 'Mô tả fixture' },
    { id: 2, name: 'Fixture lĩnh vực độc lập', description: null },
  ]
  const tags: Category[] = [{ id: 1, name: 'Fixture thẻ', description: null }]
  const state = {
    failList: false,
    delay: 0,
    nextMutationError: null as string | null,
    mutations: [] as Record<string, unknown>[],
  }
  await page.route('**/api/v1/admin/**', async (route) => {
    const request = route.request(),
      url = new URL(request.url()),
      path = url.pathname.replace('/api/v1/admin', '')
    expect(request.headers().authorization).toMatch(/^Bearer /)
    const error = (code: string, status = 409) =>
      route.fulfill({ status, json: { error: { code, message: 'private upstream text' } } })
    if (request.method() === 'GET' && state.delay)
      await new Promise((resolve) => setTimeout(resolve, state.delay))
    if (path === '/roles')
      return route.fulfill({
        json: Object.entries(roleLabels).map(([code, name], i) => ({ id: i + 1, code, name })),
      })
    if (path === '/users/statistics')
      return route.fulfill({
        json: {
          total: users.length,
          active: users.filter((x) => x.account_status === 'HOAT_DONG').length,
          locked: users.filter((x) => x.account_status === 'BI_KHOA').length,
          by_role: Object.keys(roleLabels).map((role) => ({
            role,
            count: users.filter((x) => x.role === role).length,
          })),
        },
      })
    if (path.startsWith('/users/')) {
      const user = users.find((x) => x.id === path.split('/')[2])
      if (!user) return error('USER_NOT_FOUND', 404)
      if (request.method() === 'PATCH') {
        if (state.nextMutationError) {
          const code = state.nextMutationError
          state.nextMutationError = null
          return error(code)
        }
        const update = request.postDataJSON() as Record<string, unknown>
        state.mutations.push(update)
        expect(update.expected_role).toBe(user.role)
        expect(update.expected_status).toBe(user.account_status)
        Object.assign(user, { role: update.role, account_status: update.account_status })
      }
      return route.fulfill({ json: user })
    }
    if (state.failList) return error('DEPENDENCY_UNAVAILABLE', 503)
    const parts = path.split('/'),
      kind = parts[1],
      id = Number(parts[2])
    const list = kind === 'fields' ? fields : tags
    if (request.method() === 'GET') {
      let result = kind === 'users' ? users : [...list].sort((a, b) => b.id - a.id)
      const search = (url.searchParams.get('search') ?? '').toLocaleLowerCase('vi')
      result = result.filter((item) =>
        'full_name' in item
          ? `${item.full_name} ${item.email}`.toLocaleLowerCase('vi').includes(search) &&
            (!url.searchParams.get('role') || item.role === url.searchParams.get('role')) &&
            (!url.searchParams.get('status') ||
              item.account_status === url.searchParams.get('status'))
          : item.name.toLocaleLowerCase('vi').includes(search),
      )
      const current = Number(url.searchParams.get('page') ?? 1),
        size = Number(url.searchParams.get('page_size') ?? 20)
      return route.fulfill({
        json: {
          items: result.slice((current - 1) * size, current * size),
          total: result.length,
          page: current,
          page_size: size,
        },
      })
    }
    if (state.nextMutationError) {
      const code = state.nextMutationError
      state.nextMutationError = null
      return error(code)
    }
    if (request.method() === 'DELETE') {
      if (kind === 'fields' && id === 1) return error('CATEGORY_IN_USE')
      const index = list.findIndex((x) => x.id === id)
      if (index < 0) return error('CATEGORY_NOT_FOUND', 404)
      list.splice(index, 1)
      return route.fulfill({ json: { deleted: true } })
    }
    const input = request.postDataJSON() as { name: string; description?: string | null }
    if (list.some((x) => x.name === input.name && x.id !== id)) return error('DUPLICATE_CATEGORY')
    const value = {
      id: id || Math.max(0, ...list.map((x) => x.id)) + 1,
      name: input.name,
      description: input.description ?? null,
    }
    if (request.method() === 'POST') list.push(value)
    else {
      const index = list.findIndex((x) => x.id === id)
      if (index < 0) return error('CATEGORY_NOT_FOUND', 404)
      list[index] = value
    }
    return route.fulfill({ status: request.method() === 'POST' ? 201 : 200, json: value })
  })
  return { ...auth, users, fields, tags, adminState: state }
}
