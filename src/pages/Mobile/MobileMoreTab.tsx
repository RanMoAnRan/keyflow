import { ProBadge } from '@/components/ProGate'
import { UserAvatar } from '@/components/UserAvatar'
import { businessSessionAtom } from '@/store/businessAtom'
import { db } from '@/utils/db'
import { useWordBook } from '@/utils/db/word-book'
import { useHasProAccess } from '@/utils/entitlements'
import { getReviewSummary } from '@/utils/review'
import { isPremiumActive, isSuperAdmin } from '@/utils/supabaseAuth'
import { useAtomValue } from 'jotai'
import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import IconArrowRight from '~icons/tabler/arrow-right'
import IconBookmark from '~icons/tabler/bookmark'
import IconChartBar from '~icons/tabler/chart-bar'
import IconChevronRight from '~icons/tabler/chevron-right'
import IconCircleX from '~icons/tabler/circle-x'
import IconCrown from '~icons/tabler/crown'
import IconRepeat from '~icons/tabler/repeat'
import IconSettings from '~icons/tabler/settings'
import IconUser from '~icons/tabler/user'

export default function MobileMoreTab() {
  const session = useAtomValue(businessSessionAtom)
  const hasPro = useHasProAccess()
  const wordBook = useWordBook()
  const [summary, setSummary] = useState<{ dueCount: number; streakDays: number } | null>(null)
  const [errorWordCount, setErrorWordCount] = useState(0)

  const isAdmin = isSuperAdmin(session)
  const isProMember = isPremiumActive(session?.premiumExpiresAt)
  const avatarText = (session?.displayName?.trim()?.[0] || session?.email?.trim()?.[0] || '?').toUpperCase()

  useEffect(() => {
    let active = true
    void getReviewSummary()
      .then((s) => {
        if (active) setSummary({ dueCount: s.dueCount, streakDays: s.streakDays })
      })
      .catch(() => {
        // Ignore read failures
      })
    void db.wordRecords
      .where('wrongCount')
      .above(0)
      .toArray()
      .then((records) => {
        if (!active) return
        const unique = new Set(records.map((r) => `${r.dict}::${r.word}`))
        setErrorWordCount(unique.size)
      })
      .catch(() => {
        // Ignore read failures
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 pb-6">
      {/* Account Card */}
      {session ? (
        <NavLink
          to="/profile"
          className="flex items-center gap-3 rounded-xl border border-zinc-200/90 bg-white p-3.5 transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/70"
        >
          <UserAvatar
            src={session.avatarUrl}
            fallbackText={avatarText}
            alt={session.displayName}
            isPro={isProMember}
            size="md"
            gapClassName="bg-white dark:bg-zinc-900"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-50">{session.displayName}</p>
              {isAdmin && (
                <span className="shrink-0 rounded bg-zinc-900 px-1.5 py-px font-mono text-[9px] font-bold text-white dark:bg-zinc-100 dark:text-zinc-950">
                  ADMIN
                </span>
              )}
              {isProMember && (
                <span className="shrink-0 rounded bg-orange-600/10 px-1.5 py-px font-mono text-[9px] font-bold text-orange-700 dark:bg-orange-500/20 dark:text-orange-300">
                  PRO
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400">{session.email}</p>
          </div>
          <IconChevronRight className="h-4 w-4 shrink-0 text-zinc-400" />
        </NavLink>
      ) : (
        <NavLink
          to="/login?redirect=%2Fmobile%3Ftab%3Dmore"
          className="flex items-center gap-3 rounded-xl border border-zinc-200/90 bg-white p-3.5 shadow-[0_1px_2px_rgba(9,9,11,0.04)] transition-colors hover:border-orange-300/80 dark:border-zinc-800 dark:bg-zinc-900/70"
        >
          <span className="border-orange-500/15 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-orange-50 text-orange-600 dark:border-orange-500/20 dark:bg-orange-500/10 dark:text-orange-400">
            <IconUser className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-50">登录 / 注册账号</p>
            <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400">云端同步会员权益与个人资料</p>
          </div>
          <IconArrowRight className="h-4 w-4 shrink-0 text-zinc-400" />
        </NavLink>
      )}

      {/* Clickable Summary Stats */}
      <div className="grid grid-cols-3 gap-2.5">
        <NavLink
          to="/review"
          className="rounded-xl border border-zinc-200 bg-white p-3 text-center transition-colors hover:border-orange-300 dark:border-zinc-800 dark:bg-zinc-900/60"
        >
          <p className="font-mono text-lg font-bold tabular-nums text-orange-600 dark:text-orange-400">{summary?.dueCount ?? 0}</p>
          <p className="text-[11px] text-zinc-500">待复习</p>
        </NavLink>
        <NavLink
          to="/word-book"
          className="rounded-xl border border-zinc-200 bg-white p-3 text-center transition-colors hover:border-orange-300 dark:border-zinc-800 dark:bg-zinc-900/60"
        >
          <p className="font-mono text-lg font-bold tabular-nums text-zinc-900 dark:text-zinc-50">{wordBook?.length ?? 0}</p>
          <p className="text-[11px] text-zinc-500">生词数</p>
        </NavLink>
        <NavLink
          to="/analysis"
          className="rounded-xl border border-zinc-200 bg-white p-3 text-center transition-colors hover:border-orange-300 dark:border-zinc-800 dark:bg-zinc-900/60"
        >
          <p className="font-mono text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">{summary?.streakDays ?? 0}</p>
          <p className="text-[11px] text-zinc-500">连续天数</p>
        </NavLink>
      </div>

      {/* Group 1: Learning Review */}
      <div className="space-y-1.5">
        <p className="px-1 text-[11px] font-medium tracking-wider text-zinc-500 dark:text-zinc-400">学习复盘</p>
        <div className="divide-y divide-zinc-100 overflow-hidden rounded-xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900/60">
          <NavLink
            to="/review"
            className="flex items-center justify-between px-4 py-3 text-sm font-medium text-zinc-900 dark:text-zinc-100"
          >
            <span className="flex items-center gap-2.5">
              <IconRepeat className="h-4 w-4 text-zinc-500" />
              每日复习
            </span>
            <span className="flex items-center gap-2">
              {!hasPro && <ProBadge />}
              <IconChevronRight className="h-4 w-4 text-zinc-400" />
            </span>
          </NavLink>
          <NavLink
            to="/word-book"
            className="flex items-center justify-between px-4 py-3 text-sm font-medium text-zinc-900 dark:text-zinc-100"
          >
            <span className="flex items-center gap-2.5">
              <IconBookmark className="h-4 w-4 text-zinc-500" />
              生词 / 熟词本
            </span>
            <span className="flex items-center gap-2">
              {!hasPro && <ProBadge />}
              <IconChevronRight className="h-4 w-4 text-zinc-400" />
            </span>
          </NavLink>
          <NavLink
            to="/error-book"
            className="flex items-center justify-between px-4 py-3 text-sm font-medium text-zinc-900 dark:text-zinc-100"
          >
            <span className="flex items-center gap-2.5">
              <IconCircleX className="h-4 w-4 text-zinc-500" />
              错题本
            </span>
            <span className="flex items-center gap-2">
              {errorWordCount > 0 && (
                <span className="rounded-md bg-rose-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                  {errorWordCount}
                </span>
              )}
              <IconChevronRight className="h-4 w-4 text-zinc-400" />
            </span>
          </NavLink>
          <NavLink
            to="/analysis"
            className="flex items-center justify-between px-4 py-3 text-sm font-medium text-zinc-900 dark:text-zinc-100"
          >
            <span className="flex items-center gap-2.5">
              <IconChartBar className="h-4 w-4 text-zinc-500" />
              数据统计
            </span>
            <IconChevronRight className="h-4 w-4 text-zinc-400" />
          </NavLink>
        </div>
      </div>

      {/* Group 2: Settings & Account */}
      <div className="space-y-1.5">
        <p className="px-1 text-[11px] font-medium tracking-wider text-zinc-500 dark:text-zinc-400">设置与账户</p>
        <div className="divide-y divide-zinc-100 overflow-hidden rounded-xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900/60">
          <NavLink
            to="/settings"
            className="flex items-center justify-between px-4 py-3 text-sm font-medium text-zinc-900 dark:text-zinc-100"
          >
            <span className="flex items-center gap-2.5">
              <IconSettings className="h-4 w-4 text-zinc-500" />
              偏好设置
            </span>
            <IconChevronRight className="h-4 w-4 text-zinc-400" />
          </NavLink>
          <NavLink
            to="/go-premium"
            className="flex items-center justify-between px-4 py-3 text-sm font-medium text-zinc-900 dark:text-zinc-100"
          >
            <span className="flex items-center gap-2.5">
              <IconCrown className="h-4 w-4 text-orange-500" />
              会员中心
            </span>
            <span className="flex items-center gap-2">
              {isProMember && (
                <span className="bg-orange-500/15 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold text-orange-600 dark:text-orange-300">
                  PRO
                </span>
              )}
              <IconChevronRight className="h-4 w-4 text-zinc-400" />
            </span>
          </NavLink>
          <NavLink
            to={session ? '/profile' : '/login?redirect=%2Fprofile'}
            className="flex items-center justify-between px-4 py-3 text-sm font-medium text-zinc-900 dark:text-zinc-100"
          >
            <span className="flex items-center gap-2.5">
              <IconUser className="h-4 w-4 text-zinc-500" />
              个人资料
            </span>
            <IconChevronRight className="h-4 w-4 text-zinc-400" />
          </NavLink>
        </div>
      </div>
    </div>
  )
}
