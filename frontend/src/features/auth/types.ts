export type Role = 'ADMIN' | 'GIANG_VIEN' | 'HOC_VIEN'
export interface Profile {
  id: string
  email: string
  full_name: string
  role: Role
  account_status: 'HOAT_DONG' | 'BI_KHOA'
  avatar_url: string | null
  level: 'CO_BAN' | 'TRUNG_CAP' | 'NANG_CAO' | null
  learning_goal: string | null
  academic_degree: string | null
  specialty: string | null
  biography: string | null
}
export const roleLabels: Record<Role, string> = {
  ADMIN: 'Quản trị viên',
  GIANG_VIEN: 'Giảng viên',
  HOC_VIEN: 'Học viên',
}
export const homeForRole: Record<Role, string> = {
  ADMIN: '/quan-tri',
  GIANG_VIEN: '/giang-day',
  HOC_VIEN: '/hoc-tap',
}
export const workspaceForRole: Record<Role, string> = {
  ADMIN: 'administration',
  GIANG_VIEN: 'teaching',
  HOC_VIEN: 'learning',
}
export function isProfile(v: unknown): v is Profile {
  if (typeof v !== 'object' || !v) return false
  const p = v as Record<string, unknown>
  const nullable = (key: string) => p[key] === null || typeof p[key] === 'string'
  return (
    typeof p.id === 'string' &&
    typeof p.email === 'string' &&
    typeof p.full_name === 'string' &&
    ['ADMIN', 'GIANG_VIEN', 'HOC_VIEN'].includes(String(p.role)) &&
    ['HOAT_DONG', 'BI_KHOA'].includes(String(p.account_status)) &&
    ['avatar_url', 'learning_goal', 'academic_degree', 'specialty', 'biography'].every(nullable) &&
    (p.level === null || ['CO_BAN', 'TRUNG_CAP', 'NANG_CAO'].includes(String(p.level)))
  )
}

export function safeReturnPath(value: unknown, role: Role): string {
  if (
    typeof value !== 'string' ||
    value.includes('\\') ||
    value.startsWith('//') ||
    value.includes('?') ||
    value.includes('#')
  )
    return homeForRole[role]
  if (value === '/ho-so') return value
  if (
    role === 'HOC_VIEN' &&
    /^\/hoc-tap(?:\/(?:khoa-hoc|nang-luc|lo-trinh|goi-y))?\/?$/.test(value)
  )
    return value
  if (
    role === 'GIANG_VIEN' &&
    /^\/giang-day(?:\/khoa-hoc(?:\/(?:tao-moi|[0-9]+(?:\/(?:chinh-sua|noi-dung))?))?)?\/?$/.test(
      value,
    )
  )
    return value
  if (
    role === 'ADMIN' &&
    /^\/quan-tri(?:\/(?:nguoi-dung(?:\/[0-9a-f-]+)?|linh-vuc|the))?\/?$/.test(value)
  )
    return value
  return homeForRole[role]
}
