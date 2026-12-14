import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { mockAuth } from './fixtures/auth'

test('anonymous dashboard redirects to login without exposing content', async ({ page }) => {
  await mockAuth(page)
  await page.goto('/quan-tri')
  await expect(page).toHaveURL('/dang-nhap')
  await expect(page.getByLabel('Mật khẩu', { exact: true })).toBeVisible()
  await expect(page.locator('.dashboard-shell')).toHaveCount(0)
})

test('login, persistent session, profile update and logout', async ({ page }) => {
  const auth = await mockAuth(page)
  await auth.login()
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Chào bạn')
  await page.goto('/ho-so')
  await page.getByLabel('Họ và tên').fill('Học viên đã cập nhật')
  await page.getByLabel('Mục tiêu học tập').fill('Học PostgreSQL')
  await page.getByRole('button', { name: 'Lưu hồ sơ' }).click()
  await expect(page.getByText('Hồ sơ đã được cập nhật.')).toBeVisible()
  await expect(page.getByLabel('Họ và tên')).toHaveValue('Học viên đã cập nhật')
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click()
  await expect(page).toHaveURL('/dang-nhap')
  await page.goto('/ho-so')
  await expect(page).toHaveURL('/dang-nhap')
})

for (const role of ['ADMIN', 'GIANG_VIEN', 'HOC_VIEN'] as const) {
  test(`role dashboard and cross-role denial: ${role}`, async ({ page }) => {
    const auth = await mockAuth(page, role)
    await auth.login()
    await page.goto('/khong-gian')
    await expect(page).toHaveURL(
      role === 'ADMIN' ? '/quan-tri' : role === 'GIANG_VIEN' ? '/giang-day' : '/hoc-tap',
    )
    await page.goto(role === 'ADMIN' ? '/giang-day' : '/quan-tri')
    await expect(page).toHaveURL('/khong-co-quyen')
  })
}

test('account locked after login is rechecked on focus', async ({ page }) => {
  const auth = await mockAuth(page)
  await auth.login()
  auth.state.locked = true
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page).toHaveURL('/tai-khoan-bi-khoa')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tài khoản đang bị khóa.')
  await page.goto('/hoc-tap')
  await expect(page).toHaveURL('/tai-khoan-bi-khoa')
})

test('invalid credentials are safe and profile outages fail closed with retry', async ({
  page,
}) => {
  const auth = await mockAuth(page)
  auth.state.invalidLogin = true
  await page.goto('/dang-nhap')
  await page.getByLabel('Email', { exact: true }).fill('browser@example.invalid')
  await page.getByLabel('Mật khẩu', { exact: true }).fill('Wrong-Fixture')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Email hoặc mật khẩu chưa đúng.')
  await expect(page.getByText('sensitive upstream body')).toHaveCount(0)
  auth.state.invalidLogin = false
  await auth.login()
  auth.state.failProfile = true
  await page.reload()
  await expect(page.getByRole('alert')).toBeVisible()
  auth.state.failProfile = false
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Chào bạn')
})

test('signup sends name only, confirms password and waits for email', async ({ page }) => {
  const auth = await mockAuth(page)
  await page.goto('/dang-ky')
  await page.getByLabel('Họ và tên').fill('Học viên mới')
  await page.getByLabel('Email', { exact: true }).fill('browser@example.invalid')
  await page.getByLabel('Mật khẩu', { exact: true }).fill('BrowserFixture-Only-2026')
  await page.getByLabel('Nhập lại mật khẩu', { exact: true }).fill('Does-Not-Match')
  await page.getByRole('button', { name: 'Tạo tài khoản học viên' }).click()
  await expect(page.getByRole('alert')).toHaveText('Hai mật khẩu chưa khớp.')
  await page.getByLabel('Nhập lại mật khẩu', { exact: true }).fill('BrowserFixture-Only-2026')
  await page.getByRole('button', { name: 'Tạo tài khoản học viên' }).click()
  await expect(page.getByRole('heading', { name: 'Kiểm tra hộp thư của bạn.' })).toBeVisible()
  expect(auth.state.signupData?.data).toEqual({ ho_ten: 'Học viên mới' })
  await page.getByRole('link', { name: 'Về đăng nhập', exact: true }).click()
  await expect(page.getByLabel('Mật khẩu', { exact: true })).toBeVisible()
  await page.goto('/hoc-tap')
  await expect(page).toHaveURL('/dang-nhap')
})

test('PKCE confirmation callback restores session and removes code from URL', async ({ page }) => {
  await mockAuth(page)
  await page.goto('/dang-ky')
  await page.getByLabel('Họ và tên').fill('Học viên mới')
  await page.getByLabel('Email', { exact: true }).fill('browser@example.invalid')
  await page.getByLabel('Mật khẩu', { exact: true }).fill('BrowserFixture-Only-2026')
  await page.getByLabel('Nhập lại mật khẩu', { exact: true }).fill('BrowserFixture-Only-2026')
  await page.getByRole('button', { name: 'Tạo tài khoản học viên' }).click()
  await expect(page.getByRole('heading', { name: 'Kiểm tra hộp thư của bạn.' })).toBeVisible()
  await page.goto('/xac-thuc/callback?code=fixture-confirmation-code')
  await expect(page).toHaveURL('/hoc-tap')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Chào bạn')
})

test('expired callback fails safely without authenticated dashboard', async ({ page }) => {
  const auth = await mockAuth(page)
  auth.state.invalidLogin = true
  await page.goto('/xac-thuc/callback?code=fixture-expired-code')
  await expect(page.getByRole('alert')).toContainText('Liên kết đã hết hạn hoặc không hợp lệ.')
  await expect(page).toHaveURL('/xac-thuc/callback')
  await page.goto('/ho-so')
  await expect(page).toHaveURL('/dang-nhap')
})

test('forgot password and PKCE recovery update password then sign out', async ({ page }) => {
  const auth = await mockAuth(page)
  await page.goto('/quen-mat-khau')
  await page.getByLabel('Email', { exact: true }).fill('browser@example.invalid')
  await page.getByRole('button', { name: 'Gửi email khôi phục' }).click()
  await expect(page.getByRole('heading', { name: 'Kiểm tra hộp thư của bạn.' })).toBeVisible()
  await page.goto('/dat-lai-mat-khau?code=fixture-recovery-code')
  await page.getByLabel('Mật khẩu mới', { exact: true }).fill('New-BrowserFixture-2026')
  await page.getByLabel('Nhập lại mật khẩu mới').fill('New-BrowserFixture-2026')
  await page.getByRole('button', { name: 'Cập nhật mật khẩu', exact: true }).click()
  await expect(page.getByText('Mật khẩu đã được cập nhật. Bạn có thể đăng nhập lại.')).toBeVisible()
  expect(auth.state.passwordUpdates).toBe(1)
  await expect(page).toHaveURL('/dat-lai-mat-khau')
})

test('expired persisted session refreshes before guarded profile access', async ({ page }) => {
  const auth = await mockAuth(page)
  await auth.login()
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => /^sb-.*-auth-token$/.test(k))!
    const session = JSON.parse(localStorage.getItem(key)!) as Record<string, unknown>
    session.expires_at = Math.floor(Date.now() / 1000) - 60
    localStorage.setItem(key, JSON.stringify(session))
  })
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Chào bạn')
  expect(auth.state.refreshes).toBeGreaterThan(0)
})

for (const width of [390, 1440]) {
  test(`auth forms and profile accessibility at ${width}px`, async ({ page }) => {
    test.setTimeout(60000)
    const auth = await mockAuth(page)
    await page.setViewportSize({ width, height: 900 })
    for (const path of ['/dang-nhap', '/dang-ky', '/quen-mat-khau', '/dat-lai-mat-khau']) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
      expect(
        result.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
        path,
      ).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      )
    }
    await auth.login()
    await page.goto('/ho-so')
    await expect(page.getByLabel('Họ và tên')).toBeVisible()
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
    expect(result.violations.map((v) => v.id)).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
}
