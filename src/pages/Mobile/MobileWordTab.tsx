import TouchKeyboard from './TouchKeyboard'
import { ProBadge } from '@/components/ProGate'
import { CHAPTER_LENGTH } from '@/constants'
import useKeySounds from '@/hooks/useKeySounds'
import { dictionaries, idDictionaryMap } from '@/resources/dictionary'
import {
  type PracticeQueueWord,
  currentChapterAtom,
  currentDictIdAtom,
  dictPlacesAtom,
  practiceQueueAtom,
  pronunciationConfigAtom,
  wordDictationConfigAtom,
} from '@/store'
import type { Word, WordExample } from '@/typings'
import { getChapterName, getUTCUnixTimestamp } from '@/utils'
import { db } from '@/utils/db'
import { addKnownWord, isKnownWord, useKnownWordsVersion } from '@/utils/db/known-words'
import type { IWordRecord, LetterMistakes } from '@/utils/db/record'
import { ChapterRecord } from '@/utils/db/record'
import { toggleWordBook, useIsInWordBook } from '@/utils/db/word-book'
import { isChapterLockedForUser, isProDictionary, useDictTieringEnabled, useHasProAccess } from '@/utils/entitlements'
import range from '@/utils/range'
import { speakSentence } from '@/utils/sentenceVoice'
import { examplesFetcher, getExampleUrl, wordListFetcher } from '@/utils/wordListFetcher'
import { useAtom, useAtomValue } from 'jotai'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import useSWR from 'swr'
import IconBookmark from '~icons/tabler/bookmark'
import IconBookmarkFilled from '~icons/tabler/bookmark-filled'
import IconCheck from '~icons/tabler/check'
import IconChevronDown from '~icons/tabler/chevron-down'
import IconEye from '~icons/tabler/eye'
import IconEyeOff from '~icons/tabler/eye-off'
import IconLock from '~icons/tabler/lock'
import IconSearch from '~icons/tabler/search'
import IconX from '~icons/tabler/x'

type DictLangFilter = 'all' | 'en' | 'ja' | 'code' | 'other'
type OverlayMode = 'none' | 'dict' | 'chapter'

type CompletedSummary = {
  mode: 'chapter' | 'queue'
  queueMode?: 'wordbook' | 'daily-review'
  title: string
  totalWords: number
  correctWords: number
  wrongKeystrokes: number
}

const LANG_FILTER_OPTIONS: ReadonlyArray<{ value: DictLangFilter; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'en', label: '英语' },
  { value: 'ja', label: '日语' },
  { value: 'code', label: '编程' },
  { value: 'other', label: '其他' },
]

export default function MobileWordTab() {
  const navigate = useNavigate()
  const [dictId, setDictId] = useAtom(currentDictIdAtom)
  const [chapter, setChapter] = useAtom(currentChapterAtom)
  const [dictPlaces, setDictPlaces] = useAtom(dictPlacesAtom)
  const [practiceQueue, setPracticeQueue] = useAtom(practiceQueueAtom)
  const pronunciationConfig = useAtomValue(pronunciationConfigAtom)
  const [wordDictationConfig, setWordDictationConfig] = useAtom(wordDictationConfigAtom)
  const hasPro = useHasProAccess()
  const dictTieringEnabled = useDictTieringEnabled()
  const knownVersion = useKnownWordsVersion()
  const [playKeySound, playBeepSound, playHintSound] = useKeySounds()

  const [overlay, setOverlay] = useState<OverlayMode>('none')
  const [dictSearch, setDictSearch] = useState('')
  const [dictLangFilter, setDictLangFilter] = useState<DictLangFilter>('all')
  const [wordIndex, setWordIndex] = useState(0)
  const [typedLen, setTypedLen] = useState(0)
  const [wrongFlash, setWrongFlash] = useState(false)
  const [isPeeking, setIsPeeking] = useState(false)
  const [completedState, setCompletedState] = useState<CompletedSummary | null>(null)

  const wordLetterTimesRef = useRef<number[]>([])
  const wordWrongCountRef = useRef(0)
  const wordMistakesRef = useRef<LetterMistakes>({})
  const wordIsPeekedRef = useRef(false)
  const chapterStartRef = useRef<number>(Date.now())
  const chapterCorrectCharsRef = useRef(0)
  const chapterWrongCharsRef = useRef(0)
  const chapterCorrectWordIndexesRef = useRef<Set<number>>(new Set())
  const chapterWordRecordIdsRef = useRef<number[]>([])
  const advanceTimerRef = useRef<number | null>(null)
  const wrongTimerRef = useRef<number | null>(null)

  const currentDict = idDictionaryMap[dictId] ?? idDictionaryMap.cet4
  const { data: allWords } = useSWR(currentDict.url, wordListFetcher)
  const exampleUrl = getExampleUrl(currentDict.id)
  const { data: examples } = useSWR(exampleUrl ?? null, examplesFetcher, { revalidateOnFocus: false })

  useEffect(() => {
    if (practiceQueue) return
    if (chapter < 0 || chapter >= currentDict.chapterCount || isChapterLockedForUser(currentDict.id, chapter, hasPro, dictTieringEnabled)) {
      setChapter(0)
    }
  }, [chapter, currentDict.chapterCount, currentDict.id, dictTieringEnabled, hasPro, practiceQueue, setChapter])

  const resetPerWordStats = useCallback(() => {
    wordLetterTimesRef.current = []
    wordWrongCountRef.current = 0
    wordMistakesRef.current = {}
    wordIsPeekedRef.current = false
  }, [])

  const resetChapterProgress = useCallback(() => {
    if (advanceTimerRef.current) {
      window.clearTimeout(advanceTimerRef.current)
      advanceTimerRef.current = null
    }
    if (wrongTimerRef.current) {
      window.clearTimeout(wrongTimerRef.current)
      wrongTimerRef.current = null
    }
    setWordIndex(0)
    setTypedLen(0)
    setWrongFlash(false)
    setIsPeeking(false)
    setCompletedState(null)
    resetPerWordStats()
    chapterStartRef.current = Date.now()
    chapterCorrectCharsRef.current = 0
    chapterWrongCharsRef.current = 0
    chapterCorrectWordIndexesRef.current = new Set()
    chapterWordRecordIdsRef.current = []
  }, [resetPerWordStats])

  useEffect(() => {
    resetChapterProgress()
  }, [chapter, dictId, practiceQueue, resetChapterProgress])

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current)
      if (wrongTimerRef.current) window.clearTimeout(wrongTimerRef.current)
    }
  }, [])

  const rawChapterWords = useMemo<Word[]>(() => {
    if (!allWords || allWords.length === 0) return []
    const sec = currentDict.sections?.[chapter]
    if (sec) return allWords.slice(sec.start, sec.end)
    return allWords.slice(chapter * CHAPTER_LENGTH, (chapter + 1) * CHAPTER_LENGTH)
  }, [allWords, chapter, currentDict.sections])

  const chapterWords = useMemo<Word[]>(() => {
    if (rawChapterWords.length === 0) return []
    const filtered = rawChapterWords.filter((item) => !isKnownWord(item, currentDict.language))
    return filtered.length > 0 ? filtered : rawChapterWords
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentDict.language, knownVersion, rawChapterWords])

  const practiceWords = useMemo<PracticeQueueWord[]>(() => {
    if (practiceQueue) return practiceQueue.words
    return chapterWords
  }, [chapterWords, practiceQueue])

  const word = practiceWords[wordIndex]
  const target = word?.name ?? ''
  const activeDictId = practiceQueue ? word?.dict || currentDict.id : currentDict.id
  const activeDictInfo = idDictionaryMap[activeDictId] ?? currentDict
  const isSaved = useIsInWordBook(word, activeDictInfo.language)
  const ex = word && examples && !practiceQueue ? (examples[word.name] as WordExample | undefined) : undefined

  const isDictation = wordDictationConfig.isOpen
  const hideUntyped = isDictation && !isPeeking

  const extraKeys = useMemo(() => {
    if (!target) return []
    const chars = new Set<string>()
    for (const ch of target) {
      if (!/[a-zA-Z ]/.test(ch)) {
        chars.add(ch)
      }
    }
    return Array.from(chars).slice(0, 4)
  }, [target])

  const filteredDicts = useMemo(() => {
    const q = dictSearch.trim().toLowerCase()
    return dictionaries.filter((d) => {
      if (dictLangFilter === 'en' && d.language !== 'en') return false
      if (dictLangFilter === 'ja' && d.language !== 'ja' && d.language !== 'romaji') return false
      if (dictLangFilter === 'code' && d.language !== 'code') return false
      if (dictLangFilter === 'other' && ['en', 'ja', 'romaji', 'code'].includes(d.language)) return false
      if (!q) return true
      return (
        d.name.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        d.tags.some((t) => t.toLowerCase().includes(q))
      )
    })
  }, [dictLangFilter, dictSearch])

  const speakWord = useCallback(() => {
    if (!target) return
    try {
      speakSentence(target, {
        mode: 'word',
        accent: pronunciationConfig.type === 'uk' ? 'uk' : 'us',
        volume: pronunciationConfig.volume,
        rate: pronunciationConfig.rate,
      })
    } catch {
      // Ignore autoplay / synthesis failures on mobile browsers
    }
  }, [pronunciationConfig.rate, pronunciationConfig.type, pronunciationConfig.volume, target])

  useEffect(() => {
    if (overlay !== 'none' || completedState || !target || !pronunciationConfig.isOpen) return
    speakWord()
  }, [completedState, overlay, pronunciationConfig.isOpen, speakWord, target, wordIndex])

  const advanceOrFinish = useCallback(
    (justCompleted: boolean) => {
      if (advanceTimerRef.current) {
        window.clearTimeout(advanceTimerRef.current)
        advanceTimerRef.current = null
      }
      setTypedLen(0)
      setWrongFlash(false)
      setIsPeeking(false)
      resetPerWordStats()

      if (wordIndex + 1 < practiceWords.length) {
        setWordIndex((prev) => prev + 1)
        return
      }

      if (justCompleted) {
        if (!practiceQueue) {
          const elapsedSec = Math.max(1, Math.round((Date.now() - chapterStartRef.current) / 1000))
          const chapterRecord = new ChapterRecord(
            currentDict.id,
            chapter,
            elapsedSec,
            chapterCorrectCharsRef.current,
            chapterWrongCharsRef.current,
            practiceWords.length,
            Array.from(chapterCorrectWordIndexesRef.current),
            practiceWords.length,
            chapterWordRecordIdsRef.current,
          )
          void db.chapterRecords.add(chapterRecord).catch(() => {
            // Ignore IndexedDB quota/access errors
          })
        }
        setCompletedState({
          mode: practiceQueue ? 'queue' : 'chapter',
          queueMode: practiceQueue?.mode,
          title: practiceQueue ? practiceQueue.title : `${currentDict.name} · ${getChapterName(currentDict, chapter)}`,
          totalWords: practiceWords.length,
          correctWords: chapterCorrectWordIndexesRef.current.size,
          wrongKeystrokes: chapterWrongCharsRef.current,
        })
      } else {
        setWordIndex(0)
      }
    },
    [chapter, currentDict, practiceQueue, practiceWords.length, resetPerWordStats, wordIndex],
  )

  const handleKey = useCallback(
    (key: string) => {
      if (!word || !target || completedState) return
      const expected = target[typedLen]
      if (!expected) return

      if (key.toLowerCase() === expected.toLowerCase()) {
        wordLetterTimesRef.current.push(Date.now())
        chapterCorrectCharsRef.current += 1
        const next = typedLen + 1
        setTypedLen(next)
        setWrongFlash(false)

        if (next >= target.length) {
          playHintSound()
          const times = wordLetterTimesRef.current
          const timing: number[] = []
          for (let i = 1; i < times.length; i += 1) {
            timing.push(times[i] - times[i - 1])
          }
          const wrongCount = wordWrongCountRef.current
          const record: IWordRecord = {
            word: word.name,
            timeStamp: getUTCUnixTimestamp(),
            dict: activeDictId,
            chapter: practiceQueue ? -1 : chapter,
            timing,
            wrongCount,
            mistakes: { ...wordMistakesRef.current },
            ...(wordIsPeekedRef.current ? { isPeeked: true } : {}),
          }
          if (wrongCount === 0) {
            chapterCorrectWordIndexesRef.current.add(wordIndex)
          }
          void db.wordRecords
            .add(record)
            .then((id) => {
              if (typeof id === 'number' && id > 0) {
                chapterWordRecordIdsRef.current.push(id)
              }
            })
            .catch(() => {
              // Ignore IndexedDB errors
            })
          advanceTimerRef.current = window.setTimeout(() => advanceOrFinish(true), 180)
        } else {
          playKeySound()
        }
      } else {
        playBeepSound()
        wordWrongCountRef.current += 1
        chapterWrongCharsRef.current += 1
        const prevMistakes = wordMistakesRef.current[typedLen] ?? []
        wordMistakesRef.current[typedLen] = [...prevMistakes, key]
        setWrongFlash(true)
        if (wrongTimerRef.current) window.clearTimeout(wrongTimerRef.current)
        wrongTimerRef.current = window.setTimeout(() => {
          setWrongFlash(false)
          setTypedLen(0)
          wordLetterTimesRef.current = []
        }, 260)
      }
    },
    [
      activeDictId,
      advanceOrFinish,
      chapter,
      completedState,
      playBeepSound,
      playHintSound,
      playKeySound,
      practiceQueue,
      target,
      typedLen,
      word,
      wordIndex,
    ],
  )

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (overlay !== 'none' || completedState) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'Backspace') {
        setTypedLen((prev) => Math.max(0, prev - 1))
        return
      }
      if (e.key.length === 1) {
        e.preventDefault()
        handleKey(e.key)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [completedState, handleKey, overlay])

  const handleSelectDict = (nextDictId: string) => {
    const nextDict = idDictionaryMap[nextDictId]
    if (!nextDict) return
    const savedChapter = dictPlaces[nextDictId] ?? 0
    const nextChapter =
      savedChapter >= 0 &&
      savedChapter < nextDict.chapterCount &&
      !isChapterLockedForUser(nextDictId, savedChapter, hasPro, dictTieringEnabled)
        ? savedChapter
        : 0
    setPracticeQueue(null)
    setDictId(nextDictId)
    setChapter(nextChapter)
    setOverlay('none')
  }

  const handleSelectChapter = (chapterIndex: number) => {
    if (isChapterLockedForUser(currentDict.id, chapterIndex, hasPro, dictTieringEnabled)) {
      navigate('/go-premium')
      return
    }
    setPracticeQueue(null)
    setChapter(chapterIndex)
    setDictPlaces((prev) => ({ ...prev, [currentDict.id]: chapterIndex }))
    setOverlay('none')
  }

  const handleToggleDictation = () => {
    setIsPeeking(false)
    setWordDictationConfig((prev) => ({ ...prev, isOpen: !prev.isOpen }))
  }

  if (overlay === 'dict') {
    return (
      <div className="flex min-h-0 flex-1 flex-col p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">切换词库</h2>
          <button type="button" onClick={() => setOverlay('none')} className="text-xs font-medium text-orange-600 dark:text-orange-400">
            完成
          </button>
        </div>
        <div className="relative mb-2.5">
          <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            value={dictSearch}
            onChange={(e) => setDictSearch(e.target.value)}
            placeholder="搜索全部词库名称或标签..."
            className="h-9 w-full rounded-lg border border-zinc-200 bg-white pl-8 pr-3 text-xs text-zinc-900 focus:border-orange-500/60 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </div>
        <div className="mb-3 flex shrink-0 gap-1.5 overflow-x-auto pb-0.5">
          {LANG_FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setDictLangFilter(opt.value)}
              className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                dictLangFilter === opt.value
                  ? 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300'
                  : 'border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400'
              }`}
            >
              {opt.label}
            </button>
          ))}
          <span className="ml-auto self-center whitespace-nowrap font-mono text-[10px] text-zinc-400">{filteredDicts.length} 本</span>
        </div>
        <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
          {filteredDicts.length === 0 ? (
            <p className="py-10 text-center text-xs text-zinc-500">没有找到匹配的词库</p>
          ) : (
            filteredDicts.map((d) => {
              const showPro = dictTieringEnabled && !hasPro && isProDictionary(d.id)
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => handleSelectDict(d.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-xs ${
                    d.id === currentDict.id
                      ? 'border-orange-500/50 bg-orange-50/50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-300'
                      : 'border-zinc-200 bg-white text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate font-medium">{d.name}</span>
                    {showPro && <ProBadge />}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-zinc-400">{d.length}</span>
                </button>
              )
            })
          )}
        </div>
      </div>
    )
  }

  if (overlay === 'chapter') {
    const hasDescriptiveSections = Boolean(currentDict.sections && currentDict.sections.length > 0)
    return (
      <div className="flex min-h-0 flex-1 flex-col p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-50">{currentDict.name}</h2>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">共 {currentDict.chapterCount} 章</p>
          </div>
          <button
            type="button"
            onClick={() => setOverlay('none')}
            className="shrink-0 text-xs font-medium text-orange-600 dark:text-orange-400"
          >
            完成
          </button>
        </div>
        <div
          className={`min-h-0 flex-1 overflow-y-auto ${hasDescriptiveSections ? 'space-y-1.5' : 'grid grid-cols-3 content-start gap-2'}`}
        >
          {range(0, currentDict.chapterCount, 1).map((idx) => {
            const locked = isChapterLockedForUser(currentDict.id, idx, hasPro, dictTieringEnabled)
            const active = idx === chapter && !practiceQueue
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleSelectChapter(idx)}
                className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2.5 text-xs font-medium transition-colors ${
                  active
                    ? 'dark:bg-orange-500/15 border-orange-500/60 bg-orange-50 text-orange-700 dark:text-orange-300'
                    : locked
                    ? 'border-zinc-200/80 bg-zinc-50 text-zinc-400 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-500'
                    : 'border-zinc-200 bg-white text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200'
                }`}
              >
                <span className="truncate">{getChapterName(currentDict, idx)}</span>
                {locked ? <IconLock className="h-3 w-3 shrink-0 text-orange-500/80" /> : null}
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  if (completedState) {
    const accuracy = Math.round((completedState.correctWords / Math.max(1, completedState.totalWords)) * 100)
    const hasNextChapter = completedState.mode === 'chapter' && chapter + 1 < currentDict.chapterCount
    const nextLocked = hasNextChapter && isChapterLockedForUser(currentDict.id, chapter + 1, hasPro, dictTieringEnabled)

    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto p-6">
        <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <IconCheck className="h-5 w-5" />
          </div>
          <h2 className="text-base font-bold text-zinc-950 dark:text-zinc-50">
            {completedState.mode === 'queue' ? '专项练习完成' : '本章练习完成'}
          </h2>
          <p className="mt-1 truncate text-xs text-zinc-500 dark:text-zinc-400">{completedState.title}</p>

          <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-zinc-100 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/50">
            <div>
              <p className="font-mono text-lg font-bold tabular-nums text-zinc-900 dark:text-zinc-50">{completedState.totalWords}</p>
              <p className="text-[10px] text-zinc-500">完成词数</p>
            </div>
            <div>
              <p className="font-mono text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">{accuracy}%</p>
              <p className="text-[10px] text-zinc-500">一次正确率</p>
            </div>
            <div>
              <p className="font-mono text-lg font-bold tabular-nums text-rose-500">{completedState.wrongKeystrokes}</p>
              <p className="text-[10px] text-zinc-500">错误按键</p>
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-2">
            {completedState.mode === 'chapter' ? (
              <>
                {hasNextChapter && (
                  <button
                    type="button"
                    onClick={() => handleSelectChapter(chapter + 1)}
                    className="my-btn-primary h-10 w-full gap-1.5 text-xs font-semibold"
                  >
                    {nextLocked ? (
                      <>
                        <IconLock className="h-3.5 w-3.5" />
                        <span>解锁下一章（PRO）</span>
                      </>
                    ) : (
                      <span>进入下一章</span>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={resetChapterProgress}
                  className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                >
                  再练一遍
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const back = completedState.queueMode === 'daily-review' ? '/review' : '/word-book'
                    setPracticeQueue(null)
                    navigate(back)
                  }}
                  className="my-btn-primary h-10 w-full text-xs font-semibold"
                >
                  返回复盘列表
                </button>
                <button
                  type="button"
                  onClick={() => setPracticeQueue(null)}
                  className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                >
                  继续日常单词
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Top Toolbar */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--kf-border)] px-3 py-2 text-xs">
        {practiceQueue ? (
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="border-orange-500/35 truncate rounded-md border bg-orange-500/10 px-2 py-1 text-[11px] font-semibold text-orange-700 dark:text-orange-300">
              {practiceQueue.title}
            </span>
            <button
              type="button"
              onClick={() => setPracticeQueue(null)}
              aria-label="退出专项练习"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
            >
              <IconX className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="flex min-w-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setOverlay('dict')}
              className="inline-flex max-w-[9.5rem] items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              <span className="truncate">{currentDict.name}</span>
              <IconChevronDown className="h-3 w-3 shrink-0 text-zinc-400" />
            </button>
            <button
              type="button"
              onClick={() => setOverlay('chapter')}
              className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 font-mono text-[11px] font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
            >
              <span>{getChapterName(currentDict, chapter)}</span>
              <IconChevronDown className="h-3 w-3 text-zinc-400" />
            </button>
          </div>
        )}

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleDictation}
            className={`inline-flex h-6 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${
              isDictation
                ? 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300'
                : 'border-zinc-200 bg-white text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400'
            }`}
          >
            {isDictation ? <IconEyeOff className="h-3 w-3" /> : <IconEye className="h-3 w-3" />}
            <span>默写</span>
          </button>
          <span className="font-mono text-[11px] tabular-nums text-zinc-500">
            {wordIndex + 1}/{Math.max(1, practiceWords.length)}
          </span>
        </div>
      </div>

      {/* Main Word Area */}
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-5 py-4 text-center">
        {!word ? (
          <p className="text-xs text-zinc-500">{practiceQueue ? '当前队列暂无可练单词' : '正在加载词库...'}</p>
        ) : (
          <>
            <div className={`break-all font-mono text-4xl font-semibold tracking-wider ${wrongFlash ? 'text-rose-500' : ''}`}>
              {target.split('').map((ch, idx) => {
                const isTyped = idx < typedLen
                const isCursor = idx === typedLen
                const shouldHide = hideUntyped && !isTyped && /[a-zA-Z]/.test(ch)
                return (
                  <span
                    key={idx}
                    className={
                      isTyped
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : isCursor
                        ? 'border-b-2 border-orange-500 text-zinc-900 dark:text-zinc-50'
                        : shouldHide
                        ? 'border-b border-zinc-400/70 text-transparent'
                        : 'text-zinc-400 dark:text-zinc-500'
                    }
                  >
                    {shouldHide ? '_' : ch}
                  </span>
                )
              })}
            </div>
            {(word.usphone || word.ukphone) && <p className="mt-2 font-mono text-xs text-zinc-400">[{word.usphone || word.ukphone}]</p>}
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">{word.trans.join('；')}</p>
            {ex?.en && !hideUntyped && (
              <div className="mt-3 max-w-sm rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900/50">
                <p className="text-zinc-700 dark:text-zinc-300">{ex.en}</p>
                {ex.zh && <p className="mt-1 text-[11px] text-zinc-500">{ex.zh}</p>}
              </div>
            )}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {isDictation && (
                <button
                  type="button"
                  onClick={() => {
                    wordIsPeekedRef.current = true
                    setIsPeeking((prev) => !prev)
                  }}
                  className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-[11px] font-medium ${
                    isPeeking
                      ? 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300'
                      : 'border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
                  }`}
                >
                  {isPeeking ? <IconEyeOff className="h-3 w-3" /> : <IconEye className="h-3 w-3" />}
                  {isPeeking ? '隐藏' : '提示'}
                </button>
              )}
              <button
                type="button"
                onClick={() => void toggleWordBook(word, activeDictInfo)}
                className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-[11px] font-medium ${
                  isSaved
                    ? 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300'
                    : 'border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
                }`}
              >
                {isSaved ? <IconBookmarkFilled className="h-3 w-3 text-orange-500" /> : <IconBookmark className="h-3 w-3" />}
                {isSaved ? '已收藏' : '生词'}
              </button>
              <button
                type="button"
                onClick={() => {
                  void addKnownWord(word, activeDictInfo)
                  advanceOrFinish(false)
                }}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 text-[11px] font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
              >
                <IconCheck className="h-3 w-3 text-emerald-500" />
                标熟
              </button>
            </div>
          </>
        )}
      </div>

      <TouchKeyboard
        extraKeys={extraKeys}
        onKey={handleKey}
        onBackspace={() => setTypedLen((prev) => Math.max(0, prev - 1))}
        onSpeak={speakWord}
        onSkip={() => advanceOrFinish(false)}
      />
    </div>
  )
}
