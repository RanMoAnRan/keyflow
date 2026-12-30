import type { AppFeatureFlags, BusinessSession, UserRole } from '@/store/businessAtom'
import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient, User } from '@supabase/supabase-js'

let supabaseClient: SupabaseClient | null = null

function getSupabaseConfig() {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim()
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
  return { url, anonKey }
}

export function isSupabaseConfigured() {
  const { url, anonKey } = getSupabaseConfig()
  return Boolean(url && anonKey)
}

export function getSupabaseClient() {
  const { url, anonKey } = getSupabaseConfig()
  if (!url || !anonKey) {
    throw new Error('Supabase 未配置，请检查 VITE_SUPABASE_URL 与 VITE_SUPABASE_ANON_KEY。')
  }
  if (!supabaseClient) {
    supabaseClient = createClient(url, anonKey)
  }
  return supabaseClient
}

export function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
}

export function resolveSafeRedirectPath(value: string | null | undefined, fallback = '/') {
  const normalized = (value || '').trim()
  if (!normalized) {
    return fallback
  }
  if (!normalized.startsWith('/') || normalized.startsWith('//')) {
    return fallback
  }
  return normalized
}

export function getRawErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message
  }
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = (error as { message?: unknown }).message
    return typeof message === 'string' ? message : ''
  }
  return ''
}

export function getRawErrorCode(error: unknown) {
  if (typeof error !== 'object' || error === null) {
    return ''
  }
  const code = 'code' in error ? String((error as { code?: unknown }).code ?? '') : ''
  const errorCode = 'error_code' in error ? String((error as { error_code?: unknown }).error_code ?? '') : ''
  return (errorCode || code).toLowerCase()
}

export function isEmailNotConfirmedError(error: unknown) {
  const message = getRawErrorMessage(error).toLowerCase()
  const code = getRawErrorCode(error)
  return code === 'email_not_confirmed' || message.includes('email not confirmed')
}

export function isRateLimitError(error: unknown) {
  const message = getRawErrorMessage(error).toLowerCase()
  const code = getRawErrorCode(error)
  const status = typeof error === 'object' && error !== null && 'status' in error ? Number((error as { status?: unknown }).status) : NaN
  return (
    message.includes('rate limit') ||
    message.includes('ratelimit') ||
    message.includes('too many requests') ||
    message.includes('over_email_send_rate_limit') ||
    message.includes('security purposes') ||
    code.includes('rate_limit') ||
    status === 429
  )
}

export function formatAuthErrorMessage(error: unknown, fallback = '操作失败，请稍后重试。') {
  const raw = getRawErrorMessage(error).trim()
  const lower = raw.toLowerCase()
  const code = getRawErrorCode(error)

  if (!raw && !code) {
    return fallback
  }

  if (code === 'invalid_credentials' || lower.includes('invalid login credentials')) {
    return '邮箱或密码错误，请检查后重试。'
  }
  if (isEmailNotConfirmedError(error)) {
    return '该邮箱尚未完成验证，请查收验证邮件或重新发送。'
  }
  if (
    code === 'user_already_exists' ||
    code === 'email_exists' ||
    lower.includes('already registered') ||
    lower.includes('already exists')
  ) {
    return '该邮箱已注册，请直接登录或使用忘记密码找回。'
  }
  if (lower.includes('password should be at least') || code === 'weak_password') {
    return '密码强度不足，请至少输入 6 位字符。'
  }
  if (lower.includes('new password should be different') || code === 'same_password') {
    return '新密码不能与原密码相同。'
  }
  if (isRateLimitError(error)) {
    return '请求过于频繁，请稍后再试。'
  }
  if (lower.includes('invalid email') || lower.includes('unable to validate email')) {
    return '邮箱格式不正确，请重新输入。'
  }
  if (lower.includes('email signups are disabled') || code === 'signup_disabled') {
    return '当前暂未开放邮箱注册。'
  }
  if (lower.includes('auth session missing') || lower.includes('session_not_found') || lower.includes('jwt expired')) {
    return '登录状态已失效，请重新登录。'
  }
  if (lower.includes('expired') || lower.includes('otp_expired') || code === 'otp_expired') {
    return '链接已过期或无效，请重新发起请求。'
  }
  if (lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('network request failed')) {
    return '网络连接异常，请检查网络后重试。'
  }

  return raw || fallback
}

export function isPremiumActive(expiresAt?: string | null) {
  if (!expiresAt) {
    return false
  }
  const timestamp = new Date(expiresAt).getTime()
  return !Number.isNaN(timestamp) && timestamp > Date.now()
}

export function getPremiumRemainingDays(expiresAt?: string | null) {
  if (!expiresAt) {
    return 0
  }
  const timestamp = new Date(expiresAt).getTime()
  if (Number.isNaN(timestamp)) {
    return 0
  }
  const diff = timestamp - Date.now()
  if (diff <= 0) {
    return 0
  }
  return Math.ceil(diff / (1000 * 60 * 60 * 24))
}

export function formatDate(iso?: string | null, fallback = '未开通') {
  if (!iso) {
    return fallback
  }
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return fallback
  }
  return date.toLocaleDateString('zh-CN')
}

export function formatDateTime(iso?: string | null, fallback = '-') {
  if (!iso) {
    return fallback
  }
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return fallback
  }
  return date.toLocaleString('zh-CN', { hour12: false })
}

export function isSuperAdmin(session?: BusinessSession | null) {
  return session?.role === 'super_admin'
}

function normalizeAvatarUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined
  }
  const trimmed = value.trim()
  return /^https?:\/\//i.test(trimmed) ? trimmed : undefined
}

export function toBusinessSession(user: User, previous?: BusinessSession | null): BusinessSession {
  const email = (user.email || previous?.email || '').trim()
  const metadata = user.user_metadata && typeof user.user_metadata === 'object' ? user.user_metadata : undefined
  const metadataDisplayName = metadata?.display_name
  const displayName =
    typeof metadataDisplayName === 'string' && metadataDisplayName.trim()
      ? metadataDisplayName.trim()
      : email.split('@')[0] || previous?.displayName || 'keyflow_user'
  const avatarUrl =
    metadata && 'avatar_url' in metadata
      ? normalizeAvatarUrl(metadata.avatar_url)
      : previous?.userId === user.id
      ? previous.avatarUrl
      : undefined
  const appMetaRole = user.app_metadata?.role
  const role: UserRole =
    appMetaRole === 'super_admin' ? 'super_admin' : previous?.userId === user.id && previous.role ? previous.role : 'user'

  return {
    userId: user.id,
    email,
    displayName,
    avatarUrl,
    premiumExpiresAt: previous?.userId === user.id ? previous.premiumExpiresAt : undefined,
    role,
  }
}

export async function fetchUserProfileStatus(userId: string): Promise<{ ok: boolean; role: UserRole; avatarUrl?: string }> {
  if (!userId) {
    return { ok: true, role: 'user', avatarUrl: undefined }
  }
  try {
    const supabase = getSupabaseClient()
    const { data, error } = await supabase.from('profiles').select('role, avatar_url').eq('id', userId).maybeSingle()
    if (error) {
      return { ok: false, role: 'user', avatarUrl: undefined }
    }
    return {
      ok: true,
      role: data?.role === 'super_admin' ? 'super_admin' : 'user',
      avatarUrl: normalizeAvatarUrl(data?.avatar_url),
    }
  } catch {
    return { ok: false, role: 'user', avatarUrl: undefined }
  }
}

export async function fetchUserRoleStatus(userId: string): Promise<{ ok: boolean; role: UserRole }> {
  const result = await fetchUserProfileStatus(userId)
  return { ok: result.ok, role: result.role }
}

export async function fetchUserRole(userId: string): Promise<UserRole> {
  const result = await fetchUserRoleStatus(userId)
  return result.role
}

export async function fetchLatestPremiumStatus(userId: string): Promise<{ ok: boolean; expiresAt?: string }> {
  if (!userId) {
    return { ok: true, expiresAt: undefined }
  }

  try {
    const supabase = getSupabaseClient()
    const { data, error } = await supabase
      .from('subscriptions')
      .select('end_at')
      .eq('user_id', userId)
      .eq('status', 'active')
      .gt('end_at', new Date().toISOString())
      .order('end_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (error) {
      return { ok: false }
    }

    return { ok: true, expiresAt: data?.end_at || undefined }
  } catch {
    return { ok: false }
  }
}

export async function fetchLatestPremiumExpiresAt(userId: string) {
  const result = await fetchLatestPremiumStatus(userId)
  return result.expiresAt
}

export async function hydrateBusinessSession(user: User, previous?: BusinessSession | null): Promise<BusinessSession> {
  const [premiumStatus, profileStatus] = await Promise.all([fetchLatestPremiumStatus(user.id), fetchUserProfileStatus(user.id)])
  const base = toBusinessSession(user, previous)
  const sameUserPrev = previous?.userId === user.id ? previous : null

  const avatarUrl = profileStatus.ok ? profileStatus.avatarUrl ?? base.avatarUrl : base.avatarUrl ?? sameUserPrev?.avatarUrl
  const premiumExpiresAt = premiumStatus.ok ? premiumStatus.expiresAt : sameUserPrev?.premiumExpiresAt
  const role: UserRole =
    user.app_metadata?.role === 'super_admin' ? 'super_admin' : profileStatus.ok ? profileStatus.role : sameUserPrev?.role ?? 'user'

  return {
    ...base,
    avatarUrl,
    premiumExpiresAt,
    role,
  }
}

export async function fetchAppFeatureFlags(): Promise<AppFeatureFlags> {
  if (!isSupabaseConfigured()) {
    return { dictTieringEnabled: true }
  }
  try {
    const supabase = getSupabaseClient()
    const { data, error } = await supabase.from('app_settings').select('value').eq('key', 'dict_tiering_enabled').maybeSingle()
    if (error || !data) {
      return { dictTieringEnabled: true }
    }
    return { dictTieringEnabled: data.value !== false }
  } catch {
    return { dictTieringEnabled: true }
  }
}
