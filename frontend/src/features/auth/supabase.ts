import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let client: SupabaseClient | undefined
export function getSupabase(): SupabaseClient {
  if (client) return client
  const rawUrl = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  try {
    const url = new URL(rawUrl ?? '')
    if (
      url.protocol !== 'https:' ||
      !/^[a-z]{20}\.supabase\.co$/.test(url.hostname) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== '/'
    )
      throw new Error()
    if (!key || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) throw new Error()
    client = createClient(url.origin, key, {
      auth: {
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
    return client
  } catch {
    throw new Error('Chưa cấu hình kết nối xác thực. Vui lòng kiểm tra cấu hình ứng dụng.')
  }
}

let exchange: { code: string; promise: Promise<void> } | undefined
export function exchangeAuthCode(code: string): Promise<void> {
  if (exchange?.code === code) return exchange.promise
  const promise = getSupabase()
    .auth.exchangeCodeForSession(code)
    .then(({ error }) => {
      if (error)
        throw new Error('Liên kết đã hết hạn hoặc không hợp lệ. Vui lòng yêu cầu liên kết mới.')
    })
  // A single exchange per code also handles React StrictMode's development effect replay.
  exchange = { code, promise }
  return promise
}

export function authErrorMessage(code?: string): string {
  const messages: Record<string, string> = {
    invalid_credentials: 'Email hoặc mật khẩu chưa đúng.',
    email_address_invalid: 'Địa chỉ email chưa hợp lệ hoặc chưa được dịch vụ chấp nhận.',
    email_not_confirmed: 'Vui lòng xác nhận email trước khi đăng nhập.',
    user_already_exists:
      'Không thể đăng ký với thông tin này. Bạn có thể thử đăng nhập hoặc khôi phục mật khẩu.',
    weak_password: 'Mật khẩu chưa đáp ứng chính sách bảo mật của hệ thống.',
    over_email_send_rate_limit: 'Bạn đã yêu cầu email nhiều lần. Vui lòng thử lại sau.',
    over_request_rate_limit: 'Quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.',
    email_address_not_authorized:
      'Dịch vụ email chưa cho phép gửi đến địa chỉ này. Vui lòng liên hệ quản trị viên.',
    signup_disabled: 'Đăng ký tài khoản hiện đang tạm đóng.',
    email_provider_disabled: 'Đăng nhập email chưa được bật.',
  }
  return (
    (code && messages[code]) || 'Chưa thể thực hiện yêu cầu. Vui lòng kiểm tra kết nối và thử lại.'
  )
}
