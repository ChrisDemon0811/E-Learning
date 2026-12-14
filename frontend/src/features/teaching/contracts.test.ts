import { describe, expect, it } from 'vitest'
import { isCourseDetail, isCoursePage, isSafeCover } from './contracts'
import { safeReturnPath } from '@/features/auth/types'

describe('Instructor contracts and cover policy', () => {
  it('accepts an empty real course page', () =>
    expect(isCoursePage({ items: [], total: 0, page: 1, page_size: 20 })).toBe(true))
  it('rejects incomplete course detail', () =>
    expect(isCourseDetail({ id: 1, revision: 'a'.repeat(32) })).toBe(false))
  it.each([
    'http://images.example.org/x',
    'https://127.0.0.1/x',
    'https://localhost/x',
    'https://a.local/x',
    'https://user:pass@images.example.org/x',
    'https://images.example.org/x?token=secret',
    'https://images.example.org/x#fragment',
    'https://images.example.org:443/x',
    'data:image/svg+xml,x',
  ])('rejects unsafe cover %s', (url) => expect(isSafeCover(url)).toBe(false))
  it('accepts HTTPS external image without forwarding it through backend', () =>
    expect(isSafeCover('https://images.example.org/cover.jpg')).toBe(true))
  it('keeps instructor destinations only for an instructor', () => {
    expect(safeReturnPath('/giang-day/khoa-hoc/1/chinh-sua', 'GIANG_VIEN')).toBe(
      '/giang-day/khoa-hoc/1/chinh-sua',
    )
    expect(safeReturnPath('/giang-day/khoa-hoc/tao-moi', 'HOC_VIEN')).toBe('/hoc-tap')
    expect(safeReturnPath('/giang-day/khoa-hoc/1?next=//evil', 'GIANG_VIEN')).toBe('/giang-day')
  })
})
