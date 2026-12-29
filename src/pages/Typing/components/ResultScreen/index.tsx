import { TypingContext, TypingStateActionType } from '../../store'
import ShareButton from '../ShareButton'
import ConclusionBar from './ConclusionBar'
import RemarkRing from './RemarkRing'
import WordChip from './WordChip'
import Tooltip from '@/components/Tooltip'
import {
  currentChapterAtom,
  currentDictInfoAtom,
  isReviewModeAtom,
  missedPracticeAtom,
  practiceQueueAtom,
  randomConfigAtom,
  reviewModeInfoAtom,
  wordDictationConfigAtom,
} from '@/store'
import { isChapterLockedForUser, useDictTieringEnabled, useHasProAccess } from '@/utils/entitlements'
import { Transition } from '@headlessui/react'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import { useCallback, useContext, useEffect, useMemo } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import { useNavigate } from 'react-router-dom'
import IexportWords from '~icons/icon-park-outline/excel'
import IconX from '~icons/tabler/x'

const ResultScreen = () => {
  // eslint-disable-next-line  @typescript-eslint/no-non-null-assertion
  const { state, dispatch } = useContext(TypingContext)!

  const hasPro = useHasProAccess()
  const dictTieringEnabled = useDictTieringEnabled()
  const setWordDictationConfig = useSetAtom(wordDictationConfigAtom)
  const currentDictInfo = useAtomValue(currentDictInfoAtom)
  const [currentChapter, setCurrentChapter] = useAtom(currentChapterAtom)
  const setMissedPractice = useSetAtom(missedPracticeAtom)
  const [practiceQueue, setPracticeQueue] = useAtom(practiceQueueAtom)
  const randomConfig = useAtomValue(randomConfigAtom)
  const navigate = useNavigate()

  const setReviewModeInfo = useSetAtom(reviewModeInfoAtom)
  const isReviewMode = useAtomValue(isReviewModeAtom)

  useEffect(() => {
    // tick a zero timer to calc the stats
    dispatch({ type: TypingStateActionType.TICK_TIMER, addTime: 0 })
  }, [dispatch])

  const exportWords = useCallback(() => {
    const { words, userInputLogs } = state.chapterData
    const exportData = userInputLogs.map((log) => {
      const word = words[log.index]
      const wordName = word.name
      return {
        ...word,
        trans: word.trans.join(';'),
        correctCount: log.correctCount,
        wrongCount: log.wrongCount,
        wrongLetters: Object.entries(log.LetterMistakes)
          .map(([key, mistakes]) => `${wordName[Number(key)]}:${mistakes.length}`)
          .join(';'),
      }
    })

    import('xlsx')
      .then(({ utils, writeFileXLSX }) => {
        const ws = utils.json_to_sheet(exportData)
        const wb = utils.book_new()
        utils.book_append_sheet(wb, ws, 'Data')
        writeFileXLSX(wb, `${currentDictInfo.name}第${currentChapter + 1}章.xlsx`)
      })
      .catch(() => {
        console.log('写入 xlsx 模块导入失败')
      })
  }, [currentChapter, currentDictInfo.name, state.chapterData])

  const wrongWords = useMemo(() => {
    return state.chapterData.userInputLogs
      .filter((log) => log.wrongCount > 0)
      .map((log) => state.chapterData.words[log.index])
      .filter((word) => word !== undefined)
  }, [state.chapterData.userInputLogs, state.chapterData.words])

  const isLastChapter = useMemo(() => {
    return currentChapter >= currentDictInfo.chapterCount - 1
  }, [currentChapter, currentDictInfo])

  const isNextChapterLocked = useMemo(
    () =>
      !isLastChapter &&
      !isReviewMode &&
      !practiceQueue &&
      isChapterLockedForUser(currentDictInfo.id, currentChapter + 1, hasPro, dictTieringEnabled),
    [currentChapter, currentDictInfo.id, dictTieringEnabled, hasPro, isLastChapter, isReviewMode, practiceQueue],
  )

  const correctRate = useMemo(() => {
    const chapterLength = state.chapterData.words.length
    const correctCount = chapterLength - wrongWords.length
    return Math.floor((correctCount / chapterLength) * 100)
  }, [state.chapterData.words.length, wrongWords.length])

  const mistakeLevel = useMemo(() => {
    if (correctRate >= 85) {
      return 0
    } else if (correctRate >= 70) {
      return 1
    } else {
      return 2
    }
  }, [correctRate])

  const timeString = useMemo(() => {
    const seconds = state.timerData.time
    const minutes = Math.floor(seconds / 60)
    const minuteString = minutes < 10 ? '0' + minutes : minutes + ''
    const restSeconds = seconds % 60
    const secondString = restSeconds < 10 ? '0' + restSeconds : restSeconds + ''
    return `${minuteString}:${secondString}`
  }, [state.timerData.time])

  const repeatButtonHandler = useCallback(async () => {
    if (isReviewMode) {
      return
    }

    setMissedPractice(null)
    setWordDictationConfig((old) => {
      if (old.isOpen) {
        if (old.openBy === 'auto') {
          return { ...old, isOpen: false }
        }
      }
      return old
    })
    dispatch({ type: TypingStateActionType.REPEAT_CHAPTER, shouldShuffle: randomConfig.isOpen })
  }, [isReviewMode, setMissedPractice, setWordDictationConfig, dispatch, randomConfig.isOpen])

  const practiceWrongWordsHandler = useCallback(() => {
    if (isReviewMode || wrongWords.length === 0) {
      return
    }
    setWordDictationConfig((old) => (old.isOpen && old.openBy === 'auto' ? { ...old, isOpen: false } : old))
    setMissedPractice({
      dictId: currentDictInfo.id,
      chapter: currentChapter,
      words: wrongWords.map((word) => ({
        name: word.name,
        trans: word.trans,
        usphone: word.usphone,
        ukphone: word.ukphone,
        notation: word.notation,
        chapter: word.chapter,
      })),
    })
    dispatch({ type: TypingStateActionType.REPEAT_CHAPTER, shouldShuffle: false })
  }, [isReviewMode, wrongWords, setWordDictationConfig, setMissedPractice, currentDictInfo.id, currentChapter, dispatch])

  const dictationButtonHandler = useCallback(async () => {
    if (isReviewMode) {
      return
    }

    setWordDictationConfig((old) => ({ ...old, isOpen: true, openBy: 'auto' }))
    dispatch({ type: TypingStateActionType.REPEAT_CHAPTER, shouldShuffle: randomConfig.isOpen })
  }, [isReviewMode, setWordDictationConfig, dispatch, randomConfig.isOpen])

  const nextButtonHandler = useCallback(() => {
    if (isReviewMode) {
      return
    }

    setMissedPractice(null)
    setWordDictationConfig((old) => {
      if (old.isOpen) {
        if (old.openBy === 'auto') {
          return { ...old, isOpen: false }
        }
      }
      return old
    })
    if (!isLastChapter) {
      if (isNextChapterLocked) {
        navigate('/go-premium')
        return
      }
      setCurrentChapter((old) => old + 1)
      dispatch({ type: TypingStateActionType.NEXT_CHAPTER })
    }
  }, [dispatch, isLastChapter, isNextChapterLocked, isReviewMode, navigate, setCurrentChapter, setMissedPractice, setWordDictationConfig])

  const exitButtonHandler = useCallback(() => {
    if (practiceQueue) {
      setPracticeQueue(null)
      navigate(practiceQueue.mode === 'daily-review' ? '/review' : '/word-book')
      return
    }
    if (isReviewMode) {
      setCurrentChapter(0)
      setReviewModeInfo((old) => ({ ...old, isReviewMode: false }))
    } else {
      setMissedPractice(null)
      dispatch({ type: TypingStateActionType.REPEAT_CHAPTER, shouldShuffle: false })
    }
  }, [dispatch, isReviewMode, navigate, practiceQueue, setCurrentChapter, setMissedPractice, setPracticeQueue, setReviewModeInfo])

  const onNavigateToGallery = useCallback(() => {
    setCurrentChapter(0)
    setReviewModeInfo((old) => ({ ...old, isReviewMode: false }))
    navigate('/gallery')
  }, [navigate, setCurrentChapter, setReviewModeInfo])

  useHotkeys(
    'enter',
    () => {
      nextButtonHandler()
    },
    { preventDefault: true },
  )

  useHotkeys(
    'space',
    (e) => {
      // 火狐浏览器的阻止事件无效，会导致按空格键后 再次输入正确的第一个字母会报错
      e.stopPropagation()
      repeatButtonHandler()
    },
    { preventDefault: true },
  )

  useHotkeys(
    'shift+enter',
    () => {
      dictationButtonHandler()
    },
    { preventDefault: true },
  )

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto">
      <div className="bg-zinc-950/55 absolute inset-0 backdrop-blur-[2px]"></div>
      <Transition
        show={true}
        enter="ease-out duration-200"
        enterFrom="opacity-0"
        enterTo="opacity-100"
        leave="ease-in duration-150"
        leaveFrom="opacity-100"
        leaveTo="opacity-0"
      >
        <div className="flex min-h-screen items-center justify-center p-4">
          <div className="relative flex w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white p-8 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-4 dark:border-zinc-800">
              <div>
                <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                  {practiceQueue
                    ? practiceQueue.title
                    : `${currentDictInfo.name} ${isReviewMode ? '错题复习' : '第 ' + (currentChapter + 1) + ' 章'}`}
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">本章节练习结算</p>
              </div>
              <button
                type="button"
                onClick={exitButtonHandler}
                aria-label="关闭结算"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              >
                <IconX className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-6 flex flex-col gap-6 md:flex-row">
              <div className="flex shrink-0 flex-row items-center justify-center gap-4 md:flex-col md:gap-3">
                <RemarkRing remark={`${state.timerData.accuracy}%`} caption="正确率" percentage={state.timerData.accuracy} size={6.5} />
                <RemarkRing remark={timeString} caption="章节耗时" size={6.5} />
                <RemarkRing remark={state.timerData.wpm + ''} caption="WPM" size={6.5} />
              </div>

              <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-900/50">
                <div className="customized-scrollbar flex h-72 flex-row flex-wrap content-start gap-2.5 overflow-y-auto overflow-x-hidden p-5">
                  {wrongWords.length > 0 ? (
                    wrongWords.map((word, index) => <WordChip key={`${index}-${word.name}`} word={word} />)
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-sm text-zinc-500 dark:text-zinc-400">
                      本次练习没有拼写错误
                    </div>
                  )}
                </div>
                <div className="flex w-full flex-row items-center justify-between border-t border-zinc-200 bg-white px-4 dark:border-zinc-800 dark:bg-zinc-900">
                  <ConclusionBar mistakeLevel={mistakeLevel} mistakeCount={wrongWords.length} />
                </div>
              </div>

              {!isReviewMode && (
                <div className="flex flex-row items-center justify-center gap-3 md:flex-col md:justify-end">
                  <ShareButton />
                  <button
                    type="button"
                    onClick={exportWords}
                    title="导出 Excel"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  >
                    <IexportWords className="h-4.5 w-4.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-zinc-200 pt-5 dark:border-zinc-800">
              {!isReviewMode && (
                <>
                  {wrongWords.length > 0 && (
                    <button
                      className="inline-flex h-10 items-center justify-center rounded-lg border border-orange-500/40 bg-orange-500/10 px-5 text-sm font-medium text-orange-700 transition-colors hover:bg-orange-500/20 focus:outline-none dark:text-orange-300"
                      type="button"
                      onClick={practiceWrongWordsHandler}
                      title="只再练没记住的词"
                    >
                      只练错词 ({wrongWords.length})
                    </button>
                  )}
                  <Tooltip content="快捷键：shift + enter">
                    <button
                      className="inline-flex h-10 items-center justify-center rounded-lg border border-zinc-200 bg-white px-5 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-100 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      type="button"
                      onClick={dictationButtonHandler}
                      title="默写本章节"
                    >
                      默写本章节
                    </button>
                  </Tooltip>
                  <Tooltip content="快捷键：space">
                    <button
                      className="inline-flex h-10 items-center justify-center rounded-lg border border-zinc-200 bg-white px-5 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-100 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      type="button"
                      onClick={repeatButtonHandler}
                      title="重复本章节"
                    >
                      重复本章节
                    </button>
                  </Tooltip>
                </>
              )}
              {practiceQueue && (
                <button
                  className="inline-flex h-10 items-center justify-center rounded-lg border border-zinc-200 bg-white px-5 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-100 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  type="button"
                  onClick={() => {
                    setPracticeQueue(null)
                    navigate('/')
                  }}
                >
                  继续词库练习
                </button>
              )}
              {!isLastChapter && !isReviewMode && !practiceQueue && (
                <Tooltip content={isNextChapterLocked ? '开通 PRO 解锁全部章节' : '快捷键：enter'}>
                  <button
                    className="my-btn-primary h-10 px-6 text-sm font-semibold"
                    type="button"
                    onClick={nextButtonHandler}
                    title={isNextChapterLocked ? '开通 PRO 解锁下一章' : '下一章节'}
                  >
                    {isNextChapterLocked ? '开通 PRO 解锁下一章' : '下一章节'}
                  </button>
                </Tooltip>
              )}

              {isReviewMode && (
                <button
                  className="my-btn-primary h-10 px-6 text-sm font-semibold"
                  type="button"
                  onClick={onNavigateToGallery}
                  title="练习其他章节"
                >
                  练习其他章节
                </button>
              )}
            </div>
          </div>
        </div>
      </Transition>
    </div>
  )
}

export default ResultScreen
