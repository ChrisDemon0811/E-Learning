import type { ReactNode } from 'react'
import { ArrowRight, CircleAlert, Inbox, LoaderCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import { Skeleton } from './ui/skeleton'

export function EmptyState({
  title,
  description,
  icon = <Inbox size={27} />,
  action,
}: {
  title: string
  description: string
  icon?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="empty-state">
      <div className="state-icon">{icon}</div>
      <h2>{title}</h2>
      <p>{description}</p>
      {action}
    </div>
  )
}

export function ErrorState({
  onRetry,
  description = 'Kết nối đang gián đoạn. Bạn có thể kiểm tra lại sau ít phút.',
}: {
  onRetry: () => void
  description?: string
}) {
  return (
    <div className="error-state" role="alert">
      <CircleAlert size={25} />
      <div>
        <h3>Chưa thể tải thông tin</h3>
        <p>{description}</p>
      </div>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Thử lại
      </Button>
    </div>
  )
}

export function LoadingState({ label = 'Đang tải thông tin…' }: { label?: string }) {
  return (
    <div role="status" className="loading-state">
      <span>
        <LoaderCircle size={18} className="spin" />
        {label}
      </span>
      <Skeleton className="h-5 w-3/4" />
      <Skeleton className="h-5 w-1/2" />
    </div>
  )
}

export function FrameNotice({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`frame-notice ${compact ? 'frame-compact' : ''}`}>
      <Badge>Trang khung</Badge>
      <p>
        {compact
          ? 'Các chức năng học tập đang được xây dựng.'
          : 'Khu vực này đang được xây dựng. Nội dung sẽ được kết nối khi tính năng sẵn sàng.'}
      </p>
    </div>
  )
}

export function BackHome() {
  return (
    <Button asChild>
      <Link to="/">
        Về trang chủ
        <ArrowRight size={16} />
      </Link>
    </Button>
  )
}
