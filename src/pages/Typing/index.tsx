import { DictChapterButton } from './components/DictChapterButton'
import PronunciationSwitcher from './components/PronunciationSwitcher'
import ResultScreen from './components/ResultScreen'
import Speed from './components/Speed'
import StartButton from './components/StartButton'
import Switcher from './components/Switcher'
import WordList from './components/WordList'
import WordPanel from './components/WordPanel'
import { useConfetti } from './hooks/useConfetti'
import { useWordList } from './hooks/useWordList'
import { TypingContext, TypingStateActionType, initialState, typingReducer } from './store'
import Header from '@/components/Header'
import { ProGateCard } from '@/components/ProGate'
import Tooltip from '@/components/Tooltip'
import { idDictionaryMap } from '@/resources/dictionary'
import {
  currentChapterAtom,
  currentDictIdAtom,
  currentDictInfoAtom,
  dictPlacesAtom,
  isReviewModeAtom,
  missedPracticeAtom,
  practiceQueueAtom,
  randomConfigAtom,
  reviewModeInfoAtom,
} from '@/store'
import { IsDesktop, isLegal } from '@/utils'
import { useSaveChapterRecord } from '@/utils/db'
import { FREE_DICT_TRIAL_CHAPTERS, isChapterLockedForUser, useDictTieringEnabled, useHasProAccess } from '@/utils/entitlements'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import type React from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { useImmerReducer } from 'use-immer'

const App: React.FC = () => {
  const hasPro = useHasProAccess()
  const dictTieringEnabled = useDictTieringEnabled()
  const [state, dispatch] = useImmerReducer(typingReducer, structuredClone(initialState))
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const { words, isLoading: isWordListLoading, skippedKnownCount } = useWordList()

  const [currentDictId, setCurrentDictId] = useAtom(currentDictIdAtom)
  const currentDictInfo = useAtomValue(currentDictInfoAtom)
  const [currentChapter, setCurrentChapter] = useAtom(currentChapterAtom)
  const setDictPlaces = useSetAtom(dictPlacesAtom)
  const [missedPractice, setMissedPractice] = useAtom(missedPracticeAtom)
  const practiceQueue = useAtomValue(practiceQueueAtom)
  const randomConfig = useAtomValue(randomConfigAtom)
  const saveChapterRecord = useSaveChapterRecord()

  const reviewModeInfo = useAtomValue(reviewModeInfoAtom)
  const isReviewMode = useAtomValue(isReviewModeAtom)
  const chapterSessionRef = useRef<string>('')
  const sessionKey = `${practiceQueue ? `${practiceQueue.mode}:${practiceQueue.title}:${practiceQueue.words.length}` : ''}|${
    missedPractice ? `m:${missedPractice.dictId}:${missedPractice.chapter}:${missedPractice.words.length}` : ''
  }|${isReviewMode ? `r:${reviewModeInfo.reviewRecord?.id ?? 0}` : ''}|${currentDictId}|${currentChapter}`

  useEffect(() => {
    if (!IsDesktop()) {
      setTimeout(() => {
        alert(
          ' KeyFlow 目的为提高键盘工作者的英语输入效率，目前暂未适配移动端，希望您使用桌面端浏览器访问。如您使用的是 Ipad 等平板电脑设备，可以使用外接键盘使用本软件。',
        )
      }, 500)
    }
  }, [])

  useEffect(() => {
    const id = currentDictId
    if (!(id in idDictionaryMap)) {
      setCurrentDictId('cet4')
      setCurrentChapter(0)
      return
    }
    setDictPlaces((prev) => (prev[id] === currentChapter ? prev : { ...prev, [id]: currentChapter }))
  }, [currentDictId, currentChapter, setCurrentChapter, setCurrentDictId, setDictPlaces])

  const skipWord = useCallback(() => {
    dispatch({ type: TypingStateActionType.SKIP_WORD })
  }, [dispatch])

  useEffect(() => {
    const onBlur = () => {
      dispatch({ type: TypingStateActionType.SET_IS_TYPING, payload: false })
    }
    window.addEventListener('blur', onBlur)

    return () => {
      window.removeEventListener('blur', onBlur)
    }
  }, [dispatch])

  useEffect(() => {
    const isAllKnown = !isWordListLoading && words.length === 0 && skippedKnownCount > 0
    if (state.chapterData.words?.length > 0 || isAllKnown) {
      setIsLoading(false)
    } else {
      setIsLoading(true)
    }
  }, [state.chapterData.words, isWordListLoading, words.length, skippedKnownCount])

  const isCurrentChapterLocked =
    !practiceQueue && !isReviewMode && isChapterLockedForUser(currentDictInfo.id, currentChapter, hasPro, dictTieringEnabled)

  useEffect(() => {
    if (!state.isTyping && !isCurrentChapterLocked) {
      const onKeyDown = (e: KeyboardEvent) => {
        if (!isLoading && e.key !== 'Enter' && (isLegal(e.key) || e.key === ' ') && !e.altKey && !e.ctrlKey && !e.metaKey) {
          e.preventDefault()
          dispatch({ type: TypingStateActionType.SET_IS_TYPING, payload: true })
        }
      }
      window.addEventListener('keydown', onKeyDown)

      return () => window.removeEventListener('keydown', onKeyDown)
    }
  }, [state.isTyping, isLoading, isCurrentChapterLocked, dispatch])

  useEffect(() => {
    if (words !== undefined && words.length > 0) {
      if (chapterSessionRef.current === sessionKey && state.chapterData.words.length > 0) {
        return
      }
      chapterSessionRef.current = sessionKey
      const initialIndex = isReviewMode && reviewModeInfo.reviewRecord?.index ? reviewModeInfo.reviewRecord.index : 0

      dispatch({
        type: TypingStateActionType.SETUP_CHAPTER,
        payload: { words, shouldShuffle: randomConfig.isOpen, initialIndex },
      })
    } else if (words.length === 0 && skippedKnownCount > 0) {
      chapterSessionRef.current = sessionKey
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [words, sessionKey, skippedKnownCount])

  const allKnownInChapter =
    !practiceQueue && !isReviewMode && !missedPractice && !isWordListLoading && words.length === 0 && skippedKnownCount > 0
  const isLastChapter = currentChapter >= currentDictInfo.chapterCount - 1

  useEffect(() => {
    if (state.isFinished && !state.isSavingRecord) {
      saveChapterRecord(state)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.isFinished, state.isSavingRecord])

  useEffect(() => {
    let intervalId: number
    if (state.isTyping) {
      intervalId = window.setInterval(() => {
        dispatch({ type: TypingStateActionType.TICK_TIMER })
      }, 1000)
    }
    return () => clearInterval(intervalId)
  }, [state.isTyping, dispatch])

  useConfetti(state.isFinished)

  return (
    <TypingContext.Provider value={{ state: state, dispatch }}>
      {state.isFinished && <ResultScreen />}
      <div className="relative flex h-full w-full flex-col overflow-hidden">
        <Header>
          <div className="flex min-w-0 items-center gap-1.5">
            <DictChapterButton />
            <div className="mx-1 h-4 w-px bg-zinc-200 dark:bg-zinc-800" />
            <PronunciationSwitcher />
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <Switcher hideSidebarDuplicatedActions />
            <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-800" />
            <StartButton isLoading={isLoading} />
            {state.isShowSkip && (
              <Tooltip content="跳过该词" placement="bottom">
                <button
                  className="inline-flex h-8 items-center justify-center rounded-lg border border-orange-500/40 bg-orange-500/10 px-3 text-xs font-semibold text-orange-700 transition-colors hover:bg-orange-500/20 focus:outline-none dark:text-orange-300"
                  onClick={skipWord}
                  type="button"
                >
                  Skip
                </button>
              </Tooltip>
            )}
          </div>
        </Header>

        <div className="relative flex min-h-0 flex-1 flex-col items-center justify-between overflow-hidden px-8 pb-8 pt-4">
          <WordList />

          <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center">
            {isCurrentChapterLocked ? (
              <div className="flex flex-col items-center gap-3">
                <ProGateCard
                  title={`解锁「${currentDictInfo.name}」全部 ${currentDictInfo.chapterCount} 章`}
                  description={`PRO 词库免费开放前 ${FREE_DICT_TRIAL_CHAPTERS} 章试练。开通 PRO 即可畅练全部 650+ 考试、留学与专业编程词库。`}
                  features={[
                    '解锁雅思 / 托福 / GRE / 考研等 650+ 词库',
                    '全章节进度同步与错词专项重练',
                    '含 AI 搭配助记、314 篇双语文章与每日复习',
                  ]}
                />
                <button
                  type="button"
                  onClick={() => {
                    setMissedPractice(null)
                    setCurrentChapter(0)
                    setDictPlaces((prev) => ({ ...prev, [currentDictInfo.id]: 0 }))
                  }}
                  className="-mt-4 text-xs font-medium text-zinc-500 underline underline-offset-4 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                >
                  回到第 1 章免费试练
                </button>
              </div>
            ) : isLoading ? (
              <div className="flex flex-col items-center justify-center gap-3">
                <div
                  className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-zinc-300 border-t-orange-600 dark:border-zinc-700 dark:border-t-orange-500"
                  role="status"
                />
                <span className="text-xs text-zinc-500 dark:text-zinc-400">加载词库中...</span>
              </div>
            ) : allKnownInChapter ? (
              <div className="flex max-w-md flex-col items-center justify-center rounded-xl border border-zinc-200 bg-white px-8 py-10 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-900/60">
                <span className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  ✓
                </span>
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">本章全部单词已标熟</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  已自动跳过 {skippedKnownCount} 个熟词，你可以直接进入下一章或在熟词本中管理。
                </p>
                <div className="mt-6 flex items-center gap-3">
                  {!isLastChapter && (
                    <button
                      type="button"
                      onClick={() => setCurrentChapter((prev) => prev + 1)}
                      className="my-btn-primary h-9 px-4 text-xs font-semibold"
                    >
                      前往下一章
                    </button>
                  )}
                  <NavLink
                    to="/word-book"
                    className="inline-flex h-9 items-center justify-center rounded-lg border border-zinc-200 bg-white px-4 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    管理熟词本
                  </NavLink>
                </div>
              </div>
            ) : (
              !state.isFinished && <WordPanel />
            )}
          </div>

          <div className="mt-4 flex w-full shrink-0 flex-col items-center">
            <Speed />
            <div className="hidden items-center justify-center gap-5 pt-3 text-[11px] text-zinc-400 dark:text-zinc-500 sm:flex">
              <span className="inline-flex items-center gap-1.5">
                <kbd className="kf-kbd">Tab</kbd>
                <span>提示</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <kbd className="kf-kbd">Ctrl+J</kbd>
                <span>发音</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <kbd className="kf-kbd">Ctrl+V</kbd>
                <span>默写</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <kbd className="kf-kbd">Enter</kbd>
                <span>开始 / 暂停</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </TypingContext.Provider>
  )
}

export default App
