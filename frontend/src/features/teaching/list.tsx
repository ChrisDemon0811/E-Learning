import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, BookOpen, Pencil, Plus, Search } from 'lucide-react'
import { useApiData, dateLabel } from '@/shared/api/use-api-data'
import { Pagination, ResourceState } from '@/shared/components/collection'
import { Button } from '@/shared/components/ui/button'
import { Card } from '@/shared/components/ui/card'
import { Badge } from '@/shared/components/ui/badge'
import { EmptyState } from '@/shared/components/states'
import { CourseCover, CourseStateBadge, TeachingTitle } from './components'
import { isCoursePage, isOptionPage, levelLabels, statusLabels } from './contracts'

export function InstructorCoursesPage() {
  const [search, setSearch] = useState('')
  const [fieldSearch, setFieldSearch] = useState('')
  const [query, setQuery] = useState({
    search: '',
    status: '',
    level: '',
    field_id: '',
    page: 1,
    page_size: 20,
  })
  const courses = useApiData('/instructor/courses', isCoursePage, query)
  const fields = useApiData('/instructor/fields', isOptionPage, {
    page_size: 100,
    search: fieldSearch,
  })
  return (
    <>
      <TeachingTitle
        title="Khóa học của tôi"
        description="Chăm chút nội dung, mở thêm cơ hội học tập."
        actions={
          <Button asChild>
            <Link to="/giang-day/khoa-hoc/tao-moi">
              <Plus size={17} />
              Tạo khóa học
            </Link>
          </Button>
        }
      />
      <Card className="admin-panel course-filter-panel">
        <form
          className="admin-toolbar"
          onSubmit={(event) => {
            event.preventDefault()
            setQuery((v) => ({ ...v, search: search.trim(), page: 1 }))
          }}
        >
          <label className="admin-search">
            Tìm khóa học
            <div>
              <Search size={17} />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                maxLength={200}
                placeholder="Nhập tiêu đề khóa học"
              />
            </div>
          </label>
          <label>
            Trạng thái
            <select
              aria-label="Trạng thái"
              value={query.status}
              onChange={(e) => setQuery((v) => ({ ...v, status: e.target.value, page: 1 }))}
            >
              <option value="">Tất cả trạng thái</option>
              {Object.entries(statusLabels).map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Cấp độ
            <select
              aria-label="Cấp độ"
              value={query.level}
              onChange={(e) => setQuery((v) => ({ ...v, level: e.target.value, page: 1 }))}
            >
              <option value="">Tất cả cấp độ</option>
              {Object.entries(levelLabels).map(([code, label]) => (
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
        <div className="course-field-filter">
          <label>
            Tìm lĩnh vực
            <input
              type="search"
              maxLength={200}
              value={fieldSearch}
              onChange={(e) => setFieldSearch(e.target.value)}
              placeholder="Tìm theo tên lĩnh vực"
            />
          </label>
          <label>
            Lĩnh vực
            <select
              aria-label="Lĩnh vực"
              value={query.field_id}
              onChange={(e) => setQuery((v) => ({ ...v, field_id: e.target.value, page: 1 }))}
            >
              <option value="">Tất cả lĩnh vực</option>
              {fields.data?.items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          {fields.data && fields.data.total > 100 && (
            <span className="form-note">
              Đang hiện 100/{fields.data.total} lĩnh vực. Hãy thu hẹp từ khóa.
            </span>
          )}
          <ResourceState resource={fields} />
        </div>
      </Card>
      <ResourceState resource={courses} />
      {courses.data && (
        <>
          {courses.data.items.length === 0 ? (
            <Card>
              <EmptyState
                icon={<BookOpen size={27} />}
                title="Chưa có khóa học phù hợp"
                description="Bạn có thể đổi bộ lọc hoặc bắt đầu một khóa học mới."
                action={
                  <Button asChild variant="outline">
                    <Link to="/giang-day/khoa-hoc/tao-moi">Tạo khóa học đầu tiên</Link>
                  </Button>
                }
              />
            </Card>
          ) : (
            <ul className="instructor-course-grid">
              {courses.data.items.map((course) => (
                <li key={course.id}>
                  <Card className="instructor-course-card">
                    <Link to={`/giang-day/khoa-hoc/${course.id}`} tabIndex={-1} aria-hidden="true">
                      <CourseCover url={course.cover_url} title={course.title} />
                    </Link>
                    <div className="course-card-body">
                      <div className="course-card-meta">
                        <CourseStateBadge status={course.status} />
                        <span>{levelLabels[course.level]}</span>
                      </div>
                      <h2>
                        <Link to={`/giang-day/khoa-hoc/${course.id}`}>{course.title}</Link>
                      </h2>
                      <p className="course-card-description">
                        {course.description || 'Chưa có mô tả'}
                      </p>
                      <div className="course-tags">
                        <Badge>{course.field.name}</Badge>
                        {course.tags.map((tag) => (
                          <span key={tag.id}>#{tag.name}</span>
                        ))}
                      </div>
                      <p className="course-created">Tạo ngày {dateLabel(course.created_at)}</p>
                      <div className="course-card-actions">
                        <Button asChild variant="outline" size="sm">
                          <Link to={`/giang-day/khoa-hoc/${course.id}`}>
                            Chi tiết
                            <ArrowUpRight size={15} />
                          </Link>
                        </Button>
                        <Button asChild variant="ghost" size="sm">
                          <Link to={`/giang-day/khoa-hoc/${course.id}/chinh-sua`}>
                            <Pencil size={14} />
                            Chỉnh sửa
                          </Link>
                        </Button>
                      </div>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )}
          <Pagination
            page={query.page}
            pageSize={query.page_size}
            total={courses.data.total}
            onPage={(page) => setQuery((v) => ({ ...v, page }))}
            onPageSize={(page_size) => setQuery((v) => ({ ...v, page_size, page: 1 }))}
          />
        </>
      )}
    </>
  )
}
