import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { mockAdmin } from './fixtures/admin'
import { mockAuth } from './fixtures/auth'

test('admin sidebar, statistics, user search/filter and pagination', async ({ page }) => {
  const fixture = await mockAdmin(page)
  await fixture.login()
  await expect(page.getByRole('heading', { name: 'Tổng quan quản trị', exact: true })).toBeVisible()
  await expect(page.locator('.admin-stat-summary strong')).toHaveText('25')
  await page
    .getByRole('navigation', { name: 'Quản lý hệ thống' })
    .getByRole('link', { name: 'Người dùng', exact: true })
    .click()
  await expect(page.locator('.admin-user-list > li')).toHaveCount(20)
  await page.getByRole('button', { name: 'Trang sau' }).click()
  await expect(page.locator('.admin-user-list > li')).toHaveCount(5)
  await page.getByLabel('Tìm người dùng').fill('fixture-3@')
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click()
  await expect(page.locator('.admin-user-list > li')).toHaveCount(1)
  await expect(page.locator('.admin-user-list')).toContainText('fixture-3@example.invalid')
  await page.getByRole('combobox', { name: 'Vai trò', exact: true }).selectOption('ADMIN')
  await expect(page.getByRole('heading', { name: 'Chưa có người dùng phù hợp' })).toBeVisible()
  await page.getByLabel('Tìm người dùng').fill('')
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click()
  await page.getByRole('combobox', { name: 'Vai trò', exact: true }).selectOption('')
  await page.getByRole('combobox', { name: 'Trạng thái', exact: true }).selectOption('BI_KHOA')
  await expect(page.locator('.admin-user-list > li')).toHaveCount(1)
  await expect(page.locator('.admin-user-list')).toContainText('Bị khóa')
})

test('user detail confirms role change and lock/unlock; self controls disabled', async ({
  page,
}) => {
  const fixture = await mockAdmin(page)
  await fixture.login()
  const student = fixture.users.find((x) => x.role === 'HOC_VIEN')!
  await page.goto(`/quan-tri/nguoi-dung/${student.id}`)
  await page.getByLabel('Vai trò tài khoản').selectOption('GIANG_VIEN')
  await page.getByRole('button', { name: 'Xem lại thay đổi' }).click()
  await expect(page.getByRole('dialog')).toContainText('Học viên → Giảng viên')
  expect(fixture.adminState.mutations).toHaveLength(0)
  await page.getByRole('button', { name: 'Hủy', exact: true }).click()
  await page.getByRole('button', { name: 'Xem lại thay đổi' }).click()
  await page.getByRole('button', { name: 'Xác nhận thay đổi' }).click()
  await expect(page.getByText('Đã cập nhật quyền truy cập.', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Vai trò tài khoản')).toHaveValue('GIANG_VIEN')
  for (const status of ['BI_KHOA', 'HOAT_DONG']) {
    await page.getByLabel('Trạng thái tài khoản').selectOption(status)
    await page.getByRole('button', { name: 'Xem lại thay đổi' }).click()
    await page.getByRole('button', { name: 'Xác nhận thay đổi' }).click()
    await expect(page.getByRole('dialog')).not.toBeVisible()
    await expect(page.getByLabel('Trạng thái tài khoản')).toHaveValue(status)
  }
  expect(fixture.adminState.mutations).toHaveLength(3)
  await page.goto(`/quan-tri/nguoi-dung/${fixture.profile.id}`)
  await expect(page.getByLabel('Vai trò tài khoản')).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Xem lại thay đổi' })).toBeDisabled()
})

test('stale/last-admin failure stays in confirmation with safe message', async ({ page }) => {
  const fixture = await mockAdmin(page)
  await fixture.login()
  const student = fixture.users.find((x) => x.role === 'HOC_VIEN')!
  await page.goto(`/quan-tri/nguoi-dung/${student.id}`)
  await page.getByLabel('Vai trò tài khoản').selectOption('ADMIN')
  await page.getByRole('button', { name: 'Xem lại thay đổi' }).click()
  for (const [code, message] of [
    ['LAST_ACTIVE_ADMIN', 'Admin hoạt động cuối cùng'],
    ['STALE_USER', 'Thông tin quyền đã thay đổi'],
  ]) {
    fixture.adminState.nextMutationError = code
    await page.getByRole('button', { name: 'Xác nhận thay đổi' }).click()
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText(message)
    await expect(page.getByText('private upstream text')).toHaveCount(0)
  }
})

for (const [kind, noun] of [
  ['fields', 'lĩnh vực'],
  ['tags', 'thẻ'],
] as const) {
  test(`category create/edit/search/delete and constraints: ${kind}`, async ({ page }) => {
    const fixture = await mockAdmin(page)
    await fixture.login()
    await page.goto(kind === 'fields' ? '/quan-tri/linh-vuc' : '/quan-tri/the')
    await page.getByRole('button', { name: `Thêm ${noun}`, exact: true }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(`Tên ${noun}`, { exact: true }).fill('Danh mục kiểm thử mới')
    if (kind === 'fields') await dialog.getByLabel('Mô tả', { exact: true }).fill('Mô tả kiểm thử')
    await dialog.getByRole('button', { name: 'Lưu thông tin' }).click()
    await expect(dialog).not.toBeVisible()
    await page.getByRole('button', { name: 'Chỉnh sửa Danh mục kiểm thử mới' }).click()
    await dialog.getByLabel(`Tên ${noun}`, { exact: true }).fill('Danh mục đã chỉnh sửa')
    await dialog.getByRole('button', { name: 'Lưu thông tin' }).click()
    await expect(dialog).not.toBeVisible()
    await page.getByLabel(`Tìm ${noun}`, { exact: true }).fill('đã chỉnh sửa')
    await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click()
    await expect(page.locator('.admin-category-list > li')).toHaveCount(1)
    await page.getByRole('button', { name: 'Xóa Danh mục đã chỉnh sửa', exact: true }).click()
    await expect(dialog).toContainText('Chỉ có thể xóa khi chưa được tham chiếu.')
    await dialog.getByRole('button', { name: 'Xác nhận xóa' }).click()
    await expect(page.getByRole('heading', { name: `Chưa có ${noun} phù hợp` })).toBeVisible()
    await page.getByLabel(`Tìm ${noun}`, { exact: true }).fill('')
    await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click()
    if (kind === 'fields') {
      await page
        .getByRole('button', { name: 'Xóa Fixture lĩnh vực đang dùng', exact: true })
        .click()
      await dialog.getByRole('button', { name: 'Xác nhận xóa' }).click()
      await expect(dialog.getByRole('alert')).toContainText('đang được khóa học')
      await dialog.getByRole('button', { name: 'Hủy', exact: true }).click()
    }
    await page.getByRole('button', { name: `Thêm ${noun}`, exact: true }).click()
    await dialog
      .getByLabel(`Tên ${noun}`, { exact: true })
      .fill(kind === 'fields' ? 'Fixture lĩnh vực đang dùng' : 'Fixture thẻ')
    await dialog.getByRole('button', { name: 'Lưu thông tin' }).click()
    await expect(dialog.getByRole('alert')).toContainText('Tên này đã tồn tại')
  })
}

test('admin loading, error retry and not-found states', async ({ page }) => {
  const fixture = await mockAdmin(page)
  await fixture.login()
  fixture.adminState.delay = 300
  fixture.adminState.failList = true
  await page.goto('/quan-tri/linh-vuc')
  await expect(page.getByText('Đang tải dữ liệu…', { exact: true })).toBeVisible()
  await expect(page.getByRole('alert')).toBeVisible()
  fixture.adminState.failList = false
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click()
  await expect(page.locator('.admin-category-list > li')).toHaveCount(2)
  await page.goto('/quan-tri/nguoi-dung/00000000-0000-4000-8000-000000000999')
  await expect(page.getByRole('alert')).toContainText('Không tìm thấy người dùng.')
})

for (const role of ['HOC_VIEN', 'GIANG_VIEN'] as const) {
  test(`${role} cannot open admin pages`, async ({ page }) => {
    const fixture = await mockAuth(page, role)
    await fixture.login()
    for (const path of ['/quan-tri/nguoi-dung', '/quan-tri/linh-vuc', '/quan-tri/the']) {
      await page.goto(path)
      await expect(page).toHaveURL('/khong-co-quyen')
    }
  })
}

for (const width of [390, 768, 1440]) {
  test(`admin responsive layouts and accessibility ${width}px`, async ({ page }, testInfo) => {
    test.setTimeout(60000)
    const fixture = await mockAdmin(page)
    await fixture.login()
    await page.setViewportSize({ width, height: 1000 })
    for (const path of [
      '/quan-tri',
      '/quan-tri/nguoi-dung',
      '/quan-tri/linh-vuc',
      '/quan-tri/the',
      `/quan-tri/nguoi-dung/${fixture.users[2].id}`,
    ]) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.getByText('Đang tải dữ liệu…', { exact: true })).toHaveCount(0)
      const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
      expect(
        result.violations.map((x) => ({
          id: x.id,
          nodes: x.nodes.map((n) => ({ target: n.target, summary: n.failureSummary })),
        })),
        path,
      ).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      )
      if (path === '/quan-tri/nguoi-dung' && width !== 768)
        await page.screenshot({
          path: testInfo.outputPath('admin-users-fixture.png'),
          fullPage: true,
        })
    }
    await page.goto('/quan-tri/linh-vuc')
    await page.getByRole('button', { name: 'Thêm lĩnh vực', exact: true }).click()
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
    expect(
      result.violations.map((x) => ({ id: x.id, nodes: x.nodes.map((n) => n.target) })),
    ).toEqual([])
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).not.toBeVisible()
  })
}
