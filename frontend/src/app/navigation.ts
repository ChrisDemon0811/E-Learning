import {
  BookOpen,
  Compass,
  GraduationCap,
  LayoutDashboard,
  Map,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UsersRound,
  FolderOpen,
  Tags,
} from 'lucide-react'

export const publicLinks = [
  { to: '/khoa-hoc', label: 'Khám phá khóa học' },
  { to: '/lo-trinh', label: 'Lộ trình học tập' },
  { to: '/ve-luma', label: 'Về Luma' },
]
export const learningLinks = [
  { to: '/hoc-tap', label: 'Tổng quan', icon: LayoutDashboard, end: true },
  { to: '/hoc-tap/khoa-hoc', label: 'Khóa học của tôi', icon: BookOpen },
  { to: '/hoc-tap/nang-luc', label: 'Năng lực của tôi', icon: SlidersHorizontal },
  { to: '/hoc-tap/lo-trinh', label: 'Lộ trình cá nhân', icon: Map },
  { to: '/hoc-tap/goi-y', label: 'Gợi ý dành cho bạn', icon: Sparkles },
]
export const workspaceLinks = [
  { to: '/giang-day', label: 'Không gian giảng viên', icon: GraduationCap },
  { to: '/quan-tri', label: 'Không gian quản trị', icon: ShieldCheck },
]
export const adminLinks = [
  { to: '/quan-tri/nguoi-dung', label: 'Người dùng', icon: UsersRound },
  { to: '/quan-tri/linh-vuc', label: 'Lĩnh vực', icon: FolderOpen },
  { to: '/quan-tri/the', label: 'Thẻ khóa học', icon: Tags },
]
export const teachingLinks = [
  { to: '/giang-day/khoa-hoc', label: 'Khóa học của tôi', icon: BookOpen },
]
export const utilityLinks = [
  { to: '/khoa-hoc', label: 'Khám phá', icon: Compass },
  { to: '/trang-thai', label: 'Trạng thái kết nối', icon: Settings2 },
]
