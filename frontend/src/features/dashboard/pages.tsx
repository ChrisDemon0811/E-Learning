import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Compass,
  GraduationCap,
  Map,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { Button } from '@/shared/components/ui/button'
import { Card } from '@/shared/components/ui/card'
import { Badge } from '@/shared/components/ui/badge'
import { EmptyState } from '@/shared/components/states'

export function DashboardPage() {
  return (
    <>
      <div className="dashboard-title">
        <div>
          <span className="eyebrow text-muted-foreground">MỘT KHỞI ĐẦU MỚI</span>
          <h1>
            Chào bạn, cùng khám phá nhé<span className="text-primary">.</span>
          </h1>
          <p>Không gian này dành cho những bước tiến của riêng bạn.</p>
        </div>
        <Button asChild variant="outline">
          <Link to="/khoa-hoc">
            <Compass size={17} />
            Khám phá khóa học
          </Link>
        </Button>
      </div>
      <section className="dashboard-welcome">
        <div>
          <Badge className="badge-on-dark">HÀNH TRÌNH CỦA BẠN</Badge>
          <h2>
            Bắt đầu từ một điều
            <br />
            bạn luôn muốn hiểu.
          </h2>
          <p>
            Khi tính năng học tập sẵn sàng, các bài học và bước tiến của bạn sẽ được kết nối tại
            đây.
          </p>
          <Link to="/khoa-hoc">
            Khám phá không gian kiến thức
            <ArrowUpRight size={18} />
          </Link>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <div className="welcome-circle" />
          <BookOpen size={105} strokeWidth={0.9} />
          <span>stay curious.</span>
          <span className="welcome-star">✳</span>
        </div>
      </section>
      <div className="dashboard-section-title">
        <h2>Dành cho hành trình sắp tới</h2>
        <span>Ba góc nhìn về việc học</span>
      </div>
      <div className="dashboard-shortcuts">
        {[
          {
            to: '/hoc-tap/khoa-hoc',
            icon: BookOpen,
            title: 'Khóa học của tôi',
            text: 'Nơi lưu những điều bạn đang khám phá.',
          },
          {
            to: '/hoc-tap/nang-luc',
            icon: SlidersHorizontal,
            title: 'Năng lực của tôi',
            text: 'Hiểu điểm mạnh và điều cần củng cố.',
          },
          {
            to: '/hoc-tap/lo-trinh',
            icon: Map,
            title: 'Lộ trình cá nhân',
            text: 'Từng bước học, một hướng đi rõ ràng.',
          },
        ].map((item) => (
          <Link to={item.to} className="shortcut-card" key={item.to}>
            <item.icon size={23} />
            <h3>{item.title}</h3>
            <p>{item.text}</p>
            <ArrowUpRight size={17} className="shortcut-arrow" />
          </Link>
        ))}
      </div>
      <div className="dashboard-section-title">
        <h2>Tiếp tục học tập</h2>
        <Badge>Chưa kết nối dữ liệu</Badge>
      </div>
      <Card>
        <EmptyState
          title="Hành trình của bạn sẽ bắt đầu tại đây"
          description="Chưa có dữ liệu học tập trong bản xem trước. Bạn có thể xem bố cục danh mục trước khi các tính năng được kết nối."
          action={
            <Button asChild variant="outline">
              <Link to="/khoa-hoc">
                Đến trang khám phá
                <ArrowRight size={16} />
              </Link>
            </Button>
          }
        />
      </Card>
    </>
  )
}

const frames = {
  '/hoc-tap/khoa-hoc': {
    eyebrow: 'HỌC TẬP',
    title: 'Khóa học của tôi',
    text: 'Một nơi để theo dõi những kiến thức bạn đang khám phá.',
    empty: 'Không gian cho những bài học sắp tới',
    description:
      'Danh sách đăng ký và tiến độ sẽ được hiển thị khi tính năng học tập được kết nối.',
    icon: BookOpen,
  },
  '/hoc-tap/nang-luc': {
    eyebrow: 'HIỂU CHÍNH MÌNH',
    title: 'Năng lực của tôi',
    text: 'Nhìn lại điều đã biết để chọn bước tiếp theo phù hợp.',
    empty: 'Mỗi lần học là một lần hiểu rõ hơn',
    description:
      'Chưa có kết quả đánh giá trong bản xem trước. Biểu đồ và chỉ số cá nhân sẽ chỉ xuất hiện khi có dữ liệu thực.',
    icon: SlidersHorizontal,
  },
  '/hoc-tap/lo-trinh': {
    eyebrow: 'TỪNG BƯỚC TIẾN BỘ',
    title: 'Lộ trình cá nhân',
    text: 'Kết nối mục tiêu với những bước học vừa sức.',
    empty: 'Lộ trình của bạn sẽ được kết nối tại đây',
    description: 'Các bước ôn tập, bài luyện và kiểm tra sẽ được hiển thị khi tính năng sẵn sàng.',
    icon: Map,
  },
  '/hoc-tap/goi-y': {
    eyebrow: 'MỞ THÊM KHẢ NĂNG',
    title: 'Gợi ý dành cho bạn',
    text: 'Khám phá những kiến thức có thể phù hợp với hành trình của mình.',
    empty: 'Đang chuẩn bị không gian gợi ý',
    description:
      'Chưa có gợi ý cá nhân trong bản xem trước. Không có điểm phù hợp hoặc khóa học mô phỏng.',
    icon: Sparkles,
  },
  '/giang-day': {
    eyebrow: 'CHIA SẺ KIẾN THỨC',
    title: 'Không gian giảng viên',
    text: 'Nền tảng bố cục cho hoạt động giảng dạy và quản lý nội dung.',
    empty: 'Nơi những bài học sẽ được xây dựng',
    description:
      'Trang khung chưa có chức năng tạo nội dung, tải tài liệu hay kiểm duyệt. Các công cụ giảng dạy sẽ được bổ sung ở giai đoạn sau.',
    icon: GraduationCap,
  },
  '/quan-tri': {
    eyebrow: 'VẬN HÀNH KHÔNG GIAN HỌC',
    title: 'Không gian quản trị',
    text: 'Bố cục dự kiến cho các công cụ quản lý hệ thống.',
    empty: 'Công cụ quản trị đang được chuẩn bị',
    description:
      'Chưa có thao tác quản trị hoặc danh sách người dùng. Khu vực này chỉ dành cho tài khoản quản trị viên.',
    icon: ShieldCheck,
  },
} as const

export function DashboardFramePage() {
  const pathname = useLocation().pathname.replace(/\/+$/, '') || '/'
  const page = frames[pathname as keyof typeof frames]
  if (!page) return null
  return (
    <>
      <div className="dashboard-title">
        <div>
          <span className="eyebrow text-muted-foreground">{page.eyebrow}</span>
          <h1>{page.title}</h1>
          <p>{page.text}</p>
        </div>
        <Badge>Đang xây dựng</Badge>
      </div>
      <Card>
        <EmptyState
          title={page.empty}
          description={page.description}
          icon={<page.icon size={30} />}
          action={
            <Button asChild variant="outline">
              <Link to="/hoc-tap">
                Về tổng quan
                <ArrowRight size={16} />
              </Link>
            </Button>
          }
        />
      </Card>
    </>
  )
}
