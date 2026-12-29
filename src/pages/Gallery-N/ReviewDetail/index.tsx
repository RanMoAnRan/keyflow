import type { TErrorWordData } from '../hooks/useErrorWords'
import { Button } from '@/components/ui/button'
import { currentChapterAtom, currentDictIdAtom, reviewModeInfoAtom } from '@/store'
import type { Dictionary } from '@/typings'
import { timeStamp2String } from '@/utils'
import { generateNewWordReviewRecord, useGetLatestReviewRecord } from '@/utils/db/review-record'
import * as Progress from '@radix-ui/react-progress'
import { useSetAtom } from 'jotai'
import { useNavigate } from 'react-router-dom'
import IconRefresh from '~icons/tabler/refresh'

export function ReviewDetail({ errorData, dict }: { errorData: TErrorWordData[]; dict: Dictionary }) {
  const latestReviewRecord = useGetLatestReviewRecord(dict.id)
  const setReviewModeInfo = useSetAtom(reviewModeInfoAtom)
  const setCurrentDictId = useSetAtom(currentDictIdAtom)
  const navigate = useNavigate()
  const setCurrentChapter = useSetAtom(currentChapterAtom)

  const startReview = async () => {
    setCurrentDictId(dict.id)
    setCurrentChapter(-1)

    const record = await generateNewWordReviewRecord(dict.id, errorData)
    setReviewModeInfo({ isReviewMode: true, reviewRecord: record })
    navigate('/')
  }

  const continueReview = () => {
    setCurrentDictId(dict.id)
    setCurrentChapter(-1)

    setReviewModeInfo({ isReviewMode: true, reviewRecord: latestReviewRecord })
    navigate('/')
  }

  return (
    <div className="mx-auto flex h-full max-w-xl flex-col items-center justify-center gap-8 text-center">
      <div className="flex flex-col items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-500/10 text-orange-600 dark:text-orange-400">
          <IconRefresh className="h-5 w-5" />
        </span>
        <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
          基于您在该词典的历史练习数据、错误次数与练习时间生成专属复习列表。
          <br />
          <span className="text-xs text-zinc-400">该生成方式目前处于实验阶段，将持续优化。</span>
        </p>
      </div>

      <div className="flex w-full flex-col items-center gap-4">
        {latestReviewRecord ? (
          <div className="w-full space-y-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
            <div className="flex items-center gap-3">
              <Progress.Root
                value={latestReviewRecord.index + 1}
                max={latestReviewRecord.words.length}
                className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
              >
                <Progress.Indicator
                  className="h-full rounded-full bg-orange-600 dark:bg-orange-500"
                  style={{ width: `${((latestReviewRecord.index + 1) / latestReviewRecord.words.length) * 100}%` }}
                />
              </Progress.Root>
              <span className="font-mono text-xs tabular-nums text-zinc-600 dark:text-zinc-300">
                {latestReviewRecord.index + 1} / {latestReviewRecord.words.length}
              </span>
            </div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400">{`创建于 ${timeStamp2String(latestReviewRecord.createTime)}`}</div>
          </div>
        ) : (
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-2 font-mono text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
            当前词典错词数：{errorData.length}
          </div>
        )}

        <div className="flex gap-3">
          {latestReviewRecord && (
            <Button size="sm" onClick={continueReview}>
              继续当前进度
            </Button>
          )}
          <Button size="sm" variant={latestReviewRecord ? 'outline' : 'default'} onClick={startReview}>
            开始{latestReviewRecord ? '新的' : ''}复习
          </Button>
        </div>
      </div>
    </div>
  )
}
