import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowUpRight, Search, UsersRound, ShieldAlert } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth/context'
import { roleLabels, type Role } from '@/features/auth/types'
import { ApiError, requestJson } from '@/shared/api/client'
import { Button } from '@/shared/components/ui/button'
import { Card } from '@/shared/components/ui/card'
import { Badge } from '@/shared/components/ui/badge'
import { EmptyState } from '@/shared/components/states'
import { Modal } from '@/shared/components/ui/modal'
import { AdminTitle, AccountBadge, Pagination, ResourceState, StatisticsCards } from './components'
import {
  isRoles,
  isUserDetail,
  isUserPage,
  statusLabels,
  type AccountStatus,
  type UserDetail,
  type RoleOption,
} from './contracts'
import { dateLabel, useAdminData } from './data'

export function AdminHomePage() {
  return (
    <>
      <AdminTitle
        title="Tổng quan quản trị"
        description="Quản lý con người và danh mục cho không gian học tập."
      />
      <StatisticsCards />
      <div className="dashboard-section-title">
        <h2>Công việc quản trị</h2>
        <Badge>Quyền Admin</Badge>
      </div>
      <div className="admin-link-grid">
        {[
          {
            to: '/quan-tri/nguoi-dung',
            title: 'Người dùng',
            text: 'Tra cứu hồ sơ, vai trò và trạng thái tài khoản.',
          },
          {
            to: '/quan-tri/linh-vuc',
            title: 'Lĩnh vực',
            text: 'Tổ chức các lĩnh vực học tập trong hệ thống.',
          },
          {
            to: '/quan-tri/the',
            title: 'Thẻ khóa học',
            text: 'Quản lý từ khóa để phân loại nội dung.',
          },
        ].map((item) => (
          <Link key={item.to} to={item.to} className="shortcut-card">
            <ArrowUpRight size={20} />
            <h3>{item.title}</h3>
            <p>{item.text}</p>
          </Link>
        ))}
      </div>
    </>
  )
}

export function UsersPage() {
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState({
    search: '',
    role: '',
    status: '',
    page: 1,
    page_size: 20,
  })
  const resource = useAdminData('/admin/users', isUserPage, filters)
  function submit(event: FormEvent) {
    event.preventDefault()
    setFilters((v) => ({ ...v, search: search.trim(), page: 1 }))
  }
  return (
    <>
      <AdminTitle
        title="Quản lý người dùng"
        description="Tìm hồ sơ và quản lý quyền truy cập trong hệ thống."
      />
      <StatisticsCards />
      <Card className="admin-panel">
        <form className="admin-toolbar" onSubmit={submit}>
          <label className="admin-search">
            Tìm người dùng
            <div>
              <Search size={17} />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                maxLength={200}
                placeholder="Họ tên hoặc email"
              />
            </div>
          </label>
          <label>
            Vai trò
            <select
              value={filters.role}
              onChange={(e) => setFilters((v) => ({ ...v, role: e.target.value, page: 1 }))}
            >
              <option value="">Tất cả vai trò</option>
              {Object.entries(roleLabels).map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Trạng thái
            <select
              value={filters.status}
              onChange={(e) => setFilters((v) => ({ ...v, status: e.target.value, page: 1 }))}
            >
              <option value="">Tất cả trạng thái</option>
              {Object.entries(statusLabels).map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" variant="outline">
            Tìm kiếm
          </Button>
        </form>
        <ResourceState resource={resource} />
        {resource.data && (
          <>
            {resource.data.items.length === 0 ? (
              <EmptyState
                icon={<UsersRound size={24} />}
                title="Chưa có người dùng phù hợp"
                description="Thử thay đổi từ khóa hoặc bộ lọc để tìm hồ sơ."
              />
            ) : (
              <ul className="admin-user-list">
                {resource.data.items.map((user) => (
                  <li key={user.id}>
                    <div className="admin-user-identity">
                      <span className="admin-user-icon" aria-hidden="true">
                        {user.full_name.trim().slice(0, 1).toUpperCase() || 'U'}
                      </span>
                      <div>
                        <strong>{user.full_name}</strong>
                        <span>{user.email}</span>
                      </div>
                    </div>
                    <div className="admin-user-meta">
                      <Badge>{roleLabels[user.role]}</Badge>
                      <AccountBadge status={user.account_status} />
                    </div>
                    <span className="admin-user-date">{dateLabel(user.created_at)}</span>
                    <Button asChild variant="outline" size="sm">
                      <Link to={`/quan-tri/nguoi-dung/${user.id}`}>
                        Chi tiết
                        <ArrowUpRight size={14} />
                      </Link>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <Pagination
              page={filters.page}
              total={resource.data.total}
              pageSize={filters.page_size}
              onPage={(page) => setFilters((v) => ({ ...v, page }))}
              onPageSize={(page_size) => setFilters((v) => ({ ...v, page_size, page: 1 }))}
            />
          </>
        )}
      </Card>
    </>
  )
}

export function UserDetailPage() {
  const { userId } = useParams()
  const resource = useAdminData(`/admin/users/${userId ?? ''}`, isUserDetail)
  const roles = useAdminData('/admin/roles', isRoles)
  return (
    <>
      <Button asChild variant="ghost" className="admin-back">
        <Link to="/quan-tri/nguoi-dung">
          <ArrowLeft size={16} />
          Danh sách người dùng
        </Link>
      </Button>
      <AdminTitle
        title="Chi tiết người dùng"
        description="Thông tin hồ sơ và quyền truy cập hiện tại."
      />
      <ResourceState resource={resource} />
      <ResourceState resource={roles} />
      {resource.data && roles.data && (
        <UserAccessForm
          key={`${resource.data.id}:${resource.data.role}:${resource.data.account_status}`}
          user={resource.data}
          roles={roles.data}
          reload={resource.reload}
        />
      )}
    </>
  )
}
function UserAccessForm({
  user,
  roles,
  reload,
}: {
  user: UserDetail
  roles: RoleOption[]
  reload: () => void
}) {
  const auth = useAuth()
  const [role, setRole] = useState<Role>(user.role)
  const [status, setStatus] = useState<AccountStatus>(user.account_status)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const self = user.id === auth.profile?.id
  const changed = role !== user.role || status !== user.account_status
  async function save() {
    setBusy(true)
    setError(null)
    try {
      await requestJson(`/admin/users/${user.id}`, isUserDetail, {
        token: auth.session!.access_token,
        method: 'PATCH',
        body: {
          expected_role: user.role,
          expected_status: user.account_status,
          role,
          account_status: status,
        },
      })
      toast.success('Đã cập nhật quyền truy cập.')
      setOpen(false)
      reload()
    } catch (error) {
      setError(error instanceof ApiError ? error.message : 'Chưa thể lưu thay đổi.')
      if (error instanceof ApiError && (error.status === 401 || error.status === 403))
        auth.refreshProfile()
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="admin-detail-grid">
      <Card className="admin-detail-card">
        <div className="profile-summary">
          <span className="profile-initial" aria-hidden="true">
            {user.full_name.trim().slice(0, 1).toUpperCase()}
          </span>
          <div>
            <h2>{user.full_name}</h2>
            <p>{user.email}</p>
          </div>
        </div>
        <dl className="admin-detail-list">
          <div>
            <dt>Vai trò</dt>
            <dd>{roleLabels[user.role]}</dd>
          </div>
          <div>
            <dt>Trạng thái</dt>
            <dd>
              <AccountBadge status={user.account_status} />
            </dd>
          </div>
          <div>
            <dt>Ngày tạo hồ sơ</dt>
            <dd>{dateLabel(user.created_at)}</dd>
          </div>
          <div>
            <dt>Trình độ</dt>
            <dd>
              {user.level
                ? { CO_BAN: 'Cơ bản', TRUNG_CAP: 'Trung cấp', NANG_CAO: 'Nâng cao' }[user.level]
                : 'Chưa cập nhật'}
            </dd>
          </div>
          <div>
            <dt>Mục tiêu học tập</dt>
            <dd>{user.learning_goal || 'Chưa cập nhật'}</dd>
          </div>
          <div>
            <dt>Giới thiệu</dt>
            <dd>{user.biography || 'Chưa cập nhật'}</dd>
          </div>
        </dl>
      </Card>
      <Card className="admin-detail-card">
        <div className="admin-card-heading">
          <ShieldAlert size={21} />
          <h2>Quyền truy cập</h2>
        </div>
        <p className="admin-help">
          Các thay đổi có hiệu lực khi tài khoản thực hiện yêu cầu tiếp theo.
        </p>
        <form
          className="auth-form"
          onSubmit={(event) => {
            event.preventDefault()
            setError(null)
            setOpen(true)
          }}
        >
          <label>
            Vai trò tài khoản
            <select value={role} onChange={(e) => setRole(e.target.value as Role)} disabled={self}>
              {roles.map((item) => (
                <option key={item.id} value={item.code}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Trạng thái tài khoản
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as AccountStatus)}
              disabled={self}
            >
              {Object.entries(statusLabels).map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <p className="form-note">
            {self
              ? 'Đây là tài khoản đang đăng nhập. Hãy nhờ một Admin khác quản lý quyền của bạn.'
              : 'Không thể loại bỏ Admin hoạt động cuối cùng. Vai trò đang gắn với dữ liệu học tập hoặc giảng dạy có thể chưa thay đổi được.'}
          </p>
          <Button type="submit" disabled={self || !changed}>
            Xem lại thay đổi
          </Button>
          <Button type="button" variant="outline" onClick={reload}>
            Tải lại hồ sơ
          </Button>
        </form>
      </Card>
      <Modal
        open={open}
        onOpenChange={setOpen}
        busy={busy}
        title="Xác nhận thay đổi quyền"
        description={`Bạn đang cập nhật quyền truy cập của ${user.full_name}.`}
      >
        <dl className="admin-confirm-list">
          <div>
            <dt>Vai trò</dt>
            <dd>
              {roleLabels[user.role]} → {roleLabels[role]}
            </dd>
          </div>
          <div>
            <dt>Trạng thái</dt>
            <dd>
              {statusLabels[user.account_status]} → {statusLabels[status]}
            </dd>
          </div>
        </dl>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>
            Hủy
          </Button>
          <Button disabled={busy} onClick={() => void save()}>
            {busy ? 'Đang lưu…' : 'Xác nhận thay đổi'}
          </Button>
        </div>
      </Modal>
    </div>
  )
}
