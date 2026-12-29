import { QrCodeCanvas } from '@/components/QrCodeCanvas'
import { Button } from '@/components/ui/button'
import { businessSessionAtom } from '@/store/businessAtom'
import {
  FALLBACK_PLANS,
  type PlanMeta,
  cancelAlipayOrder,
  createAlipayOrder,
  fetchActivePlans,
  formatOrderStatusLabel,
  getPlanByCode,
  queryAlipayOrderStatus,
} from '@/utils/paymentApi'
import { isSupabaseConfigured } from '@/utils/supabaseAuth'
import { cn } from '@/utils/ui'
import { useAtom } from 'jotai'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'

type PaidResult = {
  orderNo: string
  planCode: string
  premiumExpiresAt?: string | null
}

type InitialOrder = {
  orderNo: string
  qrCode?: string | null
  expiresAt?: string | null
  planCode?: string
}

type PaymentCheckoutProps = {
  planCode: string
  plans?: PlanMeta[]
  initialOrder?: InitialOrder | null
  embedded?: boolean
  showBackLink?: boolean
  navigateOnPaid?: boolean
  className?: string
  onPaid?: (result: PaidResult) => void
  onOrderChanged?: () => void
  onRequireLogin?: () => void
}

type LocalOrderStatus = 'idle' | 'pending' | 'paid' | 'closed' | 'failed' | 'expired'

function formatCountdown(seconds: number) {
  const clamped = Math.max(0, seconds)
  const mins = Math.floor(clamped / 60)
  const secs = clamped % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

function getStatusBadgeClass(status: LocalOrderStatus) {
  if (status === 'paid') {
    return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
  }
  if (status === 'pending') {
    return 'bg-orange-500/10 text-orange-700 dark:text-orange-300'
  }
  if (status === 'failed' || status === 'expired') {
    return 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
  }
  return 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
}

export function PaymentCheckout({
  planCode,
  plans: externalPlans,
  initialOrder = null,
  embedded = false,
  showBackLink = true,
  navigateOnPaid = true,
  className,
  onPaid,
  onOrderChanged,
  onRequireLogin,
}: PaymentCheckoutProps) {
  const [session, setSession] = useAtom(businessSessionAtom)
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const [loadedPlans, setLoadedPlans] = useState<PlanMeta[]>(externalPlans ?? FALLBACK_PLANS)

  useEffect(() => {
    if (externalPlans && externalPlans.length > 0) {
      setLoadedPlans(externalPlans)
      return
    }
    let mounted = true
    void fetchActivePlans().then((rows) => {
      if (mounted) {
        setLoadedPlans(rows)
      }
    })
    return () => {
      mounted = false
    }
  }, [externalPlans])

  const plan = useMemo(() => getPlanByCode(loadedPlans, planCode), [loadedPlans, planCode])
  const loginRedirectPath = `/login?redirect=${encodeURIComponent(`${pathname}${search}` || '/go-premium')}`

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isChecking, setIsChecking] = useState(false)
  const [isCancelling, setIsCancelling] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [orderNo, setOrderNo] = useState('')
  const [orderStatus, setOrderStatus] = useState<LocalOrderStatus>('idle')
  const [payUrl, setPayUrl] = useState('')
  const [qrCode, setQrCode] = useState('')
  const [expiresAt, setExpiresAt] = useState<string | null>(null)
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0)
  const isCheckingRef = useRef(false)

  // Reset checkout state when switching plan or mounting a different initialOrder
  useEffect(() => {
    if (initialOrder?.orderNo) {
      setOrderNo(initialOrder.orderNo)
      setQrCode(initialOrder.qrCode || '')
      setPayUrl(initialOrder.qrCode || '')
      setExpiresAt(initialOrder.expiresAt ?? null)
      setOrderStatus('pending')
      setError('')
      setMessage('已载入待支付订单，可继续扫码或刷新状态。')
      return
    }
    setOrderNo('')
    setQrCode('')
    setPayUrl('')
    setExpiresAt(null)
    setRemainingSeconds(0)
    setOrderStatus('idle')
    setError('')
    setMessage('')
  }, [initialOrder?.expiresAt, initialOrder?.orderNo, initialOrder?.qrCode, planCode])

  const updatePremiumExpires = useCallback(
    (premiumExpiresAt?: string | null) => {
      if (!session || !premiumExpiresAt) {
        return
      }
      setSession((previous) => {
        if (!previous) {
          return previous
        }
        return { ...previous, premiumExpiresAt }
      })
    },
    [session, setSession],
  )

  const handlePaid = useCallback(
    (targetOrderNo: string, premiumExpiresAt?: string | null) => {
      updatePremiumExpires(premiumExpiresAt)
      setOrderStatus('paid')
      setRemainingSeconds(0)
      onOrderChanged?.()
      onPaid?.({
        orderNo: targetOrderNo,
        planCode: plan.code,
        premiumExpiresAt,
      })
      if (!navigateOnPaid) {
        setMessage('支付成功，会员已开通。')
        return
      }
      const query = new URLSearchParams({
        status: 'success',
        orderNo: targetOrderNo,
        plan: plan.code,
      })
      if (premiumExpiresAt) {
        query.set('expiresAt', premiumExpiresAt)
      }
      navigate(`/payment/result?${query.toString()}`)
    },
    [navigate, navigateOnPaid, onOrderChanged, onPaid, plan.code, updatePremiumExpires],
  )

  const refreshOrderStatus = useCallback(
    async (targetOrderNo: string, silent = false) => {
      if (isCheckingRef.current) {
        return
      }
      isCheckingRef.current = true
      try {
        const data = await queryAlipayOrderStatus(targetOrderNo)
        if (data.expiresAt) {
          setExpiresAt(data.expiresAt)
        }
        if (data.orderStatus === 'paid') {
          handlePaid(targetOrderNo, data.premiumExpiresAt)
          return
        }
        if (data.orderStatus === 'closed') {
          setOrderStatus('closed')
          setRemainingSeconds(0)
          setMessage('订单已关闭，可重新下单。')
          onOrderChanged?.()
          return
        }
        if (data.orderStatus === 'failed') {
          setOrderStatus('failed')
          setRemainingSeconds(0)
          setMessage('订单支付失败，请重新发起支付。')
          onOrderChanged?.()
          return
        }
        setOrderStatus('pending')
        if (!silent) {
          setMessage('暂未检测到支付成功，完成扫码后请稍候再次刷新。')
        }
      } finally {
        isCheckingRef.current = false
      }
    },
    [handlePaid, onOrderChanged],
  )

  // Countdown timer for pending order
  useEffect(() => {
    if (!orderNo || orderStatus !== 'pending' || !expiresAt) {
      return
    }
    const expireTs = new Date(expiresAt).getTime()
    if (Number.isNaN(expireTs)) {
      return
    }

    const updateTimer = () => {
      const diffSec = Math.floor((expireTs - Date.now()) / 1000)
      if (diffSec <= 0) {
        setRemainingSeconds(0)
        setOrderStatus('expired')
        setMessage('订单已超时，请重新创建订单。')
        onOrderChanged?.()
        return false
      }
      setRemainingSeconds(diffSec)
      return true
    }

    if (!updateTimer()) {
      return
    }
    const timer = window.setInterval(() => {
      if (!updateTimer()) {
        window.clearInterval(timer)
      }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [expiresAt, onOrderChanged, orderNo, orderStatus])

  // Auto-polling while order is pending
  useEffect(() => {
    if (!orderNo || orderStatus !== 'pending') {
      return
    }
    const timer = window.setInterval(() => {
      void refreshOrderStatus(orderNo, true).catch((queryError) => {
        const text = queryError instanceof Error ? queryError.message : '查询订单状态失败。'
        setError(text)
      })
    }, 3000)
    return () => window.clearInterval(timer)
  }, [orderNo, orderStatus, refreshOrderStatus])

  const onPay = async () => {
    if (!session) {
      if (onRequireLogin) {
        onRequireLogin()
      } else {
        navigate(loginRedirectPath)
      }
      return
    }
    if (!isSupabaseConfigured()) {
      setError('Supabase 环境变量未配置，无法发起支付。')
      return
    }

    try {
      setIsSubmitting(true)
      setError('')
      setMessage('')
      const data = await createAlipayOrder(plan.code)

      setOrderNo(data.orderNo)
      setPayUrl(data.payUrl || data.qrCode || '')
      setQrCode(data.qrCode || '')
      setExpiresAt(data.expiresAt ?? new Date(Date.now() + 15 * 60 * 1000).toISOString())
      onOrderChanged?.()

      if (data.orderStatus === 'paid') {
        handlePaid(data.orderNo, data.premiumExpiresAt)
        return
      }

      setOrderStatus('pending')
      setMessage(data.reused ? '已为你复用未完成订单，请在有效期内扫码支付。' : '订单已创建，请在支付宝完成扫码支付。')
    } catch (payError) {
      const text = payError instanceof Error ? payError.message : '支付请求失败，请稍后重试。'
      setError(text)
    } finally {
      setIsSubmitting(false)
    }
  }

  const onManualCheck = async () => {
    if (!orderNo) {
      return
    }
    try {
      setIsChecking(true)
      setError('')
      await refreshOrderStatus(orderNo, false)
    } catch (queryError) {
      const text = queryError instanceof Error ? queryError.message : '查询订单状态失败。'
      setError(text)
    } finally {
      setIsChecking(false)
    }
  }

  const onCancelOrder = async () => {
    if (!orderNo || orderStatus !== 'pending') {
      return
    }
    try {
      setIsCancelling(true)
      setError('')
      await cancelAlipayOrder(orderNo)
      setOrderStatus('closed')
      setRemainingSeconds(0)
      setMessage('订单已取消，如需开通请重新下单。')
      onOrderChanged?.()
    } catch (cancelError) {
      const text = cancelError instanceof Error ? cancelError.message : '取消订单失败。'
      setError(text)
    } finally {
      setIsCancelling(false)
    }
  }

  const canCreateNewOrder = orderStatus === 'idle' || orderStatus === 'closed' || orderStatus === 'failed' || orderStatus === 'expired'

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      {!session ? (
        <p className="rounded-lg border border-orange-200 bg-orange-50/70 px-3 py-2 text-xs text-orange-800 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-200">
          请先
          <Link className="mx-1 font-semibold underline underline-offset-2" to={loginRedirectPath}>
            登录
          </Link>
          后再支付。
        </p>
      ) : null}

      <section className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">订单信息</h2>
        <div className="mt-3 space-y-1.5 text-xs text-zinc-600 dark:text-zinc-400">
          <div className="flex justify-between">
            <span>套餐</span>
            <span className="font-medium text-zinc-900 dark:text-zinc-100">{plan.name}</span>
          </div>
          <div className="flex justify-between">
            <span>套餐编码</span>
            <span className="font-mono text-zinc-800 dark:text-zinc-200">{plan.code}</span>
          </div>
          <div className="flex justify-between">
            <span>会员时长</span>
            <span className="font-mono text-zinc-800 dark:text-zinc-200">{plan.days} 天</span>
          </div>
          <div className="flex justify-between border-t border-zinc-200 pt-2 dark:border-zinc-800">
            <span className="font-medium text-zinc-800 dark:text-zinc-200">应付金额</span>
            <span className="font-mono text-base font-bold text-zinc-950 dark:text-zinc-50">¥{plan.price}</span>
          </div>
        </div>
        {canCreateNewOrder ? (
          <Button className="mt-4 w-full" onClick={onPay} disabled={!session || isSubmitting}>
            {isSubmitting ? '下单中...' : orderStatus === 'idle' ? '发起支付宝支付' : '重新发起支付'}
          </Button>
        ) : null}
      </section>

      {error ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
          {message}
        </p>
      ) : null}

      {orderNo ? (
        <section className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">支付订单</h2>
            <span className={cn('rounded-md px-2 py-0.5 text-[11px] font-medium', getStatusBadgeClass(orderStatus))}>
              {formatOrderStatusLabel(orderStatus)}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="truncate font-mono">订单号：{orderNo}</span>
            {orderStatus === 'pending' && remainingSeconds > 0 ? (
              <span className="shrink-0 font-mono font-medium tabular-nums text-orange-600 dark:text-orange-400">
                剩余 {formatCountdown(remainingSeconds)}
              </span>
            ) : null}
          </div>

          {orderStatus === 'pending' && qrCode ? (
            <div className="mt-4 flex flex-col items-center gap-3">
              <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-700">
                <QrCodeCanvas value={qrCode} size={196} alt="支付宝支付二维码" className="block rounded" />
              </div>
              {payUrl ? (
                <a
                  className="text-xs font-medium text-orange-600 underline underline-offset-2 dark:text-orange-400"
                  href={payUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  打开支付宝支付链接
                </a>
              ) : null}
            </div>
          ) : null}

          {orderStatus === 'pending' ? (
            <div className="mt-4 flex gap-2.5">
              <Button variant="default" className="flex-1" onClick={onManualCheck} disabled={isChecking || isCancelling}>
                {isChecking ? '查询中...' : '我已支付，刷新状态'}
              </Button>
              <Button variant="outline" onClick={onCancelOrder} disabled={isChecking || isCancelling}>
                {isCancelling ? '取消中...' : '取消订单'}
              </Button>
            </div>
          ) : null}
        </section>
      ) : null}

      {showBackLink && !embedded ? (
        <div className="text-center text-xs text-zinc-500 dark:text-zinc-400">
          套餐不合适？
          <Link className="ml-1 font-medium text-orange-600 hover:underline dark:text-orange-400" to="/go-premium">
            返回会员中心重新选择
          </Link>
        </div>
      ) : null}
    </div>
  )
}

export default function PaymentPage() {
  const [searchParams] = useSearchParams()
  const planCode = searchParams.get('plan') || 'monthly'
  const queryOrderNo = searchParams.get('orderNo')

  return (
    <main className="flex min-h-[100dvh] w-full items-center justify-center bg-[var(--kf-canvas)] px-4 py-12 text-[var(--kf-text)]">
      <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <h1 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">支付宝开通会员</h1>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">下单后请使用支付宝扫码支付，系统会自动确认到账。</p>
        <PaymentCheckout planCode={planCode} initialOrder={queryOrderNo ? { orderNo: queryOrderNo, planCode } : null} className="mt-5" />
      </div>
    </main>
  )
}
