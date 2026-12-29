import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
    },
  })
}

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error('缺少 SUPABASE_URL 或 SUPABASE_SERVICE_ROLE_KEY。')
}

const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey)

type AdminContext = {
  userId: string
  email: string
  nickname: string
}

type ProfileRow = {
  id: string
  email: string
  nickname: string | null
  avatar_url: string | null
  role?: string | null
  created_at: string
}

type SubscriptionRow = {
  id: string
  user_id: string
  plan_id: string
  status: string
  source: string
  start_at: string
  end_at: string
  created_at: string
}

type OrderRow = {
  id: string
  order_no: string
  user_id: string
  plan_id: string
  channel: string
  amount: number
  status: string
  created_at: string
  paid_at: string | null
  expires_at?: string | null
}

type PaymentEventRow = {
  id: string
  order_id: string
  provider: string
  provider_txn_id: string
  verified: boolean
  created_at: string
}

type PlanRow = {
  id: string
  code: string
  name: string
  price_cny: number
  duration_days: number
  is_active: boolean
  buy_url?: string | null
  created_at: string
}

type RedeemCodeRow = {
  id: string
  code: string
  plan_id: string
  duration_days: number
  batch_label: string | null
  status: string
  created_by: string | null
  redeemed_by: string | null
  redeemed_at: string | null
  expires_at: string | null
  created_at: string
}

type AuditLogRow = {
  id: string
  admin_user_id: string
  action: string
  target_type: string
  target_id: string
  details: Record<string, unknown>
  created_at: string
}

class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function getBearerToken(request: Request) {
  const auth = request.headers.get('Authorization') ?? ''
  if (!auth.startsWith('Bearer ')) {
    return ''
  }
  return auth.slice('Bearer '.length).trim()
}

function isMissingColumnError(error: { code?: string; message?: string } | null | undefined, column: string) {
  if (!error) return false
  return error.code === '42703' || (error.message ?? '').toLowerCase().includes(column.toLowerCase())
}

function isMissingTableError(error: { code?: string; message?: string } | null | undefined, table: string) {
  if (!error) return false
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    (error.message ?? '').toLowerCase().includes(table.toLowerCase())
  )
}

function isMockTxnId(txnId?: string | null) {
  return Boolean(txnId && txnId.toUpperCase().startsWith('MOCK_'))
}

function sanitizeIdList(value: unknown, max = 200): string[] {
  if (!Array.isArray(value)) return []
  const unique = Array.from(
    new Set(value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map((s) => s.trim())),
  )
  return unique.slice(0, max)
}

function chunkArray<T>(list: T[], size = 100): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < list.length; i += size) {
    chunks.push(list.slice(i, i + size))
  }
  return chunks
}

async function deleteByIds(table: string, column: string, ids: string[]) {
  if (ids.length === 0) return 0
  let deleted = 0
  for (const batch of chunkArray(ids, 100)) {
    const { data, error } = await supabaseAdmin.from(table).delete().in(column, batch).select('id')
    if (error) throw new HttpError(500, `删除 ${table} 数据失败：${error.message}`)
    deleted += (data ?? []).length
  }
  return deleted
}

async function requireSuperAdmin(request: Request): Promise<AdminContext> {
  const token = getBearerToken(request)
  if (!token) {
    throw new HttpError(401, '未登录或缺少身份凭证。')
  }

  const { data: userData, error: userError } = await supabaseAdmin.auth.getUser(token)
  if (userError || !userData.user) {
    throw new HttpError(401, '登录状态已失效，请重新登录。')
  }

  const user = userData.user
  const isAppMetaAdmin = user.app_metadata?.role === 'super_admin'

  const profileRes = await supabaseAdmin
    .from('profiles')
    .select('id, email, nickname, role')
    .eq('id', user.id)
    .maybeSingle()

  if (profileRes.error) {
    if (isMissingColumnError(profileRes.error, 'role')) {
      if (!isAppMetaAdmin) {
        throw new HttpError(503, '数据库尚未执行 006_super_admin_system.sql 迁移脚本，请先在 Supabase SQL Editor 中运行。')
      }
      return {
        userId: user.id,
        email: user.email ?? '',
        nickname: (user.user_metadata?.display_name as string | undefined) ?? user.email?.split('@')[0] ?? 'admin',
      }
    }
    throw new HttpError(500, `校验管理员权限失败：${profileRes.error.message}`)
  }

  const profile = profileRes.data as { id: string; email: string; nickname: string | null; role?: string | null } | null
  if (profile?.role !== 'super_admin' && !isAppMetaAdmin) {
    throw new HttpError(403, '无超级管理员权限，禁止访问。')
  }

  return {
    userId: user.id,
    email: profile?.email ?? user.email ?? '',
    nickname: profile?.nickname ?? (user.user_metadata?.display_name as string | undefined) ?? 'admin',
  }
}

async function writeAuditLog(
  adminUserId: string,
  action: string,
  targetType: string,
  targetId: string,
  details: Record<string, unknown> = {},
) {
  try {
    await supabaseAdmin.from('admin_audit_logs').insert({
      admin_user_id: adminUserId,
      action,
      target_type: targetType,
      target_id: targetId,
      details,
    })
  } catch {
    // 审计表尚未迁移时不影响主操作
  }
}

async function fetchProfileMap(userIds: string[]) {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)))
  const map = new Map<string, { email: string; nickname: string | null }>()
  if (uniqueIds.length === 0) return map

  for (const batch of chunkArray(uniqueIds, 200)) {
    const { data } = await supabaseAdmin.from('profiles').select('id, email, nickname').in('id', batch)
    for (const row of (data ?? []) as Array<{ id: string; email: string; nickname: string | null }>) {
      map.set(row.id, { email: row.email, nickname: row.nickname })
    }
  }
  return map
}

async function fetchPlanMap() {
  let buyUrlMissing = false
  const fullRes = await supabaseAdmin
    .from('plans')
    .select('id, code, name, price_cny, duration_days, is_active, buy_url, created_at')
    .order('price_cny', { ascending: true })

  let list: PlanRow[] = []
  if (fullRes.error && isMissingColumnError(fullRes.error, 'buy_url')) {
    buyUrlMissing = true
    const legacyRes = await supabaseAdmin
      .from('plans')
      .select('id, code, name, price_cny, duration_days, is_active, created_at')
      .order('price_cny', { ascending: true })
    list = (legacyRes.data ?? []) as PlanRow[]
  } else {
    list = (fullRes.data ?? []) as PlanRow[]
  }

  const map = new Map<string, PlanRow>()
  for (const plan of list) {
    map.set(plan.id, plan)
  }
  return { list, map, buyUrlMissing }
}

const REDEEM_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'

function randomCodeSegment(length = 4) {
  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)
  let out = ''
  for (let i = 0; i < length; i += 1) {
    out += REDEEM_ALPHABET[bytes[i] % REDEEM_ALPHABET.length]
  }
  return out
}

function generateSingleRedeemCode(prefix: string) {
  const cleanPrefix = prefix.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 8) || 'KF'
  return `${cleanPrefix}-${randomCodeSegment(4)}-${randomCodeSegment(4)}-${randomCodeSegment(4)}`
}

async function fetchPaymentEventsMapByOrderIds(orderIds: string[]) {
  const map = new Map<string, PaymentEventRow[]>()
  const uniqueIds = Array.from(new Set(orderIds.filter(Boolean)))
  if (uniqueIds.length === 0) return map

  for (const batch of chunkArray(uniqueIds, 200)) {
    const { data } = await supabaseAdmin
      .from('payment_events')
      .select('id, order_id, provider, provider_txn_id, verified, created_at')
      .in('order_id', batch)
    for (const row of (data ?? []) as PaymentEventRow[]) {
      const arr = map.get(row.order_id) ?? []
      arr.push(row)
      map.set(row.order_id, arr)
    }
  }
  return map
}

async function computeCleanupSets() {
  const nowMs = Date.now()
  const pendingExpireThresholdMs = nowMs - 30 * 60 * 1000

  const [ordersRes, subsRes, eventsRes, logsCountRes] = await Promise.all([
    supabaseAdmin
      .from('orders')
      .select('id, order_no, user_id, plan_id, channel, amount, status, created_at, paid_at'),
    supabaseAdmin
      .from('subscriptions')
      .select('id, user_id, plan_id, status, source, start_at, end_at, created_at'),
    supabaseAdmin
      .from('payment_events')
      .select('id, order_id, provider, provider_txn_id, verified, created_at'),
    supabaseAdmin.from('admin_audit_logs').select('id', { count: 'exact', head: true }),
  ])

  if (ordersRes.error) throw new HttpError(500, `查询订单失败：${ordersRes.error.message}`)
  if (subsRes.error) throw new HttpError(500, `查询订阅失败：${subsRes.error.message}`)
  if (eventsRes.error) throw new HttpError(500, `查询支付事件失败：${eventsRes.error.message}`)

  const orders = (ordersRes.data ?? []) as OrderRow[]
  const subs = (subsRes.data ?? []) as SubscriptionRow[]
  const events = (eventsRes.data ?? []) as PaymentEventRow[]

  const orderById = new Map<string, OrderRow>()
  for (const order of orders) orderById.set(order.id, order)

  const failedClosedOrders = orders.filter((o) => o.status === 'failed' || o.status === 'closed')
  const expiredPendingOrders = orders.filter((o) => {
    if (o.status !== 'pending') return false
    const createdMs = new Date(o.created_at).getTime()
    return !Number.isNaN(createdMs) && createdMs < pendingExpireThresholdMs
  })

  const mockEvents = events.filter((e) => isMockTxnId(e.provider_txn_id))
  const mockOrderIds = new Set<string>(mockEvents.map((e) => e.order_id))
  const mockOrders = orders.filter((o) => mockOrderIds.has(o.id))

  // Group paid orders by user to identify mock-linked subscriptions accurately
  const paidOrdersByUser = new Map<string, OrderRow[]>()
  for (const order of orders) {
    if (order.status !== 'paid') continue
    const arr = paidOrdersByUser.get(order.user_id) ?? []
    arr.push(order)
    paidOrdersByUser.set(order.user_id, arr)
  }

  const mockLinkedSubIds = new Set<string>()
  for (const sub of subs) {
    if (sub.source !== 'alipay') continue
    const subStartMs = new Date(sub.start_at).getTime()
    const subCreatedMs = new Date(sub.created_at).getTime()

    const matchedByWindow = mockOrders.some((o) => {
      if (o.user_id !== sub.user_id || o.plan_id !== sub.plan_id) return false
      const refMs = new Date(o.paid_at ?? o.created_at).getTime()
      if (Number.isNaN(refMs)) return false
      return Math.abs(subStartMs - refMs) <= 120_000 || Math.abs(subCreatedMs - refMs) <= 120_000
    })

    if (matchedByWindow) {
      mockLinkedSubIds.add(sub.id)
      continue
    }

    const userPaidOrders = paidOrdersByUser.get(sub.user_id) ?? []
    if (userPaidOrders.length > 0 && userPaidOrders.every((o) => mockOrderIds.has(o.id))) {
      mockLinkedSubIds.add(sub.id)
    }
  }

  const inactiveSubs = subs.filter((s) => {
    if (s.status !== 'active') return true
    const endMs = new Date(s.end_at).getTime()
    return Number.isNaN(endMs) || endMs <= nowMs
  })

  const totalAuditLogs = logsCountRes.error ? 0 : (logsCountRes.count ?? 0)

  return {
    orders,
    subs,
    events,
    failedClosedOrderIds: failedClosedOrders.map((o) => o.id),
    expiredPendingOrderIds: expiredPendingOrders.map((o) => o.id),
    mockOrderIds: Array.from(mockOrderIds),
    mockEventIds: mockEvents.map((e) => e.id),
    mockLinkedSubIds: Array.from(mockLinkedSubIds),
    inactiveSubIds: inactiveSubs.map((s) => s.id),
    preview: {
      failedAndClosedOrders: failedClosedOrders.length,
      expiredPendingOrders: expiredPendingOrders.length,
      mockOrders: mockOrders.length,
      mockPaymentEvents: mockEvents.length,
      mockLinkedSubscriptions: mockLinkedSubIds.size,
      inactiveSubscriptions: inactiveSubs.length,
      totalOrders: orders.length,
      totalSubscriptions: subs.length,
      totalPaymentEvents: events.length,
      totalAuditLogs,
    },
  }
}

async function fetchRecentAuditLogsEnriched(limit = 10) {
  const res = await supabaseAdmin
    .from('admin_audit_logs')
    .select('id, admin_user_id, action, target_type, target_id, details, created_at')
    .order('created_at', { ascending: false })
    .limit(limit)

  if (res.error) {
    if (isMissingTableError(res.error, 'admin_audit_logs')) {
      return { logs: [], auditTableMissing: true }
    }
    throw new HttpError(500, `读取审计日志失败：${res.error.message}`)
  }

  const rows = (res.data ?? []) as AuditLogRow[]
  const profileMap = await fetchProfileMap(rows.map((r) => r.admin_user_id))
  return {
    auditTableMissing: false,
    logs: rows.map((row) => ({
      id: row.id,
      adminUserId: row.admin_user_id,
      adminEmail: profileMap.get(row.admin_user_id)?.email ?? row.admin_user_id,
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id,
      details: row.details ?? {},
      createdAt: row.created_at,
    })),
  }
}

async function handleOverview() {
  const now = new Date()
  const nowIso = now.toISOString()
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString()
  const last30Start = now.getTime() - 30 * 24 * 60 * 60 * 1000

  const [profilesRes, activeSubsRes, plansInfo, auditInfo, cleanupData, appSettings] = await Promise.all([
    supabaseAdmin.from('profiles').select('id, created_at'),
    supabaseAdmin.from('subscriptions').select('user_id, end_at').eq('status', 'active').gt('end_at', nowIso),
    fetchPlanMap(),
    fetchRecentAuditLogsEnriched(10),
    computeCleanupSets(),
    fetchAppSettingsState(),
  ])

  if (profilesRes.error) throw new HttpError(500, `查询用户失败：${profilesRes.error.message}`)
  if (activeSubsRes.error) throw new HttpError(500, `查询订阅失败：${activeSubsRes.error.message}`)

  const profiles = (profilesRes.data ?? []) as Array<{ id: string; created_at: string }>
  const totalUsers = profiles.length
  const newUsersToday = profiles.filter((p) => p.created_at >= todayStart).length

  const activeSubscribers = new Set(
    ((activeSubsRes.data ?? []) as Array<{ user_id: string; end_at: string }>).map((s) => s.user_id),
  ).size

  const orders = [...cleanupData.orders].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  )
  const mockOrderIdSet = new Set(cleanupData.mockOrderIds)

  let paidOrdersCount = 0
  let pendingOrdersCount = 0
  let totalRevenueCny = 0
  let revenueLast30DaysCny = 0

  for (const order of orders) {
    if (order.status === 'paid') {
      paidOrdersCount += 1
      const amount = Number(order.amount) || 0
      totalRevenueCny += amount
      const paidMs = new Date(order.paid_at ?? order.created_at).getTime()
      if (!Number.isNaN(paidMs) && paidMs >= last30Start) {
        revenueLast30DaysCny += amount
      }
    } else if (order.status === 'pending') {
      pendingOrdersCount += 1
    }
  }

  // Build 14-day trend (UTC date keys)
  const trendMap = new Map<string, { date: string; newUsers: number; paidOrders: number; revenueCny: number }>()
  for (let offset = 13; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - offset))
    const key = d.toISOString().slice(0, 10)
    trendMap.set(key, { date: key, newUsers: 0, paidOrders: 0, revenueCny: 0 })
  }
  for (const p of profiles) {
    const key = (p.created_at ?? '').slice(0, 10)
    const bucket = trendMap.get(key)
    if (bucket) bucket.newUsers += 1
  }
  for (const o of orders) {
    if (o.status !== 'paid') continue
    const key = (o.paid_at ?? o.created_at ?? '').slice(0, 10)
    const bucket = trendMap.get(key)
    if (bucket) {
      bucket.paidOrders += 1
      bucket.revenueCny += Number(o.amount) || 0
    }
  }

  const recentOrdersRaw = orders.slice(0, 8)
  const profileMap = await fetchProfileMap(recentOrdersRaw.map((o) => o.user_id))

  return {
    ok: true,
    metrics: {
      totalUsers,
      newUsersToday,
      activeSubscribers,
      paidOrdersCount,
      pendingOrdersCount,
      totalRevenueCny,
      revenueLast30DaysCny,
      mockOrdersCount: cleanupData.preview.mockOrders,
      failedOrClosedOrdersCount: cleanupData.preview.failedAndClosedOrders,
    },
    dailyTrend: Array.from(trendMap.values()),
    cleanupSummary: cleanupData.preview,
    recentOrders: recentOrdersRaw.map((o) => {
      const user = profileMap.get(o.user_id)
      const plan = plansInfo.map.get(o.plan_id)
      return {
        id: o.id,
        orderNo: o.order_no,
        userId: o.user_id,
        userEmail: user?.email ?? '',
        userNickname: user?.nickname ?? '',
        planCode: plan?.code ?? '',
        planName: plan?.name ?? '会员套餐',
        amount: Number(o.amount) || 0,
        channel: o.channel,
        status: o.status,
        isMock: mockOrderIdSet.has(o.id),
        createdAt: o.created_at,
        paidAt: o.paid_at,
      }
    }),
    recentAuditLogs: auditInfo.logs,
    auditTableMissing: auditInfo.auditTableMissing,
    appSettings,
  }
}

async function handleListUsers(body: Record<string, unknown>) {
  const search = typeof body.search === 'string' ? body.search.trim().toLowerCase() : ''
  const filter = typeof body.filter === 'string' ? body.filter : 'all'
  const page = Math.max(1, Math.floor(Number(body.page) || 1))
  const pageSize = Math.min(100, Math.max(1, Math.floor(Number(body.pageSize) || 20)))

  const [profilesRes, subsRes, ordersRes] = await Promise.all([
    supabaseAdmin
      .from('profiles')
      .select('id, email, nickname, avatar_url, role, created_at')
      .order('created_at', { ascending: false }),
    supabaseAdmin.from('subscriptions').select('user_id, status, end_at').eq('status', 'active'),
    supabaseAdmin.from('orders').select('user_id, status, amount'),
  ])

  let profiles: ProfileRow[] = []
  let roleColumnMissing = false
  if (profilesRes.error) {
    if (isMissingColumnError(profilesRes.error, 'role')) {
      roleColumnMissing = true
      const fallback = await supabaseAdmin
        .from('profiles')
        .select('id, email, nickname, avatar_url, created_at')
        .order('created_at', { ascending: false })
      if (fallback.error) throw new HttpError(500, `查询用户列表失败：${fallback.error.message}`)
      profiles = (fallback.data ?? []) as ProfileRow[]
    } else {
      throw new HttpError(500, `查询用户列表失败：${profilesRes.error.message}`)
    }
  } else {
    profiles = (profilesRes.data ?? []) as ProfileRow[]
  }

  const nowMs = Date.now()
  const maxExpireByUser = new Map<string, string>()
  const activeSubCountByUser = new Map<string, number>()
  for (const sub of (subsRes.data ?? []) as Array<{ user_id: string; status: string; end_at: string }>) {
    const endMs = new Date(sub.end_at).getTime()
    if (Number.isNaN(endMs) || endMs <= nowMs) continue
    activeSubCountByUser.set(sub.user_id, (activeSubCountByUser.get(sub.user_id) ?? 0) + 1)
    const prev = maxExpireByUser.get(sub.user_id)
    if (!prev || endMs > new Date(prev).getTime()) {
      maxExpireByUser.set(sub.user_id, sub.end_at)
    }
  }

  const orderCountByUser = new Map<string, number>()
  const totalSpentByUser = new Map<string, number>()
  for (const order of (ordersRes.data ?? []) as Array<{ user_id: string; status: string; amount: number }>) {
    orderCountByUser.set(order.user_id, (orderCountByUser.get(order.user_id) ?? 0) + 1)
    if (order.status === 'paid') {
      totalSpentByUser.set(order.user_id, (totalSpentByUser.get(order.user_id) ?? 0) + (Number(order.amount) || 0))
    }
  }

  let enriched = profiles.map((p) => {
    const premiumExpiresAt = maxExpireByUser.get(p.id) ?? null
    const role = p.role === 'super_admin' ? 'super_admin' : 'user'
    return {
      id: p.id,
      email: p.email,
      nickname: p.nickname ?? p.email.split('@')[0] ?? '',
      avatarUrl: p.avatar_url ?? null,
      role,
      createdAt: p.created_at,
      premiumExpiresAt,
      isPremium: Boolean(premiumExpiresAt),
      activeSubscriptionCount: activeSubCountByUser.get(p.id) ?? 0,
      orderCount: orderCountByUser.get(p.id) ?? 0,
      totalSpentCny: totalSpentByUser.get(p.id) ?? 0,
    }
  })

  if (search) {
    enriched = enriched.filter(
      (u) =>
        u.email.toLowerCase().includes(search) ||
        u.nickname.toLowerCase().includes(search) ||
        u.id.toLowerCase().includes(search),
    )
  }

  if (filter === 'pro') {
    enriched = enriched.filter((u) => u.isPremium)
  } else if (filter === 'free') {
    enriched = enriched.filter((u) => !u.isPremium)
  } else if (filter === 'admin') {
    enriched = enriched.filter((u) => u.role === 'super_admin')
  }

  const total = enriched.length
  const start = (page - 1) * pageSize
  const items = enriched.slice(start, start + pageSize)

  return {
    ok: true,
    items,
    total,
    page,
    pageSize,
    roleColumnMissing,
  }
}

async function handleGetUserDetail(body: Record<string, unknown>) {
  const userId = typeof body.userId === 'string' ? body.userId.trim() : ''
  if (!userId) throw new HttpError(400, '缺少用户 ID。')

  const [profileRes, ordersRes, subsRes, plansInfo] = await Promise.all([
    supabaseAdmin.from('profiles').select('id, email, nickname, avatar_url, role, created_at').eq('id', userId).maybeSingle(),
    supabaseAdmin
      .from('orders')
      .select('id, order_no, user_id, plan_id, channel, amount, status, created_at, paid_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabaseAdmin
      .from('subscriptions')
      .select('id, user_id, plan_id, status, source, start_at, end_at, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    fetchPlanMap(),
  ])

  if (profileRes.error || !profileRes.data) {
    throw new HttpError(404, '未找到该用户。')
  }
  const p = profileRes.data as ProfileRow
  const orders = (ordersRes.data ?? []) as OrderRow[]
  const subs = (subsRes.data ?? []) as SubscriptionRow[]
  const eventsMap = await fetchPaymentEventsMapByOrderIds(orders.map((o) => o.id))
  const nowMs = Date.now()

  return {
    ok: true,
    profile: {
      id: p.id,
      email: p.email,
      nickname: p.nickname ?? p.email.split('@')[0] ?? '',
      avatarUrl: p.avatar_url ?? null,
      role: p.role === 'super_admin' ? 'super_admin' : 'user',
      createdAt: p.created_at,
    },
    orders: orders.map((o) => {
      const plan = plansInfo.map.get(o.plan_id)
      const evs = eventsMap.get(o.id) ?? []
      const firstTxn = evs[0]?.provider_txn_id ?? null
      return {
        id: o.id,
        orderNo: o.order_no,
        userId: o.user_id,
        userEmail: p.email,
        userNickname: p.nickname ?? '',
        planCode: plan?.code ?? '',
        planName: plan?.name ?? '会员套餐',
        durationDays: Number(plan?.duration_days ?? 0),
        amount: Number(o.amount) || 0,
        channel: o.channel,
        status: o.status,
        isMock: evs.some((e) => isMockTxnId(e.provider_txn_id)),
        providerTxnId: firstTxn,
        createdAt: o.created_at,
        paidAt: o.paid_at,
      }
    }),
    subscriptions: subs.map((s) => {
      const plan = plansInfo.map.get(s.plan_id)
      const endMs = new Date(s.end_at).getTime()
      return {
        id: s.id,
        userId: s.user_id,
        userEmail: p.email,
        userNickname: p.nickname ?? '',
        planCode: plan?.code ?? '',
        planName: plan?.name ?? '会员套餐',
        status: s.status,
        source: s.source,
        startAt: s.start_at,
        endAt: s.end_at,
        createdAt: s.created_at,
        isCurrentlyActive: s.status === 'active' && !Number.isNaN(endMs) && endMs > nowMs,
      }
    }),
  }
}

async function handleUpdateUserProfile(admin: AdminContext, body: Record<string, unknown>) {
  const userId = typeof body.userId === 'string' ? body.userId.trim() : ''
  const nickname = typeof body.nickname === 'string' ? body.nickname.trim() : ''
  if (!userId) throw new HttpError(400, '缺少用户 ID。')
  if (!nickname || nickname.length > 40) throw new HttpError(400, '昵称不能为空且不超过 40 个字符。')

  const { data, error } = await supabaseAdmin
    .from('profiles')
    .update({ nickname })
    .eq('id', userId)
    .select('id, email, nickname')
    .maybeSingle()

  if (error) throw new HttpError(500, `更新昵称失败：${error.message}`)
  if (!data) throw new HttpError(404, '目标用户不存在。')

  await writeAuditLog(admin.userId, 'update_user_profile', 'user', userId, {
    email: data.email,
    nickname: data.nickname,
  })

  return { ok: true, userId, nickname: data.nickname }
}

async function handleDeleteUser(admin: AdminContext, body: Record<string, unknown>) {
  const targetUserId = typeof body.userId === 'string' ? body.userId.trim() : ''
  const confirmEmail = typeof body.confirmEmail === 'string' ? body.confirmEmail.trim().toLowerCase() : ''

  if (!targetUserId) throw new HttpError(400, '缺少目标用户 ID。')
  if (targetUserId === admin.userId) throw new HttpError(400, '不能删除当前登录的超级管理员账号。')

  const { data: targetProfile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('id, email, role')
    .eq('id', targetUserId)
    .maybeSingle()

  if (profileError || !targetProfile) {
    throw new HttpError(404, '目标用户不存在。')
  }
  if ((targetProfile as { role?: string }).role === 'super_admin') {
    throw new HttpError(400, '无法直接删除超级管理员账号，请先将其降级为普通用户。')
  }
  if (confirmEmail !== String(targetProfile.email).trim().toLowerCase()) {
    throw new HttpError(400, '确认邮箱不匹配，已取消删除操作。')
  }

  // Delete FK-referenced rows in safe order
  const { data: userOrders } = await supabaseAdmin.from('orders').select('id').eq('user_id', targetUserId)
  const userOrderIds = ((userOrders ?? []) as Array<{ id: string }>).map((o) => o.id)
  const deletedEvents = await deleteByIds('payment_events', 'order_id', userOrderIds)
  const deletedOrders = await deleteByIds('orders', 'id', userOrderIds)

  const { data: delSubs } = await supabaseAdmin.from('subscriptions').delete().eq('user_id', targetUserId).select('id')
  await supabaseAdmin.from('user_daily_plan').delete().eq('user_id', targetUserId)
  await supabaseAdmin.from('share_redeems').delete().eq('redeemer_user_id', targetUserId)
  const { data: userTokens } = await supabaseAdmin.from('share_tokens').select('id').eq('owner_user_id', targetUserId)
  const tokenIds = ((userTokens ?? []) as Array<{ id: string }>).map((t) => t.id)
  await deleteByIds('share_redeems', 'token_id', tokenIds)
  await supabaseAdmin.from('share_tokens').delete().eq('owner_user_id', targetUserId)

  const { error: authDelError } = await supabaseAdmin.auth.admin.deleteUser(targetUserId)
  if (authDelError) {
    throw new HttpError(500, `删除 Auth 用户失败：${authDelError.message}`)
  }

  await writeAuditLog(admin.userId, 'delete_user', 'user', targetUserId, {
    email: targetProfile.email,
    deletedOrders,
    deletedEvents,
    deletedSubscriptions: (delSubs ?? []).length,
  })

  return {
    ok: true,
    userId: targetUserId,
    deletedOrders,
    deletedEvents,
    deletedSubscriptions: (delSubs ?? []).length,
  }
}

async function handleGrantMembership(admin: AdminContext, body: Record<string, unknown>) {
  const targetUserId = typeof body.userId === 'string' ? body.userId.trim() : ''
  const days = Math.floor(Number(body.days))
  const planCode = typeof body.planCode === 'string' ? body.planCode.trim() : ''
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 200) : ''

  if (!targetUserId) {
    throw new HttpError(400, '缺少目标用户 ID。')
  }
  if (!Number.isInteger(days) || days < 1 || days > 3650) {
    throw new HttpError(400, '开通天数必须为 1 到 3650 之间的整数。')
  }

  const { data: targetProfile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('id, email')
    .eq('id', targetUserId)
    .maybeSingle()

  if (profileError || !targetProfile) {
    throw new HttpError(404, '目标用户不存在。')
  }

  const plansInfo = await fetchPlanMap()
  const matchedPlan =
    (planCode ? plansInfo.list.find((p) => p.code === planCode) : undefined) ??
    plansInfo.list.find((p) => p.duration_days === days) ??
    plansInfo.list.find((p) => p.is_active) ??
    plansInfo.list[0]

  if (!matchedPlan) {
    throw new HttpError(400, '请先在套餐定价中至少创建一个套餐，再进行手动开通。')
  }

  const now = new Date()
  const { data: existingSubs } = await supabaseAdmin
    .from('subscriptions')
    .select('end_at')
    .eq('user_id', targetUserId)
    .eq('status', 'active')
    .gt('end_at', now.toISOString())
    .order('end_at', { ascending: false })
    .limit(1)

  const baseMs =
    existingSubs && existingSubs.length > 0
      ? Math.max(now.getTime(), new Date(existingSubs[0].end_at).getTime())
      : now.getTime()

  const newEndIso = new Date(baseMs + days * 24 * 60 * 60 * 1000).toISOString()

  const { data: inserted, error: insertError } = await supabaseAdmin
    .from('subscriptions')
    .insert({
      user_id: targetUserId,
      plan_id: matchedPlan.id,
      status: 'active',
      source: 'admin_grant',
      start_at: now.toISOString(),
      end_at: newEndIso,
    })
    .select('id, end_at')
    .single()

  if (insertError || !inserted) {
    throw new HttpError(500, `开通会员失败：${insertError?.message ?? '未知错误'}`)
  }

  await writeAuditLog(admin.userId, 'grant_membership', 'user', targetUserId, {
    email: targetProfile.email,
    days,
    planCode: matchedPlan.code,
    reason,
    newEndAt: newEndIso,
  })

  return {
    ok: true,
    userId: targetUserId,
    premiumExpiresAt: newEndIso,
  }
}

async function handleRevokeMembership(admin: AdminContext, body: Record<string, unknown>) {
  const targetUserId = typeof body.userId === 'string' ? body.userId.trim() : ''
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 200) : ''
  if (!targetUserId) {
    throw new HttpError(400, '缺少目标用户 ID。')
  }

  const nowIso = new Date().toISOString()
  const { data: updated, error: updateError } = await supabaseAdmin
    .from('subscriptions')
    .update({ status: 'revoked', end_at: nowIso })
    .eq('user_id', targetUserId)
    .eq('status', 'active')
    .gt('end_at', nowIso)
    .select('id')

  if (updateError) {
    throw new HttpError(500, `回收会员失败：${updateError.message}`)
  }

  const revokedCount = (updated ?? []).length
  await writeAuditLog(admin.userId, 'revoke_membership', 'user', targetUserId, {
    revokedCount,
    reason,
  })

  return {
    ok: true,
    userId: targetUserId,
    revokedCount,
  }
}

async function handleSetUserRole(admin: AdminContext, body: Record<string, unknown>) {
  const targetUserId = typeof body.userId === 'string' ? body.userId.trim() : ''
  const role = body.role === 'super_admin' ? 'super_admin' : body.role === 'user' ? 'user' : ''

  if (!targetUserId || !role) {
    throw new HttpError(400, '参数无效：需要 userId 与合法 role（user / super_admin）。')
  }
  if (targetUserId === admin.userId && role !== 'super_admin') {
    throw new HttpError(400, '不能取消自己的超级管理员权限。')
  }

  const { data: updated, error: updateError } = await supabaseAdmin
    .from('profiles')
    .update({ role })
    .eq('id', targetUserId)
    .select('id, email, role')
    .maybeSingle()

  if (updateError) {
    if (isMissingColumnError(updateError, 'role')) {
      throw new HttpError(503, '数据库尚未执行 006_super_admin_system.sql 迁移脚本，无法修改角色。')
    }
    throw new HttpError(500, `修改角色失败：${updateError.message}`)
  }
  if (!updated) {
    throw new HttpError(404, '目标用户不存在。')
  }

  await writeAuditLog(admin.userId, 'set_user_role', 'user', targetUserId, {
    email: updated.email,
    role,
  })

  return {
    ok: true,
    userId: targetUserId,
    role: updated.role,
  }
}

async function handleListOrders(body: Record<string, unknown>) {
  const statusFilter = typeof body.status === 'string' ? body.status : 'all'
  const search = typeof body.search === 'string' ? body.search.trim().toLowerCase() : ''
  const mockOnly = Boolean(body.mockOnly)
  const page = Math.max(1, Math.floor(Number(body.page) || 1))
  const pageSize = Math.min(100, Math.max(1, Math.floor(Number(body.pageSize) || 20)))

  const [ordersRes, plansInfo] = await Promise.all([
    supabaseAdmin
      .from('orders')
      .select('id, order_no, user_id, plan_id, channel, amount, status, created_at, paid_at')
      .order('created_at', { ascending: false })
      .limit(500),
    fetchPlanMap(),
  ])

  if (ordersRes.error) {
    throw new HttpError(500, `查询订单列表失败：${ordersRes.error.message}`)
  }

  const orders = (ordersRes.data ?? []) as OrderRow[]
  const [profileMap, eventsMap] = await Promise.all([
    fetchProfileMap(orders.map((o) => o.user_id)),
    fetchPaymentEventsMapByOrderIds(orders.map((o) => o.id)),
  ])

  let enriched = orders.map((o) => {
    const user = profileMap.get(o.user_id)
    const plan = plansInfo.map.get(o.plan_id)
    const evs = eventsMap.get(o.id) ?? []
    const isMock = evs.some((e) => isMockTxnId(e.provider_txn_id))
    return {
      id: o.id,
      orderNo: o.order_no,
      userId: o.user_id,
      userEmail: user?.email ?? '',
      userNickname: user?.nickname ?? '',
      planCode: plan?.code ?? '',
      planName: plan?.name ?? '会员套餐',
      durationDays: Number(plan?.duration_days ?? 0),
      amount: Number(o.amount) || 0,
      channel: o.channel,
      status: o.status,
      isMock,
      providerTxnId: evs[0]?.provider_txn_id ?? null,
      createdAt: o.created_at,
      paidAt: o.paid_at,
    }
  })

  if (statusFilter && statusFilter !== 'all') {
    enriched = enriched.filter((o) => o.status === statusFilter)
  }
  if (mockOnly) {
    enriched = enriched.filter((o) => o.isMock)
  }
  if (search) {
    enriched = enriched.filter(
      (o) =>
        o.orderNo.toLowerCase().includes(search) ||
        o.userEmail.toLowerCase().includes(search) ||
        o.userNickname.toLowerCase().includes(search) ||
        o.planName.toLowerCase().includes(search) ||
        (o.providerTxnId ?? '').toLowerCase().includes(search),
    )
  }

  const total = enriched.length
  const start = (page - 1) * pageSize
  return {
    ok: true,
    items: enriched.slice(start, start + pageSize),
    total,
    page,
    pageSize,
  }
}

async function handleDeleteOrders(admin: AdminContext, body: Record<string, unknown>) {
  const orderIds = sanitizeIdList(body.orderIds, 200)
  if (orderIds.length === 0) {
    throw new HttpError(400, '请选择至少一条要删除的订单。')
  }

  const deletedEvents = await deleteByIds('payment_events', 'order_id', orderIds)
  const deletedOrders = await deleteByIds('orders', 'id', orderIds)

  await writeAuditLog(admin.userId, 'delete_orders', 'order', `${deletedOrders}`, {
    deletedOrders,
    deletedEvents,
    sampleIds: orderIds.slice(0, 5),
  })

  return {
    ok: true,
    deletedOrders,
    deletedEvents,
  }
}

async function handleUpdateOrderStatus(admin: AdminContext, body: Record<string, unknown>) {
  const orderNo = typeof body.orderNo === 'string' ? body.orderNo.trim() : ''
  const targetStatus = body.targetStatus === 'paid' ? 'paid' : body.targetStatus === 'closed' ? 'closed' : ''
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 200) : ''

  if (!orderNo || !targetStatus) {
    throw new HttpError(400, '参数无效：需要 orderNo 与 targetStatus（paid / closed）。')
  }

  const { data: order, error: orderError } = await supabaseAdmin
    .from('orders')
    .select('id, order_no, user_id, amount, status')
    .eq('order_no', orderNo)
    .maybeSingle()

  if (orderError || !order) {
    throw new HttpError(404, `未找到订单：${orderNo}`)
  }

  if (targetStatus === 'paid') {
    if (order.status === 'paid') {
      return { ok: true, orderNo, orderStatus: 'paid', alreadyPaid: true }
    }
    const { data: rpcData, error: rpcError } = await supabaseAdmin.rpc('mark_order_paid', {
      p_order_no: orderNo,
      p_provider: 'admin_manual',
      p_provider_txn_id: `MANUAL-${Date.now()}-${orderNo}`,
      p_paid_amount: Number(order.amount),
      p_raw_payload: {
        operator_id: admin.userId,
        operator_email: admin.email,
        reason,
      },
    })

    if (rpcError) {
      throw new HttpError(500, `手动补单失败：${rpcError.message}`)
    }

    await writeAuditLog(admin.userId, 'manual_mark_order_paid', 'order', orderNo, {
      amount: Number(order.amount),
      userId: order.user_id,
      reason,
    })

    const resultRow = Array.isArray(rpcData) ? rpcData[0] : rpcData
    return {
      ok: true,
      orderNo,
      orderStatus: 'paid',
      premiumExpiresAt: resultRow?.premium_expires_at ?? null,
      alreadyPaid: Boolean(resultRow?.already_paid),
    }
  }

  if (order.status === 'paid') {
    throw new HttpError(400, '已支付订单不能直接关闭。')
  }

  const { error: closeError } = await supabaseAdmin
    .from('orders')
    .update({ status: 'closed' })
    .eq('id', order.id)
    .in('status', ['pending', 'failed'])

  if (closeError) {
    throw new HttpError(500, `关闭订单失败：${closeError.message}`)
  }

  await writeAuditLog(admin.userId, 'close_order', 'order', orderNo, {
    previousStatus: order.status,
    reason,
  })

  return {
    ok: true,
    orderNo,
    orderStatus: 'closed',
  }
}

async function handleListSubscriptions(body: Record<string, unknown>) {
  const statusFilter = typeof body.status === 'string' ? body.status : 'all'
  const search = typeof body.search === 'string' ? body.search.trim().toLowerCase() : ''
  const page = Math.max(1, Math.floor(Number(body.page) || 1))
  const pageSize = Math.min(100, Math.max(1, Math.floor(Number(body.pageSize) || 30)))

  const [subsRes, plansInfo] = await Promise.all([
    supabaseAdmin
      .from('subscriptions')
      .select('id, user_id, plan_id, status, source, start_at, end_at, created_at')
      .order('created_at', { ascending: false })
      .limit(500),
    fetchPlanMap(),
  ])

  if (subsRes.error) throw new HttpError(500, `查询订阅列表失败：${subsRes.error.message}`)

  const subs = (subsRes.data ?? []) as SubscriptionRow[]
  const profileMap = await fetchProfileMap(subs.map((s) => s.user_id))
  const nowMs = Date.now()

  let enriched = subs.map((s) => {
    const user = profileMap.get(s.user_id)
    const plan = plansInfo.map.get(s.plan_id)
    const endMs = new Date(s.end_at).getTime()
    const isCurrentlyActive = s.status === 'active' && !Number.isNaN(endMs) && endMs > nowMs
    return {
      id: s.id,
      userId: s.user_id,
      userEmail: user?.email ?? '',
      userNickname: user?.nickname ?? '',
      planCode: plan?.code ?? '',
      planName: plan?.name ?? '会员套餐',
      status: s.status,
      source: s.source,
      startAt: s.start_at,
      endAt: s.end_at,
      createdAt: s.created_at,
      isCurrentlyActive,
    }
  })

  if (statusFilter === 'active') {
    enriched = enriched.filter((s) => s.isCurrentlyActive)
  } else if (statusFilter === 'expired') {
    enriched = enriched.filter((s) => s.status === 'active' && !s.isCurrentlyActive)
  } else if (statusFilter === 'revoked') {
    enriched = enriched.filter((s) => s.status === 'revoked')
  }

  if (search) {
    enriched = enriched.filter(
      (s) =>
        s.userEmail.toLowerCase().includes(search) ||
        s.userNickname.toLowerCase().includes(search) ||
        s.planName.toLowerCase().includes(search) ||
        s.source.toLowerCase().includes(search),
    )
  }

  const total = enriched.length
  const start = (page - 1) * pageSize
  return {
    ok: true,
    items: enriched.slice(start, start + pageSize),
    total,
    page,
    pageSize,
  }
}

async function handleDeleteSubscriptions(admin: AdminContext, body: Record<string, unknown>) {
  const subscriptionIds = sanitizeIdList(body.subscriptionIds, 200)
  if (subscriptionIds.length === 0) {
    throw new HttpError(400, '请选择至少一条要删除的订阅记录。')
  }

  const deletedSubscriptions = await deleteByIds('subscriptions', 'id', subscriptionIds)

  await writeAuditLog(admin.userId, 'delete_subscriptions', 'subscription', `${deletedSubscriptions}`, {
    deletedSubscriptions,
    sampleIds: subscriptionIds.slice(0, 5),
  })

  return {
    ok: true,
    deletedSubscriptions,
  }
}

async function handleListPlans() {
  const { list, buyUrlMissing } = await fetchPlanMap()
  return {
    ok: true,
    buyUrlMissing,
    items: list.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      priceCny: Number(p.price_cny),
      durationDays: Number(p.duration_days),
      isActive: Boolean(p.is_active),
      buyUrl: p.buy_url ?? null,
      createdAt: p.created_at,
    })),
  }
}

async function handleUpsertPlan(admin: AdminContext, body: Record<string, unknown>) {
  const id = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : null
  const code = typeof body.code === 'string' ? body.code.trim().toLowerCase() : ''
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const priceCny = Math.floor(Number(body.priceCny))
  const durationDays = Math.floor(Number(body.durationDays))
  const isActive = Boolean(body.isActive)
  const rawBuyUrl = typeof body.buyUrl === 'string' ? body.buyUrl.trim() : ''
  const buyUrl = rawBuyUrl || null

  if (!code || !/^[a-z0-9_-]{2,32}$/.test(code)) {
    throw new HttpError(400, '套餐编码格式不正确（2-32 位小写字母、数字、下划线或连字符）。')
  }
  if (!name || name.length > 40) {
    throw new HttpError(400, '套餐名称不能为空且不超过 40 个字符。')
  }
  if (!Number.isInteger(priceCny) || priceCny < 1 || priceCny > 100000) {
    throw new HttpError(400, '套餐价格必须为 1 到 100000 的整数（元）。')
  }
  if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 3650) {
    throw new HttpError(400, '套餐时长必须为 1 到 3650 的整数（天）。')
  }
  if (buyUrl && !/^https?:\/\//i.test(buyUrl)) {
    throw new HttpError(400, '购买链接必须以 http:// 或 https:// 开头。')
  }

  let saved: PlanRow | null = null
  const basePayload = {
    code,
    name,
    price_cny: priceCny,
    duration_days: durationDays,
    is_active: isActive,
  }

  if (id) {
    const fullRes = await supabaseAdmin
      .from('plans')
      .update({ ...basePayload, buy_url: buyUrl })
      .eq('id', id)
      .select('id, code, name, price_cny, duration_days, is_active, buy_url, created_at')
      .single<PlanRow>()
    if (fullRes.error && isMissingColumnError(fullRes.error, 'buy_url')) {
      if (buyUrl) {
        throw new HttpError(503, '数据库尚未执行 007_redeem_codes_and_store_links.sql，暂时无法保存购买链接。')
      }
      const legacyRes = await supabaseAdmin
        .from('plans')
        .update(basePayload)
        .eq('id', id)
        .select('id, code, name, price_cny, duration_days, is_active, created_at')
        .single<PlanRow>()
      if (legacyRes.error) throw new HttpError(500, `更新套餐失败：${legacyRes.error.message}`)
      saved = legacyRes.data
    } else if (fullRes.error) {
      throw new HttpError(500, `更新套餐失败：${fullRes.error.message}`)
    } else {
      saved = fullRes.data
    }
  } else {
    const fullRes = await supabaseAdmin
      .from('plans')
      .upsert({ ...basePayload, buy_url: buyUrl }, { onConflict: 'code' })
      .select('id, code, name, price_cny, duration_days, is_active, buy_url, created_at')
      .single<PlanRow>()
    if (fullRes.error && isMissingColumnError(fullRes.error, 'buy_url')) {
      if (buyUrl) {
        throw new HttpError(503, '数据库尚未执行 007_redeem_codes_and_store_links.sql，暂时无法保存购买链接。')
      }
      const legacyRes = await supabaseAdmin
        .from('plans')
        .upsert(basePayload, { onConflict: 'code' })
        .select('id, code, name, price_cny, duration_days, is_active, created_at')
        .single<PlanRow>()
      if (legacyRes.error) throw new HttpError(500, `保存套餐失败：${legacyRes.error.message}`)
      saved = legacyRes.data
    } else if (fullRes.error) {
      throw new HttpError(500, `保存套餐失败：${fullRes.error.message}`)
    } else {
      saved = fullRes.data
    }
  }

  await writeAuditLog(admin.userId, id ? 'update_plan' : 'create_plan', 'plan', saved.code, {
    id: saved.id,
    name: saved.name,
    priceCny: Number(saved.price_cny),
    durationDays: Number(saved.duration_days),
    isActive: Boolean(saved.is_active),
    buyUrl: saved.buy_url ?? null,
  })

  return {
    ok: true,
    item: {
      id: saved.id,
      code: saved.code,
      name: saved.name,
      priceCny: Number(saved.price_cny),
      durationDays: Number(saved.duration_days),
      isActive: Boolean(saved.is_active),
      buyUrl: saved.buy_url ?? null,
      createdAt: saved.created_at,
    },
  }
}

async function handleListRedeemCodes(body: Record<string, unknown>) {
  const statusFilter = typeof body.status === 'string' ? body.status : 'all'
  const search = typeof body.search === 'string' ? body.search.trim().toLowerCase() : ''
  const limit = Math.min(500, Math.max(1, Math.floor(Number(body.limit) || 200)))

  const [codesRes, plansInfo] = await Promise.all([
    supabaseAdmin
      .from('redeem_codes')
      .select('id, code, plan_id, duration_days, batch_label, status, created_by, redeemed_by, redeemed_at, expires_at, created_at')
      .order('created_at', { ascending: false })
      .limit(1000),
    fetchPlanMap(),
  ])

  if (codesRes.error) {
    if (isMissingTableError(codesRes.error, 'redeem_codes')) {
      return {
        ok: true,
        redeemTableMissing: true,
        items: [],
        counts: { unused: 0, used: 0, revoked: 0 },
      }
    }
    throw new HttpError(500, `查询兑换码失败：${codesRes.error.message}`)
  }

  const rows = (codesRes.data ?? []) as RedeemCodeRow[]
  const counts = { unused: 0, used: 0, revoked: 0 }
  for (const r of rows) {
    if (r.status === 'unused') counts.unused += 1
    else if (r.status === 'used') counts.used += 1
    else if (r.status === 'revoked') counts.revoked += 1
  }

  const redeemerIds = rows.map((r) => r.redeemed_by ?? '').filter(Boolean)
  const profileMap = await fetchProfileMap(redeemerIds)

  let enriched = rows.map((r) => {
    const plan = plansInfo.map.get(r.plan_id)
    const redeemer = r.redeemed_by ? profileMap.get(r.redeemed_by) : undefined
    return {
      id: r.id,
      code: r.code,
      planId: r.plan_id,
      planCode: plan?.code ?? '',
      planName: plan?.name ?? '会员套餐',
      durationDays: Number(r.duration_days),
      batchLabel: r.batch_label ?? '',
      status: r.status,
      redeemedBy: r.redeemed_by,
      redeemedByEmail: redeemer?.email ?? '',
      redeemedAt: r.redeemed_at,
      expiresAt: r.expires_at,
      createdAt: r.created_at,
    }
  })

  if (statusFilter && statusFilter !== 'all') {
    enriched = enriched.filter((r) => r.status === statusFilter)
  }
  if (search) {
    enriched = enriched.filter(
      (r) =>
        r.code.toLowerCase().includes(search) ||
        r.batchLabel.toLowerCase().includes(search) ||
        r.planName.toLowerCase().includes(search) ||
        r.redeemedByEmail.toLowerCase().includes(search),
    )
  }

  return {
    ok: true,
    redeemTableMissing: false,
    items: enriched.slice(0, limit),
    counts,
  }
}

async function handleGenerateRedeemCodes(admin: AdminContext, body: Record<string, unknown>) {
  const planId = typeof body.planId === 'string' ? body.planId.trim() : ''
  const count = Math.floor(Number(body.count))
  const batchLabel = typeof body.batchLabel === 'string' ? body.batchLabel.trim().slice(0, 60) : ''
  const customPrefix = typeof body.prefix === 'string' ? body.prefix.trim() : ''
  const expiresAtRaw = typeof body.expiresAt === 'string' ? body.expiresAt.trim() : ''

  if (!planId) throw new HttpError(400, '请选择关联套餐。')
  if (!Number.isInteger(count) || count < 1 || count > 200) {
    throw new HttpError(400, '单次生成数量必须为 1 到 200 之间的整数。')
  }

  const plansInfo = await fetchPlanMap()
  const plan = plansInfo.map.get(planId)
  if (!plan) throw new HttpError(404, '所选套餐不存在。')

  const durationDays =
    body.durationDays !== undefined && body.durationDays !== ''
      ? Math.floor(Number(body.durationDays))
      : Number(plan.duration_days)
  if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 3650) {
    throw new HttpError(400, '兑换时长必须为 1 到 3650 之间的整数（天）。')
  }

  let expiresAt: string | null = null
  if (expiresAtRaw) {
    const parsed = new Date(expiresAtRaw)
    if (Number.isNaN(parsed.getTime())) {
      throw new HttpError(400, '过期时间格式不正确。')
    }
    expiresAt = parsed.toISOString()
  }

  const prefix = customPrefix || `KF${durationDays}`
  const generatedSet = new Set<string>()
  let guard = 0
  while (generatedSet.size < count && guard < count * 5) {
    generatedSet.add(generateSingleRedeemCode(prefix))
    guard += 1
  }
  const codes = Array.from(generatedSet)

  const insertRows = codes.map((code) => ({
    code,
    plan_id: plan.id,
    duration_days: durationDays,
    batch_label: batchLabel || `${plan.name}-${new Date().toISOString().slice(0, 10)}`,
    status: 'unused',
    created_by: admin.userId,
    expires_at: expiresAt,
  }))

  const { error } = await supabaseAdmin.from('redeem_codes').insert(insertRows)
  if (error) {
    if (isMissingTableError(error, 'redeem_codes')) {
      throw new HttpError(503, '数据库尚未执行 007_redeem_codes_and_store_links.sql，请先在 Supabase SQL Editor 中运行。')
    }
    throw new HttpError(500, `生成兑换码失败：${error.message}`)
  }

  await writeAuditLog(admin.userId, 'generate_redeem_codes', 'redeem_code', plan.code, {
    count: codes.length,
    planName: plan.name,
    durationDays,
    batchLabel: batchLabel || `${plan.name}-${new Date().toISOString().slice(0, 10)}`,
  })

  return {
    ok: true,
    codes,
    count: codes.length,
    durationDays,
    planName: plan.name,
  }
}

async function handleRevokeRedeemCodes(admin: AdminContext, body: Record<string, unknown>) {
  const ids = sanitizeIdList(body.ids, 200)
  if (ids.length === 0) throw new HttpError(400, '请选择至少一条兑换码。')

  const { data, error } = await supabaseAdmin
    .from('redeem_codes')
    .update({ status: 'revoked' })
    .in('id', ids)
    .eq('status', 'unused')
    .select('id')

  if (error) throw new HttpError(500, `作废兑换码失败：${error.message}`)
  const count = (data ?? []).length

  await writeAuditLog(admin.userId, 'revoke_redeem_codes', 'redeem_code', `${count}`, {
    count,
  })

  return { ok: true, revokedCount: count }
}

async function handleDeleteRedeemCodes(admin: AdminContext, body: Record<string, unknown>) {
  const ids = sanitizeIdList(body.ids, 200)
  if (ids.length === 0) throw new HttpError(400, '请选择至少一条兑换码。')

  const deletedCount = await deleteByIds('redeem_codes', 'id', ids)

  await writeAuditLog(admin.userId, 'delete_redeem_codes', 'redeem_code', `${deletedCount}`, {
    count: deletedCount,
  })

  return { ok: true, deletedCount }
}

async function handleDeletePlan(admin: AdminContext, body: Record<string, unknown>) {
  const planId = typeof body.planId === 'string' ? body.planId.trim() : ''
  if (!planId) throw new HttpError(400, '缺少套餐 ID。')

  const [ordersCountRes, subsCountRes, planRes] = await Promise.all([
    supabaseAdmin.from('orders').select('id', { count: 'exact', head: true }).eq('plan_id', planId),
    supabaseAdmin.from('subscriptions').select('id', { count: 'exact', head: true }).eq('plan_id', planId),
    supabaseAdmin.from('plans').select('id, code, name').eq('id', planId).maybeSingle(),
  ])

  if (!planRes.data) throw new HttpError(404, '未找到该套餐。')
  const ordersRef = ordersCountRes.count ?? 0
  const subsRef = subsCountRes.count ?? 0
  if (ordersRef > 0 || subsRef > 0) {
    throw new HttpError(400, `该套餐仍被 ${ordersRef} 笔订单和 ${subsRef} 条订阅引用，无法直接删除；请改为取消「启用销售」下架。`)
  }

  const { error } = await supabaseAdmin.from('plans').delete().eq('id', planId)
  if (error) throw new HttpError(500, `删除套餐失败：${error.message}`)

  await writeAuditLog(admin.userId, 'delete_plan', 'plan', planRes.data.code, {
    id: planId,
    name: planRes.data.name,
  })

  return { ok: true, planId }
}

async function handleCleanupPreview() {
  const { preview } = await computeCleanupSets()
  return { ok: true, preview }
}

async function handleRunCleanup(admin: AdminContext, body: Record<string, unknown>) {
  const scope = typeof body.scope === 'string' ? body.scope.trim() : ''
  const includeMockSubscriptions = body.includeMockSubscriptions !== false
  const confirmText = typeof body.confirmText === 'string' ? body.confirmText.trim() : ''

  const data = await computeCleanupSets()
  let deletedOrders = 0
  let deletedEvents = 0
  let deletedSubscriptions = 0
  let deletedAuditLogs = 0

  if (scope === 'failed_closed_orders') {
    deletedEvents = await deleteByIds('payment_events', 'order_id', data.failedClosedOrderIds)
    deletedOrders = await deleteByIds('orders', 'id', data.failedClosedOrderIds)
  } else if (scope === 'expired_pending_orders') {
    deletedEvents = await deleteByIds('payment_events', 'order_id', data.expiredPendingOrderIds)
    deletedOrders = await deleteByIds('orders', 'id', data.expiredPendingOrderIds)
  } else if (scope === 'mock_payment_data') {
    deletedEvents = await deleteByIds('payment_events', 'id', data.mockEventIds)
    deletedEvents += await deleteByIds('payment_events', 'order_id', data.mockOrderIds)
    deletedOrders = await deleteByIds('orders', 'id', data.mockOrderIds)
    if (includeMockSubscriptions) {
      deletedSubscriptions = await deleteByIds('subscriptions', 'id', data.mockLinkedSubIds)
    }
  } else if (scope === 'inactive_subscriptions') {
    deletedSubscriptions = await deleteByIds('subscriptions', 'id', data.inactiveSubIds)
  } else if (scope === 'audit_logs') {
    const { data: allLogs, error } = await supabaseAdmin.from('admin_audit_logs').select('id')
    if (error && !isMissingTableError(error, 'admin_audit_logs')) {
      throw new HttpError(500, `清空审计日志失败：${error.message}`)
    }
    const logIds = ((allLogs ?? []) as Array<{ id: string }>).map((l) => l.id)
    deletedAuditLogs = await deleteByIds('admin_audit_logs', 'id', logIds)
  } else if (scope === 'all_business_test_data') {
    if (confirmText !== 'DELETE') {
      throw new HttpError(400, '请输入 DELETE 以确认清空全部业务测试流水。')
    }
    deletedEvents = await deleteByIds(
      'payment_events',
      'id',
      data.events.map((e) => e.id),
    )
    deletedOrders = await deleteByIds(
      'orders',
      'id',
      data.orders.map((o) => o.id),
    )
    deletedSubscriptions = await deleteByIds(
      'subscriptions',
      'id',
      data.subs.map((s) => s.id),
    )
    await supabaseAdmin.from('user_daily_plan').delete().not('id', 'is', null)
    await supabaseAdmin.from('share_redeems').delete().not('id', 'is', null)
    await supabaseAdmin.from('share_tokens').delete().not('id', 'is', null)
  } else {
    throw new HttpError(400, `未知清理类型：${scope || '(empty)'}`)
  }

  if (scope !== 'audit_logs') {
    await writeAuditLog(admin.userId, 'run_cleanup', 'system', scope, {
      scope,
      includeMockSubscriptions,
      deletedOrders,
      deletedEvents,
      deletedSubscriptions,
    })
  }

  const next = await computeCleanupSets()
  return {
    ok: true,
    scope,
    deleted: {
      orders: deletedOrders,
      paymentEvents: deletedEvents,
      subscriptions: deletedSubscriptions,
      auditLogs: deletedAuditLogs,
    },
    preview: next.preview,
  }
}

async function fetchAppSettingsState() {
  const { data, error } = await supabaseAdmin
    .from('app_settings')
    .select('key, value, updated_at')
    .eq('key', 'dict_tiering_enabled')
    .maybeSingle()

  if (error) {
    if (isMissingTableError(error, 'app_settings')) {
      return {
        dictTieringEnabled: true,
        updatedAt: null as string | null,
        settingsTableMissing: true,
      }
    }
    throw new HttpError(500, `读取功能开关失败：${error.message}`)
  }

  return {
    dictTieringEnabled: data ? data.value !== false : true,
    updatedAt: (data?.updated_at as string | undefined) ?? null,
    settingsTableMissing: false,
  }
}

async function handleGetAppSettings() {
  const state = await fetchAppSettingsState()
  return {
    ok: true,
    ...state,
  }
}

async function handleUpdateAppSetting(admin: AdminContext, body: Record<string, unknown>) {
  const key = typeof body.key === 'string' ? body.key.trim() : ''
  if (key !== 'dict_tiering_enabled') {
    throw new HttpError(400, '不支持的配置项。')
  }
  if (typeof body.value !== 'boolean') {
    throw new HttpError(400, '开关值必须为布尔类型。')
  }

  const value = body.value
  const nowIso = new Date().toISOString()

  const { data, error } = await supabaseAdmin
    .from('app_settings')
    .upsert(
      {
        key,
        value,
        description: '词库分层 + 首章免费试练开关：开启后仅 15 本核心词库全本免费，其余词库仅第 1 章免费试练；关闭后所有词库及章节全部免费开放',
        updated_by: admin.userId,
        updated_at: nowIso,
      },
      { onConflict: 'key' },
    )
    .select('key, value, updated_at')
    .single()

  if (error) {
    if (isMissingTableError(error, 'app_settings')) {
      throw new HttpError(503, '请先在 Supabase SQL Editor 执行 009_app_settings.sql 迁移脚本初始化配置表。')
    }
    throw new HttpError(500, `更新功能开关失败：${error.message}`)
  }

  await writeAuditLog(admin.userId, 'update_app_setting', 'app_setting', key, { key, value })

  return {
    ok: true,
    dictTieringEnabled: Boolean(data.value),
    updatedAt: (data.updated_at as string | undefined) ?? nowIso,
  }
}

async function handleListAuditLogs(body: Record<string, unknown>) {
  const limit = Math.min(200, Math.max(1, Math.floor(Number(body.limit) || 50)))
  const { logs, auditTableMissing } = await fetchRecentAuditLogsEnriched(limit)
  return {
    ok: true,
    items: logs,
    auditTableMissing,
  }
}

serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (request.method !== 'POST') {
    return jsonResponse({ ok: false, error: '仅支持 POST 请求。' }, 405)
  }

  try {
    const admin = await requireSuperAdmin(request)
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const action = typeof body.action === 'string' ? body.action.trim() : ''

    if (action === 'overview') return jsonResponse(await handleOverview())
    if (action === 'list_users') return jsonResponse(await handleListUsers(body))
    if (action === 'get_user_detail') return jsonResponse(await handleGetUserDetail(body))
    if (action === 'update_user_profile') return jsonResponse(await handleUpdateUserProfile(admin, body))
    if (action === 'delete_user') return jsonResponse(await handleDeleteUser(admin, body))
    if (action === 'grant_membership') return jsonResponse(await handleGrantMembership(admin, body))
    if (action === 'revoke_membership') return jsonResponse(await handleRevokeMembership(admin, body))
    if (action === 'set_user_role') return jsonResponse(await handleSetUserRole(admin, body))
    if (action === 'list_orders') return jsonResponse(await handleListOrders(body))
    if (action === 'delete_orders') return jsonResponse(await handleDeleteOrders(admin, body))
    if (action === 'update_order_status') return jsonResponse(await handleUpdateOrderStatus(admin, body))
    if (action === 'list_subscriptions') return jsonResponse(await handleListSubscriptions(body))
    if (action === 'delete_subscriptions') return jsonResponse(await handleDeleteSubscriptions(admin, body))
    if (action === 'list_plans') return jsonResponse(await handleListPlans())
    if (action === 'upsert_plan') return jsonResponse(await handleUpsertPlan(admin, body))
    if (action === 'delete_plan') return jsonResponse(await handleDeletePlan(admin, body))
    if (action === 'list_redeem_codes') return jsonResponse(await handleListRedeemCodes(body))
    if (action === 'generate_redeem_codes') return jsonResponse(await handleGenerateRedeemCodes(admin, body))
    if (action === 'revoke_redeem_codes') return jsonResponse(await handleRevokeRedeemCodes(admin, body))
    if (action === 'delete_redeem_codes') return jsonResponse(await handleDeleteRedeemCodes(admin, body))
    if (action === 'cleanup_preview') return jsonResponse(await handleCleanupPreview())
    if (action === 'run_cleanup') return jsonResponse(await handleRunCleanup(admin, body))
    if (action === 'list_audit_logs') return jsonResponse(await handleListAuditLogs(body))
    if (action === 'get_app_settings') return jsonResponse(await handleGetAppSettings())
    if (action === 'update_app_setting') return jsonResponse(await handleUpdateAppSetting(admin, body))

    throw new HttpError(400, `未知操作：${action || '(empty)'}`)
  } catch (error) {
    if (error instanceof HttpError) {
      return jsonResponse({ ok: false, error: error.message }, error.status)
    }
    const message = error instanceof Error ? error.message : '服务器内部错误。'
    return jsonResponse({ ok: false, error: message }, 500)
  }
})
