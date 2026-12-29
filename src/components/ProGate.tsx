import { Button } from '@/components/ui/button'
import { authHydratedAtom } from '@/store/businessAtom'
import { useAtomValue } from 'jotai'
import { Link } from 'react-router-dom'
import IconCheck from '~icons/tabler/check'
import IconCrown from '~icons/tabler/crown'
import IconLock from '~icons/tabler/lock'

export function ProBadge({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded bg-orange-600/10 px-1.5 py-px font-mono text-[9px] font-bold tracking-wide text-orange-700 dark:bg-orange-500/20 dark:text-orange-300 ${className}`}
    >
      PRO
    </span>
  )
}

export function ProGateCard({
  title,
  description,
  features,
  backTo,
  backLabel = '返回上一页',
}: {
  title: string
  description: string
  features?: string[]
  backTo?: string
  backLabel?: string
}) {
  const authHydrated = useAtomValue(authHydratedAtom)

  if (!authHydrated) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-zinc-200 border-t-orange-600 dark:border-zinc-800 dark:border-t-orange-500" />
          <p className="text-xs text-zinc-500 dark:text-zinc-400">正在校验会员权限...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-7 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-orange-600/10 text-orange-600 dark:bg-orange-500/20 dark:text-orange-400">
          <IconCrown className="h-6 w-6" />
        </div>
        <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-orange-500/20 bg-orange-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-orange-700 dark:text-orange-300">
          <IconLock className="h-3 w-3" />
          PRO 会员专享
        </div>
        <h2 className="text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50">{title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">{description}</p>

        {features && features.length > 0 && (
          <ul className="mx-auto mt-5 max-w-sm space-y-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4 text-left dark:border-zinc-800 dark:bg-zinc-900/50">
            {features.map((item) => (
              <li key={item} className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
                <IconCheck className="h-3.5 w-3.5 shrink-0 text-orange-600 dark:text-orange-400" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button asChild>
            <Link to="/go-premium">立即开通 / 兑换码激活</Link>
          </Button>
          {backTo && (
            <Button asChild variant="outline">
              <Link to={backTo}>{backLabel}</Link>
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

export function ProInlineNotice({ title, description, compact = false }: { title: string; description?: string; compact?: boolean }) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-200 bg-orange-50/60 dark:border-orange-500/30 dark:bg-orange-500/10 ${
        compact ? 'px-3 py-2 text-xs' : 'px-4 py-3 text-xs'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2 text-orange-900 dark:text-orange-200">
        <IconCrown className="h-4 w-4 shrink-0 text-orange-600 dark:text-orange-400" />
        <div className="min-w-0">
          <span className="font-semibold">{title}</span>
          {description ? <span className="ml-1.5 text-orange-700/90 dark:text-orange-300/90">{description}</span> : null}
        </div>
      </div>
      <Link
        to="/go-premium"
        className="shrink-0 rounded-md bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
      >
        开通 PRO
      </Link>
    </div>
  )
}
