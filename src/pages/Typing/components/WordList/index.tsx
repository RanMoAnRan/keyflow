import { TypingContext, TypingStateActionType } from '../../store'
import WordCard from './WordCard'
import Drawer from '@/components/Drawer'
import Tooltip from '@/components/Tooltip'
import { currentChapterAtom, currentDictInfoAtom, isReviewModeAtom } from '@/store'
import range from '@/utils/range'
import { Dialog, Listbox, Transition } from '@headlessui/react'
import * as ScrollArea from '@radix-ui/react-scroll-area'
import { useAtom, useAtomValue } from 'jotai'
import { Fragment, useContext, useState } from 'react'
import IconCheck from '~icons/tabler/check'
import IconChevronDown from '~icons/tabler/chevron-down'
import ListIcon from '~icons/tabler/list'
import IconX from '~icons/tabler/x'

export default function WordList() {
  // eslint-disable-next-line  @typescript-eslint/no-non-null-assertion
  const { state, dispatch } = useContext(TypingContext)!

  const [isOpen, setIsOpen] = useState(false)
  const currentDictInfo = useAtomValue(currentDictInfoAtom)
  const isReviewMode = useAtomValue(isReviewModeAtom)
  const [currentChapter, setCurrentChapter] = useAtom(currentChapterAtom)
  const chapterCount = currentDictInfo.chapterCount

  function closeModal() {
    setIsOpen(false)
  }

  function openModal() {
    setIsOpen(true)
    dispatch({ type: TypingStateActionType.SET_IS_TYPING, payload: false })
  }

  return (
    <>
      <div className="absolute left-5 top-1/2 z-20 -translate-y-1/2">
        <Tooltip content="章节词表" placement="top">
          <button
            type="button"
            onClick={openModal}
            aria-label="打开章节词表"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-600 shadow-sm transition-all duration-150 hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 active:scale-[0.98] dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
          >
            <ListIcon className="h-4.5 w-4.5" />
          </button>
        </Tooltip>
      </div>

      <Drawer open={isOpen} onClose={closeModal} classNames="border-l border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        <Dialog.Title
          as="h3"
          className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50/70 px-4 text-sm font-semibold dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-50"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="truncate text-zinc-900 dark:text-zinc-100">{currentDictInfo.name}</span>
            {isReviewMode ? (
              <span className="rounded-md bg-orange-500/10 px-2 py-0.5 text-xs font-medium text-orange-700 dark:text-orange-300">
                错题复习
              </span>
            ) : (
              <Listbox value={currentChapter} onChange={setCurrentChapter}>
                <div className="relative">
                  <Listbox.Button className="flex items-center gap-1 whitespace-nowrap rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800">
                    <span>第 {currentChapter + 1} 章</span>
                    <IconChevronDown className="h-3.5 w-3.5 text-zinc-400" />
                  </Listbox.Button>
                  <Transition as={Fragment} leave="transition ease-in duration-100" leaveFrom="opacity-100" leaveTo="opacity-0">
                    <Listbox.Options className="listbox-options z-40 mt-1.5 w-auto min-w-[8rem] whitespace-nowrap">
                      {range(0, chapterCount, 1).map((index) => (
                        <Listbox.Option key={index} value={index}>
                          {({ selected }) => (
                            <div className="group flex cursor-pointer items-center justify-between whitespace-nowrap">
                              {selected ? (
                                <span className="listbox-options-icon">
                                  <IconCheck className="h-3.5 w-3.5 focus:outline-none" />
                                </span>
                              ) : null}
                              <span className="whitespace-nowrap">第 {index + 1} 章</span>
                            </div>
                          )}
                        </Listbox.Option>
                      ))}
                    </Listbox.Options>
                  </Transition>
                </div>
              </Listbox>
            )}
          </div>
          <button
            type="button"
            onClick={closeModal}
            aria-label="关闭词表"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <IconX className="h-4 w-4" />
          </button>
        </Dialog.Title>
        <ScrollArea.Root className="flex-1 select-none overflow-y-auto">
          <ScrollArea.Viewport className="h-full w-full p-3">
            <div className="flex w-full flex-col gap-1.5">
              {state.chapterData.words?.map((word, index) => {
                return <WordCard word={word} key={`${word.name}_${index}`} isActive={state.chapterData.index === index} />
              })}
            </div>
          </ScrollArea.Viewport>
          <ScrollArea.Scrollbar className="flex touch-none select-none bg-transparent" orientation="vertical"></ScrollArea.Scrollbar>
        </ScrollArea.Root>
      </Drawer>
    </>
  )
}
