import { Button } from '@/components/ui/button'
import { businessSessionAtom } from '@/store/businessAtom'
import { formatOrderStatusLabel, queryAlipayOrderStatus } from '@/utils/paymentApi'
import { formatDateTime, isSupabaseConfigured } from '@/utils/supabaseAuth'
import { useAtom } from 'jotai'
import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import IconAlertCircle from '~icons/tabler/alert-circle'
import IconCheck from '~icons/tabler/check'
import IconClock from '~icons/tabler/clock'

type VerifyState = 'loading' | 'verified' | 'unverified'

export default function PaymentResultPage() {
  const [searchParams] = useSearchParams()
  const [session, setSession] = useAtom(businessSessionAtom)
  const queryStatus = searchParams.get('status') || 'unknown'
  const orderNo = searchParams.get('orderNo') || ''
  const queryPlan = searchParams.get('plan') || '-'
  const queryExpiresAt = searchParams.get('expiresAt')

  const [verifyState, setVerifyState] = useState<VerifyState>(orderNo && isSupabaseConfigured() ? 'loading' : 'unverified')
  const [orderStatus, setOrderStatus] = useState<string>(queryStatus === 'success' ? 'pending' : queryStatus)
  const [planCode, setPlanCode] = useState<string>(queryPlan)
  const [amount, setAmount] = useState<number | null>(null)
  const [expiresAt, setExpiresAt] = useState<string | null>(queryExpiresAt)
  const [paidAt, setPaidAt] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [isRefreshing, setIsRefreshing] = useState(false)

  const verifyOrder = useCallback(
    async (manual = false) => {
      if (!orderNo) {
        setVerifyState('unverified')
        return
      }
      if (!isSupabaseConfigured() || !session?.userId) {
        setVerifyState('unverified')
        setError(session?.userId ? 'Supabase 未配置，无法核验订单状态。' : '请先登录后核验真实订单状态。')
        return
      }

      try {
        if (manual) {
          setIsRefreshing(true)
        } else {
          setVerifyState('loading')
        }
        setError('')
        const data = await queryAlipayOrderStatus(orderNo)
        setOrderStatus(data.orderStatus)
        setAmount(data.amount)
        if (data.planCode) {
          setPlanCode(data.planCode)
        }
        if (data.paidAt) {
          setPaidAt(data.paidAt)
        }
        if (data.premiumExpiresAt) {
          setExpiresAt(data.premiumExpiresAt)
          setSession((previous) => {
            if (!previous) {
              return previous
            }
            return { ...previous, premiumExpiresAt: data.premiumExpiresAt ?? previous.premiumExpiresAt }
          })
        }
        setVerifyState('verified')
      } catch (err) {
        setError(err instanceof Error ? err.message : '订单状态核验失败。')
        setVerifyState('unverified')
      } finally {
        setIsRefreshing(false)
      }
    },
    [orderNo, session?.userId, setSession],
  )

  useEffect(() => {
    void verifyOrder(false)
  }, [verifyOrder])

  const isPaid = verifyState === 'verified' && orderStatus === 'paid'
  const isPending = orderStatus === 'pending'

  return (
    <main className="flex min-h-[100dvh] w-full items-center justify-center bg-[var(--kf-canvas)] px-4 py-12 text-[var(--kf-text)]">
      <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-7 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        {verifyState === 'loading' ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-zinc-200 border-t-orange-600 dark:border-zinc-800 dark:border-t-orange-500" />
            <p className="text-xs text-zinc-500 dark:text-zinc-400">正在向后端核验订单状态...</p>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3">
              {isPaid ? (
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <IconCheck className="h-5 w-5" />
                </span>
              ) : isPending ? (
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-orange-500/10 text-orange-600 dark:text-orange-400">
                  <IconClock className="h-5 w-5" />
                </span>
              ) : (
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                  <IconAlertCircle className="h-5 w-5" />
                </span>
              )}
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
                  {isPaid ? '支付成功' : isPending ? '等待支付确认' : '支付结果'}
                </h1>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {verifyState === 'verified' ? '已与服务器同步真实订单状态' : '当前为未核验状态，请登录或刷新确认'}
                </p>
              </div>
            </div>

            {error ? (
              <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                {error}
              </p>
            ) : null}

            <div className="mt-5 space-y-2.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 text-xs dark:border-zinc-800 dark:bg-zinc-900/50">
              <div className="flex justify-between">
                <span className="text-zinc-500 dark:text-zinc-400">订单状态</span>
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">{formatOrderStatusLabel(orderStatus)}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="shrink-0 text-zinc-500 dark:text-zinc-400">订单号</span>
                <span className="truncate font-mono text-zinc-900 dark:text-zinc-100">{orderNo || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500 dark:text-zinc-400">套餐</span>
                <span className="font-mono text-zinc-900 dark:text-zinc-100">{planCode}</span>
              </div>
              {amount !== null ? (
                <div className="flex justify-between">
                  <span className="text-zinc-500 dark:text-zinc-400">金额</span>
                  <span className="font-mono text-zinc-900 dark:text-zinc-100">¥{amount}</span>
                </div>
              ) : null}
              {paidAt ? (
                <div className="flex justify-between">
                  <span className="text-zinc-500 dark:text-zinc-400">支付时间</span>
                  <span className="font-mono text-zinc-900 dark:text-zinc-100">{formatDateTime(paidAt)}</span>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-zinc-200 pt-2.5 dark:border-zinc-800">
                <span className="text-zinc-500 dark:text-zinc-400">会员到期</span>
                <span className="font-mono text-zinc-900 dark:text-zinc-100">{formatDateTime(expiresAt)}</span>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              {orderNo && isPending && session?.userId ? (
                <div className="flex gap-2.5">
                  <Button className="flex-1" onClick={() => verifyOrder(true)} disabled={isRefreshing}>
                    {isRefreshing ? '查询中...' : '刷新支付状态'}
                  </Button>
                  <Button asChild variant="outline" className="flex-1">
                    <Link
                      to={`/payment?plan=${encodeURIComponent(planCode === '-' ? 'monthly' : planCode)}&orderNo=${encodeURIComponent(
                        orderNo,
                      )}`}
                    >
                      继续支付
                    </Link>
                  </Button>
                </div>
              ) : null}
              <div className="flex gap-2.5">
                <Button asChild variant={isPending ? 'outline' : 'default'} className="flex-1">
                  <Link to="/go-premium">返回会员中心</Link>
                </Button>
                <Button asChild variant="outline" className="flex-1">
                  <Link to="/">返回首页</Link>
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </main>
  )
}
