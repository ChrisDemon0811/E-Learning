import { Navigate, Outlet, useLocation } from 'react-router-dom'
import type { Role } from './types'
import { homeForRole } from './types'
import { useAuth } from './context'
import { LoadingState, ErrorState } from '@/shared/components/states'

export function ProtectedRoute({ roles }: { roles?: Role[] }) {
  const auth = useAuth()
  const location = useLocation()
  if (auth.status === 'loading')
    return (
      <main className="container public-page">
        <LoadingState label="Đang xác minh phiên đăng nhập…" />
      </main>
    )
  if (auth.status === 'blocked') return <Navigate to="/tai-khoan-bi-khoa" replace />
  if (auth.status === 'error')
    return (
      <main className="container public-page">
        <ErrorState description={auth.message ?? undefined} onRetry={auth.refreshProfile} />
      </main>
    )
  if (!auth.profile) return <Navigate to="/dang-nhap" replace state={{ from: location.pathname }} />
  if (roles && !roles.includes(auth.profile.role)) return <Navigate to="/khong-co-quyen" replace />
  return <Outlet />
}

export function DashboardRedirect() {
  const { profile } = useAuth()
  return <Navigate to={profile ? homeForRole[profile.role] : '/dang-nhap'} replace />
}
