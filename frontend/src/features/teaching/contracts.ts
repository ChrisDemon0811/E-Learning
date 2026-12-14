export type CourseStatus = 'NHAP' | 'DA_XUAT_BAN' | 'AN'
export type CourseLevel = 'CO_BAN' | 'TRUNG_CAP' | 'NANG_CAO'
export interface Option {
  id: number
  name: string
}
export interface PageData<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}
export interface Course {
  id: number
  owner_id: string
  field_id: number
  title: string
  description: string | null
  level: CourseLevel
  cover_url: string | null
  status: CourseStatus
  created_at: string
  field: Option
  tags: Option[]
}
export interface CourseDetail extends Course {
  revision: string
  chapter_count: number
  lesson_count: number
  can_delete: boolean
  can_publish: boolean
}
export const statusLabels: Record<CourseStatus, string> = {
  NHAP: 'Nháp',
  DA_XUAT_BAN: 'Đã xuất bản',
  AN: 'Đã ẩn',
}
export const levelLabels: Record<CourseLevel, string> = {
  CO_BAN: 'Cơ bản',
  TRUNG_CAP: 'Trung cấp',
  NANG_CAO: 'Nâng cao',
}
const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const integer = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
export const isOption = (v: unknown): v is Option =>
  object(v) && integer(v.id) && v.id > 0 && typeof v.name === 'string'
export const isCourse = (v: unknown): v is Course =>
  object(v) &&
  integer(v.id) &&
  v.id > 0 &&
  typeof v.owner_id === 'string' &&
  integer(v.field_id) &&
  typeof v.title === 'string' &&
  (v.description === null || typeof v.description === 'string') &&
  (v.level === 'CO_BAN' || v.level === 'TRUNG_CAP' || v.level === 'NANG_CAO') &&
  (v.cover_url === null || typeof v.cover_url === 'string') &&
  (v.status === 'NHAP' || v.status === 'DA_XUAT_BAN' || v.status === 'AN') &&
  typeof v.created_at === 'string' &&
  Number.isFinite(Date.parse(v.created_at)) &&
  isOption(v.field) &&
  Array.isArray(v.tags) &&
  v.tags.every(isOption)
export const isCourseDetail = (v: unknown): v is CourseDetail =>
  isCourse(v) &&
  object(v) &&
  typeof v.revision === 'string' &&
  /^[a-f0-9]{32}$/.test(v.revision) &&
  integer(v.chapter_count) &&
  integer(v.lesson_count) &&
  typeof v.can_delete === 'boolean' &&
  typeof v.can_publish === 'boolean'
function pageGuard<T>(check: (v: unknown) => v is T) {
  return (v: unknown): v is PageData<T> =>
    object(v) &&
    Array.isArray(v.items) &&
    v.items.every(check) &&
    integer(v.total) &&
    integer(v.page) &&
    v.page >= 1 &&
    integer(v.page_size) &&
    v.page_size >= 1 &&
    v.page_size <= 100
}
export const isCoursePage = pageGuard(isCourse)
export const isOptionPage = pageGuard(isOption)
export const isDeleted = (v: unknown): v is { deleted: true } => object(v) && v.deleted === true
export function isSafeCover(value: string): boolean {
  try {
    const url = new URL(value)
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.port &&
      !/^https:\/\/[^/?#]*:/i.test(value) &&
      !/[?#\\\s]/.test(value) &&
      /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(url.hostname) &&
      !/\.(local|internal|localhost|test|invalid)$/.test(url.hostname)
    )
  } catch {
    return false
  }
}
