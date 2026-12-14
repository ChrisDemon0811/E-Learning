import { expect, type Page } from '@playwright/test'
import { mockAuth } from './auth'
import type { CourseDetail, CourseLevel, CourseStatus } from '../../src/features/teaching/contracts'

// Test transport fixtures only; never imported into application or seeded on Supabase.
export async function mockInstructor(page: Page) {
  const auth = await mockAuth(page, 'GIANG_VIEN')
  const fields = [
    { id: 1, name: 'Fixture lĩnh vực 1' },
    { id: 2, name: 'Fixture lĩnh vực 2' },
  ]
  const tags = [
    { id: 1, name: 'Fixture thẻ 1' },
    { id: 2, name: 'Fixture thẻ 2' },
    { id: 3, name: 'Fixture thẻ 3' },
  ]
  let sequence = 100
  const revision = () => String(sequence++).padStart(32, '0')
  const courses: CourseDetail[] = Array.from({ length: 22 }, (_, i) => ({
    id: i + 1,
    owner_id: auth.profile.id,
    field_id: 1,
    title: `Fixture khóa học ${String(i + 1).padStart(2, '0')}`,
    description: 'Mô tả nội dung fixture.',
    level: 'CO_BAN',
    status: i === 1 ? 'DA_XUAT_BAN' : i === 2 ? 'AN' : 'NHAP',
    cover_url: null,
    created_at: '2026-12-14T00:00:00Z',
    field: fields[0],
    tags: [tags[0]],
    revision: revision(),
    chapter_count: i === 1 || i === 2 ? 1 : 0,
    lesson_count: i === 1 || i === 2 ? 2 : 0,
    can_delete: i !== 1 && i !== 2,
    can_publish: i === 1 || i === 2,
  }))
  const history = new Map([[2, 5]])
  const state = {
    failList: false,
    delay: 0,
    nextError: null as string | null,
    emptyFields: false,
    mutations: 0,
  }
  await page.route('**/api/v1/instructor/**', async (route) => {
    const request = route.request(),
      url = new URL(request.url()),
      path = url.pathname.replace('/api/v1/instructor', '')
    expect(request.headers().authorization).toMatch(/^Bearer /)
    const error = (code: string, status = 409) =>
      route.fulfill({ status, json: { error: { code, message: 'private fixture error' } } })
    if (state.delay) await new Promise((resolve) => setTimeout(resolve, state.delay))
    if (path === '/fields' || path === '/tags') {
      let items = path === '/fields' ? (state.emptyFields ? [] : fields) : tags
      items = items.filter((item) =>
        item.name
          .toLocaleLowerCase('vi')
          .includes((url.searchParams.get('search') ?? '').toLocaleLowerCase('vi')),
      )
      return route.fulfill({ json: { items, total: items.length, page: 1, page_size: 100 } })
    }
    if (path === '/courses' && request.method() === 'GET') {
      if (state.failList) return error('DEPENDENCY_UNAVAILABLE', 503)
      const result = courses.filter(
        (c) =>
          c.title
            .toLocaleLowerCase('vi')
            .includes((url.searchParams.get('search') ?? '').toLocaleLowerCase('vi')) &&
          (!url.searchParams.get('status') || c.status === url.searchParams.get('status')) &&
          (!url.searchParams.get('level') || c.level === url.searchParams.get('level')) &&
          (!url.searchParams.get('field_id') ||
            c.field_id === Number(url.searchParams.get('field_id'))),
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
    const id = Number(path.split('/')[2]),
      course = courses.find((c) => c.id === id)
    if (request.method() === 'GET')
      return course ? route.fulfill({ json: course }) : error('COURSE_NOT_FOUND', 404)
    if (state.nextError) {
      const code = state.nextError
      state.nextError = null
      return error(code)
    }
    const body = request.postDataJSON() as Record<string, unknown>
    if (course && body.revision !== course.revision) return error('STALE_COURSE')
    if (request.method() === 'DELETE') {
      if (!course) return error('COURSE_NOT_FOUND', 404)
      if (!course.can_delete) return error('COURSE_NOT_DELETABLE')
      courses.splice(courses.indexOf(course), 1)
      state.mutations++
      return route.fulfill({ json: { deleted: true } })
    }
    if (path.endsWith('/status')) {
      if (!course) return error('COURSE_NOT_FOUND', 404)
      if (body.status === 'DA_XUAT_BAN' && !course.can_publish)
        return error('COURSE_CONTENT_REQUIRED')
      Object.assign(course, {
        status: body.status as CourseStatus,
        revision: revision(),
        can_delete: false,
      })
      state.mutations++
      return route.fulfill({ json: course })
    }
    if (id && !course) return error('COURSE_NOT_FOUND', 404)
    const input = {
      title: body.title as string,
      description: body.description as string | null,
      field_id: Number(body.field_id),
      level: body.level as CourseLevel,
      cover_url: body.cover_url as string | null,
      field: fields.find((x) => x.id === body.field_id)!,
      tags: tags.filter((tag) => (body.tag_ids as number[]).includes(tag.id)),
      revision: revision(),
    }
    const saved = course
      ? Object.assign(course, input)
      : {
          ...input,
          id: Math.max(0, ...courses.map((c) => c.id)) + 1,
          owner_id: auth.profile.id,
          status: 'NHAP' as const,
          created_at: '2026-12-14T00:00:00Z',
          chapter_count: 0,
          lesson_count: 0,
          can_delete: true,
          can_publish: false,
        }
    if (!course) courses.push(saved)
    state.mutations++
    return route.fulfill({ status: course ? 200 : 201, json: saved })
  })
  return { ...auth, courses, fields, tags, courseState: state, history }
}
