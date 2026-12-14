import { useState, type FormEvent } from 'react'
import './curriculum.css'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  FileText,
  GitBranch,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth/context'
import { ApiError, requestJson } from '@/shared/api/client'
import { useApiData } from '@/shared/api/use-api-data'
import { ResourceState } from '@/shared/components/collection'
import { EmptyState } from '@/shared/components/states'
import { Button } from '@/shared/components/ui/button'
import { Card } from '@/shared/components/ui/card'
import { Badge } from '@/shared/components/ui/badge'
import { Modal } from '@/shared/components/ui/modal'
import { TeachingTitle } from './components'
import { isSafeCover } from './contracts'
import {
  isCurriculum,
  kindLabels,
  movedIds,
  safeLessonUrl,
  type Chapter,
  type Curriculum,
  type CurriculumCommand,
  type Lesson,
  type LessonKind,
  type Topic,
} from './curriculum-contracts'

type Action =
  | { type: 'chapter'; chapter?: Chapter }
  | { type: 'topic'; chapter: Chapter; topic?: Topic }
  | { type: 'lesson'; chapter: Chapter; lesson?: Lesson }
  | { type: 'prerequisites'; topic: Topic }
  | { type: 'preview'; lesson: Lesson }
  | { type: 'delete'; title: string; command: CurriculumCommand }

export function CourseCurriculumPage() {
  const { courseId } = useParams()
  const resource = useApiData(`/instructor/courses/${courseId ?? ''}/curriculum`, isCurriculum)
  return (
    <>
      <Button asChild variant="ghost" className="admin-back">
        <Link to={`/giang-day/khoa-hoc/${courseId}`}>← Chi tiết khóa học</Link>
      </Button>
      <ResourceState resource={resource} />
      {!resource.data && (
        <TeachingTitle
          title="Nội dung khóa học"
          description="Tổ chức chương, chủ đề kiến thức và bài học."
        />
      )}
      {resource.data && <CurriculumEditor initial={resource.data} reload={resource.reload} />}
    </>
  )
}

function CurriculumEditor({ initial, reload }: { initial: Curriculum; reload: () => void }) {
  const auth = useAuth()
  const [data, setData] = useState(initial)
  const [action, setAction] = useState<Action | null>(null)
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null)
  const [collapsed, setCollapsed] = useState<number[]>([])
  const topics = data.chapters.flatMap((c) => c.topics)
  function choose(value: Action) {
    setError(null)
    setAction(value)
  }
  async function save(command: CurriculumCommand) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const result = await requestJson(
        `/instructor/courses/${data.course_id}/curriculum/commands`,
        isCurriculum,
        {
          token: auth.session!.access_token,
          method: 'POST',
          body: { revision: data.revision, command },
        },
      )
      setData(result)
      setAction(null)
      toast.success('Đã cập nhật nội dung khóa học.')
    } catch (error) {
      setError(error instanceof ApiError ? error.message : 'Chưa thể lưu nội dung.')
      if (error instanceof ApiError && (error.status === 401 || error.status === 403))
        auth.refreshProfile()
    } finally {
      setBusy(false)
    }
  }
  const editLesson = (chapter: Chapter, lesson?: Lesson) =>
    choose({ type: 'lesson', chapter, lesson })
  return (
    <>
      <TeachingTitle
        title={data.title}
        description="Nội dung khóa học · Sắp xếp kiến thức thành một hành trình rõ ràng."
        actions={
          <Button disabled={busy} onClick={() => choose({ type: 'chapter' })}>
            <Plus size={17} />
            Thêm chương
          </Button>
        }
      />
      <Card className="curriculum-overview">
        <div>
          <BookOpen size={24} />
          <strong>{data.chapters.length} chương</strong>
          <span>{topics.length} chủ đề</span>
          <span>{data.chapters.reduce((n, c) => n + c.lessons.length, 0)} bài học</span>
        </div>
        <div className="curriculum-actions">
          <Button variant="ghost" disabled={busy} onClick={() => setCollapsed([])}>
            Mở tất cả
          </Button>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => setCollapsed(data.chapters.map((c) => c.id))}
          >
            Thu gọn
          </Button>
          <Button variant="outline" disabled={busy} onClick={reload}>
            Tải lại cấu trúc
          </Button>
        </div>
      </Card>
      {error && !action && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      {data.chapters.length === 0 && (
        <Card>
          <EmptyState
            icon={<BookOpen size={28} />}
            title="Chưa có chương nào"
            description="Thêm chương đầu tiên, sau đó tổ chức chủ đề và bài học của bạn."
          />
        </Card>
      )}
      <ol className="curriculum-tree" aria-label="Cấu trúc khóa học">
        {data.chapters.map((chapter, index) => (
          <li key={chapter.id}>
            <Card className="curriculum-chapter">
              <div className="curriculum-chapter-heading">
                <button
                  className="curriculum-toggle"
                  aria-expanded={!collapsed.includes(chapter.id)}
                  aria-controls={`chapter-${chapter.id}`}
                  onClick={() =>
                    setCollapsed((v) =>
                      v.includes(chapter.id)
                        ? v.filter((id) => id !== chapter.id)
                        : [...v, chapter.id],
                    )
                  }
                >
                  <span className="chapter-number">{chapter.position}</span>
                  <span>
                    <strong>{chapter.title}</strong>
                    <small>
                      {chapter.topics.length} chủ đề · {chapter.lessons.length} bài học
                    </small>
                  </span>
                  <span aria-hidden="true">{collapsed.includes(chapter.id) ? '+' : '−'}</span>
                </button>
                <div className="curriculum-actions">
                  <OrderButtons
                    label={`chương ${chapter.title}`}
                    index={index}
                    length={data.chapters.length}
                    busy={busy}
                    move={(direction) =>
                      void save({
                        op: 'chapter_order',
                        ordered_ids: movedIds(data.chapters, index, direction),
                      })
                    }
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    aria-label={`Sửa chương ${chapter.title}`}
                    onClick={() => choose({ type: 'chapter', chapter })}
                  >
                    <Pencil size={16} />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    aria-label={`Xóa chương ${chapter.title}`}
                    onClick={() =>
                      choose({
                        type: 'delete',
                        title: chapter.title,
                        command: { op: 'chapter_delete', id: chapter.id },
                      })
                    }
                  >
                    <Trash2 size={16} />
                  </Button>
                </div>
              </div>
              <div
                id={`chapter-${chapter.id}`}
                hidden={collapsed.includes(chapter.id)}
                className="curriculum-chapter-body"
              >
                <section className="curriculum-topics" aria-label={`Chủ đề của ${chapter.title}`}>
                  <div className="curriculum-section-heading">
                    <h2>Chủ đề kiến thức</h2>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => choose({ type: 'topic', chapter })}
                    >
                      <Plus size={15} />
                      Thêm chủ đề
                    </Button>
                  </div>
                  {chapter.topics.length === 0 && (
                    <p className="form-note">
                      Chưa có chủ đề. Bài học có thể được bổ sung trước và gắn chủ đề sau.
                    </p>
                  )}
                  {chapter.topics.map((topic) => (
                    <div className="curriculum-topic" key={topic.id}>
                      <div>
                        <strong>{topic.name}</strong>
                        {topic.description && <p>{topic.description}</p>}
                        <small>
                          Cần học trước:{' '}
                          {topic.prerequisite_ids
                            .map((id) => topics.find((t) => t.id === id)?.name)
                            .join(', ') || 'Không có'}
                        </small>
                      </div>
                      <div className="curriculum-actions">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => choose({ type: 'prerequisites', topic })}
                          aria-label={`Tiên quyết của ${topic.name}`}
                        >
                          <GitBranch size={15} />
                          Tiên quyết
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          aria-label={`Sửa chủ đề ${topic.name}`}
                          onClick={() => choose({ type: 'topic', chapter, topic })}
                        >
                          <Pencil size={15} />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          aria-label={`Xóa chủ đề ${topic.name}`}
                          onClick={() =>
                            choose({
                              type: 'delete',
                              title: topic.name,
                              command: { op: 'topic_delete', id: topic.id },
                            })
                          }
                        >
                          <Trash2 size={15} />
                        </Button>
                      </div>
                    </div>
                  ))}
                </section>
                <section aria-label={`Bài học của ${chapter.title}`}>
                  <div className="curriculum-section-heading">
                    <h2>Bài học</h2>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => editLesson(chapter)}
                    >
                      <Plus size={15} />
                      Thêm bài học
                    </Button>
                  </div>
                  {chapter.lessons.length === 0 && (
                    <p className="form-note">Chưa có bài học trong chương.</p>
                  )}
                  <ol className="curriculum-lessons">
                    {chapter.lessons.map((lesson, i) => (
                      <li className="curriculum-lesson" key={lesson.id}>
                        <div className="curriculum-lesson-info">
                          <span className="lesson-number">{lesson.position}</span>
                          <div>
                            <strong>{lesson.title}</strong>
                            <div className="course-tags">
                              <Badge>{kindLabels[lesson.kind]}</Badge>
                              <small>
                                {chapter.topics.find((t) => t.id === lesson.topic_id)?.name ||
                                  'Chưa gắn chủ đề'}
                                {lesson.duration_minutes
                                  ? ` · ${lesson.duration_minutes} phút`
                                  : ''}
                              </small>
                            </div>
                          </div>
                        </div>
                        <div className="curriculum-actions">
                          <OrderButtons
                            label={`bài ${lesson.title}`}
                            index={i}
                            length={chapter.lessons.length}
                            busy={busy}
                            move={(direction) =>
                              void save({
                                op: 'lesson_order',
                                chapter_id: chapter.id,
                                ordered_ids: movedIds(chapter.lessons, i, direction),
                              })
                            }
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => choose({ type: 'preview', lesson })}
                            disabled={busy}
                            aria-label={`Xem trước ${lesson.title}`}
                          >
                            Xem trước
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            aria-label={`Sửa bài ${lesson.title}`}
                            onClick={() => editLesson(chapter, lesson)}
                          >
                            <Pencil size={15} />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            aria-label={`Xóa bài ${lesson.title}`}
                            onClick={() =>
                              choose({
                                type: 'delete',
                                title: lesson.title,
                                command: { op: 'lesson_delete', id: lesson.id },
                              })
                            }
                          >
                            <Trash2 size={15} />
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ol>
                </section>
              </div>
            </Card>
          </li>
        ))}
      </ol>
      <p className="form-note">
        Chỉ xóa nội dung chưa có tham chiếu. Bài học đã có lịch sử học tập hoặc lộ trình được giữ
        nội dung; hãy tạo bài học mới nếu cần thay đổi. Nút lên/xuống lưu thứ tự ngay cho toàn bộ
        danh sách.
      </p>
      <Modal
        open={action !== null}
        onOpenChange={(open) => {
          if (!open) setAction(null)
        }}
        busy={busy}
        title={actionTitle(action)}
        description={
          action?.type === 'delete'
            ? `Xóa “${action.title}”? Chỉ thực hiện nếu không có nội dung con hoặc lịch sử phụ thuộc.`
            : action?.type === 'prerequisites'
              ? 'Chọn các chủ đề phải học trước. Có thể chọn chủ đề ở chương khác trong cùng khóa học.'
              : action?.type === 'preview'
                ? 'Bản xem trước nội dung dành cho giảng viên.'
                : 'Nội dung được lưu vào khóa học của bạn.'
        }
      >
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        {action && (
          <EditorDialog
            key={JSON.stringify(action)}
            action={action}
            topics={topics}
            busy={busy}
            save={save}
            cancel={() => setAction(null)}
          />
        )}
      </Modal>
    </>
  )
}
function actionTitle(action: Action | null) {
  switch (action?.type) {
    case 'chapter':
      return action.chapter ? 'Chỉnh sửa chương' : 'Thêm chương'
    case 'topic':
      return action.topic ? 'Chỉnh sửa chủ đề' : 'Thêm chủ đề'
    case 'lesson':
      return action.lesson ? 'Chỉnh sửa bài học' : 'Thêm bài học'
    case 'prerequisites':
      return `Tiên quyết · ${action.topic.name}`
    case 'preview':
      return action.lesson.title
    case 'delete':
      return 'Xác nhận xóa nội dung'
    default:
      return 'Nội dung khóa học'
  }
}
function OrderButtons({
  label,
  index,
  length,
  busy,
  move,
}: {
  label: string
  index: number
  length: number
  busy: boolean
  move: (direction: -1 | 1) => void
}) {
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        aria-label={`Đưa ${label} lên`}
        disabled={busy || index === 0}
        onClick={() => move(-1)}
      >
        <ArrowUp size={16} />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        aria-label={`Đưa ${label} xuống`}
        disabled={busy || index === length - 1}
        onClick={() => move(1)}
      >
        <ArrowDown size={16} />
      </Button>
    </>
  )
}
function EditorDialog({
  action,
  topics,
  busy,
  save,
  cancel,
}: {
  action: Action
  topics: Topic[]
  busy: boolean
  save: (command: CurriculumCommand) => Promise<void>
  cancel: () => void
}) {
  const [title, setTitle] = useState(
    action.type === 'chapter'
      ? (action.chapter?.title ?? '')
      : action.type === 'topic'
        ? (action.topic?.name ?? '')
        : action.type === 'lesson'
          ? (action.lesson?.title ?? '')
          : '',
  )
  const [description, setDescription] = useState(
    action.type === 'topic' ? (action.topic?.description ?? '') : '',
  )
  const [kind, setKind] = useState<LessonKind>(
    action.type === 'lesson' ? (action.lesson?.kind ?? 'VAN_BAN') : 'VAN_BAN',
  )
  const [content, setContent] = useState(
    action.type === 'lesson' ? (action.lesson?.content ?? '') : '',
  )
  const [url, setUrl] = useState(action.type === 'lesson' ? (action.lesson?.url ?? '') : '')
  const [duration, setDuration] = useState(
    action.type === 'lesson' ? String(action.lesson?.duration_minutes ?? '') : '',
  )
  const [topicId, setTopicId] = useState(
    action.type === 'lesson' ? String(action.lesson?.topic_id ?? '') : '',
  )
  const [selected, setSelected] = useState<number[]>(
    action.type === 'prerequisites' ? action.topic.prerequisite_ids : [],
  )
  const [validation, setValidation] = useState<string | null>(null)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setValidation(null)
    if (action.type === 'chapter')
      await save({ op: 'chapter_save', id: action.chapter?.id, title: title.trim() })
    if (action.type === 'topic')
      await save({
        op: 'topic_save',
        id: action.topic?.id,
        chapter_id: action.chapter.id,
        name: title.trim(),
        description: description.trim() || null,
      })
    if (action.type === 'prerequisites')
      await save({ op: 'prerequisites', id: action.topic.id, prerequisite_ids: selected })
    if (action.type === 'lesson') {
      if (kind !== 'VAN_BAN' && !isSafeCover(url.trim())) {
        setValidation(
          'Nhập URL HTTPS công khai không có cổng, query, fragment hoặc thông tin đăng nhập.',
        )
        return
      }
      await save({
        op: 'lesson_save',
        id: action.lesson?.id,
        chapter_id: action.chapter.id,
        topic_id: topicId ? Number(topicId) : null,
        title: title.trim(),
        kind,
        content: kind === 'VAN_BAN' ? content.trim() : null,
        url: kind === 'VAN_BAN' ? null : url.trim(),
        duration_minutes: duration ? Number(duration) : null,
      })
    }
  }
  if (action.type === 'preview') return <LessonPreview lesson={action.lesson} />
  if (action.type === 'delete')
    return (
      <div className="modal-actions">
        <Button variant="outline" disabled={busy} onClick={cancel}>
          Hủy
        </Button>
        <Button className="danger-button" disabled={busy} onClick={() => void save(action.command)}>
          {busy ? 'Đang xóa…' : 'Xóa nội dung'}
        </Button>
      </div>
    )
  return (
    <form className="auth-form curriculum-form" onSubmit={(event) => void submit(event)}>
      {action.type !== 'prerequisites' && (
        <label>
          {action.type === 'topic' ? 'Tên chủ đề' : 'Tiêu đề'}
          <input
            required
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
      )}
      {action.type === 'topic' && (
        <label>
          Mô tả chủ đề
          <textarea
            rows={4}
            maxLength={10000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
      )}
      {action.type === 'prerequisites' && (
        <fieldset className="curriculum-prerequisites">
          <legend>Kiến thức cần học trước</legend>
          {topics
            .filter((t) => t.id !== action.topic.id)
            .map((topic) => (
              <label key={topic.id}>
                <input
                  type="checkbox"
                  checked={selected.includes(topic.id)}
                  onChange={(e) =>
                    setSelected((v) =>
                      e.target.checked ? [...v, topic.id] : v.filter((id) => id !== topic.id),
                    )
                  }
                />
                {topic.name}
              </label>
            ))}
          {topics.length <= 1 && <p className="form-note">Chưa có chủ đề khác để chọn.</p>}
        </fieldset>
      )}
      {action.type === 'lesson' && (
        <>
          <label>
            Chủ đề kiến thức
            <select
              aria-label="Chủ đề kiến thức"
              value={topicId}
              onChange={(e) => setTopicId(e.target.value)}
            >
              <option value="">Chưa gắn chủ đề</option>
              {action.chapter.topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Loại bài học
            <select
              aria-label="Loại bài học"
              value={kind}
              onChange={(e) => setKind(e.target.value as LessonKind)}
            >
              {Object.entries(kindLabels).map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {kind === 'VAN_BAN' ? (
            <label>
              Nội dung văn bản
              <textarea
                required
                rows={8}
                maxLength={100000}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Nội dung văn bản thuần, giữ nguyên xuống dòng."
              />
            </label>
          ) : (
            <>
              <label>
                {kind === 'VIDEO' ? 'URL video trực tiếp' : 'URL tài liệu'}
                <input
                  required
                  type="url"
                  maxLength={2048}
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://media.example.org/lesson.mp4"
                />
              </label>
              <p className="form-note">
                Dùng URL HTTPS công khai bạn có quyền chia sẻ. Video dùng đường dẫn MP4/WebM trực
                tiếp; tài liệu mở tại nguồn. Chưa có upload hoặc liên kết tài liệu nội bộ.
              </p>
            </>
          )}
          <label>
            Thời lượng (phút)
            <input
              type="number"
              min={1}
              max={1440}
              step={1}
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              placeholder="Có thể để trống"
            />
          </label>
          <details className="curriculum-draft-preview">
            <summary>Xem trước nội dung đang nhập</summary>
            <LessonPreview
              lesson={{
                id: 1,
                chapter_id: action.chapter.id,
                topic_id: null,
                title,
                kind,
                content: kind === 'VAN_BAN' ? content : null,
                url: kind === 'VAN_BAN' ? null : url,
                duration_minutes: null,
                position: 1,
              }}
            />
          </details>
        </>
      )}
      {validation && (
        <p role="alert" className="form-error">
          {validation}
        </p>
      )}
      <div className="modal-actions">
        <Button type="button" variant="outline" disabled={busy} onClick={cancel}>
          Hủy
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? 'Đang lưu…' : 'Lưu nội dung'}
        </Button>
      </div>
    </form>
  )
}
function LessonPreview({ lesson }: { lesson: Lesson }) {
  const url = safeLessonUrl(lesson.url)
  if (lesson.kind === 'VAN_BAN')
    return <div className="lesson-text-preview">{lesson.content || 'Chưa có nội dung.'}</div>
  if (!url) return <p className="form-note">Chưa có URL HTTPS hợp lệ để xem trước.</p>
  if (lesson.kind === 'VIDEO')
    return (
      <div className="lesson-media-preview">
        <video controls preload="none" src={url} aria-label={`Video ${lesson.title}`}>
          Trình duyệt không hỗ trợ video.
        </video>
        <a href={url} target="_blank" rel="noopener noreferrer">
          Mở video tại nguồn
        </a>
        <p className="form-note">
          Nếu video không phát, kiểm tra định dạng và quyền truy cập tại nguồn.
        </p>
      </div>
    )
  return (
    <div className="lesson-document-preview">
      <FileText size={36} />
      <p>{lesson.title}</p>
      <a href={url} target="_blank" rel="noopener noreferrer">
        Mở tài liệu để xem trước ↗
      </a>
    </div>
  )
}
