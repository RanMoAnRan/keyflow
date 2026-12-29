import { TypingContext } from '../../store'
import { useContext, useMemo } from 'react'

export default function Progress({ className }: { className?: string }) {
  // eslint-disable-next-line  @typescript-eslint/no-non-null-assertion
  const { state } = useContext(TypingContext)!

  const total = state.chapterData.words.length
  const current = state.chapterData.index
  const progress = useMemo(() => (total > 0 ? Math.floor((current / total) * 100) : 0), [current, total])

  return (
    <div className={`flex w-full max-w-md items-center gap-3 ${className ?? ''}`}>
      <div className="h-[3px] flex-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
        <div
          style={{ width: `${progress}%` }}
          className="h-full rounded-full bg-orange-600 transition-all duration-300 ease-out dark:bg-orange-500"
        />
      </div>
      <span className="shrink-0 font-mono text-[11px] font-medium tabular-nums text-zinc-500 dark:text-zinc-400">
        {current} / {total}
      </span>
    </div>
  )
}
