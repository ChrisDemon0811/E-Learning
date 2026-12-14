import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, CheckCircle2, LockKeyhole, LogOut, Mail, ShieldAlert } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from './context'
import { authErrorMessage, exchangeAuthCode, getSupabase } from './supabase'
import { homeForRole, isProfile, roleLabels, safeReturnPath } from './types'
import { ApiError, requestJson } from '@/shared/api/client'
import { Button } from '@/shared/components/ui/button'
import { Badge } from '@/shared/components/ui/badge'
import { Card } from '@/shared/components/ui/card'
import { LoadingState } from '@/shared/components/states'

function FormError({ message }: { message: string | null }) {
  return message ? (
    <p className="form-error" role="alert">
      {message}
    </p>
  ) : null
}

export function AuthPage({ mode }: { mode: 'login' | 'signup' | 'forgot' }) {
  const auth = useAuth()
  const location = useLocation()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [password, setPassword] = useState('')
  if (auth.status === 'authenticated' && auth.profile) {
    const state = location.state as { from?: unknown } | null
    return <Navigate to={safeReturnPath(state?.from, auth.profile.role)} replace />
  }
  if (auth.status === 'blocked' && mode !== 'forgot')
    return <Navigate to="/tai-khoan-bi-khoa" replace />
  const title =
    mode === 'login'
      ? 'Chào mừng bạn trở lại.'
      : mode === 'signup'
        ? 'Bắt đầu hành trình của bạn.'
        : 'Tìm lại lối vào không gian học.'
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const values = new FormData(event.currentTarget)
    const email = String(values.get('email')).trim()
    try {
      const supabase = getSupabase()
      if (mode === 'signup') {
        if (password !== values.get('confirm_password')) {
          setError('Hai mật khẩu chưa khớp.')
          return
        }
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { ho_ten: String(values.get('full_name')).trim() },
            emailRedirectTo: `${window.location.origin}/xac-thuc/callback`,
          },
        })
        if (error) {
          setError(authErrorMessage(error.code))
          return
        }
        setSent(true)
        setPassword('')
      } else if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) setError(authErrorMessage(error.code))
        else setPassword('')
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/dat-lai-mat-khau`,
        })
        if (error) setError(authErrorMessage(error.code))
        else setSent(true)
      }
    } catch {
      setError('Chưa thể kết nối dịch vụ xác thực. Vui lòng thử lại.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="container auth-page">
      <div className="auth-intro">
        <span className="eyebrow text-muted-foreground">KHÔNG GIAN CỦA RIÊNG BẠN</span>
        <h1>{title}</h1>
        <p>Đăng nhập để lưu những bước tiến và tiếp tục hành trình học tập của mình.</p>
        <div className="auth-promise">
          <LockKeyhole size={22} />
          <span>
            Tài khoản được bảo vệ bởi Supabase Auth.
            <br />
            Vai trò học viên được tạo tự động khi đăng ký.
          </span>
        </div>
      </div>
      <Card className="auth-card">
        <Badge>
          {mode === 'login'
            ? 'Đăng nhập'
            : mode === 'signup'
              ? 'Đăng ký học viên'
              : 'Khôi phục mật khẩu'}
        </Badge>
        {sent ? (
          <div className="auth-success" role="status">
            <CheckCircle2 size={34} />
            <h2>Kiểm tra hộp thư của bạn.</h2>
            <p>
              Nếu địa chỉ hợp lệ và được hệ thống cho phép, email hướng dẫn đã được gửi. Hãy mở liên
              kết trên cùng trình duyệt này để hoàn tất.
            </p>
            <p>
              Nếu chưa nhận được, hãy kiểm tra thư rác hoặc liên hệ quản trị viên để kiểm tra cấu
              hình email.
            </p>
            <Link className="text-link" to="/dang-nhap">
              Về đăng nhập
              <ArrowRight size={16} />
            </Link>
          </div>
        ) : (
          <form onSubmit={(event) => void submit(event)} className="auth-form">
            {mode === 'signup' && (
              <label>
                Họ và tên
                <input
                  name="full_name"
                  autoComplete="name"
                  required
                  maxLength={120}
                  placeholder="Họ và tên của bạn"
                />
              </label>
            )}
            <label>
              Email
              <input
                name="email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                placeholder="ban@example.com"
              />
            </label>
            {mode !== 'forgot' && (
              <label>
                Mật khẩu
                <input
                  name="password"
                  type="password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                  minLength={mode === 'signup' ? 8 : 1}
                  maxLength={128}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={mode === 'signup' ? 'Ít nhất 8 ký tự' : 'Mật khẩu của bạn'}
                />
              </label>
            )}
            {mode === 'signup' && (
              <label>
                Nhập lại mật khẩu
                <input
                  name="confirm_password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={128}
                />
              </label>
            )}
            {mode === 'login' && (
              <Link className="text-link auth-forgot" to="/quen-mat-khau">
                Quên mật khẩu?
              </Link>
            )}
            <FormError message={error ?? (auth.status === 'error' ? auth.message : null)} />
            <Button type="submit" disabled={busy || auth.status === 'loading'}>
              {busy
                ? 'Đang xử lý…'
                : mode === 'login'
                  ? 'Đăng nhập'
                  : mode === 'signup'
                    ? 'Tạo tài khoản học viên'
                    : 'Gửi email khôi phục'}
              <ArrowRight size={16} />
            </Button>
            {auth.status === 'loading' && <p role="status">Đang kiểm tra phiên đăng nhập…</p>}
            <p className="auth-switch">
              {mode === 'login' ? (
                <>
                  Bạn chưa có tài khoản? <Link to="/dang-ky">Đăng ký học viên</Link>
                </>
              ) : (
                <>
                  Đã có tài khoản? <Link to="/dang-nhap">Đăng nhập</Link>
                </>
              )}
            </p>
          </form>
        )}
      </Card>
    </div>
  )
}

export function CallbackPage() {
  const [code] = useState(() => new URLSearchParams(window.location.search).get('code'))
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    window.history.replaceState({}, '', window.location.pathname)
    void Promise.resolve()
      .then(async () => {
        if (!code) throw new Error('missing code')
        await exchangeAuthCode(code)
        if (active) navigate('/khong-gian', { replace: true })
      })
      .catch(() => {
        if (active)
          setError(
            'Liên kết đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập hoặc yêu cầu liên kết mới.',
          )
      })
    return () => {
      active = false
    }
  }, [code, navigate])
  return (
    <div className="container public-page">
      {error ? (
        <Card className="auth-card auth-centered">
          <FormError message={error} />
          <Button asChild>
            <Link to="/dang-nhap">Về đăng nhập</Link>
          </Button>
        </Card>
      ) : (
        <LoadingState label="Đang hoàn tất xác thực…" />
      )}
    </div>
  )
}

export function ResetPasswordPage() {
  const auth = useAuth()
  const [code] = useState(() => new URLSearchParams(window.location.search).get('code'))
  const [exchanged, setExchanged] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    let active = true
    window.history.replaceState({}, '', window.location.pathname)
    if (code)
      void exchangeAuthCode(code)
        .then(() => {
          if (active) setExchanged(true)
        })
        .catch(() => {
          if (active) setError('Liên kết đã hết hạn hoặc không hợp lệ. Vui lòng yêu cầu email mới.')
        })
    return () => {
      active = false
    }
  }, [code])
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password'))
    if (password !== form.get('confirm_password')) {
      setError('Hai mật khẩu chưa khớp.')
      setBusy(false)
      return
    }
    try {
      const { error } = await getSupabase().auth.updateUser({ password })
      if (error) {
        setError(authErrorMessage(error.code))
        return
      }
      await auth.signOut()
      setSaved(true)
    } catch {
      setError('Chưa thể hoàn tất yêu cầu. Nếu mật khẩu đã thay đổi, hãy thử đăng nhập lại.')
    } finally {
      setBusy(false)
    }
  }
  const allowed = Boolean(auth.session && (exchanged || auth.recovery))
  return (
    <div className="container public-page">
      <Card className="auth-card auth-centered">
        <Badge>Đặt lại mật khẩu</Badge>
        <h1 className="auth-title">Một khởi đầu an toàn hơn.</h1>
        {saved ? (
          <div role="status">
            <p>Mật khẩu đã được cập nhật. Bạn có thể đăng nhập lại.</p>
            <Button asChild>
              <Link to="/dang-nhap">Đăng nhập</Link>
            </Button>
          </div>
        ) : allowed ? (
          <form className="auth-form" onSubmit={(event) => void submit(event)}>
            <label>
              Mật khẩu mới
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                required
              />
            </label>
            <label>
              Nhập lại mật khẩu mới
              <input
                name="confirm_password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                required
              />
            </label>
            <FormError message={error} />
            <Button type="submit" disabled={busy}>
              {busy ? 'Đang lưu…' : 'Cập nhật mật khẩu'}
            </Button>
          </form>
        ) : (
          <>
            <p>
              {error ??
                (code
                  ? 'Đang xác minh liên kết khôi phục…'
                  : 'Hãy mở liên kết khôi phục được gửi tới email trên cùng trình duyệt đã yêu cầu.')}
            </p>
            <Link className="text-link" to="/quen-mat-khau">
              Yêu cầu email mới
              <Mail size={16} />
            </Link>
          </>
        )}
      </Card>
    </div>
  )
}

export function AccessProblemPage({ locked = false }: { locked?: boolean }) {
  const auth = useAuth()
  const [error, setError] = useState<string | null>(null)
  async function logout() {
    try {
      await auth.signOut()
    } catch {
      setError('Chưa thể đăng xuất. Vui lòng thử lại.')
    }
  }
  return (
    <div className="container public-page">
      <Card className="auth-card auth-centered">
        <ShieldAlert size={34} />
        <h1 className="auth-title">
          {locked ? 'Tài khoản đang bị khóa.' : 'Khu vực này chưa dành cho bạn.'}
        </h1>
        <p>
          {locked
            ? 'Vui lòng liên hệ quản trị viên để được hỗ trợ. Các thao tác được bảo vệ đã bị từ chối.'
            : 'Tài khoản của bạn không có vai trò phù hợp để truy cập khu vực này.'}
        </p>
        <FormError message={error} />
        <div className="auth-actions">
          {!locked && auth.profile && (
            <Button asChild>
              <Link to={homeForRole[auth.profile.role]}>Về không gian của tôi</Link>
            </Button>
          )}
          {auth.session ? (
            <Button variant="outline" onClick={() => void logout()}>
              <LogOut size={16} />
              Đăng xuất
            </Button>
          ) : (
            <Button asChild>
              <Link to="/dang-nhap">Đăng nhập</Link>
            </Button>
          )}
        </div>
        {!auth.session && (
          <Link className="text-link" to="/">
            Về trang chủ
          </Link>
        )}
      </Card>
    </div>
  )
}

export function ProfilePage() {
  const auth = useAuth()
  const profile = auth.profile!
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const data = new FormData(event.currentTarget)
    try {
      await requestJson('/me', isProfile, {
        token: auth.session!.access_token,
        method: 'PATCH',
        body: {
          full_name: String(data.get('full_name')).trim(),
          level: data.get('level') || null,
          learning_goal: String(data.get('learning_goal')).trim() || null,
          biography: String(data.get('biography')).trim() || null,
        },
      })
      toast.success('Hồ sơ đã được cập nhật.')
      auth.refreshProfile()
    } catch (error) {
      setError(error instanceof ApiError ? error.message : 'Chưa thể lưu hồ sơ.')
      if (error instanceof ApiError && (error.status === 401 || error.code === 'ACCOUNT_LOCKED'))
        auth.refreshProfile()
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="dashboard-title">
        <div>
          <span className="eyebrow text-muted-foreground">THÔNG TIN CỦA BẠN</span>
          <h1>Hồ sơ cá nhân</h1>
          <p>Giữ những thông tin của bạn luôn rõ ràng và cập nhật.</p>
        </div>
        <Badge>{roleLabels[profile.role]}</Badge>
      </div>
      <Card className="profile-card">
        <div className="profile-summary">
          <span className="profile-initial" aria-hidden="true">
            {profile.full_name.trim().slice(0, 1).toUpperCase()}
          </span>
          <div>
            <h2>{profile.full_name}</h2>
            <p>{profile.email}</p>
          </div>
        </div>
        <form className="auth-form" onSubmit={(event) => void submit(event)}>
          <label>
            Họ và tên
            <input
              name="full_name"
              autoComplete="name"
              required
              maxLength={120}
              defaultValue={profile.full_name}
            />
          </label>
          <label>
            Trình độ
            <select name="level" defaultValue={profile.level ?? ''}>
              <option value="">Chưa chọn</option>
              <option value="CO_BAN">Cơ bản</option>
              <option value="TRUNG_CAP">Trung cấp</option>
              <option value="NANG_CAO">Nâng cao</option>
            </select>
          </label>
          <label>
            Mục tiêu học tập
            <textarea
              name="learning_goal"
              rows={3}
              maxLength={2000}
              defaultValue={profile.learning_goal ?? ''}
            />
          </label>
          <label>
            Giới thiệu bản thân
            <textarea
              name="biography"
              rows={3}
              maxLength={2000}
              defaultValue={profile.biography ?? ''}
            />
          </label>
          <p className="form-note">
            Email được quản lý bởi Supabase Auth. Vai trò và trạng thái tài khoản chỉ do quản trị
            viên quản lý.
          </p>
          <FormError message={error} />
          <Button type="submit" disabled={busy}>
            {busy ? 'Đang lưu…' : 'Lưu hồ sơ'}
          </Button>
        </form>
      </Card>
    </>
  )
}
