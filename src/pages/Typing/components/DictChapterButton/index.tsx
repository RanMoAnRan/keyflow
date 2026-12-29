import { ProBadge } from '@/components/ProGate'
import Tooltip from '@/components/Tooltip'
import { currentChapterAtom, currentDictInfoAtom, dictPlacesAtom, isReviewModeAtom, missedPracticeAtom, practiceQueueAtom } from '@/store'
import { getChapterName } from '@/utils'
import { isChapterLockedForUser, useDictTieringEnabled, useHasProAccess } from '@/utils/entitlements'
import range from '@/utils/range'
import { Listbox, Transition } from '@headlessui/react'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import { Fragment } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import IconCheck from '~icons/tabler/check'
import IconX from '~icons/tabler/x'

interface DictChapterButtonProps {
  hideDictSwitch?: boolean
}

export const DictChapterButton = ({ hideDictSwitch = false }: DictChapterButtonProps) => {
  const hasPro = useHasProAccess()
  const dictTieringEnabled = useDictTieringEnabled()
  const navigate = useNavigate()
  const currentDictInfo = useAtomValue(currentDictInfoAtom)
  const [currentChapter, setCurrentChapter] = useAtom(currentChapterAtom)
  const setDictPlaces = useSetAtom(dictPlacesAtom)
  const [missedPractice, setMissedPractice] = useAtom(missedPracticeAtom)
  const [practiceQueue, setPracticeQueue] = useAtom(practiceQueueAtom)
  const chapterCount = currentDictInfo.chapterCount
  const isReviewMode = useAtomValue(isReviewModeAtom)

  const isMissedActive =
    !practiceQueue && Boolean(missedPractice && missedPractice.dictId === currentDictInfo.id && missedPractice.chapter === currentChapter)

  const handleChangeChapter = (chapterIndex: number) => {
    if (isChapterLockedForUser(currentDictInfo.id, chapterIndex, hasPro, dictTieringEnabled)) {
      navigate('/go-premium')
      return
    }
    setMissedPractice(null)
    setPracticeQueue(null)
    setCurrentChapter(chapterIndex)
    setDictPlaces((prev) => ({ ...prev, [currentDictInfo.id]: chapterIndex }))
  }

  const handleKeyDown: React.KeyboardEventHandler<HTMLButtonElement> = (event) => {
    if (event.key === ' ') {
      event.preventDefault()
    }
  }

  if (practiceQueue) {
    return (
      <div className="flex items-center gap-2">
        <span className="border-orange-500/35 inline-flex h-8 items-center rounded-lg border bg-orange-500/10 px-3 text-xs font-semibold text-orange-700 dark:text-orange-300">
          {practiceQueue.title}
        </span>
        <button
          type="button"
          onClick={() => setPracticeQueue(null)}
          title="退出当前专项练习，回到词库章节"
          className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-600 transition-colors hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:text-zinc-100"
        >
          <span>退出</span>
          <IconX className="h-3 w-3" />
        </button>
      </div>
    )
  }

  return (
    <div className="flex items-center gap-1">
      {!hideDictSwitch && (
        <Tooltip content="词典切换" placement="bottom">
          <NavLink
            className="inline-flex h-8 items-center whitespace-nowrap rounded-lg px-2.5 text-sm font-semibold text-zinc-900 transition-colors hover:bg-zinc-100 focus:outline-none dark:text-zinc-100 dark:hover:bg-zinc-800"
            to="/gallery"
          >
            {currentDictInfo.name}
            {isReviewMode && (
              <span className="bg-orange-500/15 ml-1.5 rounded px-1.5 py-0.5 text-[11px] font-medium text-orange-700 dark:text-orange-300">
                错题复习
              </span>
            )}
          </NavLink>
        </Tooltip>
      )}
      {!isReviewMode && (
        <Tooltip content="章节切换" placement="bottom">
          <Listbox value={currentChapter} onChange={handleChangeChapter}>
            <div className="relative">
              <Listbox.Button
                onKeyDown={handleKeyDown}
                className="inline-flex h-8 max-w-[14rem] items-center whitespace-nowrap rounded-lg border border-zinc-200/80 bg-zinc-50 px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-100 focus:outline-none dark:border-zinc-700/80 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:bg-zinc-800"
              >
                <span className="truncate">{getChapterName(currentDictInfo, currentChapter)}</span>
              </Listbox.Button>
              <Transition as={Fragment} leave="transition ease-in duration-100" leaveFrom="opacity-100" leaveTo="opacity-0">
                <Listbox.Options className="listbox-options left-0 z-30 w-auto min-w-[10rem] max-w-[18rem] whitespace-nowrap">
                  {range(0, chapterCount, 1).map((index) => {
                    const locked = isChapterLockedForUser(currentDictInfo.id, index, hasPro, dictTieringEnabled)
                    return (
                      <Listbox.Option key={index} value={index}>
                        {({ selected }) => (
                          <div className="group flex cursor-pointer items-center justify-between gap-2 whitespace-nowrap">
                            {selected ? (
                              <span className="listbox-options-icon shrink-0">
                                <IconCheck className="h-3.5 w-3.5 focus:outline-none" />
                              </span>
                            ) : null}
                            <span className={`truncate ${locked ? 'text-zinc-400 dark:text-zinc-500' : ''}`}>
                              {getChapterName(currentDictInfo, index)}
                            </span>
                            {locked && <ProBadge />}
                          </div>
                        )}
                      </Listbox.Option>
                    )
                  })}
                </Listbox.Options>
              </Transition>
            </div>
          </Listbox>
        </Tooltip>
      )}
      {isMissedActive && (
        <button
          type="button"
          onClick={() => setMissedPractice(null)}
          title="退出错词重练，返回完整章节"
          className="ml-1 inline-flex h-7 items-center gap-1 rounded-md border border-orange-500/30 bg-orange-500/10 px-2 text-[11px] font-medium text-orange-700 transition-colors hover:bg-orange-500/20 dark:text-orange-300"
        >
          <span>错词重练</span>
          <IconX className="h-3 w-3" />
        </button>
      )}
    </div>
  )
}
