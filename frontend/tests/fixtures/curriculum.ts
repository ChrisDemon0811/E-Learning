import { expect, type Page } from '@playwright/test'
import { mockInstructor } from './instructor'
import type {
  Curriculum,
  CurriculumCommand,
} from '../../src/features/teaching/curriculum-contracts'

export async function mockCurriculum(page: Page, empty = false) {
  const instructor = await mockInstructor(page)
  let sequence = 100
  const tree: Curriculum = {
    course_id: 1,
    owner_id: instructor.profile.id,
    title: 'Fixture khóa học 01',
    revision: 'a'.repeat(32),
    chapters: empty
      ? []
      : [
          {
            id: 1,
            title: 'Chương nền tảng fixture',
            position: 1,
            topics: [
              {
                id: 1,
                chapter_id: 1,
                name: 'Kiến thức nền fixture',
                description: 'Mô tả fixture',
                prerequisite_ids: [],
              },
            ],
            lessons: [
              {
                id: 1,
                chapter_id: 1,
                topic_id: 1,
                title: 'Bài văn bản fixture',
                kind: 'VAN_BAN',
                content: '<script>window.fixtureXss=true</script>\nNội dung thuần',
                url: null,
                duration_minutes: 120,
                position: 1,
              },
              {
                id: 2,
                chapter_id: 1,
                topic_id: null,
                title: 'Bài video fixture',
                kind: 'VIDEO',
                content: null,
                url: 'https://media.example.org/video.mp4',
                duration_minutes: 300,
                position: 2,
              },
            ],
          },
          {
            id: 2,
            title: 'Chương nâng cao fixture',
            position: 2,
            topics: [
              {
                id: 2,
                chapter_id: 2,
                name: 'Kiến thức nâng cao fixture',
                description: null,
                prerequisite_ids: [1],
              },
            ],
            lessons: [],
          },
        ],
  }
  const state = {
    nextError: null as string | null,
    failRead: false,
    foreign: false,
    delay: 0,
    writes: [] as CurriculumCommand[],
  }
  await page.route('https://media.example.org/**', (route) => route.abort())
  await page.route('**/api/v1/instructor/courses/*/curriculum{,/commands}', (route) =>
    route.fallback(),
  )
  // Registered after instructor's wildcard so curriculum uses its own test transport.
  await page.route(
    /\/api\/v1\/instructor\/courses\/[^/]+\/curriculum(?:\/commands)?(?:\?.*)?$/,
    async (route) => {
      const request = route.request()
      expect(request.headers().authorization).toMatch(/^Bearer /)
      if (state.delay) await new Promise((resolve) => setTimeout(resolve, state.delay))
      const error = (code: string, status = 409) =>
        route.fulfill({ status, json: { error: { code, message: 'PRIVATE fixture detail' } } })
      if (state.foreign) return error('COURSE_NOT_FOUND', 404)
      if (request.method() === 'GET')
        return state.failRead ? error('DEPENDENCY_UNAVAILABLE', 503) : route.fulfill({ json: tree })
      if (state.nextError) {
        const code = state.nextError
        state.nextError = null
        return error(code)
      }
      const body = request.postDataJSON() as { revision: string; command: CurriculumCommand }
      expect(body.revision).toBe(tree.revision)
      const c = body.command
      state.writes.push(c)
      switch (c.op) {
        case 'chapter_save': {
          const chapter = tree.chapters.find((x) => x.id === c.id)
          if (chapter) chapter.title = c.title
          else
            tree.chapters.push({
              id: sequence++,
              title: c.title,
              position: tree.chapters.length + 1,
              topics: [],
              lessons: [],
            })
          break
        }
        case 'chapter_delete':
          tree.chapters = tree.chapters.filter((x) => x.id !== c.id)
          break
        case 'chapter_order':
          tree.chapters = c.ordered_ids.map((id) => tree.chapters.find((x) => x.id === id)!)
          tree.chapters.forEach((x, i) => {
            x.position = i + 1
          })
          break
        case 'topic_save': {
          const chapter = tree.chapters.find((x) => x.id === c.chapter_id)!
          const topic = chapter.topics.find((x) => x.id === c.id)
          if (topic) {
            topic.name = c.name
            topic.description = c.description
          } else
            chapter.topics.push({
              id: sequence++,
              chapter_id: chapter.id,
              name: c.name,
              description: c.description,
              prerequisite_ids: [],
            })
          break
        }
        case 'topic_delete':
          tree.chapters.forEach((ch) => {
            ch.topics = ch.topics.filter((x) => x.id !== c.id)
          })
          break
        case 'prerequisites':
          tree.chapters.flatMap((ch) => ch.topics).find((x) => x.id === c.id)!.prerequisite_ids =
            c.prerequisite_ids
          break
        case 'lesson_save': {
          const chapter = tree.chapters.find((x) => x.id === c.chapter_id)!
          const lesson = chapter.lessons.find((x) => x.id === c.id)
          if (lesson) Object.assign(lesson, c)
          else
            chapter.lessons.push({
              id: sequence++,
              chapter_id: chapter.id,
              topic_id: c.topic_id,
              title: c.title,
              kind: c.kind,
              content: c.content,
              url: c.url,
              duration_minutes: c.duration_minutes,
              position: chapter.lessons.length + 1,
            })
          break
        }
        case 'lesson_delete':
          tree.chapters.forEach((ch) => {
            ch.lessons = ch.lessons.filter((x) => x.id !== c.id)
          })
          break
        case 'lesson_order': {
          const chapter = tree.chapters.find((x) => x.id === c.chapter_id)!
          chapter.lessons = c.ordered_ids.map((id) => chapter.lessons.find((x) => x.id === id)!)
          chapter.lessons.forEach((x, i) => {
            x.position = i + 1
          })
          break
        }
      }
      tree.revision = String(sequence++).padStart(32, '0')
      return route.fulfill({ json: tree })
    },
  )
  return { ...instructor, tree, curriculumState: state }
}
