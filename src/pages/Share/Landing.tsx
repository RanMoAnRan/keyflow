import { Button } from '@/components/ui/button'
import { businessSessionAtom } from '@/store/businessAtom'
import { useAtom } from 'jotai'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'

function addDays(baseDate: Date, days: number) {
  const target = new Date(baseDate)
  target.setDate(target.getDate() + days)
  return target.toISOString()
}

function maxDate(now: Date, expiresAt?: string) {
  if (!expiresAt) {
    return now
  }
  const existing = new Date(expiresAt)
  if (Number.isNaN(existing.getTime())) {
    return now
  }
  return existing > now ? existing : now
}

export default function ShareLandingPage() {
  const { resourceType = 'dict', token = '' } = useParams()
  const [session, setSession] = useAtom(businessSessionAtom)
  const [message, setMessage] = useState('Redeem this shared token to unlock 3 premium days (mock).')

  const onRedeem = () => {
    if (!token) {
      setMessage('Invalid token.')
      return
    }
    if (!session) {
      setMessage('Please login before redeeming.')
      return
    }

    const key = `share_redeem_${token}`
    const redeemedBy = localStorage.getItem(key)
    if (redeemedBy) {
      setMessage('This token has already been redeemed.')
      return
    }

    const base = maxDate(new Date(), session.premiumExpiresAt)
    const premiumExpiresAt = addDays(base, 3)
    setSession({ ...session, premiumExpiresAt })
    localStorage.setItem(key, session.userId)
    setMessage('Redeem successful: premium extended by 3 days (mock).')
  }

  return (
    <main className="flex min-h-[100dvh] w-full items-center justify-center bg-[var(--kf-canvas)] px-4 py-12 text-[var(--kf-text)]">
      <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-7 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mb-5 flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-900 font-mono text-xs font-bold text-white dark:bg-zinc-50 dark:text-zinc-950">
            K
          </span>
          <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">KeyFlow 分享兑换</span>
        </div>

        <h1 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">兑换会员体验天数</h1>
        <div className="mt-4 space-y-1.5 rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 font-mono text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400">
          <p>
            资源类型：<span className="text-zinc-900 dark:text-zinc-100">{resourceType}</span>
          </p>
          <p className="break-all">
            兑换码：<span className="text-zinc-900 dark:text-zinc-100">{token || '-'}</span>
          </p>
        </div>

        <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-300">{message}</p>

        <Button className="mt-5 w-full" onClick={onRedeem}>
          立即兑换
        </Button>

        <div className="mt-5 flex justify-center text-xs">
          {!session ? (
            <Link className="font-medium text-orange-600 hover:underline dark:text-orange-400" to="/login">
              前往登录
            </Link>
          ) : (
            <Link className="font-medium text-orange-600 hover:underline dark:text-orange-400" to="/go-premium">
              查看会员状态
            </Link>
          )}
        </div>
      </div>
    </main>
  )
}
