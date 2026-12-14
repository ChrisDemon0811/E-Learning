import { ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import { Badge } from '@/shared/components/ui/badge'
import { Card } from '@/shared/components/ui/card'
import { ResourceState } from '@/shared/components/collection'
import { roleLabels } from '@/features/auth/types'
import { isStatistics, statusLabels, type AccountStatus } from './contracts'
import { useAdminData } from './data'

export function AdminTitle({
  title,
  description,
  actions,
}: {
  title: string
  description: string
  actions?: ReactNode
}) {
  return (
    <div className="dashboard-title">
      <div>
        <span className="eyebrow text-muted-foreground">QUẢN TRỊ HỆ THỐNG</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {actions ?? (
        <Badge>
          <ShieldCheck size={14} />
          Admin
        </Badge>
      )}
    </div>
  )
}
export function AccountBadge({ status }: { status: AccountStatus }) {
  return (
    <span className={`account-badge ${status === 'BI_KHOA' ? 'account-locked' : ''}`}>
      <span aria-hidden="true" />
      {statusLabels[status]}
    </span>
  )
}
export { Pagination, ResourceState } from '@/shared/components/collection'
export function StatisticsCards() {
  const resource = useAdminData('/admin/users/statistics', isStatistics)
  return (
    <section aria-label="Thống kê người dùng" className="admin-statistics">
      <ResourceState resource={resource} />
      {resource.data && (
        <>
          <div className="admin-stat-summary">
            <strong>{resource.data.total.toLocaleString('vi-VN')}</strong>
            <span>tài khoản trong hệ thống</span>
            <small>
              {resource.data.active} hoạt động · {resource.data.locked} bị khóa
            </small>
          </div>
          <div className="admin-stat-grid">
            {resource.data.by_role.map((item) => (
              <Card key={item.role} className="admin-stat-card">
                <span>{roleLabels[item.role]}</span>
                <strong>{item.count.toLocaleString('vi-VN')}</strong>
                <small>Tài khoản đã có hồ sơ</small>
              </Card>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
