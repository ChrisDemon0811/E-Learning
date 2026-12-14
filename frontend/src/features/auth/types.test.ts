import { describe, expect, it } from 'vitest'
import { isProfile, safeReturnPath } from './types'
import { authErrorMessage } from './supabase'

describe('Auth contracts and return paths', () => {
  it.each([
    '//evil.example',
    'https://evil.example',
    '/\\evil',
    '/quan-tri',
    '/hoc-tap?next=//evil',
    '/hoc-tap#x',
    null,
  ])('rejects untrusted student redirect %s', (path) =>
    expect(safeReturnPath(path, 'HOC_VIEN')).toBe('/hoc-tap'),
  )
  it('keeps only known routes belonging to the verified role', () => {
    expect(safeReturnPath('/ho-so', 'ADMIN')).toBe('/ho-so')
    expect(safeReturnPath('/hoc-tap/nang-luc/', 'HOC_VIEN')).toBe('/hoc-tap/nang-luc/')
    expect(safeReturnPath('/hoc-tap', 'GIANG_VIEN')).toBe('/giang-day')
    expect(safeReturnPath('/quan-tri', 'ADMIN')).toBe('/quan-tri')
  })
  it('rejects incomplete or unknown profile roles', () => {
    expect(isProfile(null)).toBe(false)
    expect(isProfile({ id: 'id', role: 'OWNER' })).toBe(false)
  })
  it('uses a safe Vietnamese message for unknown upstream errors', () => {
    expect(authErrorMessage('upstream-secret')).not.toContain('upstream-secret')
    expect(authErrorMessage('invalid_credentials')).toBe('Email hoặc mật khẩu chưa đúng.')
  })
})
