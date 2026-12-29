import { useChapterStats } from '../hooks/useChapterStats'
import { ProBadge } from '@/components/ProGate'
import useIntersectionObserver from '@/hooks/useIntersectionObserver'
import { useEffect, useRef } from 'react'
import IconCheckCircle from '~icons/heroicons/check-circle-solid'

export default function Chapter({
  index,
  label,
  checked,
  dictID,
  locked = false,
  onChange,
}: {
  index: number
  label?: string
  checked: boolean
  dictID: string
  locked?: boolean
  onChange: (index: number) => void
}) {
  const ref = useRef<HTMLDivElement>(null)

  const entry = useIntersectionObserver(ref, {})
  const isVisible = !!entry?.isIntersecting
  const chapterStatus = useChapterStats(index, dictID, isVisible)

  useEffect(() => {
    if (checked && ref.current !== null) {
      const button = ref.current
      const container = button.parentElement?.parentElement?.parentElement
      container?.scroll({
        top: button.offsetTop - container.offsetTop - 300,
        behavior: 'smooth',
      })
    }
  }, [checked])

  const displayTitle = label || `第 ${index + 1} 章`

  return (
    <div
      ref={ref}
      className={`relative flex h-16 cursor-pointer flex-col items-start justify-center overflow-hidden rounded-lg border px-3.5 py-2 transition-colors ${
        checked
          ? 'border-orange-500/70 bg-orange-50/60 dark:border-orange-500/60 dark:bg-orange-500/10'
          : locked
          ? 'border-zinc-200/80 bg-zinc-50/40 text-zinc-400 hover:border-orange-400/50 dark:border-zinc-800/80 dark:bg-zinc-900/30 dark:hover:border-orange-500/40'
          : 'border-zinc-200 bg-zinc-50/60 hover:border-zinc-300 hover:bg-zinc-100/80 dark:border-zinc-800 dark:bg-zinc-900/60 dark:hover:border-zinc-700 dark:hover:bg-zinc-800/80'
      }`}
      onClick={() => onChange(index)}
      title={displayTitle}
    >
      <h1
        className={`w-full truncate pr-10 text-sm font-semibold ${
          locked ? 'text-zinc-500 dark:text-zinc-400' : 'text-zinc-900 dark:text-zinc-100'
        }`}
      >
        {displayTitle}
      </h1>
      <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
        {locked
          ? 'PRO 解锁'
          : chapterStatus
          ? chapterStatus.exerciseCount > 0
            ? `已练 ${chapterStatus.exerciseCount} 次`
            : '未练习'
          : '加载中...'}
      </p>
      {locked ? (
        <ProBadge className="absolute right-2.5 top-2.5" />
      ) : (
        checked && <IconCheckCircle className="absolute right-2.5 top-2.5 h-4 w-4 text-orange-600 dark:text-orange-400" />
      )}
    </div>
  )
}
