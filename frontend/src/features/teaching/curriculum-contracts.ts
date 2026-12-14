import { isSafeCover } from './contracts'

export type LessonKind = 'VAN_BAN' | 'VIDEO' | 'TAI_LIEU'
export interface Topic {
  id: number
  chapter_id: number
  name: string
  description: string | null
  prerequisite_ids: number[]
}
export interface Lesson {
  id: number
  chapter_id: number
  topic_id: number | null
  title: string
  kind: LessonKind
  content: string | null
  url: string | null
  duration_minutes: number | null
  position: number
}
export interface Chapter {
  id: number
  title: string
  position: number
  topics: Topic[]
  lessons: Lesson[]
}
export interface Curriculum {
  course_id: number
  owner_id: string
  title: string
  revision: string
  chapters: Chapter[]
}
export type CurriculumCommand =
  | { op: 'chapter_save'; id?: number; title: string }
  | { op: 'topic_save'; id?: number; chapter_id: number; name: string; description: string | null }
  | {
      op: 'lesson_save'
      id?: number
      chapter_id: number
      topic_id: number | null
      title: string
      kind: LessonKind
      content: string | null
      url: string | null
      duration_minutes: number | null
    }
  | { op: 'chapter_delete' | 'topic_delete' | 'lesson_delete'; id: number }
  | { op: 'chapter_order'; ordered_ids: number[] }
  | { op: 'lesson_order'; chapter_id: number; ordered_ids: number[] }
  | { op: 'prerequisites'; id: number; prerequisite_ids: number[] }

export const kindLabels: Record<LessonKind, string> = {
  VAN_BAN: 'Văn bản',
  VIDEO: 'Video',
  TAI_LIEU: 'Tài liệu',
}
const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const id = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0
const nullableText = (v: unknown) => v === null || typeof v === 'string'
const isTopic = (v: unknown): v is Topic =>
  object(v) &&
  id(v.id) &&
  id(v.chapter_id) &&
  typeof v.name === 'string' &&
  nullableText(v.description) &&
  Array.isArray(v.prerequisite_ids) &&
  v.prerequisite_ids.every(id)
const isLesson = (v: unknown): v is Lesson =>
  object(v) &&
  id(v.id) &&
  id(v.chapter_id) &&
  (v.topic_id === null || id(v.topic_id)) &&
  typeof v.title === 'string' &&
  ['VAN_BAN', 'VIDEO', 'TAI_LIEU'].includes(String(v.kind)) &&
  nullableText(v.content) &&
  nullableText(v.url) &&
  (v.duration_minutes === null || id(v.duration_minutes)) &&
  id(v.position)
const isChapter = (v: unknown): v is Chapter =>
  object(v) &&
  id(v.id) &&
  typeof v.title === 'string' &&
  id(v.position) &&
  Array.isArray(v.topics) &&
  v.topics.every(isTopic) &&
  Array.isArray(v.lessons) &&
  v.lessons.every(isLesson)
export function isCurriculum(v: unknown): v is Curriculum {
  if (!(
    object(v) &&
    id(v.course_id) &&
    typeof v.owner_id === 'string' &&
    typeof v.title === 'string' &&
    typeof v.revision === 'string' &&
    /^[a-f0-9]{32}$/.test(v.revision) &&
    Array.isArray(v.chapters) &&
    v.chapters.every(isChapter)
  ))
    return false
  const topics = new Map(v.chapters.flatMap((c) => c.topics).map((t) => [t.id, t]))
  return v.chapters.every(
    (c) =>
      c.topics.every(
        (t) => t.chapter_id === c.id && t.prerequisite_ids.every((p) => topics.has(p)),
      ) &&
      c.lessons.every(
        (l) =>
          l.chapter_id === c.id &&
          (l.topic_id === null || topics.get(l.topic_id)?.chapter_id === c.id),
      ),
  )
}
export const safeLessonUrl = (value: string | null): string | null =>
  value && isSafeCover(value) ? value : null
export function movedIds(items: { id: number }[], index: number, direction: -1 | 1): number[] {
  const ids = items.map((item) => item.id),
    target = index + direction
  const first = ids[index],
    second = ids[target]
  if (first !== undefined && second !== undefined) [ids[index], ids[target]] = [second, first]
  return ids
}
