import type { UserRole } from '@/store/businessAtom'
import { getSupabaseClient, isSupabaseConfigured } from '@/utils/supabaseAuth'

export type AdminOverviewMetrics = {
  totalUsers: number
  newUsersToday: number
  activeSubscribers: number
  paidOrdersCount: number
  pendingOrdersCount: number
  totalRevenueCny: number
  revenueLast30DaysCny: number
  mockOrdersCount: number
  failedOrClosedOrdersCount: number
}

export type AdminDailyTrendItem = {
  date: string
  newUsers: number
  paidOrders: number
  revenueCny: number
}

export type AdminCleanupPreview = {
  failedAndClosedOrders: number
  expiredPendingOrders: number
  mockOrders: number
  mockPaymentEvents: number
  mockLinkedSubscriptions: number
  inactiveSubscriptions: number
  totalOrders: number
  totalSubscriptions: number
  totalPaymentEvents: number
  totalAuditLogs: number
}

export type AdminCleanupScope =
  | 'failed_closed_orders'
  | 'expired_pending_orders'
  | 'mock_payment_data'
  | 'inactive_subscriptions'
  | 'audit_logs'
  | 'all_business_test_data'

export type AdminOrderItem = {
  id: string
  orderNo: string
  userId: string
  userEmail: string
  userNickname: string
  planCode: string
  planName: string
  durationDays?: number
  amount: number
  channel: string
  status: string
  isMock?: boolean
  providerTxnId?: string | null
  createdAt: string
  paidAt: string | null
}

export type AdminSubscriptionItem = {
  id: string
  userId: string
  userEmail: string
  userNickname: string
  planCode: string
  planName: string
  status: string
  source: string
  startAt: string
  endAt: string
  createdAt: string
  isCurrentlyActive: boolean
}

export type AdminAuditLogItem = {
  id: string
  adminUserId: string
  adminEmail: string
  action: string
  targetType: string
  targetId: string
  details: Record<string, unknown>
  createdAt: string
}

export type AdminAppSettingsState = {
  dictTieringEnabled: boolean
  updatedAt: string | null
  settingsTableMissing?: boolean
}

export type AdminOverviewResponse = {
  ok: boolean
  metrics: AdminOverviewMetrics
  dailyTrend: AdminDailyTrendItem[]
  cleanupSummary: AdminCleanupPreview
  recentOrders: AdminOrderItem[]
  recentAuditLogs: AdminAuditLogItem[]
  auditTableMissing?: boolean
  appSettings?: AdminAppSettingsState
}

export type AdminUserItem = {
  id: string
  email: string
  nickname: string
  avatarUrl: string | null
  role: UserRole
  createdAt: string
  premiumExpiresAt: string | null
  isPremium: boolean
  activeSubscriptionCount: number
  orderCount: number
  totalSpentCny: number
}

export type AdminUsersResponse = {
  ok: boolean
  items: AdminUserItem[]
  total: number
  page: number
  pageSize: number
  roleColumnMissing?: boolean
}

export type AdminUserDetailResponse = {
  ok: boolean
  profile: {
    id: string
    email: string
    nickname: string
    avatarUrl: string | null
    role: UserRole
    createdAt: string
  }
  orders: AdminOrderItem[]
  subscriptions: AdminSubscriptionItem[]
}

export type AdminOrdersResponse = {
  ok: boolean
  items: AdminOrderItem[]
  total: number
  page: number
  pageSize: number
}

export type AdminSubscriptionsResponse = {
  ok: boolean
  items: AdminSubscriptionItem[]
  total: number
  page: number
  pageSize: number
}

export type AdminPlanItem = {
  id: string
  code: string
  name: string
  priceCny: number
  durationDays: number
  isActive: boolean
  buyUrl?: string | null
  createdAt: string
}

export type AdminPlansResponse = {
  ok: boolean
  items: AdminPlanItem[]
  buyUrlMissing?: boolean
}

export type AdminRedeemCodeItem = {
  id: string
  code: string
  planId: string
  planCode: string
  planName: string
  durationDays: number
  batchLabel: string
  status: 'unused' | 'used' | 'revoked' | string
  redeemedBy: string | null
  redeemedByEmail: string
  redeemedAt: string | null
  expiresAt: string | null
  createdAt: string
}

export type AdminRedeemCodesResponse = {
  ok: boolean
  redeemTableMissing?: boolean
  items: AdminRedeemCodeItem[]
  counts: {
    unused: number
    used: number
    revoked: number
  }
}

export type AdminAuditLogsResponse = {
  ok: boolean
  items: AdminAuditLogItem[]
  auditTableMissing?: boolean
}

export type AdminCleanupResultResponse = {
  ok: boolean
  scope: AdminCleanupScope
  deleted: {
    orders: number
    paymentEvents: number
    subscriptions: number
    auditLogs: number
  }
  preview: AdminCleanupPreview
}

async function extractAdminError(error: unknown, fallback: string) {
  if (error && typeof error === 'object' && 'context' in error) {
    const context = (error as { context?: unknown }).context
    if (context instanceof Response) {
      try {
        const body = (await context.clone().json()) as { error?: string; message?: string }
        if (body?.error) return body.error
        if (body?.message) return body.message
      } catch {
        // ignore JSON parse failure
      }
    }
  }
  if (error instanceof Error && error.message && !error.message.includes('non-2xx')) {
    return error.message
  }
  return fallback
}

async function invokeAdmin<T extends { ok: boolean; error?: string }>(body: Record<string, unknown>, fallbackError: string): Promise<T> {
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase 环境变量未配置，无法调用管理后台接口。')
  }
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.functions.invoke<T>('admin-api', { body })
  if (error) {
    throw new Error(await extractAdminError(error, fallbackError))
  }
  if (!data || !data.ok) {
    throw new Error(data?.error || fallbackError)
  }
  return data
}

export function fetchAdminOverview() {
  return invokeAdmin<AdminOverviewResponse & { error?: string }>({ action: 'overview' }, '加载运营概览失败。')
}

export function fetchAdminUsers(params: { search?: string; filter?: 'all' | 'pro' | 'free' | 'admin'; page?: number; pageSize?: number }) {
  return invokeAdmin<AdminUsersResponse & { error?: string }>({ action: 'list_users', ...params }, '加载用户列表失败。')
}

export function fetchAdminUserDetail(userId: string) {
  return invokeAdmin<AdminUserDetailResponse & { error?: string }>({ action: 'get_user_detail', userId }, '加载用户详情失败。')
}

export function updateAdminUserProfile(params: { userId: string; nickname: string }) {
  return invokeAdmin<{ ok: boolean; userId: string; nickname: string; error?: string }>(
    { action: 'update_user_profile', ...params },
    '更新用户昵称失败。',
  )
}

export function deleteAdminUser(params: { userId: string; confirmEmail: string }) {
  return invokeAdmin<{ ok: boolean; userId: string; deletedOrders: number; deletedSubscriptions: number; error?: string }>(
    { action: 'delete_user', ...params },
    '删除用户失败。',
  )
}

export function grantUserMembership(params: { userId: string; days: number; planCode?: string; reason?: string }) {
  return invokeAdmin<{ ok: boolean; userId: string; premiumExpiresAt: string; error?: string }>(
    { action: 'grant_membership', ...params },
    '开通/续期会员失败。',
  )
}

export function revokeUserMembership(params: { userId: string; reason?: string }) {
  return invokeAdmin<{ ok: boolean; userId: string; revokedCount: number; error?: string }>(
    { action: 'revoke_membership', ...params },
    '回收会员失败。',
  )
}

export function setAdminUserRole(params: { userId: string; role: UserRole }) {
  return invokeAdmin<{ ok: boolean; userId: string; role: UserRole; error?: string }>(
    { action: 'set_user_role', ...params },
    '更新用户角色失败。',
  )
}

export function fetchAdminOrders(params: {
  status?: 'all' | 'pending' | 'paid' | 'closed' | 'failed'
  search?: string
  mockOnly?: boolean
  page?: number
  pageSize?: number
}) {
  return invokeAdmin<AdminOrdersResponse & { error?: string }>({ action: 'list_orders', ...params }, '加载订单流水失败。')
}

export function deleteAdminOrders(orderIds: string[]) {
  return invokeAdmin<{ ok: boolean; deletedOrders: number; deletedEvents: number; error?: string }>(
    { action: 'delete_orders', orderIds },
    '删除订单失败。',
  )
}

export function updateAdminOrderStatus(params: { orderNo: string; targetStatus: 'paid' | 'closed'; reason?: string }) {
  return invokeAdmin<{ ok: boolean; orderNo: string; orderStatus: string; premiumExpiresAt?: string | null; error?: string }>(
    { action: 'update_order_status', ...params },
    '更新订单状态失败。',
  )
}

export function fetchAdminSubscriptions(params: {
  status?: 'all' | 'active' | 'expired' | 'revoked'
  search?: string
  page?: number
  pageSize?: number
}) {
  return invokeAdmin<AdminSubscriptionsResponse & { error?: string }>({ action: 'list_subscriptions', ...params }, '加载订阅明细失败。')
}

export function deleteAdminSubscriptions(subscriptionIds: string[]) {
  return invokeAdmin<{ ok: boolean; deletedSubscriptions: number; error?: string }>(
    { action: 'delete_subscriptions', subscriptionIds },
    '删除订阅记录失败。',
  )
}

export function fetchAdminPlans() {
  return invokeAdmin<AdminPlansResponse & { error?: string }>({ action: 'list_plans' }, '加载套餐列表失败。')
}

export function upsertAdminPlan(params: {
  id?: string
  code: string
  name: string
  priceCny: number
  durationDays: number
  isActive: boolean
  buyUrl?: string | null
}) {
  return invokeAdmin<{ ok: boolean; item: AdminPlanItem; error?: string }>({ action: 'upsert_plan', ...params }, '保存套餐失败。')
}

export function fetchAdminRedeemCodes(params: { status?: 'all' | 'unused' | 'used' | 'revoked'; search?: string; limit?: number }) {
  return invokeAdmin<AdminRedeemCodesResponse & { error?: string }>({ action: 'list_redeem_codes', ...params }, '加载兑换码列表失败。')
}

export function generateAdminRedeemCodes(params: {
  planId: string
  count: number
  durationDays?: number
  batchLabel?: string
  prefix?: string
  expiresAt?: string
}) {
  return invokeAdmin<{ ok: boolean; codes: string[]; count: number; durationDays: number; planName: string; error?: string }>(
    { action: 'generate_redeem_codes', ...params },
    '生成兑换码失败。',
  )
}

export function revokeAdminRedeemCodes(ids: string[]) {
  return invokeAdmin<{ ok: boolean; revokedCount: number; error?: string }>({ action: 'revoke_redeem_codes', ids }, '作废兑换码失败。')
}

export function deleteAdminRedeemCodes(ids: string[]) {
  return invokeAdmin<{ ok: boolean; deletedCount: number; error?: string }>({ action: 'delete_redeem_codes', ids }, '删除兑换码失败。')
}

export function deleteAdminPlan(planId: string) {
  return invokeAdmin<{ ok: boolean; planId: string; error?: string }>({ action: 'delete_plan', planId }, '删除套餐失败。')
}

export function fetchAdminCleanupPreview() {
  return invokeAdmin<{ ok: boolean; preview: AdminCleanupPreview; error?: string }>({ action: 'cleanup_preview' }, '获取脏数据统计失败。')
}

export function runAdminCleanup(params: { scope: AdminCleanupScope; includeMockSubscriptions?: boolean; confirmText?: string }) {
  return invokeAdmin<AdminCleanupResultResponse & { error?: string }>({ action: 'run_cleanup', ...params }, '执行数据清理失败。')
}

export function fetchAdminAuditLogs(limit = 80) {
  return invokeAdmin<AdminAuditLogsResponse & { error?: string }>({ action: 'list_audit_logs', limit }, '加载操作日志失败。')
}

export function fetchAdminAppSettings() {
  return invokeAdmin<{ ok: boolean } & AdminAppSettingsState & { error?: string }>({ action: 'get_app_settings' }, '读取功能开关失败。')
}

export function updateAdminAppSetting(key: 'dict_tiering_enabled', value: boolean) {
  return invokeAdmin<{ ok: boolean; dictTieringEnabled: boolean; updatedAt: string | null; error?: string }>(
    { action: 'update_app_setting', key, value },
    '更新功能开关失败。',
  )
}

function escapeCsvCell(value: string | number | null | undefined) {
  const str = value === null || value === undefined ? '' : String(value)
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number | null | undefined>>) {
  const lines = [headers.map(escapeCsvCell).join(','), ...rows.map((row) => row.map(escapeCsvCell).join(','))]
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
