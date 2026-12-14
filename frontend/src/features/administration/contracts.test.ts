import { describe, it, expect } from 'vitest'
import { isCategoryPage, isStatistics, isUserPage, isRoles } from './contracts'

describe('Admin API runtime contracts', () => {
  it('accepts an empty real page without inventing rows', () => {
    expect(isUserPage({ items: [], total: 0, page: 1, page_size: 20 })).toBe(true)
    expect(isCategoryPage({ items: [], total: 0, page: 1, page_size: 20 })).toBe(true)
  })
  it.each([
    { items: [], total: -1, page: 1, page_size: 20 },
    { items: [], total: 0, page: 0, page_size: 20 },
    { items: [{ id: 1, name: 'X' }], total: 1, page: 1, page_size: 20 },
    { items: [], total: 0, page: 1, page_size: 101 },
  ])('rejects malformed page %s', (value) => expect(isCategoryPage(value)).toBe(false))
  it('rejects missing/duplicate roles and malformed statistics', () => {
    expect(isRoles([{ id: 1, code: 'ADMIN', name: 'Admin' }])).toBe(false)
    expect(
      isStatistics({
        total: 0,
        active: 0,
        locked: 0,
        by_role: [
          { role: 'ADMIN', count: 0 },
          { role: 'ADMIN', count: 0 },
          { role: 'HOC_VIEN', count: 0 },
        ],
      }),
    ).toBe(false)
  })
})
