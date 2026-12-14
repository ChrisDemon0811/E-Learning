import { useState, type FormEvent } from 'react'
import { FolderOpen, Pencil, Plus, Search, Tag, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth/context'
import { ApiError, requestJson } from '@/shared/api/client'
import { Button } from '@/shared/components/ui/button'
import { Card } from '@/shared/components/ui/card'
import { EmptyState } from '@/shared/components/states'
import { Modal } from '@/shared/components/ui/modal'
import { AdminTitle, Pagination, ResourceState } from './components'
import {
  isCategory,
  isCategoryPage,
  isDeleted,
  type Category,
  type CategoryKind,
} from './contracts'
import { useAdminData } from './data'

type Editor =
  { mode: 'create' } | { mode: 'edit'; item: Category } | { mode: 'delete'; item: Category }
export function CategoriesPage({ kind }: { kind: CategoryKind }) {
  const auth = useAuth()
  const field = kind === 'fields'
  const noun = field ? 'lĩnh vực' : 'thẻ'
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState({ search: '', page: 1, page_size: 20 })
  const [editor, setEditor] = useState<Editor | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const resource = useAdminData(`/admin/${kind}`, isCategoryPage, query)
  function open(value: Editor) {
    setError(null)
    setEditor(value)
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor || editor.mode === 'delete') return
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name')).trim()
    if (!name) {
      setError('Vui lòng nhập tên hợp lệ.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await requestJson(
        `/admin/${kind}${editor.mode === 'edit' ? `/${editor.item.id}` : ''}`,
        isCategory,
        {
          token: auth.session!.access_token,
          method: editor.mode === 'create' ? 'POST' : 'PATCH',
          body: {
            name,
            ...(field ? { description: String(form.get('description')).trim() || null } : {}),
          },
        },
      )
      toast.success(`Đã ${editor.mode === 'create' ? 'thêm' : 'cập nhật'} ${noun}.`)
      if (editor.mode === 'create') {
        setSearch('')
        setQuery((v) => ({ ...v, search: '', page: 1 }))
      }
      setEditor(null)
      resource.reload()
    } catch (error) {
      handleError(error)
    } finally {
      setBusy(false)
    }
  }
  async function remove() {
    if (!editor || editor.mode !== 'delete') return
    setBusy(true)
    setError(null)
    try {
      await requestJson(`/admin/${kind}/${editor.item.id}`, isDeleted, {
        token: auth.session!.access_token,
        method: 'DELETE',
      })
      toast.success(`Đã xóa ${noun}.`)
      setEditor(null)
      if (resource.data?.items.length === 1 && query.page > 1)
        setQuery((v) => ({ ...v, page: v.page - 1 }))
      else resource.reload()
    } catch (error) {
      handleError(error)
    } finally {
      setBusy(false)
    }
  }
  function handleError(error: unknown) {
    setError(error instanceof ApiError ? error.message : 'Chưa thể thực hiện thao tác.')
    if (error instanceof ApiError && (error.status === 401 || error.status === 403))
      auth.refreshProfile()
  }
  return (
    <>
      <AdminTitle
        title={field ? 'Quản lý lĩnh vực' : 'Quản lý thẻ khóa học'}
        description={
          field
            ? 'Tổ chức danh mục lĩnh vực để phân loại khóa học.'
            : 'Giữ danh sách thẻ rõ ràng và dễ tìm kiếm.'
        }
        actions={
          <Button onClick={() => open({ mode: 'create' })}>
            <Plus size={17} />
            Thêm {noun}
          </Button>
        }
      />
      <Card className="admin-panel">
        <form
          className="admin-toolbar category-toolbar"
          onSubmit={(event) => {
            event.preventDefault()
            setQuery((v) => ({ ...v, search: search.trim(), page: 1 }))
          }}
        >
          <label className="admin-search">
            Tìm {noun}
            <div>
              <Search size={17} />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                maxLength={200}
                placeholder={`Nhập tên ${noun}`}
              />
            </div>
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
                icon={field ? <FolderOpen size={24} /> : <Tag size={24} />}
                title={`Chưa có ${noun} phù hợp`}
                description={`Bạn có thể đổi từ khóa hoặc thêm ${noun} mới.`}
              />
            ) : (
              <ul className="admin-category-list">
                {resource.data.items.map((item) => (
                  <li key={item.id}>
                    <span className="admin-category-icon" aria-hidden="true">
                      {field ? <FolderOpen size={20} /> : <Tag size={20} />}
                    </span>
                    <div className="admin-category-copy">
                      <h2>{item.name}</h2>
                      {field && <p>{item.description || 'Chưa có mô tả'}</p>}
                    </div>
                    <div className="admin-row-actions">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Chỉnh sửa ${item.name}`}
                        onClick={() => open({ mode: 'edit', item })}
                      >
                        <Pencil size={17} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="danger-text"
                        aria-label={`Xóa ${item.name}`}
                        onClick={() => open({ mode: 'delete', item })}
                      >
                        <Trash2 size={17} />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <Pagination
              page={query.page}
              pageSize={query.page_size}
              total={resource.data.total}
              onPage={(page) => setQuery((v) => ({ ...v, page }))}
              onPageSize={(page_size) => setQuery((v) => ({ ...v, page_size, page: 1 }))}
            />
          </>
        )}
      </Card>
      <Modal
        open={editor !== null}
        onOpenChange={(value) => {
          if (!value) setEditor(null)
        }}
        busy={busy}
        title={`${editor?.mode === 'delete' ? 'Xóa' : editor?.mode === 'edit' ? 'Chỉnh sửa' : 'Thêm'} ${noun}`}
        description={
          editor?.mode === 'delete'
            ? `Bạn muốn xóa “${editor.item.name}”? Chỉ có thể xóa khi chưa được tham chiếu.`
            : `Cập nhật thông tin ${noun} trong hệ thống.`
        }
      >
        {editor?.mode === 'delete' ? (
          <>
            {error && (
              <p role="alert" className="form-error">
                {error}
              </p>
            )}
            <div className="modal-actions">
              <Button variant="outline" disabled={busy} onClick={() => setEditor(null)}>
                Hủy
              </Button>
              <Button className="danger-button" disabled={busy} onClick={() => void remove()}>
                {busy ? 'Đang xóa…' : 'Xác nhận xóa'}
              </Button>
            </div>
          </>
        ) : (
          editor && (
            <form
              key={editor.mode === 'edit' ? editor.item.id : 'new'}
              className="auth-form"
              onSubmit={(event) => void save(event)}
            >
              <label>
                Tên {noun}
                <input
                  name="name"
                  required
                  maxLength={120}
                  defaultValue={editor.mode === 'edit' ? editor.item.name : ''}
                  autoFocus
                />
              </label>
              {field && (
                <label>
                  Mô tả
                  <textarea
                    name="description"
                    rows={4}
                    maxLength={2000}
                    defaultValue={editor.mode === 'edit' ? (editor.item.description ?? '') : ''}
                  />
                </label>
              )}
              {error && (
                <p role="alert" className="form-error">
                  {error}
                </p>
              )}
              <div className="modal-actions">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setEditor(null)}
                >
                  Hủy
                </Button>
                <Button type="submit" disabled={busy}>
                  {busy ? 'Đang lưu…' : 'Lưu thông tin'}
                </Button>
              </div>
            </form>
          )
        )}
      </Modal>
    </>
  )
}
