import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { PaymentCheckout } from '@/pages/Payment'
import { businessSessionAtom } from '@/store/businessAtom'
import {
  FALLBACK_PLANS,
  type OrderHistoryItem,
  type PlanMeta,
  fetchActivePlans,
  fetchUserOrders,
  formatOrderStatusLabel,
  getPlanByCode,
} from '@/utils/paymentApi'
import { fetchLatestPremiumExpiresAt, formatDate, formatDateTime, getPremiumRemainingDays, isPremiumActive } from '@/utils/supabaseAuth'
import { useAtom } from 'jotai'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import IconCheck from '~icons/tabler/check'
import IconRefresh from '~icons/tabler/refresh'

function getOrderBadgeClass(status: string) {
  if (status === 'paid') return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
  if (status === 'pending') return 'bg-orange-500/10 text-orange-700 dark:text-orange-300'
  if (status === 'failed') return 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
  return 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
}

export default function PremiumPage() {
  const [session, setSession] = useAtom(businessSessionAtom)
  const navigate = useNavigate()
  const loginPath = '/login?redirect=%2Fgo-premium'
  const [plans, setPlans] = useState<PlanMeta[]>(FALLBACK_PLANS)
  const [selectedPlanCode, setSelectedPlanCode] = useState<string>('quarterly')
  const [resumeOrder, setResumeOrder] = useState<{
    orderNo: string
    qrCode?: string | null
    expiresAt?: string | null
    planCode?: string
  } | null>(null)
  const [isPayDialogOpen, setIsPayDialogOpen] = useState(false)
  const [paySuccessMessage, setPaySuccessMessage] = useState('')
  const [orders, setOrders] = useState<OrderHistoryItem[]>([])
  const [isLoadingOrders, setIsLoadingOrders] = useState(false)
  const [isRefreshingStatus, setIsRefreshingStatus] = useState(false)

  const selectedPlan = useMemo(() => getPlanByCode(plans, selectedPlanCode), [plans, selectedPlanCode])
  const premiumActive = isPremiumActive(session?.premiumExpiresAt)
  const remainingDays = getPremiumRemainingDays(session?.premiumExpiresAt)

  useEffect(() => {
    let mounted = true
    void fetchActivePlans().then((rows) => {
      if (mounted) {
        setPlans(rows)
      }
    })
    return () => {
      mounted = false
    }
  }, [])

  const loadOrders = useCallback(async () => {
    if (!session?.userId) {
      setOrders([])
      return
    }
    setIsLoadingOrders(true)
    try {
      const data = await fetchUserOrders(session.userId)
      setOrders(data)
    } finally {
      setIsLoadingOrders(false)
    }
  }, [session?.userId])

  useEffect(() => {
    void loadOrders()
  }, [loadOrders])

  const onRefreshMembership = async () => {
    if (!session?.userId) {
      return
    }
    setIsRefreshingStatus(true)
    try {
      const [latestExpire] = await Promise.all([fetchLatestPremiumExpiresAt(session.userId), loadOrders()])
      if (latestExpire) {
        setSession((previous) => (previous ? { ...previous, premiumExpiresAt: latestExpire } : previous))
      }
    } finally {
      setIsRefreshingStatus(false)
    }
  }

  const openPayDialog = (planCode: string) => {
    if (!session) {
      navigate(loginPath)
      return
    }
    setResumeOrder(null)
    setSelectedPlanCode(planCode)
    setPaySuccessMessage('')
    setIsPayDialogOpen(true)
  }

  const openResumeOrderDialog = (order: OrderHistoryItem) => {
    setSelectedPlanCode(order.planCode || 'monthly')
    setResumeOrder({
      orderNo: order.orderNo,
      qrCode: order.qrCode,
      expiresAt: order.expiresAt,
      planCode: order.planCode,
    })
    setPaySuccessMessage('')
    setIsPayDialogOpen(true)
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-[var(--kf-border)] px-6 py-4">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">会员中心</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">解锁完整练习功能、进度统计与长期学习数据</p>
        </div>
      </div>

      <main className="flex-1 overflow-auto p-6 md:p-8">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
          <div className="max-w-xl">
            <h2 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">选择适合你的会员套餐</h2>
            <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">按你的练习周期灵活选择，开通后立即生效。</p>
          </div>

          {session ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 px-4 py-3 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-300">
              <div className="flex flex-wrap items-center gap-2.5">
                <span>
                  当前账号：<strong className="font-semibold text-zinc-900 dark:text-zinc-100">{session.displayName}</strong>（
                  {session.email}）
                </span>
                {premiumActive ? (
                  <span className="rounded-md bg-orange-600/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-orange-700 dark:bg-orange-500/20 dark:text-orange-300">
                    PRO 生效中 · 剩余 {remainingDays} 天
                  </span>
                ) : (
                  <span className="rounded-md bg-zinc-200/80 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                    {session.premiumExpiresAt ? '会员已过期' : '未开通'}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-zinc-500 dark:text-zinc-400">到期：{formatDate(session.premiumExpiresAt)}</span>
                <button
                  type="button"
                  onClick={onRefreshMembership}
                  disabled={isRefreshingStatus}
                  className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <IconRefresh className={`h-3 w-3 ${isRefreshingStatus ? 'animate-spin' : ''}`} />
                  刷新状态
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-orange-200 bg-orange-50/70 px-4 py-3 text-xs text-orange-800 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-200">
              购买前请先{' '}
              <Link className="font-semibold underline underline-offset-2" to={loginPath}>
                登录账号
              </Link>
              。
            </div>
          )}

          {paySuccessMessage ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
              {paySuccessMessage}
            </div>
          ) : null}

          <div className="grid gap-5 md:grid-cols-3">
            {plans.map((plan) => {
              const isRecommended = Boolean(plan.badge)
              return (
                <section
                  className={`relative flex flex-col justify-between rounded-xl border p-6 transition-colors ${
                    isRecommended
                      ? 'border-2 border-zinc-900 bg-white dark:border-zinc-100 dark:bg-zinc-900/60'
                      : 'border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/30 dark:hover:border-zinc-700'
                  }`}
                  key={plan.code}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{plan.subtitle}</p>
                      {plan.badge && (
                        <span className="rounded-md bg-orange-600 px-2 py-0.5 text-[10px] font-semibold text-white dark:bg-orange-500 dark:text-zinc-950">
                          {plan.badge}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 text-lg font-semibold text-zinc-950 dark:text-zinc-50">{plan.name}</h3>
                    <div className="mt-4">
                      <div className="flex items-baseline gap-1.5 whitespace-nowrap">
                        <span className="font-mono text-3xl font-bold tabular-nums text-zinc-950 dark:text-zinc-50">¥{plan.price}</span>
                        <span className="whitespace-nowrap font-mono text-xs text-zinc-500 dark:text-zinc-400">/ {plan.days} 天</span>
                      </div>
                      <p className="mt-1 font-mono text-xs text-zinc-400 line-through dark:text-zinc-500">原价 ¥{plan.originalPrice}</p>
                    </div>

                    <p className="mt-3 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{plan.description}</p>

                    <ul className="mt-5 space-y-2.5 border-t border-zinc-200/80 pt-5 dark:border-zinc-800">
                      {plan.features.map((feature) => (
                        <li className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300" key={feature}>
                          <IconCheck className="h-3.5 w-3.5 shrink-0 text-orange-600 dark:text-orange-400" />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Button variant={isRecommended ? 'default' : 'outline'} className="mt-6 w-full" onClick={() => openPayDialog(plan.code)}>
                    {premiumActive ? '立即续费' : '立即开通'}
                  </Button>
                </section>
              )
            })}
          </div>

          {session ? (
            <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950/60">
              <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50/70 px-5 py-3 dark:border-zinc-800 dark:bg-zinc-900/50">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">我的订单</h3>
                <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">{orders.length} 笔</span>
              </div>

              {isLoadingOrders ? (
                <div className="px-5 py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">正在加载订单记录...</div>
              ) : orders.length === 0 ? (
                <div className="px-5 py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">暂无订单记录</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-zinc-200/80 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                      <tr>
                        <th className="px-5 py-2.5">订单号</th>
                        <th className="px-4 py-2.5">套餐</th>
                        <th className="px-4 py-2.5">金额</th>
                        <th className="px-4 py-2.5">状态</th>
                        <th className="px-4 py-2.5">下单时间</th>
                        <th className="px-5 py-2.5 text-right">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
                      {orders.map((order) => (
                        <tr key={order.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-900/40">
                          <td className="px-5 py-3 font-mono text-zinc-700 dark:text-zinc-300">{order.orderNo}</td>
                          <td className="px-4 py-3 text-zinc-900 dark:text-zinc-100">{order.planName}</td>
                          <td className="px-4 py-3 font-mono font-medium tabular-nums text-zinc-900 dark:text-zinc-100">¥{order.amount}</td>
                          <td className="px-4 py-3">
                            <span className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${getOrderBadgeClass(order.status)}`}>
                              {formatOrderStatusLabel(order.status)}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-zinc-500 dark:text-zinc-400">{formatDateTime(order.createdAt)}</td>
                          <td className="px-5 py-3 text-right">
                            {order.status === 'pending' ? (
                              <button
                                type="button"
                                onClick={() => openResumeOrderDialog(order)}
                                className="font-medium text-orange-600 hover:underline dark:text-orange-400"
                              >
                                继续支付
                              </button>
                            ) : (
                              <span className="text-zinc-400">-</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ) : null}
        </div>
      </main>

      <Dialog open={isPayDialogOpen} onOpenChange={setIsPayDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>支付宝开通会员</DialogTitle>
            <DialogDescription>
              当前套餐：{selectedPlan.name}（{selectedPlan.days} 天，¥{selectedPlan.price}）
            </DialogDescription>
          </DialogHeader>
          <PaymentCheckout
            embedded
            showBackLink={false}
            navigateOnPaid={false}
            plans={plans}
            planCode={selectedPlan.code}
            initialOrder={resumeOrder}
            onOrderChanged={() => {
              void loadOrders()
            }}
            onPaid={(result) => {
              setIsPayDialogOpen(false)
              setPaySuccessMessage(
                `支付成功，订单 ${result.orderNo} 已完成。会员到期：${formatDate(result.premiumExpiresAt ?? session?.premiumExpiresAt)}`,
              )
              void loadOrders()
            }}
            onRequireLogin={() => {
              setIsPayDialogOpen(false)
              navigate(loginPath)
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}
