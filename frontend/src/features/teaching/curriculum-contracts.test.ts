import { describe, expect, it } from 'vitest'
import { isCurriculum, movedIds, safeLessonUrl, type Curriculum } from './curriculum-contracts'
import { safeReturnPath } from '@/features/auth/types'
const tree: Curriculum = {
  course_id: 1,
  owner_id: 'fixture',
  title: 'Fixture',
  revision: 'a'.repeat(32),
  chapters: [
    {
      id: 1,
      title: 'Chapter',
      position: 1,
      topics: [{ id: 1, chapter_id: 1, name: 'Topic', description: null, prerequisite_ids: [] }],
      lessons: [
        {
          id: 1,
          chapter_id: 1,
          topic_id: 1,
          title: 'Lesson',
          kind: 'VAN_BAN',
          content: 'Text',
          url: null,
          duration_minutes: 60,
          position: 1,
        },
      ],
    },
  ],
}
describe('curriculum contracts', () => {
  it('accepts real-shaped data and rejects malformed or cross-chapter relationships', () => {
    expect(isCurriculum(tree)).toBe(true)
    for (const change of [
      null,
      {},
      { ...tree, revision: 'bad' },
      {
        ...tree,
        chapters: [
          { ...tree.chapters[0], topics: [{ ...tree.chapters[0]!.topics[0], chapter_id: 9 }] },
        ],
      },
      {
        ...tree,
        chapters: [
          { ...tree.chapters[0], lessons: [{ ...tree.chapters[0]!.lessons[0], topic_id: 999 }] },
        ],
      },
    ])
      expect(isCurriculum(change)).toBe(false)
  })
  it('reorders full lists without mutating source or producing boundary holes', () => {
    const source = [{ id: 1 }, { id: 2 }, { id: 3 }]
    expect(movedIds(source, 1, -1)).toEqual([2, 1, 3])
    expect(movedIds(source, 1, 1)).toEqual([1, 3, 2])
    expect(movedIds(source, 0, -1)).toEqual([1, 2, 3])
    expect(source.map((x) => x.id)).toEqual([1, 2, 3])
  })
  it.each([
    'javascript:alert(1)',
    'http://media.example.org/a',
    'https://127.0.0.1/a',
    'https://user:pass@media.example.org/a',
    'https://media.example.org/a?secret=x',
  ])('never renders unsafe source %s', (url) => expect(safeLessonUrl(url)).toBeNull())
  it('accepts public direct media and preserves authorized return route', () => {
    expect(safeLessonUrl('https://media.example.org/lesson.mp4')).toBe(
      'https://media.example.org/lesson.mp4',
    )
    expect(safeReturnPath('/giang-day/khoa-hoc/1/noi-dung', 'GIANG_VIEN')).toBe(
      '/giang-day/khoa-hoc/1/noi-dung',
    )
    expect(safeReturnPath('/giang-day/khoa-hoc/1/noi-dung', 'HOC_VIEN')).toBe('/hoc-tap')
  })
})
