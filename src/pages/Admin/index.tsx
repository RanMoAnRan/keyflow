import AuditLogsTab from './AuditLogsTab'
import CleanupTab from './CleanupTab'
import OrdersTab from './OrdersTab'
import PlansTab from './PlansTab'
import RedeemCodesTab from './RedeemCodesTab'
import SubscriptionsTab from './SubscriptionsTab'
import UsersTab from './UsersTab'
import { AUDIT_ACTION_LABELS, type AdminTab, ORDER_STATUS_BADGE, formatAuditDetails } from './shared'
import { Button } from '@/components/ui/button'
import { appFeatureFlagsAtom, authHydratedAtom, businessSessionAtom } from '@/store/businessAtom'
import {
  type AdminAuditLogItem,
  type AdminCleanupPreview,
  type AdminOrderItem,
  type AdminOverviewResponse,
  type AdminPlanItem,
  type AdminRedeemCodeItem,
  type AdminSubscriptionItem,
  type AdminUserItem,
  fetchAdminAuditLogs,
  fetchAdminCleanupPreview,
  fetchAdminOrders,
  fetchAdminOverview,
  fetchAdminPlans,
  fetchAdminRedeemCodes,
  fetchAdminSubscriptions,
  fetchAdminUsers,
  updateAdminAppSetting,
} from '@/utils/adminApi'
import { formatOrderStatusLabel } from '@/utils/paymentApi'
import { formatDateTime, isSuperAdmin } from '@/utils/supabaseAuth'
import { useAtomValue, useSetAtom } from 'jotai'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import IconAlertCircle from '~icons/tabler/alert-circle'
import IconCheck from '~icons/tabler/check'
import IconCreditCard from '~icons/tabler/credit-card'
import IconCrown from '~icons/tabler/crown'
import IconHistory from '~icons/tabler/history'
import IconLayoutDashboard from '~icons/tabler/layout-dashboard'
import IconLock from '~icons/tabler/lock'
import IconReceipt from '~icons/tabler/receipt'
import IconRefresh from '~icons/tabler/refresh'
import IconShieldCheck from '~icons/tabler/shield-check'
import IconTicket from '~icons/tabler/ticket'
import IconTrash from '~icons/tabler/trash'
import IconUsers from '~icons/tabler/users'

export default function AdminPage() {
  const session = useAtomValue(businessSessionAtom)
  const authHydrated = useAtomValue(authHydratedAtom)
  const setFeatureFlags = useSetAtom(appFeatureFlagsAtom)
  const isAdmin = isSuperAdmin(session)
  const [isTogglingDictTiering, setIsTogglingDictTiering] = useState(false)

  const [activeTab, setActiveTab] = useState<AdminTab>('overview')
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [isRefreshing, setIsRefreshing] = useState(false)

  // Overview state
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null)

  // Users state
  const [users, setUsers] = useState<AdminUserItem[]>([])
  const [usersTotal, setUsersTotal] = useState(0)
  const [userSearch, setUserSearch] = useState('')
  const [userFilter, setUserFilter] = useState<'all' | 'pro' | 'free' | 'admin'>('all')
  const [roleColumnMissing, setRoleColumnMissing] = useState(false)

  // Subscriptions state
  const [subscriptions, setSubscriptions] = useState<AdminSubscriptionItem[]>([])
  const [subscriptionsTotal, setSubscriptionsTotal] = useState(0)
  const [subSearch, setSubSearch] = useState('')
  const [subStatusFilter, setSubStatusFilter] = useState<'all' | 'active' | 'expired' | 'revoked'>('all')

  // Orders state
  const [orders, setOrders] = useState<AdminOrderItem[]>([])
  const [ordersTotal, setOrdersTotal] = useState(0)
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | 'pending' | 'paid' | 'closed' | 'failed'>('all')
  const [orderSearch, setOrderSearch] = useState('')
  const [orderMockOnly, setOrderMockOnly] = useState(false)

  // Plans state
  const [plans, setPlans] = useState<AdminPlanItem[]>([])
  const [buyUrlMissing, setBuyUrlMissing] = useState(false)
  const [planDrafts, setPlanDrafts] = useState<
    Record<string, { name: string; priceCny: string; durationDays: string; isActive: boolean; buyUrl: string }>
  >({})

  // Redeem codes state
  const [redeemCodes, setRedeemCodes] = useState<AdminRedeemCodeItem[]>([])
  const [redeemCounts, setRedeemCounts] = useState({ unused: 0, used: 0, revoked: 0 })
  const [redeemTableMissing, setRedeemTableMissing] = useState(false)
  const [redeemStatusFilter, setRedeemStatusFilter] = useState<'all' | 'unused' | 'used' | 'revoked'>('all')
  const [redeemSearch, setRedeemSearch] = useState('')

  // Cleanup preview state
  const [cleanupPreview, setCleanupPreview] = useState<AdminCleanupPreview | null>(null)

  // Audit logs state
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogItem[]>([])
  const [auditTableMissing, setAuditTableMissing] = useState(false)

  const notify = useCallback((type: 'success' | 'error', text: string) => {
    setBanner({ type, text })
  }, [])

  const loadOverview = useCallback(async () => {
    const res = await fetchAdminOverview()
    setOverview(res)
    setCleanupPreview(res.cleanupSummary)
    setAuditTableMissing(Boolean(res.auditTableMissing))
    if (res.appSettings) {
      setFeatureFlags({ dictTieringEnabled: res.appSettings.dictTieringEnabled })
    }
  }, [setFeatureFlags])

  const onToggleDictTiering = useCallback(async () => {
    const current = overview?.appSettings?.dictTieringEnabled ?? true
    const nextValue = !current
    setIsTogglingDictTiering(true)
    try {
      const res = await updateAdminAppSetting('dict_tiering_enabled', nextValue)
      setFeatureFlags({ dictTieringEnabled: res.dictTieringEnabled })
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              appSettings: {
                dictTieringEnabled: res.dictTieringEnabled,
                updatedAt: res.updatedAt,
                settingsTableMissing: false,
              },
            }
          : prev,
      )
      notify(
        'success',
        res.dictTieringEnabled
          ? '已开启「词库分层 + 首章免费试练」，仅 15 本核心词库全本免费，其余词库首章免费试练。'
          : '已关闭「词库分层 + 首章免费试练」，所有词库及全部章节已对全部用户免费开放。',
      )
    } catch (err) {
      notify('error', err instanceof Error ? err.message : '切换功能开关失败，请稍后重试。')
    } finally {
      setIsTogglingDictTiering(false)
    }
  }, [notify, overview?.appSettings?.dictTieringEnabled, setFeatureFlags])

  const loadUsers = useCallback(async () => {
    const res = await fetchAdminUsers({ search: userSearch, filter: userFilter, page: 1, pageSize: 50 })
    setUsers(res.items)
    setUsersTotal(res.total)
    setRoleColumnMissing(Boolean(res.roleColumnMissing))
  }, [userFilter, userSearch])

  const loadSubscriptions = useCallback(async () => {
    const res = await fetchAdminSubscriptions({ search: subSearch, status: subStatusFilter, page: 1, pageSize: 50 })
    setSubscriptions(res.items)
    setSubscriptionsTotal(res.total)
  }, [subSearch, subStatusFilter])

  const loadOrders = useCallback(async () => {
    const res = await fetchAdminOrders({ status: orderStatusFilter, search: orderSearch, mockOnly: orderMockOnly, page: 1, pageSize: 50 })
    setOrders(res.items)
    setOrdersTotal(res.total)
  }, [orderMockOnly, orderSearch, orderStatusFilter])

  const loadPlans = useCallback(async () => {
    const res = await fetchAdminPlans()
    setPlans(res.items)
    setBuyUrlMissing(Boolean(res.buyUrlMissing))
    setPlanDrafts(
      Object.fromEntries(
        res.items.map((p) => [
          p.id,
          {
            name: p.name,
            priceCny: String(p.priceCny),
            durationDays: String(p.durationDays),
            isActive: p.isActive,
            buyUrl: p.buyUrl ?? '',
          },
        ]),
      ),
    )
  }, [])

  const loadRedeemCodes = useCallback(async () => {
    const [codesRes] = await Promise.all([
      fetchAdminRedeemCodes({ status: redeemStatusFilter, search: redeemSearch, limit: 200 }),
      loadPlans(),
    ])
    setRedeemCodes(codesRes.items)
    setRedeemCounts(codesRes.counts)
    setRedeemTableMissing(Boolean(codesRes.redeemTableMissing))
  }, [loadPlans, redeemSearch, redeemStatusFilter])

  const loadCleanupPreview = useCallback(async () => {
    const res = await fetchAdminCleanupPreview()
    setCleanupPreview(res.preview)
  }, [])

  const loadAuditLogs = useCallback(async () => {
    const res = await fetchAdminAuditLogs(100)
    setAuditLogs(res.items)
    setAuditTableMissing(Boolean(res.auditTableMissing))
  }, [])

  const refreshActiveTab = useCallback(
    async (tab: AdminTab) => {
      if (!isAdmin) return
      setIsRefreshing(true)
      try {
        if (tab === 'overview') await loadOverview()
        else if (tab === 'users') await loadUsers()
        else if (tab === 'subscriptions') await loadSubscriptions()
        else if (tab === 'orders') await loadOrders()
        else if (tab === 'plans') await loadPlans()
        else if (tab === 'redeem') await loadRedeemCodes()
        else if (tab === 'cleanup') await loadCleanupPreview()
        else if (tab === 'logs') await loadAuditLogs()
      } catch (err) {
        notify('error', err instanceof Error ? err.message : '数据加载失败，请稍后重试。')
      } finally {
        setIsRefreshing(false)
      }
    },
    [
      isAdmin,
      loadAuditLogs,
      loadCleanupPreview,
      loadOrders,
      loadOverview,
      loadPlans,
      loadRedeemCodes,
      loadSubscriptions,
      loadUsers,
      notify,
    ],
  )

  useEffect(() => {
    if (!isAdmin) return
    void refreshActiveTab(activeTab)
  }, [activeTab, isAdmin, refreshActiveTab])

  if (!authHydrated) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-zinc-200 border-t-orange-600 dark:border-zinc-800 dark:border-t-orange-500" />
          <p className="text-xs text-zinc-500 dark:text-zinc-400">正在校验管理权限...</p>
        </div>
      </div>
    )
  }

  if (!session?.userId) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-7 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
            <IconLock className="h-5 w-5" />
          </div>
          <h1 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">请先登录超管账号</h1>
          <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">运营管理后台仅限已授权的超级管理员访问。</p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <Button asChild>
              <Link to="/login?redirect=/admin">前往登录</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/">返回首页</Link>
            </Button>
          </div>
        </div>
      </div>
    )
  }

  if (!isAdmin) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-7 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400">
            <IconShieldCheck className="h-5 w-5" />
          </div>
          <h1 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">403 · 无管理权限</h1>
          <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
            当前账号 <span className="font-mono text-zinc-700 dark:text-zinc-300">{session.email}</span> 不是超级管理员，无法访问后台。
          </p>
          <div className="mt-6 flex justify-center">
            <Button asChild variant="outline">
              <Link to="/">返回打字练习</Link>
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const tabs: Array<{ id: AdminTab; label: string; icon: typeof IconLayoutDashboard }> = [
    { id: 'overview', label: '总览', icon: IconLayoutDashboard },
    { id: 'users', label: '用户与会员', icon: IconUsers },
    { id: 'subscriptions', label: '订阅明细', icon: IconCrown },
    { id: 'orders', label: '订单流水', icon: IconReceipt },
    { id: 'plans', label: '套餐定价', icon: IconCreditCard },
    { id: 'redeem', label: '兑换码', icon: IconTicket },
    { id: 'cleanup', label: '数据清理', icon: IconTrash },
    { id: 'logs', label: '操作日志', icon: IconHistory },
  ]

  const dirtyCount = (overview?.metrics.mockOrdersCount ?? 0) + (overview?.metrics.failedOrClosedOrdersCount ?? 0)
  const maxTrendRevenue = Math.max(1, ...(overview?.dailyTrend ?? []).map((d) => d.revenueCny))

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Header */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-[var(--kf-border)] bg-[var(--kf-surface)] px-6 py-4">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950">
            <IconShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50">运营管理后台</h1>
              <span className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white dark:bg-zinc-100 dark:text-zinc-950">
                SUPER ADMIN
              </span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">管理员：{session.email}</p>
          </div>
        </div>

        <Button variant="outline" size="sm" onClick={() => void refreshActiveTab(activeTab)} disabled={isRefreshing}>
          <IconRefresh className={`mr-1.5 h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          刷新数据
        </Button>
      </header>

      {/* Tabs */}
      <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-[var(--kf-border)] bg-[var(--kf-sidebar)] px-6">
        {tabs.map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative flex shrink-0 items-center gap-1.5 px-3 py-3 text-[13px] font-medium transition-colors ${
                active ? 'text-zinc-950 dark:text-zinc-50' : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? 'text-orange-600 dark:text-orange-400' : ''}`} />
              {tab.label}
              {tab.id === 'cleanup' && dirtyCount > 0 && (
                <span className="bg-violet-500/15 rounded px-1.5 py-px font-mono text-[10px] font-bold text-violet-700 dark:text-violet-300">
                  {dirtyCount}
                </span>
              )}
              {active && <span className="absolute bottom-0 left-2 right-2 h-[2px] rounded-full bg-orange-600 dark:bg-orange-500" />}
            </button>
          )
        })}
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-6xl space-y-5">
          {banner && (
            <div
              className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-sm ${
                banner.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300'
              }`}
            >
              <div className="flex items-center gap-2">
                {banner.type === 'success' ? <IconCheck className="h-4 w-4 shrink-0" /> : <IconAlertCircle className="h-4 w-4 shrink-0" />}
                <span>{banner.text}</span>
              </div>
              <button type="button" onClick={() => setBanner(null)} className="text-xs opacity-70 hover:opacity-100">
                关闭
              </button>
            </div>
          )}

          {(roleColumnMissing || auditTableMissing) && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
              检测到数据库尚未完整应用 <span className="font-mono">supabase/migrations/006_super_admin_system.sql</span>
              ，部分角色管理与审计日志功能将在执行迁移后启用。
            </div>
          )}

          {/* TAB: Overview */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {dirtyCount > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-200 bg-violet-50/50 px-4 py-3 text-xs text-violet-900 dark:border-violet-900/60 dark:bg-violet-950/30 dark:text-violet-200">
                  <span>
                    检测到 <strong>{overview?.metrics.mockOrdersCount ?? 0}</strong> 笔模拟测试单（MOCK）与{' '}
                    <strong>{overview?.metrics.failedOrClosedOrdersCount ?? 0}</strong> 笔失败/已关闭订单，可能影响真实营收统计。
                  </span>
                  <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setActiveTab('cleanup')}>
                    前往数据清理
                  </Button>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <MetricCard
                  title="总注册用户"
                  value={overview ? String(overview.metrics.totalUsers) : '—'}
                  sub={overview ? `今日新增 +${overview.metrics.newUsersToday}` : '加载中...'}
                />
                <MetricCard
                  title="有效 PRO 会员"
                  value={overview ? String(overview.metrics.activeSubscribers) : '—'}
                  sub={
                    overview && overview.metrics.totalUsers > 0
                      ? `付费率 ${((overview.metrics.activeSubscribers / overview.metrics.totalUsers) * 100).toFixed(1)}%`
                      : '当前在期订阅用户'
                  }
                />
                <MetricCard
                  title="累计营收（元）"
                  value={overview ? `¥${overview.metrics.totalRevenueCny.toLocaleString('zh-CN')}` : '—'}
                  sub={
                    overview
                      ? `近 30 天 ¥${overview.metrics.revenueLast30DaysCny.toLocaleString('zh-CN')}${
                          overview.metrics.mockOrdersCount > 0 ? ` · 含 ${overview.metrics.mockOrdersCount} 笔模拟单` : ''
                        }`
                      : '加载中...'
                  }
                  accent
                />
                <MetricCard
                  title="已支付订单"
                  value={overview ? String(overview.metrics.paidOrdersCount) : '—'}
                  sub={
                    overview
                      ? `待支付 ${overview.metrics.pendingOrdersCount} · 失败/关闭 ${overview.metrics.failedOrClosedOrdersCount}`
                      : '加载中...'
                  }
                />
              </div>

              {/* Feature Flags Control Card */}
              <section className="rounded-xl border border-[var(--kf-border)] bg-white p-4 dark:bg-zinc-950">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">运营功能开关</h2>
                  <span className="font-mono text-[11px] text-zinc-400">全站实时生效</span>
                </div>

                {overview?.appSettings?.settingsTableMissing && (
                  <div className="mb-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                    <IconAlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      尚未初始化配置表 <code className="font-mono font-semibold">public.app_settings</code>，请先在 Supabase SQL Editor 执行{' '}
                      <code className="font-mono font-semibold">supabase/migrations/009_app_settings.sql</code> 后刷新页面即可切换开关。
                    </span>
                  </div>
                )}

                {(() => {
                  const dictTieringEnabled = overview?.appSettings?.dictTieringEnabled ?? true
                  const tableMissing = Boolean(overview?.appSettings?.settingsTableMissing)
                  const updatedAt = overview?.appSettings?.updatedAt
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[var(--kf-border)] bg-zinc-50/60 px-4 py-3.5 dark:bg-zinc-900/40">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">词库分层 + 首章免费试练</span>
                          <span
                            className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              dictTieringEnabled
                                ? 'bg-orange-500/10 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300'
                                : 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                            }`}
                          >
                            {dictTieringEnabled ? '已开启' : '已关闭 · 全词库免费'}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                          {dictTieringEnabled
                            ? '当前仅 15 本核心词库全本免费，其余词库仅第 1 章免费试练、第 2 章起需 PRO；PRO 会员与超管账号自动解锁全部词库及全部章节。'
                            : '当前已面向所有用户免费开放全部词库及全部章节（不影响文章精读、句子额度、复习等其他 PRO 权益）。'}
                        </p>
                        {updatedAt && (
                          <p className="font-mono text-[10px] text-zinc-400 dark:text-zinc-500">上次更新：{formatDateTime(updatedAt)}</p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                          {isTogglingDictTiering ? '保存中...' : dictTieringEnabled ? '开启中' : '已关闭'}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={dictTieringEnabled}
                          aria-label="切换词库分层与首章免费试练"
                          disabled={isTogglingDictTiering || tableMissing || !overview}
                          onClick={() => void onToggleDictTiering()}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/50 disabled:cursor-not-allowed disabled:opacity-50 ${
                            dictTieringEnabled ? 'bg-orange-600 dark:bg-orange-500' : 'bg-zinc-300 dark:bg-zinc-700'
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                              dictTieringEnabled ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  )
                })()}
              </section>

              {/* 14-day Trend Mini Bar Chart */}
              <section className="rounded-xl border border-[var(--kf-border)] bg-white p-4 dark:bg-zinc-950">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">近 14 天营收趋势</h2>
                  <span className="font-mono text-[11px] text-zinc-400">按支付日期（UTC）</span>
                </div>
                <div className="flex h-28 items-end gap-1.5">
                  {(overview?.dailyTrend ?? []).map((day) => {
                    const heightPct = day.revenueCny > 0 ? Math.max(8, Math.round((day.revenueCny / maxTrendRevenue) * 100)) : 2
                    return (
                      <div key={day.date} className="group flex h-full flex-1 flex-col items-center justify-end gap-1">
                        <div className="relative flex w-full flex-1 items-end justify-center">
                          <div
                            title={`${day.date}：营收 ¥${day.revenueCny} · ${day.paidOrders} 笔支付 · 新增 ${day.newUsers} 人`}
                            style={{ height: `${heightPct}%` }}
                            className={`w-full max-w-[26px] rounded-t transition-colors ${
                              day.revenueCny > 0
                                ? 'bg-orange-600/85 group-hover:bg-orange-600 dark:bg-orange-500/80'
                                : 'bg-zinc-200/80 dark:bg-zinc-800'
                            }`}
                          />
                        </div>
                        <span className="font-mono text-[9px] text-zinc-400">{day.date.slice(5)}</span>
                      </div>
                    )
                  })}
                </div>
              </section>

              <div className="grid gap-6 lg:grid-cols-5">
                <section className="rounded-xl border border-[var(--kf-border)] bg-white dark:bg-zinc-950 lg:col-span-3">
                  <div className="flex items-center justify-between border-b border-[var(--kf-border)] px-4 py-3">
                    <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">最近订单</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('orders')}
                      className="text-xs font-medium text-orange-600 hover:underline dark:text-orange-400"
                    >
                      查看全部
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[var(--kf-border)] bg-zinc-50/70 text-zinc-500 dark:bg-zinc-900/40 dark:text-zinc-400">
                        <tr>
                          <th className="px-4 py-2.5 font-medium">订单号 / 用户</th>
                          <th className="px-4 py-2.5 font-medium">套餐</th>
                          <th className="px-4 py-2.5 font-medium">金额</th>
                          <th className="px-4 py-2.5 font-medium">状态</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--kf-border)]">
                        {(overview?.recentOrders ?? []).length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-4 py-8 text-center text-zinc-400">
                              暂无订单数据
                            </td>
                          </tr>
                        ) : (
                          (overview?.recentOrders ?? []).map((order) => (
                            <tr key={order.id}>
                              <td className="px-4 py-2.5">
                                <div className="flex items-center gap-1.5 font-mono text-[11px] font-medium text-zinc-900 dark:text-zinc-100">
                                  <span>{order.orderNo}</span>
                                  {order.isMock && (
                                    <span className="rounded bg-violet-500/10 px-1 py-px text-[9px] font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                                      MOCK
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">{order.userEmail || order.userId}</div>
                              </td>
                              <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-300">{order.planName}</td>
                              <td className="px-4 py-2.5 font-mono font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                                ¥{order.amount}
                              </td>
                              <td className="px-4 py-2.5">
                                <span
                                  className={`inline-flex rounded px-1.5 py-0.5 text-[11px] font-medium ${
                                    ORDER_STATUS_BADGE[order.status] ?? ORDER_STATUS_BADGE.closed
                                  }`}
                                >
                                  {formatOrderStatusLabel(order.status)}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="rounded-xl border border-[var(--kf-border)] bg-white dark:bg-zinc-950 lg:col-span-2">
                  <div className="flex items-center justify-between border-b border-[var(--kf-border)] px-4 py-3">
                    <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">最近操作</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('logs')}
                      className="text-xs font-medium text-orange-600 hover:underline dark:text-orange-400"
                    >
                      日志
                    </button>
                  </div>
                  <div className="divide-y divide-[var(--kf-border)]">
                    {(overview?.recentAuditLogs ?? []).length === 0 ? (
                      <div className="px-4 py-8 text-center text-xs text-zinc-400">暂无管理员操作记录</div>
                    ) : (
                      (overview?.recentAuditLogs ?? []).slice(0, 6).map((log) => (
                        <div key={log.id} className="px-4 py-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                              {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                            </span>
                            <span className="font-mono text-[10px] text-zinc-400">{formatDateTime(log.createdAt)}</span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-zinc-500 dark:text-zinc-400">{formatAuditDetails(log.details)}</p>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </div>
            </div>
          )}

          {activeTab === 'users' && (
            <UsersTab
              currentAdminUserId={session.userId}
              users={users}
              total={usersTotal}
              userSearch={userSearch}
              userFilter={userFilter}
              roleColumnMissing={roleColumnMissing}
              onSearchChange={setUserSearch}
              onFilterChange={setUserFilter}
              onSubmitSearch={() => void refreshActiveTab('users')}
              onReload={async () => {
                await Promise.all([loadUsers(), loadOverview().catch(() => undefined)])
              }}
              onNotify={notify}
            />
          )}

          {activeTab === 'subscriptions' && (
            <SubscriptionsTab
              items={subscriptions}
              total={subscriptionsTotal}
              search={subSearch}
              statusFilter={subStatusFilter}
              onSearchChange={setSubSearch}
              onStatusFilterChange={setSubStatusFilter}
              onSubmitSearch={() => void refreshActiveTab('subscriptions')}
              onReload={async () => {
                await Promise.all([loadSubscriptions(), loadOverview().catch(() => undefined)])
              }}
              onNotify={notify}
            />
          )}

          {activeTab === 'orders' && (
            <OrdersTab
              orders={orders}
              total={ordersTotal}
              orderSearch={orderSearch}
              orderStatusFilter={orderStatusFilter}
              mockOnly={orderMockOnly}
              onSearchChange={setOrderSearch}
              onStatusFilterChange={setOrderStatusFilter}
              onMockOnlyChange={setOrderMockOnly}
              onSubmitSearch={() => void refreshActiveTab('orders')}
              onReload={async () => {
                await Promise.all([loadOrders(), loadOverview().catch(() => undefined)])
              }}
              onNotify={notify}
            />
          )}

          {activeTab === 'plans' && (
            <PlansTab
              plans={plans}
              planDrafts={planDrafts}
              buyUrlMissing={buyUrlMissing}
              onDraftChange={(planId, next) => setPlanDrafts((prev) => ({ ...prev, [planId]: next }))}
              onReload={loadPlans}
              onNotify={notify}
            />
          )}

          {activeTab === 'redeem' && (
            <RedeemCodesTab
              plans={plans}
              items={redeemCodes}
              counts={redeemCounts}
              redeemTableMissing={redeemTableMissing}
              statusFilter={redeemStatusFilter}
              search={redeemSearch}
              onStatusFilterChange={setRedeemStatusFilter}
              onSearchChange={setRedeemSearch}
              onSubmitSearch={() => void refreshActiveTab('redeem')}
              onReload={loadRedeemCodes}
              onNotify={notify}
            />
          )}

          {activeTab === 'cleanup' && (
            <CleanupTab
              preview={cleanupPreview}
              onUpdated={setCleanupPreview}
              onReloadOverview={() => loadOverview().catch(() => undefined)}
              onNotify={notify}
            />
          )}

          {activeTab === 'logs' && <AuditLogsTab logs={auditLogs} auditTableMissing={auditTableMissing} />}
        </div>
      </div>
    </div>
  )
}

function MetricCard({ title, value, sub, accent = false }: { title: string; value: string; sub: string; accent?: boolean }) {
  return (
    <div className="rounded-xl border border-[var(--kf-border)] bg-white p-4 dark:bg-zinc-950">
      <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{title}</div>
      <div
        className={`mt-2 font-mono text-2xl font-bold tabular-nums tracking-tight ${
          accent ? 'text-orange-600 dark:text-orange-400' : 'text-zinc-950 dark:text-zinc-50'
        }`}
      >
        {value}
      </div>
      <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">{sub}</div>
    </div>
  )
}
