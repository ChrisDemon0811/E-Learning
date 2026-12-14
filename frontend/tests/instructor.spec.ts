import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { mockInstructor } from './fixtures/instructor'
import { mockAuth } from './fixtures/auth'

test('instructor course list searches, filters and paginates', async ({ page }) => {
  const fixture = await mockInstructor(page)
  await fixture.login()
  await expect(page.locator('.instructor-course-card')).toHaveCount(20)
  await page.getByRole('button', { name: 'Trang sau' }).click()
  await expect(page.locator('.instructor-course-card')).toHaveCount(2)
  await page.getByLabel('Tìm khóa học', { exact: true }).fill('khóa học 02')
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click()
  await expect(page.locator('.instructor-course-card')).toHaveCount(1)
  await page.getByRole('combobox', { name: 'Trạng thái', exact: true }).selectOption('AN')
  await expect(page.getByRole('heading', { name: 'Chưa có khóa học phù hợp' })).toBeVisible()
})

test('create/edit course, choose field/level/multiple tags, remove cover', async ({ page }) => {
  const fixture = await mockInstructor(page)
  await fixture.login()
  await page.getByRole('link', { name: 'Tạo khóa học', exact: true }).click()
  await page.getByLabel('Tiêu đề khóa học', { exact: true }).fill('Khóa học mới từ fixture')
  const rechecked = page.waitForResponse(
    (response) => response.url().endsWith('/api/v1/me') && response.status() === 200,
  )
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await rechecked
  await expect(page.getByLabel('Tiêu đề khóa học', { exact: true })).toHaveValue(
    'Khóa học mới từ fixture',
  )
  await page.getByLabel('Mô tả khóa học', { exact: true }).fill('Mô tả được nhập từ giao diện.')
  await page.getByRole('combobox', { name: 'Lĩnh vực khóa học', exact: true }).selectOption('1')
  await page.getByLabel('Fixture thẻ 1', { exact: true }).check()
  await page.getByLabel('Fixture thẻ 2', { exact: true }).check()
  await page.getByLabel('URL ảnh bìa', { exact: true }).fill('https://images.example.org/cover.jpg')
  await page.route('https://images.example.org/**', (route) => route.abort())
  await page.getByRole('button', { name: 'Tạo khóa học nháp', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Khóa học mới từ fixture', exact: true }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Xuất bản khóa học' })).toBeDisabled()
  await page.getByRole('link', { name: 'Chỉnh sửa thông tin', exact: true }).click()
  await page.getByLabel('Tiêu đề khóa học', { exact: true }).fill('Khóa học đã chỉnh sửa')
  await page.getByRole('combobox', { name: 'Lĩnh vực khóa học', exact: true }).selectOption('2')
  await page
    .getByRole('combobox', { name: 'Cấp độ khóa học', exact: true })
    .selectOption('TRUNG_CAP')
  await page.getByLabel('Fixture thẻ 1', { exact: true }).uncheck()
  await page.getByLabel('Fixture thẻ 3', { exact: true }).check()
  await page.getByRole('button', { name: 'Gỡ ảnh bìa', exact: true }).click()
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Khóa học đã chỉnh sửa', exact: true }),
  ).toBeVisible()
  const saved = fixture.courses.find((c) => c.title === 'Khóa học đã chỉnh sửa')!
  expect(saved.field_id).toBe(2)
  expect(saved.level).toBe('TRUNG_CAP')
  expect(saved.cover_url).toBeNull()
  expect(saved.tags.map((t) => t.id)).toEqual([2, 3])
})

test('hide published course confirms and keeps history; publish ready course', async ({ page }) => {
  const fixture = await mockInstructor(page)
  await fixture.login()
  await page.goto('/giang-day/khoa-hoc/2')
  await page.getByRole('button', { name: 'Ẩn khóa học', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('Dữ liệu học tập vẫn được giữ.')
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click()
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await expect(page.locator('.course-status')).toHaveText('Đã ẩn')
  expect(fixture.history.get(2)).toBe(5)
  await expect(page.getByRole('button', { name: 'Xóa khóa học nháp', exact: true })).toBeDisabled()
  await page.goto('/giang-day/khoa-hoc/3')
  await page.getByRole('button', { name: 'Xuất bản khóa học', exact: true }).click()
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click()
  await expect(page.locator('.course-status')).toHaveText('Đã xuất bản')
})

test('delete unused draft requires confirmation and handles stale response', async ({ page }) => {
  const fixture = await mockInstructor(page)
  await fixture.login()
  await page.goto('/giang-day/khoa-hoc/1')
  await page.getByRole('button', { name: 'Xóa khóa học nháp', exact: true }).click()
  await page.getByRole('button', { name: 'Hủy', exact: true }).click()
  expect(fixture.courses.some((c) => c.id === 1)).toBe(true)
  await page.getByRole('button', { name: 'Xóa khóa học nháp', exact: true }).click()
  fixture.courseState.nextError = 'STALE_COURSE'
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Khóa học đã thay đổi')
  await expect(page.getByText('private fixture error')).toHaveCount(0)
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click()
  await expect(page).toHaveURL('/giang-day/khoa-hoc')
  expect(fixture.courses.some((c) => c.id === 1)).toBe(false)
})

test('validation rejects unsafe cover and empty catalog has no invented choices', async ({
  page,
}) => {
  const fixture = await mockInstructor(page)
  await fixture.login()
  await page.goto('/giang-day/khoa-hoc/tao-moi')
  await page.getByLabel('Tiêu đề khóa học', { exact: true }).fill('Test URL')
  await page.getByRole('combobox', { name: 'Lĩnh vực khóa học', exact: true }).selectOption('1')
  await page.getByLabel('URL ảnh bìa', { exact: true }).fill('http://images.example.org/x')
  await page.getByRole('button', { name: 'Tạo khóa học nháp', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('URL HTTPS')
  expect(fixture.courseState.mutations).toBe(0)
  fixture.courseState.emptyFields = true
  await page.reload()
  await expect(page.getByText('Chưa có lĩnh vực phù hợp.', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tạo khóa học nháp', exact: true })).toBeDisabled()
})

test('not-found ownership, loading and error retry use real components', async ({ page }) => {
  const fixture = await mockInstructor(page)
  await fixture.login()
  await page.goto('/giang-day/khoa-hoc/900')
  await expect(page.getByRole('alert')).toContainText(
    'Không tìm thấy khóa học thuộc quyền quản lý của bạn.',
  )
  fixture.courseState.delay = 250
  fixture.courseState.failList = true
  await page.goto('/giang-day/khoa-hoc')
  await expect(page.getByRole('alert')).toBeVisible()
  fixture.courseState.failList = false
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click()
  await expect(page.locator('.instructor-course-card')).toHaveCount(20)
})

for (const role of ['ADMIN', 'HOC_VIEN'] as const) {
  test(`${role} cannot open instructor course management`, async ({ page }) => {
    const fixture = await mockAuth(page, role)
    await fixture.login()
    for (const path of [
      '/giang-day/khoa-hoc',
      '/giang-day/khoa-hoc/tao-moi',
      '/giang-day/khoa-hoc/1/chinh-sua',
    ]) {
      await page.goto(path)
      await expect(page).toHaveURL('/khong-co-quyen')
    }
  })
}

for (const width of [390, 768, 1440]) {
  test(`instructor responsive and accessibility ${width}px`, async ({ page }, testInfo) => {
    test.setTimeout(60000)
    const fixture = await mockInstructor(page)
    await fixture.login()
    await page.setViewportSize({ width, height: 1000 })
    for (const path of [
      '/giang-day/khoa-hoc',
      '/giang-day/khoa-hoc/tao-moi',
      '/giang-day/khoa-hoc/1',
      '/giang-day/khoa-hoc/2/chinh-sua',
    ]) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.getByText('Đang tải dữ liệu…', { exact: true })).toHaveCount(0)
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
      expect(
        results.violations.map((v) => ({
          id: v.id,
          nodes: v.nodes.map((n) => ({ target: n.target, summary: n.failureSummary })),
        })),
        path,
      ).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      )
      if (path === '/giang-day/khoa-hoc/tao-moi' && width !== 768)
        await page.screenshot({
          path: testInfo.outputPath('instructor-editor-fixture.png'),
          fullPage: true,
        })
    }
  })
}
