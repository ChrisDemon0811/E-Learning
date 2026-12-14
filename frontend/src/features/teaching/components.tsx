import { useState, type ReactNode } from 'react'
import { BookOpen, GraduationCap } from 'lucide-react'
import { Badge } from '@/shared/components/ui/badge'
import { isSafeCover, statusLabels, type CourseStatus } from './contracts'

export function TeachingTitle({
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
        <span className="eyebrow text-muted-foreground">KHÔNG GIAN GIẢNG VIÊN</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {actions ?? (
        <Badge>
          <GraduationCap size={15} />
          Giảng viên
        </Badge>
      )}
    </div>
  )
}
export function CourseCover({ url, title }: { url: string | null; title: string }) {
  return <CoverImage key={url} url={url} title={title} />
}
function CoverImage({ url, title }: { url: string | null; title: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <div className="course-cover">
      {url && isSafeCover(url) && !failed ? (
        <img
          src={url}
          alt={`Ảnh bìa: ${title}`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="course-cover-placeholder">
          <BookOpen size={40} strokeWidth={1.2} />
          <span>{url && failed ? 'Chưa tải được ảnh bìa' : 'Không gian cho điều mới'}</span>
        </div>
      )}
    </div>
  )
}
export function CourseStateBadge({ status }: { status: CourseStatus }) {
  return (
    <span className={`course-status course-status-${status.toLowerCase()}`}>
      {statusLabels[status]}
    </span>
  )
}
