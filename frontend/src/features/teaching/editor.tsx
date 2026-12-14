import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Save, X } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth/context'
import { useApiData } from '@/shared/api/use-api-data'
import { ApiError, requestJson } from '@/shared/api/client'
import { ResourceState } from '@/shared/components/collection'
import { Button } from '@/shared/components/ui/button'
import { Card } from '@/shared/components/ui/card'
import { CourseCover, TeachingTitle } from './components'
import {
  isCourseDetail,
  isOptionPage,
  isSafeCover,
  levelLabels,
  type CourseDetail,
  type CourseLevel,
  type Option,
} from './contracts'

export function CourseCreatePage() {
  return (
    <>
      <BackLink />
      <TeachingTitle
        title="Tạo khóa học mới"
        description="Bắt đầu bằng một thông tin rõ ràng và một hướng học cụ thể."
      />
      <CourseEditor />
    </>
  )
}
export function CourseEditPage() {
  const { courseId } = useParams()
  const resource = useApiData(`/instructor/courses/${courseId ?? ''}`, isCourseDetail)
  return (
    <>
      <BackLink />
      <TeachingTitle
        title="Chỉnh sửa khóa học"
        description="Cập nhật thông tin và cách khóa học xuất hiện."
        actions={
          <Button variant="outline" onClick={resource.reload}>
            Tải lại thông tin
          </Button>
        }
      />
      <ResourceState resource={resource} />
      {resource.data && <CourseEditor key={resource.data.revision} course={resource.data} />}
    </>
  )
}
export function BackLink() {
  return (
    <Button asChild variant="ghost" className="admin-back">
      <Link to="/giang-day/khoa-hoc">
        <ArrowLeft size={16} />
        Khóa học của tôi
      </Link>
    </Button>
  )
}
function CourseEditor({ course }: { course?: CourseDetail }) {
  const auth = useAuth(),
    navigate = useNavigate()
  const [title, setTitle] = useState(course?.title ?? '')
  const [description, setDescription] = useState(course?.description ?? '')
  const [fieldId, setFieldId] = useState(String(course?.field_id ?? ''))
  const [level, setLevel] = useState<CourseLevel>(course?.level ?? 'CO_BAN')
  const [cover, setCover] = useState(course?.cover_url ?? '')
  const [selected, setSelected] = useState<Option[]>(course?.tags ?? [])
  const [fieldSearch, setFieldSearch] = useState(''),
    [tagSearch, setTagSearch] = useState('')
  const fields = useApiData('/instructor/fields', isOptionPage, {
    search: fieldSearch,
    page_size: 100,
  })
  const tags = useApiData('/instructor/tags', isOptionPage, { search: tagSearch, page_size: 100 })
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (!title.trim() || !fieldId) {
      setError('Vui lòng nhập tiêu đề và chọn lĩnh vực.')
      return
    }
    if (cover.trim() && !isSafeCover(cover.trim())) {
      setError(
        'Ảnh bìa cần URL HTTPS công khai, không có thông tin đăng nhập, cổng, query hoặc fragment.',
      )
      return
    }
    setBusy(true)
    try {
      const saved = await requestJson(
        `/instructor/courses${course ? `/${course.id}` : ''}`,
        isCourseDetail,
        {
          token: auth.session!.access_token,
          method: course ? 'PATCH' : 'POST',
          body: {
            title: title.trim(),
            description: description.trim() || null,
            field_id: Number(fieldId),
            level,
            cover_url: cover.trim() || null,
            tag_ids: selected.map((tag) => tag.id),
            ...(course ? { revision: course.revision } : {}),
          },
        },
      )
      toast.success(course ? 'Đã lưu thay đổi khóa học.' : 'Đã tạo khóa học nháp.')
      navigate(`/giang-day/khoa-hoc/${saved.id}`, { replace: true })
    } catch (error) {
      setError(error instanceof ApiError ? error.message : 'Chưa thể lưu khóa học.')
      if (error instanceof ApiError && (error.status === 401 || error.status === 403))
        auth.refreshProfile()
    } finally {
      setBusy(false)
    }
  }
  function toggle(tag: Option, checked: boolean) {
    setSelected((values) =>
      checked ? [...values, tag] : values.filter((item) => item.id !== tag.id),
    )
  }
  return (
    <form className="course-editor auth-form" onSubmit={(event) => void submit(event)}>
      <Card className="admin-detail-card course-editor-metadata">
        <h2>Thông tin khóa học</h2>
        <label>
          Tiêu đề khóa học
          <input
            name="title"
            required
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Tên khóa học của bạn"
          />
        </label>
        <label>
          Mô tả khóa học
          <textarea
            name="description"
            maxLength={10000}
            rows={7}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Khóa học giúp học viên hiểu và làm được điều gì?"
          />
        </label>
        <label>
          Tìm lĩnh vực
          <input
            type="search"
            maxLength={200}
            value={fieldSearch}
            onChange={(e) => setFieldSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.preventDefault()
            }}
            placeholder="Tìm theo tên"
          />
        </label>
        <ResourceState resource={fields} />
        <label>
          Lĩnh vực khóa học
          <select
            name="field_id"
            aria-label="Lĩnh vực khóa học"
            required
            value={fieldId}
            onChange={(e) => setFieldId(e.target.value)}
          >
            <option value="">Chọn lĩnh vực</option>
            {course && !fields.data?.items.some((item) => item.id === course.field_id) && (
              <option value={course.field_id}>{course.field.name}</option>
            )}
            {fields.data?.items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        {fields.data?.total === 0 && (
          <p className="form-note">
            Chưa có lĩnh vực phù hợp. Hãy đổi từ khóa hoặc liên hệ Admin để bổ sung danh mục.
          </p>
        )}
        {fields.data && fields.data.total > 100 && (
          <p className="form-note">
            Hiện 100/{fields.data.total} lĩnh vực; hãy tìm theo tên để chọn mục khác.
          </p>
        )}
        <label>
          Cấp độ khóa học
          <select
            name="level"
            aria-label="Cấp độ khóa học"
            value={level}
            onChange={(e) => setLevel(e.target.value as CourseLevel)}
          >
            {Object.entries(levelLabels).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </Card>
      <Card className="admin-detail-card course-editor-cover">
        <h2>Ảnh bìa</h2>
        <CourseCover url={cover} title={title || 'Khóa học mới'} />
        <label>
          URL ảnh bìa
          <input
            name="cover_url"
            type="url"
            maxLength={2048}
            value={cover}
            onChange={(e) => setCover(e.target.value)}
            placeholder="https://images.example.org/cover.jpg"
          />
        </label>
        <p className="form-note">
          Sử dụng ảnh bạn có quyền dùng tại URL HTTPS công khai. Không nhập liên kết chứa thông tin
          đăng nhập hoặc khóa truy cập. Để trống nếu chưa có ảnh.
        </p>
        {cover && (
          <Button type="button" variant="outline" onClick={() => setCover('')}>
            Gỡ ảnh bìa
          </Button>
        )}
      </Card>
      <Card className="admin-detail-card course-editor-tags">
        <h2>Thẻ khóa học</h2>
        <p className="admin-help">
          Chọn tối đa 50 thẻ phù hợp với nội dung. Các thẻ đã chọn được giữ khi đổi từ khóa tìm.
        </p>
        <div className="selected-course-tags" aria-label="Thẻ đã chọn">
          {selected.map((tag) => (
            <Button
              key={tag.id}
              type="button"
              size="sm"
              variant="outline"
              onClick={() => toggle(tag, false)}
              aria-label={`Gỡ thẻ ${tag.name}`}
            >
              {tag.name}
              <X size={14} />
            </Button>
          ))}
          {selected.length === 0 && <span className="form-note">Chưa chọn thẻ</span>}
        </div>
        <label>
          Tìm thẻ
          <input
            type="search"
            maxLength={200}
            value={tagSearch}
            onChange={(e) => setTagSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.preventDefault()
            }}
            placeholder="Tìm theo tên thẻ"
          />
        </label>
        <ResourceState resource={tags} />
        {tags.data?.total === 0 && <p className="form-note">Chưa có thẻ phù hợp.</p>}
        <fieldset className="course-tag-options">
          <legend className="sr-only">Danh sách thẻ</legend>
          {tags.data?.items.map((tag) => (
            <label key={tag.id}>
              <input
                type="checkbox"
                checked={selected.some((item) => item.id === tag.id)}
                disabled={selected.length >= 50 && !selected.some((item) => item.id === tag.id)}
                onChange={(e) => toggle(tag, e.target.checked)}
              />
              {tag.name}
            </label>
          ))}
        </fieldset>
        {tags.data && tags.data.total > 100 && (
          <p className="form-note">
            Hiện 100/{tags.data.total} thẻ; hãy thu hẹp từ khóa để tìm mục khác.
          </p>
        )}
      </Card>
      <div className="course-editor-footer">
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <div>
          <Button asChild type="button" variant="outline">
            <Link to={course ? `/giang-day/khoa-hoc/${course.id}` : '/giang-day/khoa-hoc'}>
              Hủy
            </Link>
          </Button>
          <Button type="submit" disabled={busy || !fieldId}>
            <Save size={16} />
            {busy ? 'Đang lưu…' : course ? 'Lưu thay đổi' : 'Tạo khóa học nháp'}
          </Button>
        </div>
      </div>
    </form>
  )
}
