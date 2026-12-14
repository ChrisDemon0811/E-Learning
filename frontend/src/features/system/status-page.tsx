import { useEffect, useState } from 'react'
import { Check, CircleCheck, Clock3, RefreshCw, Server, Unplug } from 'lucide-react'
import { toast } from 'sonner'
import { getHealth, getReadiness } from '@/shared/api/health'
import { ApiError } from '@/shared/api/client'
import { Card } from '@/shared/components/ui/card'
import { Button } from '@/shared/components/ui/button'
import { Badge } from '@/shared/components/ui/badge'
import { ErrorState, LoadingState } from '@/shared/components/states'

type ProbeState =
  { status: 'loading' } | { status: 'ok'; checkedAt: Date } | { status: 'error'; message: string }

export default function StatusPage() {
  const [probe, setProbe] = useState<ProbeState>({ status: 'loading' })
  const [request, setRequest] = useState(0)
  function checkConnection() {
    setProbe({ status: 'loading' })
    setRequest((value) => value + 1)
  }
  useEffect(() => {
    const controller = new AbortController()
    void Promise.all([getHealth(controller.signal), getReadiness(controller.signal)])
      .then(() => {
        if (controller.signal.aborted) return
        setProbe({ status: 'ok', checkedAt: new Date() })
        if (request > 0) toast.success('Kết nối hoạt động bình thường.')
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setProbe({
          status: 'error',
          message:
            error instanceof ApiError ? error.message : 'Không thể kiểm tra kết nối lúc này.',
        })
        if (request > 0) toast.error('Chưa thể kết nối. Bạn có thể thử lại.')
      })
    return () => controller.abort()
  }, [request])
  return (
    <div className="container public-page system-page">
      <div className="page-heading">
        <span className="eyebrow text-muted-foreground">LUÔN GIỮ KẾT NỐI</span>
        <h1>Một không gian, luôn sẵn sàng.</h1>
        <p>Kiểm tra kết nối ứng dụng và dịch vụ dữ liệu trước khi tiếp tục khám phá.</p>
      </div>
      <Card className="connection-card">
        <div className="connection-card-header">
          <div className="connection-title">
            <span className="state-icon">
              <Server size={24} />
            </span>
            <div>
              <h2>Trạng thái kết nối</h2>
              <p>Thông tin được kiểm tra trực tiếp khi mở trang.</p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={probe.status === 'loading'}
            onClick={checkConnection}
          >
            <RefreshCw size={15} />
            Kiểm tra lại
          </Button>
        </div>
        <div aria-live="polite">
          {probe.status === 'loading' ? (
            <LoadingState label="Đang kiểm tra kết nối…" />
          ) : probe.status === 'error' ? (
            <ErrorState description={probe.message} onRetry={checkConnection} />
          ) : (
            <div className="connection-success">
              <div className="success-intro">
                <CircleCheck size={27} />
                <div>
                  <h3>Kết nối đang hoạt động</h3>
                  <p>Bạn có thể tiếp tục khám phá không gian học tập.</p>
                </div>
              </div>
              <div className="connection-services">
                <div>
                  <Server size={19} />
                  <strong>Ứng dụng</strong>
                  <Badge>
                    <Check size={13} />
                    Sẵn sàng
                  </Badge>
                </div>
                <div>
                  <Unplug size={19} />
                  <strong>Dịch vụ dữ liệu</strong>
                  <Badge>
                    <Check size={13} />
                    Sẵn sàng
                  </Badge>
                </div>
              </div>
              <span className="checked-time">
                <Clock3 size={14} />
                Lần kiểm tra gần nhất:{' '}
                {new Intl.DateTimeFormat('vi-VN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                }).format(probe.checkedAt)}
              </span>
            </div>
          )}
        </div>
      </Card>
      <p className="connection-note">
        Trang này chỉ kiểm tra kết nối. Các tính năng học tập và đăng nhập vẫn đang được xây dựng.
      </p>
    </div>
  )
}
