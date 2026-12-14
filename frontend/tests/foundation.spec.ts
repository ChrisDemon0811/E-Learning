import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { mockAuth } from './fixtures/auth'

test('public layout, navigation and honest course placeholder', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Học đúng điều bạn cần.')
  await page.getByRole('link', { name: 'Khám phá không gian học', exact: true }).click()
  await expect(page).toHaveURL('/khoa-hoc')
  await expect(page.getByText('Trang khung', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Danh mục đang được chuẩn bị' })).toBeVisible()
  await expect(page).toHaveTitle(/Khám phá khóa học — Luma/)
})

test('dashboard routes are labelled previews without personal numbers', async ({ page }) => {
  const auth = await mockAuth(page)
  await auth.login()
  await page.goto('/hoc-tap')
  await expect(page.getByText('Các chức năng học tập đang được xây dựng.')).toBeVisible()
  await page
    .getByRole('navigation', { name: 'Điều hướng học tập', exact: true })
    .getByRole('link', { name: 'Năng lực của tôi' })
    .click()
  await expect(page.getByRole('heading', { name: 'Năng lực của tôi', exact: true })).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Mỗi lần học là một lần hiểu rõ hơn' }),
  ).toBeVisible()
  await page.goto('/quan-tri')
  await expect(page).toHaveURL('/khong-co-quyen')
})

for (const width of [390, 768, 1440]) {
  test(`responsive layouts have no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const auth = await mockAuth(page)
    await auth.login()
    for (const path of [
      '/',
      '/khoa-hoc',
      '/lo-trinh',
      '/ve-luma',
      '/hoc-tap',
      '/hoc-tap/nang-luc',
    ]) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true)
    }
  })
}

test('mobile menu supports Escape, focus return and navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const auth = await mockAuth(page)
  await auth.login()
  await page.goto('/')
  const trigger = page.getByRole('button', { name: 'Mở menu', exact: true })
  await trigger.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await expect(trigger).toBeFocused()
  await trigger.click()
  await page
    .getByRole('dialog')
    .getByRole('link', { name: 'Lộ trình học tập', exact: true })
    .click()
  await expect(page).toHaveURL('/lo-trinh')
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await page.goto('/hoc-tap')
  await page.getByRole('button', { name: 'Mở điều hướng học tập' }).click()
  await page.getByRole('dialog').getByRole('link', { name: 'Khóa học của tôi' }).click()
  await expect(page.getByRole('heading', { name: 'Khóa học của tôi', exact: true })).toBeVisible()
})

test('404 page has a real route back home', async ({ page }) => {
  await page.goto('/duong-dan-khong-ton-tai')
  await expect(page.getByText('TRANG KHÔNG TỒN TẠI')).toBeVisible()
  await page.getByRole('link', { name: 'Về trang chủ', exact: true }).click()
  await expect(page).toHaveURL('/')
})

test('deep links with a trailing slash keep their page and title', async ({ page }) => {
  const auth = await mockAuth(page)
  await auth.login()
  await page.goto('/hoc-tap/nang-luc/')
  await expect(page.getByRole('heading', { name: 'Năng lực của tôi', exact: true })).toBeVisible()
  await expect(page).toHaveTitle('Năng lực của tôi — Luma')
})

test('loading, error, retry and notification use the actual status component', async ({ page }) => {
  let fail = true
  await page.route('**/api/v1/health{,/ready}', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 300))
    if (fail)
      return route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: '{"private":"not-for-ui"}',
      })
    await route.fulfill({
      json: route.request().url().endsWith('/ready')
        ? { status: 'ready', checks: { supabase: 'ok' } }
        : { status: 'ok', service: 'e-learning-backend', version: '0.1.0' },
    })
  })
  await page.goto('/trang-thai')
  await expect(page.getByText('Đang kiểm tra kết nối…')).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('Chưa thể tải thông tin')
  await expect(page.getByText('not-for-ui')).not.toBeVisible()
  fail = false
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Kết nối đang hoạt động' })).toBeVisible()
  await expect(page.getByText('Kết nối hoạt động bình thường.')).toBeVisible()
})

test('browser connects directly to live FastAPI health APIs with CORS', async ({ page }) => {
  const responses: number[] = []
  page.on('response', (response) => {
    if (response.url().includes(':8000/api/v1/health')) responses.push(response.status())
  })
  await page.goto('/trang-thai')
  await expect(page.getByRole('heading', { name: 'Kết nối đang hoạt động' })).toBeVisible({
    timeout: 15000,
  })
  expect(responses).toContain(200)
  const result = await page.evaluate(async () => {
    const response = await fetch('http://127.0.0.1:8000/api/v1/health/ready')
    return { status: response.status, body: await response.json() }
  })
  expect(result).toEqual({ status: 200, body: { status: 'ready', checks: { supabase: 'ok' } } })
})

for (const width of [390, 1440]) {
  test(`foundation accessibility checks at ${width}px`, async ({ page }) => {
    test.setTimeout(60000)
    // Isolate axe/layout from upstream availability; the live CORS test above is unmocked.
    await page.route('**/api/v1/health{,/ready}', (route) =>
      route.fulfill({
        json: route.request().url().endsWith('/ready')
          ? { status: 'ready', checks: { supabase: 'ok' } }
          : { status: 'ok', service: 'e-learning-backend', version: '0.1.0' },
      }),
    )
    await page.setViewportSize({ width, height: 900 })
    const auth = await mockAuth(page)
    await auth.login()
    for (const path of ['/', '/hoc-tap', '/khoa-hoc', '/lo-trinh', '/ve-luma', '/trang-thai']) {
      await page.goto(path)
      await page.evaluate(() => document.fonts.ready)
      if (path === '/trang-thai') await page.locator('.connection-success').waitFor()
      const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
      expect(
        result.violations.map((v) => ({
          id: v.id,
          nodes: v.nodes.map((n) => ({ target: n.target, summary: n.failureSummary })),
        })),
        path,
      ).toEqual([])
    }
  })
}
