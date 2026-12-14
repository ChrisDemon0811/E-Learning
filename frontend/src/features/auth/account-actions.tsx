import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowUpRight, LogOut, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from './context'
import { homeForRole } from './types'
import { Button } from '@/shared/components/ui/button'

export function LogoutButton() {
  const auth = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  async function logout() {
    setBusy(true)
    try {
      await auth.signOut()
      navigate('/dang-nhap', { replace: true })
      toast.success('Bạn đã đăng xuất.')
    } catch {
      toast.error('Chưa thể đăng xuất. Vui lòng thử lại.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Đăng xuất"
      disabled={busy}
      onClick={() => void logout()}
    >
      <LogOut size={18} />
    </Button>
  )
}

export function AccountActions() {
  const auth = useAuth()
  if (auth.status === 'authenticated' && auth.profile)
    return (
      <>
        <Button asChild variant="outline" size="sm" className="workspace-button">
          <Link to={homeForRole[auth.profile.role]}>
            Không gian của tôi
            <ArrowUpRight size={16} />
          </Link>
        </Button>
        <Button asChild variant="ghost" size="icon">
          <Link to="/ho-so" aria-label="Hồ sơ cá nhân">
            <UserRound size={19} />
          </Link>
        </Button>
        <LogoutButton />
      </>
    )
  if (auth.status === 'blocked')
    return (
      <>
        <Button asChild variant="outline" size="sm">
          <Link to="/tai-khoan-bi-khoa">Tài khoản bị khóa</Link>
        </Button>
        <LogoutButton />
      </>
    )
  return (
    <>
      <Button asChild variant="ghost" size="sm">
        <Link to="/dang-nhap">Đăng nhập</Link>
      </Button>
      <Button asChild size="sm" className="signup-button">
        <Link to="/dang-ky">
          Đăng ký học viên
          <ArrowUpRight size={15} />
        </Link>
      </Button>
    </>
  )
}
