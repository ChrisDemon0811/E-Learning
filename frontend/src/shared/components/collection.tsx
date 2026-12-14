import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from './ui/button'
import { ErrorState, LoadingState } from './states'

export function Pagination({
  page,
  total,
  pageSize,
  onPage,
  onPageSize,
}: {
  page: number
  total: number
  pageSize: number
  onPage: (p: number) => void
  onPageSize: (n: number) => void
}) {
  return (
    <nav className="admin-pagination" aria-label="Phân trang">
      <span>
        {total.toLocaleString('vi-VN')} kết quả · Trang {page} /{' '}
        {Math.max(1, Math.ceil(total / pageSize))}
      </span>
      <label>
        Số dòng
        <select value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))}>
          {[10, 20, 50].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <div>
        <Button
          size="icon"
          variant="outline"
          aria-label="Trang trước"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          <ChevronLeft size={17} />
        </Button>
        <Button
          size="icon"
          variant="outline"
          aria-label="Trang sau"
          disabled={page * pageSize >= total}
          onClick={() => onPage(page + 1)}
        >
          <ChevronRight size={17} />
        </Button>
      </div>
    </nav>
  )
}
export function ResourceState({
  resource,
  label,
}: {
  resource: { loading: boolean; error?: string; reload: () => void }
  label?: string
}) {
  if (resource.loading) return <LoadingState label={label ?? 'Đang tải dữ liệu…'} />
  if (resource.error) return <ErrorState description={resource.error} onRetry={resource.reload} />
  return null
}
