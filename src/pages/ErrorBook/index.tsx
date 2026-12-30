import DropdownExport from './DropdownExport'
import ErrorRow from './ErrorRow'
import type { ISortType } from './HeadWrongNumber'
import HeadWrongNumber from './HeadWrongNumber'
import Pagination, { ITEM_PER_PAGE } from './Pagination'
import RowDetail from './RowDetail'
import { currentRowDetailAtom } from './store'
import type { groupedWordRecords } from './type'
import { db, useDeleteWordRecord } from '@/utils/db'
import type { WordRecord } from '@/utils/db/record'
import * as ScrollArea from '@radix-ui/react-scroll-area'
import { useAtomValue } from 'jotai'
import { useCallback, useEffect, useMemo, useState } from 'react'

export function ErrorBook() {
  const [groupedRecords, setGroupedRecords] = useState<groupedWordRecords[]>([])
  const [currentPage, setCurrentPage] = useState(1)
  const totalPages = useMemo(() => Math.ceil(groupedRecords.length / ITEM_PER_PAGE), [groupedRecords.length])
  const [sortType, setSortType] = useState<ISortType>('asc')
  const currentRowDetail = useAtomValue(currentRowDetailAtom)
  const { deleteWordRecord } = useDeleteWordRecord()
  const [reload, setReload] = useState(false)

  const setPage = useCallback(
    (page: number) => {
      if (page < 1 || page > totalPages) return
      setCurrentPage(page)
    },
    [totalPages],
  )

  const setSort = useCallback(
    (sortType: ISortType) => {
      setSortType(sortType)
      setPage(1)
    },
    [setPage],
  )

  const sortedRecords = useMemo(() => {
    if (sortType === 'none') return groupedRecords
    return [...groupedRecords].sort((a, b) => {
      if (sortType === 'asc') {
        return a.wrongCount - b.wrongCount
      } else {
        return b.wrongCount - a.wrongCount
      }
    })
  }, [groupedRecords, sortType])

  const renderRecords = useMemo(() => {
    const start = (currentPage - 1) * ITEM_PER_PAGE
    const end = start + ITEM_PER_PAGE
    return sortedRecords.slice(start, end)
  }, [currentPage, sortedRecords])

  useEffect(() => {
    db.wordRecords
      .where('wrongCount')
      .above(0)
      .toArray()
      .then((records) => {
        const groups: groupedWordRecords[] = []

        records.forEach((record) => {
          let group = groups.find((g) => g.word === record.word && g.dict === record.dict)
          if (!group) {
            group = { word: record.word, dict: record.dict, records: [], wrongCount: 0 }
            groups.push(group)
          }
          group.records.push(record as WordRecord)
        })

        groups.forEach((group) => {
          group.wrongCount = group.records.reduce((acc, cur) => {
            acc += cur.wrongCount
            return acc
          }, 0)
        })

        setGroupedRecords(groups)
      })
  }, [reload])

  const handleDelete = async (word: string, dict: string) => {
    await deleteWordRecord(word, dict)
    setReload((prev) => !prev)
  }

  return (
    <>
      <div className={`relative flex h-full w-full flex-col overflow-hidden transition ${currentRowDetail ? 'blur-[2px]' : ''}`}>
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[var(--kf-border)] px-4 py-3 sm:gap-4 sm:px-6 sm:py-4">
          <div className="flex flex-col gap-0.5">
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">错题本</h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">点击错误单词查看练习详情与错误分布</p>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">{groupedRecords.length} 个错词</span>
            <DropdownExport renderRecords={sortedRecords} />
          </div>
        </div>

        <div className="flex min-h-0 flex-1 select-text flex-col overflow-hidden p-3 sm:p-6">
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 bg-zinc-50/80 px-3 py-2.5 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-400 sm:px-5 sm:py-3">
              <span className="basis-4/12 sm:basis-2/12">单词</span>
              <span className="basis-4/12 sm:basis-5/12">释义</span>
              <HeadWrongNumber className="basis-3/12 sm:basis-2/12" sortType={sortType} setSortType={setSort} />
              <span className="hidden sm:block sm:basis-2/12">词典</span>
              <span className="basis-1/12 text-right">操作</span>
            </div>

            {renderRecords.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-1.5 py-16 text-center">
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">暂无错题记录</p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">在打字练习或文章练习中拼错的单词会自动汇总到这里</p>
              </div>
            ) : (
              <ScrollArea.Root className="min-h-0 flex-1 overflow-y-auto">
                <ScrollArea.Viewport className="h-full w-full">
                  <ul className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
                    {renderRecords.map((record) => (
                      <ErrorRow
                        key={`${record.dict}-${record.word}`}
                        record={record}
                        onDelete={() => handleDelete(record.word, record.dict)}
                      />
                    ))}
                  </ul>
                </ScrollArea.Viewport>
                <ScrollArea.Scrollbar className="flex touch-none select-none bg-transparent" orientation="vertical"></ScrollArea.Scrollbar>
              </ScrollArea.Root>
            )}
          </div>

          {totalPages > 1 && (
            <div className="mt-4 flex shrink-0 justify-end">
              <Pagination page={currentPage} setPage={setPage} totalPages={totalPages} />
            </div>
          )}
        </div>
      </div>
      {currentRowDetail && <RowDetail currentRowDetail={currentRowDetail} allRecords={sortedRecords} />}
    </>
  )
}
