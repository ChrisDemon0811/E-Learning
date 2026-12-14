import { useState } from 'react'
import { ArrowUpRight, ChevronRight, Menu, PanelLeft, Sparkles, UserRound } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  publicLinks,
  learningLinks,
  workspaceLinks,
  utilityLinks,
  adminLinks,
  teachingLinks,
} from './navigation'
import { Brand } from '@/shared/components/brand'
import { Button } from '@/shared/components/ui/button'
import { Badge } from '@/shared/components/ui/badge'
import { Sheet } from '@/shared/components/ui/sheet'
import { FrameNotice } from '@/shared/components/states'
import { useAuth } from '@/features/auth/context'
import { roleLabels } from '@/features/auth/types'
import { AccountActions, LogoutButton } from '@/features/auth/account-actions'

function PublicNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Điều hướng chính" className="public-nav">
      {publicLinks.map((item) => (
        <NavLink key={item.to} to={item.to} onClick={onNavigate}>
          {item.label}
        </NavLink>
      ))}
    </nav>
  )
}

export function PublicLayout() {
  const [open, setOpen] = useState(false)
  return (
    <div className="site-shell">
      <a href="#main-content" className="skip-link">
        Đến nội dung chính
      </a>
      <header className="public-header">
        <div className="container header-inner">
          <Brand />
          <div className="desktop-nav">
            <PublicNav />
          </div>
          <div className="header-actions">
            <AccountActions />
            <div className="mobile-nav">
              <Sheet
                open={open}
                onOpenChange={setOpen}
                title="Khám phá Luma"
                trigger={
                  <Button variant="ghost" size="icon" aria-label="Mở menu">
                    <Menu />
                  </Button>
                }
              >
                <PublicNav onNavigate={() => setOpen(false)} />
                <Button asChild className="mt-8">
                  <Link to="/khong-gian" onClick={() => setOpen(false)}>
                    Không gian học tập
                    <ArrowUpRight size={16} />
                  </Link>
                </Button>
              </Sheet>
            </div>
          </div>
        </div>
      </header>
      <main id="main-content" tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="public-footer">
        <div className="container footer-top">
          <div>
            <Brand />
            <p>
              Mỗi ngày một bước tiến.
              <br />
              Mỗi hành trình một phiên bản tốt hơn.
            </p>
          </div>
          <div className="footer-links">
            <div>
              <span>KHÁM PHÁ</span>
              <Link to="/khoa-hoc">Khóa học</Link>
              <Link to="/lo-trinh">Lộ trình học tập</Link>
            </div>
            <div>
              <span>VỀ KHÔNG GIAN NÀY</span>
              <Link to="/ve-luma">Câu chuyện Luma</Link>
              <Link to="/trang-thai">Trạng thái kết nối</Link>
            </div>
          </div>
        </div>
        <div className="container footer-bottom">
          <span>Luma · Không gian học tập thông minh</span>
          <span>Được xây dựng để việc học có ý nghĩa hơn.</span>
        </div>
      </footer>
    </div>
  )
}

function DashboardNav({ onNavigate }: { onNavigate?: () => void }) {
  const { profile } = useAuth()
  const visibleWorkspaces = workspaceLinks.filter(
    (item) => (item.to === '/quan-tri' ? 'ADMIN' : 'GIANG_VIEN') === profile?.role,
  )
  return (
    <>
      {profile?.role === 'HOC_VIEN' && (
        <div className="sidebar-group">
          <span className="nav-caption">HỌC TẬP CỦA BẠN</span>
          <nav aria-label="Điều hướng học tập">
            {learningLinks.map((item) => (
              <NavLink onClick={onNavigate} key={item.to} to={item.to} end={item.end}>
                <item.icon size={19} />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>
        </div>
      )}
      {visibleWorkspaces.length > 0 && (
        <div className="sidebar-group">
          <span className="nav-caption">KHÔNG GIAN LÀM VIỆC</span>
          <nav aria-label="Không gian làm việc">
            {visibleWorkspaces.map((item) => (
              <NavLink onClick={onNavigate} key={item.to} to={item.to} end>
                <item.icon size={19} />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>
        </div>
      )}
      {profile?.role === 'GIANG_VIEN' && (
        <div className="sidebar-group">
          <span className="nav-caption">GIẢNG DẠY</span>
          <nav aria-label="Quản lý giảng dạy">
            {teachingLinks.map((item) => (
              <NavLink key={item.to} to={item.to} onClick={onNavigate}>
                <item.icon size={19} />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>
        </div>
      )}
      {profile?.role === 'ADMIN' && (
        <div className="sidebar-group">
          <span className="nav-caption">QUẢN LÝ</span>
          <nav aria-label="Quản lý hệ thống">
            {adminLinks.map((item) => (
              <NavLink onClick={onNavigate} key={item.to} to={item.to}>
                <item.icon size={19} />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>
        </div>
      )}
      <div className="sidebar-group sidebar-utilities">
        <nav aria-label="Tiện ích">
          <NavLink to="/ho-so" onClick={onNavigate}>
            <UserRound size={19} />
            <span>Hồ sơ cá nhân</span>
          </NavLink>
          {utilityLinks.map((item) => (
            <NavLink onClick={onNavigate} key={item.to} to={item.to}>
              <item.icon size={19} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
      <div className="sidebar-note">
        <Sparkles size={21} />
        <strong>Một bước nhỏ hôm nay.</strong>
        <p>Mở thêm một khả năng cho ngày mai.</p>
        <Link to="/khoa-hoc" onClick={onNavigate}>
          Khám phá không gian
          <ArrowUpRight size={15} />
        </Link>
      </div>
    </>
  )
}

export function DashboardLayout() {
  const { profile } = useAuth()
  const [open, setOpen] = useState(false)
  const pathname = useLocation().pathname.replace(/\/+$/, '') || '/'
  const title =
    [...learningLinks, ...workspaceLinks, ...adminLinks, ...teachingLinks].find(
      (item) => item.to === pathname,
    )?.label ??
    (pathname === '/ho-so'
      ? 'Hồ sơ cá nhân'
      : pathname.startsWith('/quan-tri/nguoi-dung/')
        ? 'Chi tiết người dùng'
        : pathname.startsWith('/giang-day/khoa-hoc/')
          ? pathname.endsWith('/tao-moi')
            ? 'Tạo khóa học'
            : pathname.endsWith('/noi-dung')
              ? 'Nội dung khóa học'
              : pathname.endsWith('/chinh-sua')
                ? 'Chỉnh sửa khóa học'
                : 'Chi tiết khóa học'
          : 'Không gian học tập')
  const workspace =
    profile?.role === 'ADMIN'
      ? 'Không gian quản trị'
      : profile?.role === 'GIANG_VIEN'
        ? 'Không gian giảng viên'
        : 'Không gian học tập'
  return (
    <div className="dashboard-shell">
      <a href="#main-content" className="skip-link">
        Đến nội dung chính
      </a>
      <aside className="dashboard-sidebar">
        <div className="sidebar-brand">
          <Brand />
          <span className="brand-caption">HỌC THEO CÁCH CỦA BẠN</span>
        </div>
        <DashboardNav />
      </aside>
      <div className="dashboard-body">
        <header className="dashboard-header">
          <div className="dashboard-breadcrumb">
            <div className="mobile-nav">
              <Sheet
                open={open}
                onOpenChange={setOpen}
                title={workspace}
                trigger={
                  <Button variant="ghost" size="icon" aria-label="Mở điều hướng học tập">
                    <PanelLeft size={21} />
                  </Button>
                }
              >
                <DashboardNav onNavigate={() => setOpen(false)} />
              </Sheet>
            </div>
            <span>{workspace}</span>
            <ChevronRight size={15} />
            <strong>{title}</strong>
          </div>
          <div className="preview-profile">
            <Badge>{profile ? roleLabels[profile.role] : ''}</Badge>
            <Link className="avatar" to="/ho-so" aria-label="Hồ sơ cá nhân">
              <UserRound size={20} />
            </Link>
            <LogoutButton />
          </div>
        </header>
        <main id="main-content" className="dashboard-main" tabIndex={-1}>
          {pathname !== '/ho-so' &&
            !pathname.startsWith('/quan-tri') &&
            !pathname.startsWith('/giang-day') && <FrameNotice compact />}
          <Outlet />
        </main>
        <footer className="dashboard-footer">
          <span>Luma · Học theo cách của bạn</span>
          <Link to="/">
            Về trang chủ
            <ArrowUpRight size={14} />
          </Link>
        </footer>
      </div>
    </div>
  )
}
