import { Link } from 'react-router-dom'

export function Brand({ inverse = false }: { inverse?: boolean }) {
  return (
    <Link
      to="/"
      className={`brand ${inverse ? 'brand-inverse' : ''}`}
      aria-label="Luma — trang chủ"
    >
      <svg viewBox="0 0 40 40" width="38" height="38" aria-hidden="true">
        <rect width="40" height="40" rx="12" fill="currentColor" />
        <path
          d="M11 12v17c7 0 14-6 17-17-7 0-12 4-17 12"
          fill="none"
          stroke="#e1efab"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span>
        Luma<span className="brand-dot">.</span>
      </span>
    </Link>
  )
}
