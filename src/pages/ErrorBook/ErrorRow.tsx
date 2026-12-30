import { LoadingWordUI } from './LoadingWordUI'
import useGetWord from './hooks/useGetWord'
import { currentRowDetailAtom } from './store'
import type { groupedWordRecords } from './type'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { idDictionaryMap } from '@/resources/dictionary'
import { useSetAtom } from 'jotai'
import type { FC } from 'react'
import { useCallback } from 'react'
import IconTrash from '~icons/tabler/trash'

type IErrorRowProps = {
  record: groupedWordRecords
  onDelete: () => void
}

const ErrorRow: FC<IErrorRowProps> = ({ record, onDelete }) => {
  const setCurrentRowDetail = useSetAtom(currentRowDetailAtom)
  const dictInfo = idDictionaryMap[record.dict]
  const { word, isLoading, hasError } = useGetWord(record.word, dictInfo)

  const onClick = useCallback(() => {
    setCurrentRowDetail(record)
  }, [record, setCurrentRowDetail])

  return (
    <li
      className="flex w-full cursor-pointer items-center justify-between px-3 py-2.5 text-sm text-zinc-900 transition-colors hover:bg-zinc-50 dark:text-zinc-100 dark:hover:bg-zinc-900/60 sm:px-5 sm:py-3"
      onClick={onClick}
    >
      <span className="basis-4/12 truncate break-normal pr-2 font-mono font-medium text-zinc-950 dark:text-zinc-50 sm:basis-2/12">
        {record.word}
      </span>
      <span className="line-clamp-1 basis-4/12 break-normal pr-2 text-xs text-zinc-600 dark:text-zinc-400 sm:basis-5/12 sm:pr-4">
        {word ? word.trans.join('；') : <LoadingWordUI isLoading={isLoading} hasError={hasError} />}
      </span>
      <span className="basis-3/12 sm:basis-2/12">
        <span className="dark:bg-rose-500/15 inline-flex min-w-[2rem] items-center justify-center rounded-md bg-rose-500/10 px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-rose-600 dark:text-rose-400">
          {record.wrongCount}
        </span>
      </span>
      <span className="hidden truncate pr-2 text-xs text-zinc-500 dark:text-zinc-400 sm:block sm:basis-2/12">{dictInfo?.name}</span>
      <span className="flex basis-1/12 justify-end">
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="删除错题记录"
                onClick={(e) => {
                  e.stopPropagation()
                  onDelete()
                }}
                className="dark:hover:bg-rose-500/15 flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:text-rose-400"
              >
                <IconTrash className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent>
              <p>删除记录</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </span>
    </li>
  )
}

export default ErrorRow
