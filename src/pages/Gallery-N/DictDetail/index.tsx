import { useDeleteWordRecord } from '../../../utils/db'
import Chapter from '../Chapter'
import { ErrorTable } from '../ErrorTable'
import { getRowsFromErrorWordData } from '../ErrorTable/columns'
import { ReviewDetail } from '../ReviewDetail'
import useErrorWordData from '../hooks/useErrorWords'
import { ProInlineNotice } from '@/components/ProGate'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsContent } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { currentChapterAtom, currentDictIdAtom, dictPlacesAtom, missedPracticeAtom, reviewModeInfoAtom } from '@/store'
import type { Dictionary } from '@/typings'
import { getChapterName } from '@/utils'
import {
  FREE_DICT_TRIAL_CHAPTERS,
  isChapterLockedForUser,
  isProDictionary,
  useDictTieringEnabled,
  useHasProAccess,
} from '@/utils/entitlements'
import range from '@/utils/range'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import { useCallback, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import IcOutlineCollectionsBookmark from '~icons/ic/outline-collections-bookmark'
import MajesticonsPaperFoldTextLine from '~icons/majesticons/paper-fold-text-line'
import PajamasReviewList from '~icons/pajamas/review-list'

enum Tab {
  Chapters = 'chapters',
  Errors = 'errors',
  Review = 'review',
}

export default function DictDetail({ dictionary: dict }: { dictionary: Dictionary }) {
  const hasPro = useHasProAccess()
  const dictTieringEnabled = useDictTieringEnabled()
  const isProDict = isProDictionary(dict.id)
  const [currentChapter, setCurrentChapter] = useAtom(currentChapterAtom)
  const [currentDictId, setCurrentDictId] = useAtom(currentDictIdAtom)
  const dictPlaces = useAtomValue(dictPlacesAtom)
  const setDictPlaces = useSetAtom(dictPlacesAtom)
  const setMissedPractice = useSetAtom(missedPracticeAtom)
  const [curTab, setCurTab] = useState<Tab>(Tab.Chapters)
  const setReviewModeInfo = useSetAtom(reviewModeInfoAtom)
  const navigate = useNavigate()
  const { deleteWordRecord } = useDeleteWordRecord()
  const [reload, setReload] = useState(false)

  const chapter = useMemo(() => {
    const raw = dict.id === currentDictId ? currentChapter : dictPlaces[dict.id] ?? 0
    return Math.max(0, Math.min(raw, Math.max(0, dict.chapterCount - 1)))
  }, [currentChapter, currentDictId, dict.chapterCount, dict.id, dictPlaces])
  const { errorWordData, isLoading, error } = useErrorWordData(dict, reload)

  const tableData = useMemo(() => {
    return getRowsFromErrorWordData(errorWordData)
  }, [errorWordData])

  const onDelete = useCallback(
    async (word: string) => {
      await deleteWordRecord(word, dict.id)
      setReload((old) => !old)
    },
    [deleteWordRecord, dict.id],
  )

  const onChangeChapter = useCallback(
    (index: number) => {
      if (isChapterLockedForUser(dict.id, index, hasPro, dictTieringEnabled)) {
        navigate('/go-premium')
        return
      }
      setMissedPractice(null)
      setCurrentDictId(dict.id)
      setCurrentChapter(index)
      setDictPlaces((prev) => ({ ...prev, [dict.id]: index }))
      setReviewModeInfo((old) => ({ ...old, isReviewMode: false }))
      navigate('/')
    },
    [
      dict.id,
      dictTieringEnabled,
      hasPro,
      navigate,
      setCurrentChapter,
      setCurrentDictId,
      setDictPlaces,
      setMissedPractice,
      setReviewModeInfo,
    ],
  )

  const handleTabChange = useCallback(
    (value: Tab) => {
      if (value !== curTab) {
        setCurTab(value)
      }
    },
    [curTab],
  )

  return (
    <div className="flex flex-col overflow-hidden text-zinc-900 dark:text-zinc-100">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 bg-zinc-50/60 px-6 py-5 pr-12 dark:border-zinc-800 dark:bg-zinc-900/50">
        <div className="min-w-0 space-y-1">
          <h3 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">{dict.name}</h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">{dict.description}</p>
          <div className="flex items-center gap-3 pt-1 font-mono text-xs text-zinc-600 dark:text-zinc-300">
            <span>{dict.chapterCount} 章节</span>
            <span className="text-zinc-300 dark:text-zinc-700">·</span>
            <span>共 {dict.length} 词</span>
          </div>
        </div>

        <ToggleGroup
          type="single"
          value={curTab}
          onValueChange={handleTabChange}
          className="rounded-lg border border-zinc-200 bg-zinc-100/80 p-1 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <ToggleGroupItem
            value={Tab.Chapters}
            disabled={curTab === Tab.Chapters}
            className="h-8 rounded-md px-3 text-xs font-medium disabled:opacity-100 data-[state=on]:bg-white data-[state=on]:text-zinc-950 data-[state=on]:shadow-sm dark:data-[state=on]:bg-zinc-800 dark:data-[state=on]:text-zinc-50"
          >
            <MajesticonsPaperFoldTextLine className="mr-1.5 h-3.5 w-3.5" />
            章节选择
          </ToggleGroupItem>
          {errorWordData.length > 0 && (
            <>
              <ToggleGroupItem
                value={Tab.Errors}
                disabled={curTab === Tab.Errors}
                className="h-8 rounded-md px-3 text-xs font-medium disabled:opacity-100 data-[state=on]:bg-white data-[state=on]:text-zinc-950 data-[state=on]:shadow-sm dark:data-[state=on]:bg-zinc-800 dark:data-[state=on]:text-zinc-50"
              >
                <IcOutlineCollectionsBookmark className="mr-1.5 h-3.5 w-3.5" />
                查看错题
              </ToggleGroupItem>
              <ToggleGroupItem
                value={Tab.Review}
                disabled={curTab === Tab.Review}
                className="h-8 rounded-md px-3 text-xs font-medium disabled:opacity-100 data-[state=on]:bg-white data-[state=on]:text-zinc-950 data-[state=on]:shadow-sm dark:data-[state=on]:bg-zinc-800 dark:data-[state=on]:text-zinc-50"
              >
                <PajamasReviewList className="mr-1.5 h-3.5 w-3.5" />
                错题回顾
              </ToggleGroupItem>
            </>
          )}
        </ToggleGroup>
      </div>

      <div className="p-6">
        <Tabs value={curTab} className="h-[28rem] w-full">
          <TabsContent value={Tab.Chapters} className="mt-0 h-full">
            <ScrollArea className="h-[28rem] pr-2">
              {dictTieringEnabled && !hasPro && isProDict && (
                <div className="mb-4">
                  <ProInlineNotice
                    compact
                    title={`PRO 词库 · 前 ${FREE_DICT_TRIAL_CHAPTERS} 章免费试练`}
                    description={`开通 PRO 解锁「${dict.name}」全部 ${dict.chapterCount} 个章节。`}
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {range(0, dict.chapterCount, 1).map((index) => (
                  <Chapter
                    key={`${dict.id}-${index}`}
                    index={index}
                    label={getChapterName(dict, index)}
                    checked={chapter === index}
                    dictID={dict.id}
                    locked={isChapterLockedForUser(dict.id, index, hasPro, dictTieringEnabled)}
                    onChange={onChangeChapter}
                  />
                ))}
              </div>
            </ScrollArea>
          </TabsContent>
          <TabsContent value={Tab.Errors} className="mt-0 h-full">
            <ErrorTable data={tableData} isLoading={isLoading} error={error} onDelete={onDelete} />
          </TabsContent>
          <TabsContent value={Tab.Review} className="mt-0 h-full">
            <ReviewDetail errorData={errorWordData} dict={dict} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
