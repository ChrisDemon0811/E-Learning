import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { mockCurriculum } from './fixtures/curriculum'
import { mockAuth } from './fixtures/auth'
const path = '/giang-day/khoa-hoc/1/noi-dung'

test('create chapter, topic and all lesson types using curriculum editor', async ({ page }) => {
  const f = await mockCurriculum(page, true)
  await f.login()
  await page.goto(path)
  await expect(page.getByRole('heading', { name: 'Chưa có chương nào' })).toBeVisible()
  await page.getByRole('button', { name: 'Thêm chương', exact: true }).click()
  await page.getByLabel('Tiêu đề', { exact: true }).fill('Chương đầu tiên')
  await page.getByRole('button', { name: 'Lưu nội dung', exact: true }).click()
  await page.getByRole('button', { name: 'Thêm chủ đề', exact: true }).click()
  await page.getByLabel('Tên chủ đề', { exact: true }).fill('Chủ đề mới')
  await page.getByLabel('Mô tả chủ đề').fill('Mô tả mới')
  await page.getByRole('button', { name: 'Lưu nội dung', exact: true }).click()
  for (const [kind, name] of [
    ['VAN_BAN', 'Bài chữ mới'],
    ['VIDEO', 'Bài video mới'],
    ['TAI_LIEU', 'Bài tài liệu mới'],
  ]) {
    await page.getByRole('button', { name: 'Thêm bài học', exact: true }).click()
    await page.getByLabel('Tiêu đề', { exact: true }).fill(name!)
    await page
      .getByLabel('Chủ đề kiến thức', { exact: true })
      .selectOption(String(f.tree.chapters[0]!.topics[0]!.id))
    await page.getByLabel('Loại bài học', { exact: true }).selectOption(kind!)
    if (kind === 'VAN_BAN')
      await page.getByLabel('Nội dung văn bản', { exact: true }).fill('Nội dung văn bản mới')
    else
      await page
        .getByLabel(kind === 'VIDEO' ? 'URL video trực tiếp' : 'URL tài liệu', { exact: true })
        .fill(
          kind === 'VIDEO'
            ? 'https://media.example.org/new.mp4'
            : 'https://docs.example.org/new.pdf',
        )
    await page.getByLabel('Thời lượng (phút)').fill('180')
    await page.getByText('Xem trước nội dung đang nhập', { exact: true }).click()
    await page.getByRole('button', { name: 'Lưu nội dung', exact: true }).click()
    await expect(page.locator('.curriculum-lesson').filter({ hasText: name! })).toBeVisible()
  }
  expect(f.tree.chapters[0]!.lessons.map((l) => l.kind)).toEqual(['VAN_BAN', 'VIDEO', 'TAI_LIEU'])
  await page.getByRole('button', { name: 'Sửa chương Chương đầu tiên', exact: true }).click()
  await page.getByLabel('Tiêu đề', { exact: true }).fill('Chương đã sửa')
  await page.getByRole('button', { name: 'Lưu nội dung', exact: true }).click()
  await expect(page.getByRole('button', { name: /Chương đã sửa/ }).first()).toBeVisible()
})
test('reorder whole chapter/lesson lists and collapse/expand tree', async ({ page }) => {
  const f = await mockCurriculum(page)
  await f.login()
  await page.goto(path)
  await page
    .getByRole('button', { name: 'Đưa chương Chương nâng cao fixture lên', exact: true })
    .click()
  await expect(page.locator('.curriculum-chapter').first()).toContainText('Chương nâng cao fixture')
  await page.getByRole('button', { name: 'Đưa bài Bài video fixture lên', exact: true }).click()
  await expect(page.locator('.curriculum-lesson').first()).toContainText('Bài video fixture')
  expect(f.curriculumState.writes[0]).toEqual({ op: 'chapter_order', ordered_ids: [2, 1] })
  expect(f.curriculumState.writes[1]).toEqual({
    op: 'lesson_order',
    chapter_id: 1,
    ordered_ids: [2, 1],
  })
  await page.getByRole('button', { name: 'Thu gọn', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Thêm bài học', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Mở tất cả', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Thêm bài học', exact: true })).toHaveCount(2)
})
test('edit topics/lessons, select same chapter, preview escaped text and document', async ({
  page,
}) => {
  const f = await mockCurriculum(page)
  await f.login()
  await page.goto(path)
  await page.getByRole('button', { name: 'Xem trước Bài văn bản fixture', exact: true }).click()
  await expect(page.locator('.lesson-text-preview')).toContainText(
    '<script>window.fixtureXss=true</script>',
  )
  expect(await page.evaluate(() => Reflect.get(window, 'fixtureXss'))).toBeUndefined()
  await page.getByRole('button', { name: 'Đóng hộp thoại' }).click()
  await page.getByRole('button', { name: 'Sửa chủ đề Kiến thức nền fixture', exact: true }).click()
  await page.getByLabel('Tên chủ đề', { exact: true }).fill('Chủ đề đã sửa')
  await page.getByRole('button', { name: 'Lưu nội dung', exact: true }).click()
  await page.getByRole('button', { name: 'Sửa bài Bài văn bản fixture', exact: true }).click()
  await expect(page.getByLabel('Chủ đề kiến thức', { exact: true }).locator('option')).toHaveCount(
    2,
  )
  await page.getByLabel('Tiêu đề', { exact: true }).fill('Tài liệu đã sửa')
  await page.getByLabel('Loại bài học', { exact: true }).selectOption('TAI_LIEU')
  await page.getByLabel('URL tài liệu', { exact: true }).fill('https://docs.example.org/a.pdf')
  await page.getByRole('button', { name: 'Lưu nội dung', exact: true }).click()
  await page.getByRole('button', { name: 'Xem trước Tài liệu đã sửa', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Mở tài liệu để xem trước ↗' })).toHaveAttribute(
    'rel',
    'noopener noreferrer',
  )
  expect(f.tree.chapters[0]!.lessons[0]!.content).toBeNull()
})
test('prerequisites across chapters and reject cycle without hiding error', async ({ page }) => {
  const f = await mockCurriculum(page)
  await f.login()
  await page.goto(path)
  await page
    .getByRole('button', { name: 'Tiên quyết của Kiến thức nâng cao fixture', exact: true })
    .click()
  await page.getByLabel('Kiến thức nền fixture', { exact: true }).uncheck()
  await page.getByRole('button', { name: 'Lưu nội dung', exact: true }).click()
  expect(f.tree.chapters[1]!.topics[0]!.prerequisite_ids).toEqual([])
  await page
    .getByRole('button', { name: 'Tiên quyết của Kiến thức nền fixture', exact: true })
    .click()
  await page.getByLabel('Kiến thức nâng cao fixture', { exact: true }).check()
  f.curriculumState.nextError = 'PREREQUISITE_CYCLE'
  await page.getByRole('button', { name: 'Lưu nội dung', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('tạo chu trình')
  await expect(page.getByRole('alert')).not.toContainText('PRIVATE')
  expect(f.tree.chapters[0]!.topics[0]!.prerequisite_ids).toEqual([])
})
test('confirm deletion and preserve referenced history on rejection', async ({ page }) => {
  const f = await mockCurriculum(page)
  await f.login()
  await page.goto(path)
  await page
    .getByRole('button', { name: 'Xóa chương Chương nền tảng fixture', exact: true })
    .click()
  await page.getByRole('button', { name: 'Hủy', exact: true }).click()
  expect(f.tree.chapters).toHaveLength(2)
  await page.getByRole('button', { name: 'Xóa bài Bài văn bản fixture', exact: true }).click()
  f.curriculumState.nextError = 'CURRICULUM_IN_USE'
  await page.getByRole('button', { name: 'Xóa nội dung', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('đang có tham chiếu')
  expect(f.tree.chapters[0]!.lessons).toHaveLength(2)
  await page.getByRole('button', { name: 'Đóng hộp thoại' }).click()
  await page.getByRole('button', { name: 'Xóa bài Bài video fixture', exact: true }).click()
  await page.getByRole('button', { name: 'Xóa nội dung', exact: true }).click()
  await expect(page.getByRole('dialog')).not.toBeVisible()
  expect(f.tree.chapters[0]!.lessons).toHaveLength(1)
})
test('loading error retry foreign content and stale save', async ({ page }) => {
  const f = await mockCurriculum(page)
  f.curriculumState.failRead = true
  await f.login()
  await page.goto(path)
  await expect(page.getByRole('alert')).toBeVisible()
  f.curriculumState.failRead = false
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click()
  await page.getByRole('button', { name: 'Thêm chương', exact: true }).click()
  await page.getByLabel('Tiêu đề', { exact: true }).fill('Stale chapter')
  f.curriculumState.nextError = 'STALE_CURRICULUM'
  await page.getByRole('button', { name: 'Lưu nội dung', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('đã thay đổi')
  expect(f.tree.chapters).toHaveLength(2)
  await page.getByRole('button', { name: 'Đóng hộp thoại' }).click()
  f.curriculumState.foreign = true
  await page.getByRole('button', { name: 'Tải lại cấu trúc', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Không tìm thấy khóa học')
  await expect(page.locator('.curriculum-tree')).toHaveCount(0)
})
for (const role of ['ADMIN', 'HOC_VIEN'] as const)
  test(`${role} cannot access curriculum`, async ({ page }) => {
    const auth = await mockAuth(page, role)
    await auth.login()
    await page.goto(path)
    await expect(page).toHaveURL(/khong-co-quyen/)
  })
for (const width of [390, 768, 1440])
  test(`curriculum responsive and accessible ${width}px`, async ({ page }) => {
    const f = await mockCurriculum(page)
    await page.setViewportSize({ width, height: 1000 })
    await f.login()
    await page.goto(path)
    await expect(page.locator('.curriculum-tree')).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true)
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations,
    ).toEqual([])
    await page.screenshot({
      path: test.info().outputPath('curriculum-tree-fixture.png'),
      fullPage: true,
    })
    await page.getByRole('button', { name: 'Thêm bài học', exact: true }).first().click()
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations,
    ).toEqual([])
    await page.screenshot({
      path: test.info().outputPath('curriculum-editor-fixture.png'),
      fullPage: false,
    })
  })
