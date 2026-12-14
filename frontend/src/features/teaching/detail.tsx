import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { EyeOff, Pencil, Send, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth/context'
import { ApiError, requestJson } from '@/shared/api/client'
import { useApiData, dateLabel } from '@/shared/api/use-api-data'
import { ResourceState } from '@/shared/components/collection'
import { Button } from '@/shared/components/ui/button'
import { Card } from '@/shared/components/ui/card'
import { Badge } from '@/shared/components/ui/badge'
import { Modal } from '@/shared/components/ui/modal'
import { CourseCover, CourseStateBadge, TeachingTitle } from './components'
import { BackLink } from './editor'
import { isCourseDetail, isDeleted, levelLabels, type CourseDetail } from './contracts'

export function CourseDetailPage() {
  const { courseId } = useParams()
  const resource = useApiData(`/instructor/courses/${courseId ?? ''}`, isCourseDetail)
  return (
    <>
      <BackLink />
      {!resource.data && (
        <TeachingTitle
          title="Chi tiết khóa học"
          description="Thông tin khóa học và trạng thái hiển thị."
        />
      )}
      <ResourceState resource={resource} />
      {resource.data && (
        <CourseDetails
          key={resource.data.revision}
          course={resource.data}
          reload={resource.reload}
        />
      )}
    </>
  )
}
function CourseDetails({ course, reload }: { course: CourseDetail; reload: () => void }) {
  const auth = useAuth(),
    navigate = useNavigate()
  const [action, setAction] = useState<'publish' | 'hide' | 'delete' | null>(null)
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null)
  async function perform() {
    if (!action) return
    setBusy(true)
    setError(null)
    try {
      if (action === 'delete') {
        await requestJson(`/instructor/courses/${course.id}`, isDeleted, {
          token: auth.session!.access_token,
          method: 'DELETE',
          body: { revision: course.revision },
        })
        toast.success('Đã xóa khóa học nháp.')
        navigate('/giang-day/khoa-hoc', { replace: true })
      } else {
        await requestJson(`/instructor/courses/${course.id}/status`, isCourseDetail, {
          token: auth.session!.access_token,
          method: 'PATCH',
          body: { revision: course.revision, status: action === 'publish' ? 'DA_XUAT_BAN' : 'AN' },
        })
        toast.success(action === 'publish' ? 'Đã xuất bản khóa học.' : 'Đã ẩn khóa học.')
        setAction(null)
        reload()
      }
    } catch (error) {
      setError(error instanceof ApiError ? error.message : 'Chưa thể thực hiện thao tác.')
      if (error instanceof ApiError && (error.status === 401 || error.status === 403))
        auth.refreshProfile()
    } finally {
      setBusy(false)
    }
  }
  function choose(value: 'publish' | 'hide' | 'delete') {
    setError(null)
    setAction(value)
  }
  return (
    <>
      <TeachingTitle
        title={course.title}
        description={`Tạo ngày ${dateLabel(course.created_at)}`}
        actions={
          <>
            <Button asChild>
              <Link to={`/giang-day/khoa-hoc/${course.id}/noi-dung`}>Biên tập nội dung</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to={`/giang-day/khoa-hoc/${course.id}/chinh-sua`}>
                <Pencil size={16} />
                Chỉnh sửa thông tin
              </Link>
            </Button>
          </>
        }
      />
      <div className="course-detail-grid">
        <Card className="course-detail-main">
          <CourseCover url={course.cover_url} title={course.title} />
          <div className="admin-detail-card">
            <div className="course-card-meta">
              <CourseStateBadge status={course.status} />
              <span>{levelLabels[course.level]}</span>
            </div>
            <h2>Về khóa học</h2>
            <p className="course-full-description">
              {course.description || 'Chưa có mô tả khóa học.'}
            </p>
            <div className="course-tags">
              <Badge>{course.field.name}</Badge>
              {course.tags.map((tag) => (
                <span key={tag.id}>#{tag.name}</span>
              ))}
            </div>
            <dl className="course-content-counts">
              <div>
                <dt>Chương</dt>
                <dd>{course.chapter_count}</dd>
              </div>
              <div>
                <dt>Bài học</dt>
                <dd>{course.lesson_count}</dd>
              </div>
            </dl>
          </div>
        </Card>
        <Card className="admin-detail-card course-state-panel">
          <h2>Trạng thái & hiển thị</h2>
          <p className="admin-help">
            Chỉ khóa học đã xuất bản mới hiển thị công khai. Ẩn khóa học giữ nguyên lịch sử học tập.
          </p>
          {!course.can_publish && (
            <p className="course-publication-note">
              Cần có mô tả và ít nhất một bài học trong chương trước khi xuất bản.
            </p>
          )}
          <div className="course-state-actions">
            {course.status !== 'DA_XUAT_BAN' && (
              <Button disabled={!course.can_publish} onClick={() => choose('publish')}>
                <Send size={16} />
                Xuất bản khóa học
              </Button>
            )}
            {course.status !== 'AN' && (
              <Button variant="outline" onClick={() => choose('hide')}>
                <EyeOff size={16} />
                Ẩn khóa học
              </Button>
            )}
            <Button variant="outline" onClick={reload}>
              Tải lại thông tin
            </Button>
            <Button
              variant="ghost"
              className="danger-text"
              disabled={!course.can_delete}
              onClick={() => choose('delete')}
            >
              <Trash2 size={16} />
              Xóa khóa học nháp
            </Button>
          </div>
          <p className="form-note">
            Chỉ nháp chưa có dữ liệu học tập phụ thuộc mới được xóa. Khóa học đã xuất bản hoặc ẩn
            không chuyển lại thành nháp.
          </p>
        </Card>
      </div>
      <Modal
        open={action !== null}
        onOpenChange={(value) => {
          if (!value) setAction(null)
        }}
        busy={busy}
        title={
          action === 'delete'
            ? 'Xóa khóa học nháp'
            : action === 'hide'
              ? 'Ẩn khóa học'
              : 'Xuất bản khóa học'
        }
        description={
          action === 'delete'
            ? `Xóa “${course.title}” và các liên kết thẻ? Thao tác này không thể hoàn tác.`
            : action === 'hide'
              ? `“${course.title}” sẽ ngừng hiển thị công khai. Dữ liệu học tập vẫn được giữ.`
              : `Xác nhận đưa “${course.title}” vào danh mục công khai?`
        }
      >
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <Button variant="outline" disabled={busy} onClick={() => setAction(null)}>
            Hủy
          </Button>
          <Button
            className={action === 'delete' ? 'danger-button' : undefined}
            disabled={busy}
            onClick={() => void perform()}
          >
            {busy ? 'Đang xử lý…' : 'Xác nhận'}
          </Button>
        </div>
      </Modal>
    </>
  )
}
