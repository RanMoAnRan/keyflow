import { TypingContext, TypingStateActionType } from '../../store'
import type { TypingState } from '../../store/type'
import PrevAndNextWord from '../PrevAndNextWord'
import Progress from '../Progress'
import Example from './components/Example'
import Phonetic from './components/Phonetic'
import PhonicsBar from './components/PhonicsBar'
import SyllableBar from './components/SyllableBar'
import Translation from './components/Translation'
import WordComponent from './components/Word'
import { usePrefetchPronunciationSound } from '@/hooks/usePronunciation'
import { idDictionaryMap } from '@/resources/dictionary'
import {
  currentDictInfoAtom,
  isReviewModeAtom,
  isShowAnswerOnHoverAtom,
  isShowExampleAtom,
  isShowPrevAndNextWordAtom,
  loopWordConfigAtom,
  phoneticConfigAtom,
  reviewModeInfoAtom,
  wordDictationConfigAtom,
} from '@/store'
import type { Word } from '@/typings'
import { removeKnownWord } from '@/utils/db/known-words'
import { useAtomValue, useSetAtom } from 'jotai'
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'

export default function WordPanel() {
  // eslint-disable-next-line  @typescript-eslint/no-non-null-assertion
  const { state, dispatch } = useContext(TypingContext)!
  const phoneticConfig = useAtomValue(phoneticConfigAtom)
  const isShowPrevAndNextWord = useAtomValue(isShowPrevAndNextWordAtom)
  const isShowExample = useAtomValue(isShowExampleAtom)
  const isShowAnswerOnHover = useAtomValue(isShowAnswerOnHoverAtom)
  const wordDictationConfig = useAtomValue(wordDictationConfigAtom)
  const currentDictInfo = useAtomValue(currentDictInfoAtom)
  const [wordComponentKey, setWordComponentKey] = useState(0)
  const [currentWordExerciseCount, setCurrentWordExerciseCount] = useState(0)
  const { times: loopWordTimes } = useAtomValue(loopWordConfigAtom)
  const currentWord = state.chapterData.words[state.chapterData.index]
  const nextWord = state.chapterData.words[state.chapterData.index + 1] as Word | undefined

  const setReviewModeInfo = useSetAtom(reviewModeInfoAtom)
  const isReviewMode = useAtomValue(isReviewModeAtom)
  const [knownToast, setKnownToast] = useState<{ word: Word; sourceDictId: string } | null>(null)
  const toastTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    }
  }, [])

  const prevIndex = useMemo(() => {
    const newIndex = state.chapterData.index - 1
    return newIndex < 0 ? 0 : newIndex
  }, [state.chapterData.index])
  const nextIndex = useMemo(() => {
    const newIndex = state.chapterData.index + 1
    return newIndex > state.chapterData.words.length - 1 ? state.chapterData.words.length - 1 : newIndex
  }, [state.chapterData.index, state.chapterData.words.length])

  usePrefetchPronunciationSound(nextWord?.name)

  const reloadCurrentWordComponent = useCallback(() => {
    setWordComponentKey((old) => old + 1)
  }, [])

  const updateReviewRecord = useCallback(
    (state: TypingState) => {
      setReviewModeInfo((old) => ({
        ...old,
        reviewRecord: old.reviewRecord ? { ...old.reviewRecord, index: state.chapterData.index } : undefined,
      }))
    },
    [setReviewModeInfo],
  )

  const onFinish = useCallback(() => {
    if (state.chapterData.index < state.chapterData.words.length - 1 || currentWordExerciseCount < loopWordTimes - 1) {
      // 用户完成当前单词
      if (currentWordExerciseCount < loopWordTimes - 1) {
        setCurrentWordExerciseCount((old) => old + 1)
        dispatch({ type: TypingStateActionType.LOOP_CURRENT_WORD })
        reloadCurrentWordComponent()
      } else {
        setCurrentWordExerciseCount(0)
        if (isReviewMode) {
          dispatch({
            type: TypingStateActionType.NEXT_WORD,
            payload: {
              updateReviewRecord,
            },
          })
        } else {
          dispatch({ type: TypingStateActionType.NEXT_WORD })
        }
      }
    } else {
      // 用户完成当前章节
      dispatch({ type: TypingStateActionType.FINISH_CHAPTER })
      if (isReviewMode) {
        setReviewModeInfo((old) => ({ ...old, reviewRecord: old.reviewRecord ? { ...old.reviewRecord, isFinished: true } : undefined }))
      }
    }
  }, [
    state.chapterData.index,
    state.chapterData.words.length,
    currentWordExerciseCount,
    loopWordTimes,
    dispatch,
    reloadCurrentWordComponent,
    isReviewMode,
    updateReviewRecord,
    setReviewModeInfo,
  ])

  const onSkipWord = useCallback(
    (type: 'prev' | 'next') => {
      if (type === 'prev') {
        dispatch({ type: TypingStateActionType.SKIP_2_WORD_INDEX, newIndex: prevIndex })
      }

      if (type === 'next') {
        dispatch({ type: TypingStateActionType.SKIP_2_WORD_INDEX, newIndex: nextIndex })
      }
    },
    [dispatch, prevIndex, nextIndex],
  )

  useHotkeys(
    'Ctrl + Shift + ArrowLeft',
    (e) => {
      e.preventDefault()
      onSkipWord('prev')
    },
    { preventDefault: true },
  )

  useHotkeys(
    'Ctrl + Shift + ArrowRight',
    (e) => {
      e.preventDefault()
      onSkipWord('next')
    },
    { preventDefault: true },
  )
  const [isHoveringTranslation, setIsHoveringTranslation] = useState(false)
  const [isTabHeld, setIsTabHeld] = useState(false)

  useEffect(() => {
    const onBlur = () => setIsTabHeld(false)
    window.addEventListener('blur', onBlur)
    return () => window.removeEventListener('blur', onBlur)
  }, [])

  useHotkeys(
    'tab',
    () => {
      setIsTabHeld(true)
    },
    { enableOnFormTags: true, preventDefault: true },
    [],
  )

  useHotkeys(
    'tab',
    () => {
      setIsTabHeld(false)
    },
    { enableOnFormTags: true, keyup: true, preventDefault: true },
    [],
  )

  const shouldShowTranslation = useMemo(() => {
    return isHoveringTranslation || isTabHeld || state.isTransVisible
  }, [isHoveringTranslation, isTabHeld, state.isTransVisible])

  const shouldShowExampleTrans = useMemo(() => {
    return isTabHeld || state.isTransVisible
  }, [isTabHeld, state.isTransVisible])

  const isWordHiddenInDictation = wordDictationConfig.isOpen && !(isShowAnswerOnHover && isTabHeld)

  const handleMarkKnown = useCallback(
    (markedWord: Word, sourceDictId: string) => {
      setKnownToast({ word: markedWord, sourceDictId })
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
      toastTimerRef.current = window.setTimeout(() => setKnownToast(null), 4000)
      if (state.chapterData.index < state.chapterData.words.length - 1) {
        setCurrentWordExerciseCount(0)
        dispatch({ type: TypingStateActionType.NEXT_WORD })
      } else {
        dispatch({ type: TypingStateActionType.FINISH_CHAPTER })
      }
    },
    [dispatch, state.chapterData.index, state.chapterData.words.length],
  )

  const handleUndoKnown = useCallback(async () => {
    if (!knownToast) return
    const dict = idDictionaryMap[knownToast.sourceDictId] || currentDictInfo
    await removeKnownWord(knownToast.word, dict.language)
    setKnownToast(null)
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
  }, [currentDictInfo, knownToast])

  const activeExampleDictId = currentWord?.dict || currentDictInfo.id
  const activeLanguage = (currentWord?.dict && idDictionaryMap[currentWord.dict]?.language) || currentDictInfo.language

  return (
    <div className="flex h-full w-full max-w-5xl flex-col items-center justify-center px-6">
      <div className="flex h-20 w-full shrink-0 grow-0 items-center justify-between px-4">
        {isShowPrevAndNextWord && state.isTyping && (
          <>
            <PrevAndNextWord type="prev" />
            <PrevAndNextWord type="next" />
          </>
        )}
      </div>
      <div className="flex w-full flex-grow flex-col items-center justify-center">
        {currentWord && (
          <div className="relative flex w-full justify-center py-8">
            {!state.isTyping && (
              <div className="absolute inset-0 z-10 flex items-center justify-center backdrop-blur-[6px]">
                <div className="inline-flex items-center gap-3 rounded-xl border border-zinc-200/90 bg-white/95 px-6 py-3 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/95">
                  <span className="h-2 w-2 rounded-full bg-orange-600 dark:bg-orange-500" aria-hidden />
                  <p className="select-none text-sm font-medium text-zinc-800 dark:text-zinc-100">
                    按任意键{state.timerData.time ? '继续' : '开始'}
                  </p>
                  <kbd className="kf-kbd">Enter</kbd>
                </div>
              </div>
            )}
            <div className="relative flex flex-col items-center">
              <WordComponent word={currentWord} onFinish={onFinish} onMarkKnown={handleMarkKnown} key={wordComponentKey} />
              {phoneticConfig.isOpen && <Phonetic word={currentWord} />}
              <SyllableBar word={currentWord} language={activeLanguage} isHiddenInDictation={isWordHiddenInDictation} />
              <PhonicsBar word={currentWord} language={activeLanguage} isHiddenInDictation={isWordHiddenInDictation} />
              <Translation
                trans={currentWord.trans.join('；')}
                showTrans={shouldShowTranslation}
                onMouseEnter={() => setIsHoveringTranslation(true)}
                onMouseLeave={() => setIsHoveringTranslation(false)}
              />
              {isShowExample && (
                <Example
                  dictId={activeExampleDictId}
                  wordName={currentWord.name}
                  notation={currentWord.notation}
                  showTrans={shouldShowExampleTrans}
                  isWordHidden={isWordHiddenInDictation}
                  isTabHeld={isTabHeld}
                />
              )}
            </div>
          </div>
        )}
      </div>
      <Progress className={`mb-4 mt-auto transition-opacity duration-200 ${state.isTyping ? 'opacity-100' : 'opacity-0'}`} />
      {knownToast && (
        <div className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs text-zinc-800 shadow-lg dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
          <span>
            已将 <strong className="font-mono font-semibold text-zinc-950 dark:text-white">{knownToast.word.name}</strong> 标为熟词
          </span>
          <button type="button" onClick={handleUndoKnown} className="font-semibold text-orange-600 hover:underline dark:text-orange-400">
            撤销
          </button>
        </div>
      )}
    </div>
  )
}
