import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Compass,
  Layers3,
  Map,
  MoveUpRight,
  ScanLine,
  Sparkles,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import { Card } from '@/shared/components/ui/card'
import { BackHome, EmptyState, FrameNotice } from '@/shared/components/states'

function JourneyIllustration() {
  return (
    <div className="journey-art" aria-hidden="true">
      <div className="art-orbit orbit-one" />
      <div className="art-orbit orbit-two" />
      <div className="art-spark">
        <Sparkles size={29} />
      </div>
      <div className="art-caption">
        BẠN ĐANG MỞ RA
        <br />
        MỘT KHẢ NĂNG MỚI.
      </div>
      <div className="journal-back" />
      <div className="journal">
        <div className="journal-spine" />
        <span className="journal-label">GHI CHÚ CHO HÀNH TRÌNH</span>
        <div className="journal-flower">
          <svg viewBox="0 0 150 150">
            <path
              d="M75 130V45M75 95C30 95 20 65 28 40c25 0 47 20 47 55ZM75 72c0-40 26-53 52-48 0 28-19 48-52 48Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
            />
            <path d="M75 130h-18m18 0h18" stroke="currentColor" strokeWidth="3" />
          </svg>
        </div>
        <strong>
          Mỗi bước nhỏ,
          <br />
          mở một hướng đi.
        </strong>
        <div className="journal-rule" />
        <span className="journal-signature">the learning journal / luma</span>
      </div>
      <div className="art-ticket">
        <span className="ticket-icon">
          <Compass size={22} />
        </span>
        <div>
          <strong>Hành trình của riêng bạn</strong>
          <span>Khám phá · Thấu hiểu · Tiến bộ</span>
        </div>
        <MoveUpRight size={18} />
      </div>
      <div className="art-dot-grid">✦</div>
    </div>
  )
}

export function HomePage() {
  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-content">
            <div className="eyebrow">
              <span />
              MỘT KHÔNG GIAN ĐỂ BẠN TIẾN XA
            </div>
            <h1>
              Học đúng điều bạn cần.
              <br />
              <span>
                Tiến xa theo cách
                <br className="desktop-break" /> của bạn.
              </span>
            </h1>
            <p>
              Khám phá kiến thức, hiểu rõ năng lực và từng bước xây dựng hành trình học tập phù hợp
              với chính mình.
            </p>
            <div className="hero-buttons">
              <Button asChild size="lg">
                <Link to="/khoa-hoc">
                  Khám phá không gian học
                  <ArrowUpRight size={19} />
                </Link>
              </Button>
              <Link className="text-link" to="/lo-trinh">
                Tìm hiểu lộ trình
                <ArrowRight size={17} />
              </Link>
            </div>
            <div className="hero-footnote">
              <span className="tiny-leaf">✳</span>
              <span>
                Không cần đi nhanh hơn ai.
                <br />
                <strong>Chỉ cần tiến xa hơn mình hôm qua.</strong>
              </span>
            </div>
          </div>
          <JourneyIllustration />
        </div>
        <div className="container hero-bottom">
          <span>KIẾN THỨC MỚI. GÓC NHÌN MỚI. KHẢ NĂNG MỚI.</span>
          <a href="#your-journey" className="scroll-cue">
            Bắt đầu khám phá
            <ArrowDown size={16} />
          </a>
        </div>
      </section>
      <section className="journey-section container" id="your-journey">
        <div className="section-heading">
          <div>
            <span className="eyebrow text-muted-foreground">
              ĐƯỢC THIẾT KẾ CHO VIỆC HỌC CÓ Ý NGHĨA
            </span>
            <h2>
              Mỗi người một điểm bắt đầu.
              <br />
              Mỗi hành trình một hướng đi.
            </h2>
          </div>
          <p>Ba hướng tiếp cận trong không gian học tập đang được xây dựng.</p>
        </div>
        <div className="feature-grid">
          {[
            {
              icon: BookOpen,
              number: '01',
              title: 'Khám phá điều bạn quan tâm',
              text: 'Một nơi để tìm kiến thức phù hợp với sở thích và mục tiêu của bạn.',
              to: '/khoa-hoc',
              tone: 'sage',
            },
            {
              icon: ScanLine,
              number: '02',
              title: 'Hiểu năng lực của chính mình',
              text: 'Nhìn rõ điều đã biết, điều cần củng cố để học tập có định hướng hơn.',
              to: '/hoc-tap/nang-luc',
              tone: 'peach',
            },
            {
              icon: Map,
              number: '03',
              title: 'Tìm nhịp học phù hợp với bạn',
              text: 'Kết nối từng bước học thành một hành trình rõ ràng và vừa sức.',
              to: '/lo-trinh',
              tone: 'lavender',
            },
          ].map((item) => (
            <Link className={`feature-card ${item.tone}`} key={item.to} to={item.to}>
              <div className="feature-card-top">
                <item.icon size={26} strokeWidth={1.6} />
                <span>{item.number}</span>
              </div>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
              <span className="feature-card-link">
                Khám phá giao diện
                <ArrowUpRight size={18} />
              </span>
            </Link>
          ))}
        </div>
      </section>
      <section className="container course-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow text-muted-foreground">KHÔNG GIAN KIẾN THỨC</span>
            <h2>Sẵn sàng cho điều tiếp theo.</h2>
          </div>
          <Link className="text-link" to="/khoa-hoc">
            Đến danh mục khóa học
            <ArrowRight size={17} />
          </Link>
        </div>
        <Card className="home-empty">
          <div className="empty-book">
            <BookOpen size={32} strokeWidth={1.4} />
          </div>
          <div>
            <Badge>Đang chuẩn bị</Badge>
            <h3>Những bài học mới sẽ bắt đầu từ đây.</h3>
            <p>
              Danh mục khóa học sẽ được kết nối trong giai đoạn tiếp theo.
              <br />
              Hãy khám phá trước không gian học tập của bạn.
            </p>
          </div>
          <Button asChild variant="outline">
            <Link to="/khong-gian">
              Xem không gian học
              <ArrowUpRight size={16} />
            </Link>
          </Button>
        </Card>
      </section>
      <section className="container">
        <div className="closing-banner">
          <div className="closing-flower" aria-hidden="true">
            ✳
          </div>
          <div>
            <span className="eyebrow">BẮT ĐẦU TỪ SỰ TÒ MÒ</span>
            <h2>
              Một điều mới hôm nay.
              <br />
              Một phiên bản mới ngày mai.
            </h2>
          </div>
          <Button asChild variant="light" size="lg">
            <Link to="/khong-gian">
              Ghé thăm không gian của bạn
              <ArrowUpRight size={18} />
            </Link>
          </Button>
        </div>
      </section>
    </>
  )
}

export function CatalogPage() {
  return (
    <div className="container public-page">
      <div className="page-heading">
        <span className="eyebrow text-muted-foreground">KHÁM PHÁ KIẾN THỨC</span>
        <h1>Chọn điều bạn muốn học.</h1>
        <p>Mỗi sự tò mò đều có thể là khởi đầu của một hành trình mới.</p>
      </div>
      <FrameNotice />
      <Card>
        <EmptyState
          title="Danh mục đang được chuẩn bị"
          description="Khóa học sẽ xuất hiện khi dữ liệu được kết nối. Hiện chưa có danh sách hoặc bộ lọc khóa học trong bản xem trước này."
          icon={<BookOpen size={28} />}
          action={
            <Button asChild variant="outline">
              <Link to="/khong-gian">
                Khám phá không gian học
                <ArrowRight size={16} />
              </Link>
            </Button>
          }
        />
      </Card>
    </div>
  )
}

export function PathPage() {
  return (
    <div className="container public-page">
      <div className="page-heading">
        <span className="eyebrow text-muted-foreground">HỌC CÓ ĐỊNH HƯỚNG</span>
        <h1>Một hành trình, vừa với bạn.</h1>
        <p>Định hướng học tập bắt đầu từ mục tiêu và năng lực của chính bạn.</p>
      </div>
      <FrameNotice />
      <div className="path-overview">
        <Card>
          <span className="state-icon">
            <Map size={28} />
          </span>
          <h2>
            Từ điều bạn biết,
            <br />
            đến điều bạn muốn làm.
          </h2>
          <p>
            Lộ trình cá nhân sẽ kết nối kiến thức cần củng cố với bài học và hoạt động phù hợp. Tính
            năng chưa được triển khai trong bản xem trước này.
          </p>
          <Button asChild variant="outline">
            <Link to="/hoc-tap/lo-trinh">
              Xem trang lộ trình
              <ArrowUpRight size={17} />
            </Link>
          </Button>
        </Card>
        <ol className="path-steps">
          {['Xác định mục tiêu học tập', 'Hiểu năng lực hiện tại', 'Học và củng cố từng bước'].map(
            (label, index) => (
              <li key={label}>
                <span>0{index + 1}</span>
                <div>
                  <small>ĐỊNH HƯỚNG TRẢI NGHIỆM</small>
                  <h3>{label}</h3>
                </div>
                <ArrowRight size={19} />
              </li>
            ),
          )}
        </ol>
      </div>
    </div>
  )
}

export function AboutPage() {
  return (
    <div className="container public-page">
      <div className="page-heading">
        <span className="eyebrow text-muted-foreground">CÂU CHUYỆN LUMA</span>
        <h1>Việc học nên mở ra khả năng.</h1>
        <p>
          Một không gian được xây dựng với niềm tin rằng mỗi người đều có cách học và nhịp tiến bộ
          của riêng mình.
        </p>
      </div>
      <div className="about-layout">
        <Card>
          <Layers3 size={30} />
          <h2>
            Rõ ràng hơn.
            <br />
            Phù hợp hơn.
            <br />
            <span className="text-primary">Có ý nghĩa hơn.</span>
          </h2>
        </Card>
        <div>
          <h2>Đặt người học ở trung tâm.</h2>
          <p>
            Luma là tên giao diện tạm cho website học tập thông minh trong đề tài thực tập tốt
            nghiệp. Hướng phát triển gồm gợi ý khóa học, đánh giá năng lực và cá nhân hóa lộ trình.
          </p>
          <p>
            Phiên bản hiện tại giới thiệu nền tảng giao diện. Các trang tính năng được ghi nhãn
            “Trang khung”; chưa có đăng nhập, dữ liệu học tập cá nhân hay chức năng AI.
          </p>
          <Link className="text-link" to="/trang-thai">
            Kiểm tra trạng thái kết nối
            <ArrowRight size={17} />
          </Link>
        </div>
      </div>
    </div>
  )
}

export function NotFoundPage() {
  return (
    <div className="container not-found">
      <span className="error-number">404</span>
      <Badge>TRANG KHÔNG TỒN TẠI</Badge>
      <h1>Có lẽ bạn đã rẽ sang lối khác.</h1>
      <p>Đường dẫn này không còn ở đây. Cùng quay lại và tiếp tục khám phá nhé.</p>
      <BackHome />
    </div>
  )
}
