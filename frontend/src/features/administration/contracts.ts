import { isProfile, type Profile, type Role } from '@/features/auth/types'

export type AccountStatus = 'HOAT_DONG' | 'BI_KHOA'
export interface UserSummary {
  id: string
  email: string
  full_name: string
  role: Role
  account_status: AccountStatus
  created_at: string
}
export interface UserDetail extends Profile {
  created_at: string
}
export interface PageData<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}
export interface Statistics {
  total: number
  active: number
  locked: number
  by_role: { role: Role; count: number }[]
}
export interface RoleOption {
  id: number
  code: Role
  name: string
}
export interface Category {
  id: number
  name: string
  description: string | null
}
export type CategoryKind = 'fields' | 'tags'
export const statusLabels: Record<AccountStatus, string> = {
  HOAT_DONG: 'Hoạt động',
  BI_KHOA: 'Bị khóa',
}
const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const count = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
const role = (v: unknown): v is Role => v === 'ADMIN' || v === 'GIANG_VIEN' || v === 'HOC_VIEN'
const date = (v: unknown): v is string => typeof v === 'string' && Number.isFinite(Date.parse(v))
export const isUserSummary = (v: unknown): v is UserSummary =>
  object(v) &&
  typeof v.id === 'string' &&
  typeof v.email === 'string' &&
  typeof v.full_name === 'string' &&
  role(v.role) &&
  (v.account_status === 'HOAT_DONG' || v.account_status === 'BI_KHOA') &&
  date(v.created_at)
export const isUserDetail = (v: unknown): v is UserDetail =>
  isProfile(v) && object(v) && date(v.created_at)
export function isPage<T>(item: (v: unknown) => v is T) {
  return (v: unknown): v is PageData<T> =>
    object(v) &&
    Array.isArray(v.items) &&
    v.items.every(item) &&
    count(v.total) &&
    count(v.page) &&
    v.page >= 1 &&
    count(v.page_size) &&
    v.page_size >= 1 &&
    v.page_size <= 100
}
export const isStatistics = (v: unknown): v is Statistics =>
  object(v) &&
  count(v.total) &&
  count(v.active) &&
  count(v.locked) &&
  Array.isArray(v.by_role) &&
  v.by_role.length === 3 &&
  v.by_role.every((x) => object(x) && role(x.role) && count(x.count)) &&
  new Set(v.by_role.map((x) => (x as { role: Role }).role)).size === 3
export const isRoles = (v: unknown): v is RoleOption[] =>
  Array.isArray(v) &&
  v.length === 3 &&
  v.every((x) => object(x) && count(x.id) && role(x.code) && typeof x.name === 'string') &&
  new Set(v.map((x) => (x as RoleOption).code)).size === 3
export const isCategory = (v: unknown): v is Category =>
  object(v) &&
  count(v.id) &&
  v.id > 0 &&
  typeof v.name === 'string' &&
  (v.description === null || typeof v.description === 'string')
export const isDeleted = (v: unknown): v is { deleted: true } => object(v) && v.deleted === true
export const isUserPage = isPage(isUserSummary)
export const isCategoryPage = isPage(isCategory)
