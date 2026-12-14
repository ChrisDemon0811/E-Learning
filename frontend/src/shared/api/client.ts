export class ApiError extends Error {
  readonly code: string
  readonly status?: number
  readonly requestId?: string
  constructor(message: string, code: string, status?: number, requestId?: string) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.requestId = requestId
  }
}

export function resolveApiBaseUrl(
  value = import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000/api/v1',
): string {
  try {
    const url = new URL(value)
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      throw new Error()
    if (!url.pathname.replace(/\/$/, '').endsWith('/api/v1')) throw new Error()
    return url.toString().replace(/\/$/, '')
  } catch {
    throw new ApiError('Cấu hình kết nối chưa hợp lệ.', 'CONFIGURATION_ERROR')
  }
}

export async function getJson<T>(
  path: string,
  validate: (data: unknown) => data is T,
  signal?: AbortSignal,
): Promise<T> {
  return requestJson(path, validate, { signal })
}

export async function requestJson<T>(
  path: string,
  validate: (data: unknown) => data is T,
  options: {
    signal?: AbortSignal
    token?: string
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
    body?: unknown
    query?: Record<string, string | number | undefined>
  } = {},
): Promise<T> {
  const { signal } = options
  const base = resolveApiBaseUrl()
  if (!/^\/[a-z0-9/-]+$/.test(path))
    throw new ApiError('Đường dẫn yêu cầu không hợp lệ.', 'INVALID_PATH')
  const url = new URL(`${base}${path}`)
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined && value !== '') url.searchParams.set(key, String(value))
  }
  const controller = new AbortController()
  const forwardAbort = () => controller.abort()
  if (signal?.aborted) controller.abort()
  signal?.addEventListener('abort', forwardAbort, { once: true })
  let timedOut = false
  const timer = setTimeout(
    () => {
      timedOut = true
      controller.abort()
    },
    options.token ? 20000 : 8000,
  )
  try {
    const response = await fetch(url.toString(), {
      method: options.method ?? 'GET',
      headers: {
        Accept: 'application/json',
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
      credentials: 'omit',
      cache: 'no-store',
    })
    if (!response.ok) {
      let code = 'HTTP_ERROR'
      const safeMessages: Record<string, string> = {
        UNAUTHENTICATED: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
        ACCOUNT_LOCKED: 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.',
        FORBIDDEN: 'Bạn không có quyền truy cập khu vực này.',
        PROFILE_UNAVAILABLE: 'Hồ sơ tài khoản chưa sẵn sàng.',
        USER_NOT_FOUND: 'Không tìm thấy người dùng.',
        CATEGORY_NOT_FOUND: 'Không tìm thấy danh mục. Hãy tải lại danh sách.',
        STALE_USER: 'Thông tin quyền đã thay đổi. Hãy tải lại hồ sơ trước khi lưu.',
        LAST_ACTIVE_ADMIN: 'Không thể khóa hoặc hạ quyền Admin hoạt động cuối cùng.',
        SELF_ACCESS_CHANGE: 'Bạn không thể thay đổi vai trò hoặc khóa chính tài khoản đang dùng.',
        ROLE_IN_USE:
          'Không thể đổi vai trò vì tài khoản đang có dữ liệu học tập hoặc giảng dạy liên quan.',
        DUPLICATE_CATEGORY: 'Tên này đã tồn tại. Vui lòng chọn tên khác.',
        CATEGORY_IN_USE:
          'Danh mục đang được khóa học hoặc dữ liệu liên quan sử dụng. Không thể xóa.',
        INVALID_OPERATION: 'Dữ liệu thao tác không hợp lệ.',
        MIGRATION_REQUIRED: 'Chức năng quản trị chưa được cấu hình đầy đủ trên database.',
        VALIDATION_ERROR: 'Dữ liệu chưa hợp lệ. Vui lòng kiểm tra các trường đã nhập.',
        COURSE_NOT_FOUND: 'Không tìm thấy khóa học thuộc quyền quản lý của bạn.',
        CURRICULUM_NOT_FOUND: 'Không tìm thấy nội dung thuộc khóa học này.',
        PREREQUISITE_CYCLE: 'Quan hệ tiên quyết tạo chu trình. Hãy chọn lại chủ đề cần học trước.',
        CURRICULUM_SCOPE: 'Chương, chủ đề hoặc danh sách thứ tự không đúng phạm vi khóa học.',
        LESSON_HISTORY:
          'Bài học đã có lịch sử học tập hoặc lộ trình. Hãy tạo bài học mới thay vì sửa nội dung.',
        STALE_CURRICULUM: 'Cấu trúc khóa học đã thay đổi. Hãy tải lại trước khi lưu.',
        INVALID_CURRICULUM: 'Nội dung, thời lượng, URL hoặc quan hệ bài học chưa hợp lệ.',
        CURRICULUM_IN_USE:
          'Nội dung đang có tham chiếu. Không thể xóa chương, chủ đề hoặc bài học này.',
        DUPLICATE_TOPIC: 'Tên chủ đề đã tồn tại trong chương này.',
        CURRICULUM_MIGRATION_REQUIRED: 'Database chưa có đầy đủ RPC quản lý nội dung khóa học.',
        STALE_COURSE: 'Khóa học đã thay đổi. Hãy tải lại trước khi lưu hoặc đổi trạng thái.',
        COURSE_NOT_DELETABLE: 'Chỉ có thể xóa khóa học nháp chưa có dữ liệu học tập phụ thuộc.',
        COURSE_CANNOT_DRAFT: 'Khóa học đã xuất bản hoặc ẩn không thể chuyển lại thành nháp.',
        COURSE_CONTENT_REQUIRED:
          'Cần có mô tả và ít nhất một bài học trong chương trước khi xuất bản.',
        COURSE_CATEGORY_UNAVAILABLE: 'Lĩnh vực hoặc thẻ không còn tồn tại. Hãy tải lại danh mục.',
        COURSE_DEPENDENCIES: 'Khóa học đang có dữ liệu phụ thuộc. Hãy sử dụng trạng thái ẩn.',
        INVALID_COURSE: 'Thông tin khóa học hoặc URL ảnh bìa chưa hợp lệ.',
        COURSE_MIGRATION_REQUIRED: 'Database chưa có đầy đủ RPC quản lý khóa học.',
      }
      try {
        const value: unknown = await response.json()
        if (typeof value === 'object' && value && 'error' in value) {
          const error = value.error
          if (
            typeof error === 'object' &&
            error &&
            'code' in error &&
            typeof error.code === 'string' &&
            Object.hasOwn(safeMessages, error.code)
          )
            code = error.code
        }
      } catch {
        /* Do not reflect non-JSON upstream data. */
      }
      throw new ApiError(
        safeMessages[code] ?? 'Dịch vụ hiện chưa sẵn sàng. Vui lòng thử lại.',
        code,
        response.status,
        response.headers.get('x-request-id') ?? undefined,
      )
    }
    let data: unknown
    try {
      data = await response.json()
    } catch (error) {
      if (controller.signal.aborted) throw error
      throw new ApiError('Phản hồi từ dịch vụ chưa hợp lệ.', 'INVALID_RESPONSE')
    }
    if (!validate(data)) throw new ApiError('Phản hồi từ dịch vụ chưa hợp lệ.', 'INVALID_RESPONSE')
    return data
  } catch (error) {
    if (error instanceof ApiError) throw error
    if (signal?.aborted) throw new DOMException('Request cancelled', 'AbortError')
    throw new ApiError(
      timedOut
        ? 'Kết nối mất nhiều thời gian hơn dự kiến.'
        : 'Không thể kết nối dịch vụ. Vui lòng thử lại.',
      timedOut ? 'TIMEOUT' : 'NETWORK_ERROR',
    )
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', forwardAbort)
  }
}
