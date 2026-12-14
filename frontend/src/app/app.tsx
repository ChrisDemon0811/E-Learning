import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { Toaster } from 'sonner'
import { DashboardLayout, PublicLayout } from './layouts'
import { HomePage, CatalogPage, AboutPage, PathPage, NotFoundPage } from '@/features/public/pages'
import { DashboardPage, DashboardFramePage } from '@/features/dashboard/pages'
import { LoadingState } from '@/shared/components/states'
import { AppErrorBoundary } from './error-boundary'
import { AuthProvider } from '@/features/auth/provider'
import { AdminHomePage, UsersPage, UserDetailPage } from '@/features/administration/users'
import { CategoriesPage } from '@/features/administration/categories'
import { InstructorCoursesPage } from '@/features/teaching/list'
import { CourseCreatePage, CourseEditPage } from '@/features/teaching/editor'
import { CourseDetailPage } from '@/features/teaching/detail'
import { ProtectedRoute, DashboardRedirect } from '@/features/auth/guards'
import {
  AuthPage,
  CallbackPage,
  ResetPasswordPage,
  AccessProblemPage,
  ProfilePage,
} from '@/features/auth/pages'

const StatusPage = lazy(() => import('@/features/system/status-page'))
const CourseCurriculumPage = lazy(() =>
  import('@/features/teaching/curriculum').then((m) => ({ default: m.CourseCurriculumPage })),
)
const titles: Record<string, string> = {
  '/': 'Học theo cách của bạn',
  '/khoa-hoc': 'Khám phá khóa học',
  '/lo-trinh': 'Lộ trình học tập',
  '/ve-luma': 'Về Luma',
  '/trang-thai': 'Trạng thái kết nối',
  '/hoc-tap': 'Không gian học tập',
  '/hoc-tap/khoa-hoc': 'Khóa học của tôi',
  '/hoc-tap/nang-luc': 'Năng lực của tôi',
  '/hoc-tap/lo-trinh': 'Lộ trình cá nhân',
  '/hoc-tap/goi-y': 'Gợi ý dành cho bạn',
  '/giang-day': 'Không gian giảng viên',
  '/giang-day/khoa-hoc': 'Khóa học của tôi',
  '/giang-day/khoa-hoc/tao-moi': 'Tạo khóa học',
  '/quan-tri': 'Không gian quản trị',
  '/quan-tri/nguoi-dung': 'Quản lý người dùng',
  '/quan-tri/linh-vuc': 'Quản lý lĩnh vực',
  '/quan-tri/the': 'Quản lý thẻ khóa học',
  '/dang-nhap': 'Đăng nhập',
  '/dang-ky': 'Đăng ký học viên',
  '/quen-mat-khau': 'Quên mật khẩu',
  '/dat-lai-mat-khau': 'Đặt lại mật khẩu',
  '/xac-thuc/callback': 'Xác thực tài khoản',
  '/ho-so': 'Hồ sơ cá nhân',
  '/khong-co-quyen': 'Không có quyền truy cập',
  '/tai-khoan-bi-khoa': 'Tài khoản bị khóa',
}
function RouteEffects() {
  const pathname = useLocation().pathname.replace(/\/+$/, '') || '/'
  useEffect(() => {
    const fallback = /^\/giang-day\/khoa-hoc\/[0-9]+(?:\/(?:chinh-sua|noi-dung))?$/.test(pathname)
      ? pathname.endsWith('/noi-dung')
        ? 'Nội dung khóa học'
        : pathname.endsWith('/chinh-sua')
          ? 'Chỉnh sửa khóa học'
          : 'Chi tiết khóa học'
      : /^\/quan-tri\/nguoi-dung\/[0-9a-f-]+$/.test(pathname)
        ? 'Chi tiết người dùng'
        : 'Không tìm thấy trang'
    document.title = `${titles[pathname] ?? fallback} — Luma`
    window.scrollTo(0, 0)
    document.getElementById('main-content')?.focus({ preventScroll: true })
  }, [pathname])
  return null
}

export function App() {
  return (
    <AppErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <RouteEffects />
          <Suspense
            fallback={
              <main className="container public-page">
                <LoadingState label="Đang mở không gian…" />
              </main>
            }
          >
            <Routes>
              <Route element={<PublicLayout />}>
                <Route index element={<HomePage />} />
                <Route path="khoa-hoc" element={<CatalogPage />} />
                <Route path="lo-trinh" element={<PathPage />} />
                <Route path="ve-luma" element={<AboutPage />} />
                <Route path="trang-thai" element={<StatusPage />} />
                <Route path="dang-nhap" element={<AuthPage key="login" mode="login" />} />
                <Route path="dang-ky" element={<AuthPage key="signup" mode="signup" />} />
                <Route path="quen-mat-khau" element={<AuthPage key="forgot" mode="forgot" />} />
                <Route path="dat-lai-mat-khau" element={<ResetPasswordPage />} />
                <Route path="xac-thuc/callback" element={<CallbackPage />} />
                <Route path="khong-co-quyen" element={<AccessProblemPage />} />
                <Route path="tai-khoan-bi-khoa" element={<AccessProblemPage locked />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
              <Route element={<ProtectedRoute />}>
                <Route path="khong-gian" element={<DashboardRedirect />} />
                <Route element={<DashboardLayout />}>
                  <Route path="ho-so" element={<ProfilePage />} />
                  <Route element={<ProtectedRoute roles={['HOC_VIEN']} />}>
                    <Route path="hoc-tap" element={<DashboardPage />} />
                    {[
                      'hoc-tap/khoa-hoc',
                      'hoc-tap/nang-luc',
                      'hoc-tap/lo-trinh',
                      'hoc-tap/goi-y',
                    ].map((path) => (
                      <Route key={path} path={path} element={<DashboardFramePage />} />
                    ))}
                  </Route>
                  <Route element={<ProtectedRoute roles={['GIANG_VIEN']} />}>
                    <Route path="giang-day" element={<InstructorCoursesPage />} />
                    <Route path="giang-day/khoa-hoc" element={<InstructorCoursesPage />} />
                    <Route path="giang-day/khoa-hoc/tao-moi" element={<CourseCreatePage />} />
                    <Route path="giang-day/khoa-hoc/:courseId" element={<CourseDetailPage />} />
                    <Route
                      path="giang-day/khoa-hoc/:courseId/noi-dung"
                      element={<CourseCurriculumPage />}
                    />
                    <Route
                      path="giang-day/khoa-hoc/:courseId/chinh-sua"
                      element={<CourseEditPage />}
                    />
                  </Route>
                  <Route element={<ProtectedRoute roles={['ADMIN']} />}>
                    <Route path="quan-tri" element={<AdminHomePage />} />
                    <Route path="quan-tri/nguoi-dung" element={<UsersPage />} />
                    <Route path="quan-tri/nguoi-dung/:userId" element={<UserDetailPage />} />
                    <Route
                      path="quan-tri/linh-vuc"
                      element={<CategoriesPage key="fields" kind="fields" />}
                    />
                    <Route
                      path="quan-tri/the"
                      element={<CategoriesPage key="tags" kind="tags" />}
                    />
                  </Route>
                </Route>
              </Route>
            </Routes>
          </Suspense>
          <Toaster position="bottom-right" richColors closeButton />
        </AuthProvider>
      </BrowserRouter>
    </AppErrorBoundary>
  )
}
