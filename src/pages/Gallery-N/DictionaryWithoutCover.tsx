import DictDetail from './DictDetail'
import { useDictStats } from './hooks/useDictStats'
import { ProBadge } from '@/components/ProGate'
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import useIntersectionObserver from '@/hooks/useIntersectionObserver'
import { currentDictIdAtom } from '@/store'
import type { Dictionary } from '@/typings'
import { calcChapterCount } from '@/utils'
import { isProDictionary, useDictTieringEnabled, useHasProAccess } from '@/utils/entitlements'
import * as Progress from '@radix-ui/react-progress'
import { useAtomValue } from 'jotai'
import { useMemo, useRef } from 'react'

interface Props {
  dictionary: Dictionary
}

export default function DictionaryComponent({ dictionary }: Props) {
  const hasPro = useHasProAccess()
  const dictTieringEnabled = useDictTieringEnabled()
  const isProDict = isProDictionary(dictionary.id)
  const currentDictID = useAtomValue(currentDictIdAtom)

  const divRef = useRef<HTMLDivElement>(null)
  const entry = useIntersectionObserver(divRef, {})
  const isVisible = !!entry?.isIntersecting
  const dictStats = useDictStats(dictionary.id, isVisible)
  const chapterCount = useMemo(
    () => Math.max(1, dictionary.chapterCount || calcChapterCount(dictionary.length)),
    [dictionary.chapterCount, dictionary.length],
  )
  const isSelected = currentDictID === dictionary.id
  const progress = useMemo(
    () => (dictStats ? Math.ceil((dictStats.exercisedChapterCount / chapterCount) * 100) : 0),
    [dictStats, chapterCount],
  )

  return (
    <Dialog>
      <DialogTrigger asChild>
        <div
          ref={divRef}
          className={`group flex min-h-[136px] w-full cursor-pointer flex-col justify-between overflow-hidden rounded-xl border p-4 text-left transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 active:scale-[0.99] ${
            isSelected
              ? 'border-orange-500/70 bg-orange-50/40 dark:border-orange-500/60 dark:bg-orange-500/10'
              : 'border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-zinc-700 dark:hover:bg-zinc-900'
          }`}
          role="button"
        >
          <div className="min-w-0">
            <div className="flex items-start justify-between gap-2">
              <h1
                className={`truncate text-[15px] font-semibold transition-colors ${
                  isSelected
                    ? 'text-zinc-950 dark:text-zinc-50'
                    : 'text-zinc-900 group-hover:text-orange-600 dark:text-zinc-100 dark:group-hover:text-orange-400'
                }`}
              >
                {dictionary.name}
              </h1>
              <div className="flex shrink-0 items-center gap-1">
                {dictTieringEnabled &&
                  !hasPro &&
                  (isProDict ? (
                    <ProBadge />
                  ) : (
                    <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                      全本免费
                    </span>
                  ))}
                {isSelected && (
                  <span className="rounded-md bg-orange-600/10 px-1.5 py-0.5 text-[10px] font-semibold text-orange-700 dark:bg-orange-500/20 dark:text-orange-300">
                    当前学习
                  </span>
                )}
              </div>
            </div>
            <TooltipProvider>
              <Tooltip delayDuration={400}>
                <TooltipTrigger asChild>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{dictionary.description}</p>
                </TooltipTrigger>
                <TooltipContent>
                  <p>{dictionary.description}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>

          <div className="mt-4 flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono font-medium tabular-nums text-zinc-600 dark:text-zinc-300">{dictionary.length} 词</span>
              {progress > 0 && <span className="font-mono text-[11px] tabular-nums text-orange-600 dark:text-orange-400">{progress}%</span>}
            </div>
            <Progress.Root value={progress} max={100} className="h-1 w-full overflow-hidden rounded-full bg-zinc-200/80 dark:bg-zinc-800">
              <Progress.Indicator
                className="h-full rounded-full bg-orange-600 transition-all duration-300 dark:bg-orange-500"
                style={{ width: `${Math.min(100, progress)}%` }}
              />
            </Progress.Root>
          </div>
        </div>
      </DialogTrigger>
      <DialogContent className="w-[60rem] max-w-[92vw] rounded-xl p-0">
        <DictDetail dictionary={dictionary} />
      </DialogContent>
    </Dialog>
  )
}
