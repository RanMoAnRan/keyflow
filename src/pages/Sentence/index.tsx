import { ProGateCard } from '@/components/ProGate'
import useKeySounds from '@/hooks/useKeySounds'
import { idDictionaryMap } from '@/resources/dictionary'
import { currentDictIdAtom, pronunciationConfigAtom } from '@/store'
import { saveSentenceRecord } from '@/utils/db/sentences'
import type { SentenceMode } from '@/utils/db/sentences'
import { toggleWordBook, useIsInWordBook } from '@/utils/db/word-book'
import {
  FREE_DAILY_SENTENCE_LIMIT,
  getTodayFreeSentenceCount,
  incrementTodayFreeSentenceCount,
  useHasProAccess,
} from '@/utils/entitlements'
import { splitAtWord } from '@/utils/exampleWord'
import {
  SENTENCE_GROUP_SIZE,
  buildSentenceGalleryUrl,
  extractSentencesFromExamples,
  getSentenceDictionaries,
  isSentenceDictionary,
} from '@/utils/sentenceCatalog'
import type { SentenceItem } from '@/utils/sentenceCatalog'
import { getSavedSentenceVoiceMode, saveSentenceVoiceMode, speakSentence, stopSentenceSpeech } from '@/utils/sentenceVoice'
import type { SentenceVoiceMode } from '@/utils/sentenceVoice'
import { examplesFetcher, getExampleUrl } from '@/utils/wordListFetcher'
import { Listbox, Transition } from '@headlessui/react'
import { useAtomValue } from 'jotai'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import useSWR from 'swr'
import IconBookmark from '~icons/tabler/bookmark'
import IconBookmarkFilled from '~icons/tabler/bookmark-filled'
import IconCheck from '~icons/tabler/check'
import IconChevronDown from '~icons/tabler/chevron-down'
import IconList from '~icons/tabler/list'
import IconPlayerSkipForward from '~icons/tabler/player-skip-forward'
import IconRefresh from '~icons/tabler/refresh'
import IconVolume from '~icons/tabler/volume'

const MODE_OPTIONS: Array<{ value: SentenceMode; label: string; desc: string }> = [
  { value: 'copy', label: '看着打', desc: '完整展示英文与中文' },
  { value: 'cloze', label: '挖空打', desc: '隐藏目标单词' },
  { value: 'translation', label: '看中文', desc: '隐藏整句英文，按中文回忆' },
]

function parseNonNegInt(raw: string | null): number {
  if (!raw) return 0
  const parsed = Number.parseInt(raw, 10)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
}

function buildMaskSet(sentence: string, item: SentenceItem, mode: SentenceMode): Set<number> {
  const masked = new Set<number>()
  if (mode === 'copy') return masked
  if (mode === 'translation') {
    for (let i = 0; i < sentence.length; i += 1) {
      if (sentence[i] !== ' ') masked.add(i)
    }
    return masked
  }
  const parts = splitAtWord(sentence, item.form || item.word.toLowerCase())
  let cursor = 0
  for (const part of parts) {
    if (part.isWord) {
      for (let i = 0; i < part.text.length; i += 1) {
        if (part.text[i] !== ' ') masked.add(cursor + i)
      }
    }
    cursor += part.text.length
  }
  return masked
}

type GroupResult = {
  word: string
  en: string
  zh: string
  wrongCount: number
  correctCount: number
  timeMs: number
  skipped: boolean
}

function SourceWordBookmark({ word, dictId }: { word: string; dictId: string }) {
  const dict = idDictionaryMap[dictId]
  const isSaved = useIsInWordBook(dict ? { name: word } : undefined, dict?.language ?? 'en')
  if (!dict) return null

  return (
    <button
      type="button"
      onClick={() => void toggleWordBook({ name: word, trans: [], usphone: '', ukphone: '' }, dict)}
      title={isSaved ? '移出生词本' : '加入生词本'}
      className={`inline-flex h-6 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${
        isSaved
          ? 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300'
          : 'border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
      }`}
    >
      {isSaved ? <IconBookmarkFilled className="h-3 w-3 text-orange-500" /> : <IconBookmark className="h-3 w-3" />}
      <span>{isSaved ? '已收藏' : '生词'}</span>
    </button>
  )
}

export default function SentencePage() {
  const hasPro = useHasProAccess()
  const [freeUsedToday, setFreeUsedToday] = useState(() => getTodayFreeSentenceCount())
  const isSentenceQuotaReached = !hasPro && freeUsedToday >= FREE_DAILY_SENTENCE_LIMIT
  const currentDictId = useAtomValue(currentDictIdAtom)
  const pronunciationConfig = useAtomValue(pronunciationConfigAtom)
  const [searchParams, setSearchParams] = useSearchParams()
  const [playKeySound, playBeepSound, playHintSound] = useKeySounds()

  const availableDicts = useMemo(() => getSentenceDictionaries(), [])

  const [selectedDictId, setSelectedDictId] = useState<string>(() => {
    const dictParam = searchParams.get('dict')
    if (dictParam && isSentenceDictionary(idDictionaryMap[dictParam])) {
      return dictParam
    }
    if (isSentenceDictionary(idDictionaryMap[currentDictId])) {
      return currentDictId
    }
    return 'cet4'
  })

  const [groupIndex, setGroupIndex] = useState<number>(() => parseNonNegInt(searchParams.get('group')))
  const [mode, setMode] = useState<SentenceMode>('copy')
  const [voiceMode, setVoiceMode] = useState<SentenceVoiceMode>(() => getSavedSentenceVoiceMode())

  const [sentenceIndex, setSentenceIndex] = useState(0)
  const [typedLength, setTypedLength] = useState(0)
  const [wrongFlash, setWrongFlash] = useState(false)
  const [wrongCount, setWrongCount] = useState(0)
  const [isPeekHeld, setIsPeekHeld] = useState(false)
  const [results, setResults] = useState<GroupResult[]>([])
  const [groupFinished, setGroupFinished] = useState(false)
  const [elapsedSec, setElapsedSec] = useState(0)

  const sentenceStartedAtRef = useRef<number | null>(null)
  const peekedRef = useRef(false)
  const wrongTimerRef = useRef<number | null>(null)
  const pendingSentenceIndexRef = useRef<number | null>(searchParams.has('sentence') ? parseNonNegInt(searchParams.get('sentence')) : null)
  const searchKey = searchParams.toString()

  const exampleUrl = getExampleUrl(selectedDictId)
  const { data: examplesData, isLoading } = useSWR(exampleUrl ?? null, examplesFetcher, {
    revalidateOnFocus: false,
  })

  const allSentences = useMemo<SentenceItem[]>(() => extractSentencesFromExamples(examplesData), [examplesData])

  const groupCount = Math.max(1, Math.ceil(allSentences.length / SENTENCE_GROUP_SIZE))
  const safeGroupIndex = Math.min(groupIndex, Math.max(0, groupCount - 1))
  const groupSentences = useMemo(
    () => allSentences.slice(safeGroupIndex * SENTENCE_GROUP_SIZE, (safeGroupIndex + 1) * SENTENCE_GROUP_SIZE),
    [allSentences, safeGroupIndex],
  )
  const currentItem = groupSentences[sentenceIndex]
  const targetText = currentItem?.en ?? ''
  const maskSet = useMemo(
    () => (currentItem ? buildMaskSet(targetText, currentItem, mode) : new Set<number>()),
    [currentItem, mode, targetText],
  )

  const accent = pronunciationConfig.type === 'uk' ? 'uk' : 'us'

  const speakCurrent = useCallback(
    (text?: string) => {
      const toRead = text ?? targetText
      if (!toRead) return
      speakSentence(toRead, {
        mode: voiceMode,
        accent,
        volume: pronunciationConfig.volume,
        rate: pronunciationConfig.rate,
      })
    },
    [accent, pronunciationConfig.rate, pronunciationConfig.volume, targetText, voiceMode],
  )

  const resetGroupState = useCallback(() => {
    stopSentenceSpeech()
    setSentenceIndex(0)
    setTypedLength(0)
    setWrongCount(0)
    setWrongFlash(false)
    setResults([])
    setGroupFinished(false)
    setElapsedSec(0)
    sentenceStartedAtRef.current = null
    peekedRef.current = false
  }, [])

  useEffect(() => {
    resetGroupState()
  }, [selectedDictId, safeGroupIndex, mode, resetGroupState])

  // Sync URL query params (?dict=&group=&sentence=) when navigating from 句子库
  useEffect(() => {
    const dictParam = searchParams.get('dict')
    const groupParam = searchParams.get('group')
    const sentenceParam = searchParams.get('sentence')
    const dictChanged = Boolean(dictParam && isSentenceDictionary(idDictionaryMap[dictParam]) && dictParam !== selectedDictId)
    const parsedGroup = groupParam !== null ? parseNonNegInt(groupParam) : null
    const groupChanged = parsedGroup !== null && parsedGroup !== groupIndex

    if (dictChanged && dictParam) {
      setSelectedDictId(dictParam)
    }
    if (groupChanged && parsedGroup !== null) {
      setGroupIndex(parsedGroup)
    }
    if (sentenceParam !== null) {
      const parsedSentence = parseNonNegInt(sentenceParam)
      pendingSentenceIndexRef.current = parsedSentence
      if (!dictChanged && !groupChanged && groupSentences.length > 0) {
        const targetIdx = Math.min(parsedSentence, groupSentences.length - 1)
        pendingSentenceIndexRef.current = null
        setSentenceIndex(targetIdx)
        setTypedLength(0)
        setWrongCount(0)
        setWrongFlash(false)
        setGroupFinished(false)
        sentenceStartedAtRef.current = null
        peekedRef.current = false
      }
    }
    // Only react when URL query string changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchKey])

  // Apply deep-linked sentence index once sentences for the target dict/group are loaded
  useEffect(() => {
    if (pendingSentenceIndexRef.current === null || groupSentences.length === 0) return
    const targetIdx = Math.min(pendingSentenceIndexRef.current, groupSentences.length - 1)
    pendingSentenceIndexRef.current = null
    setSentenceIndex(targetIdx)
    setTypedLength(0)
    setWrongCount(0)
    setWrongFlash(false)
    sentenceStartedAtRef.current = null
    peekedRef.current = false
  }, [groupSentences.length, safeGroupIndex, selectedDictId])

  useEffect(() => {
    return () => {
      stopSentenceSpeech()
      if (wrongTimerRef.current) window.clearTimeout(wrongTimerRef.current)
    }
  }, [])

  // Auto-read sentence when entering a new sentence
  useEffect(() => {
    if (!isSentenceQuotaReached && !groupFinished && currentItem && pronunciationConfig.isOpen && typedLength === 0) {
      speakCurrent(currentItem.en)
    }
    return () => {
      stopSentenceSpeech()
    }
    // Only auto-read on sentence/group/mode change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentItem?.en, groupFinished, isSentenceQuotaReached, mode, safeGroupIndex, selectedDictId])

  // Live elapsed timer
  useEffect(() => {
    if (isSentenceQuotaReached || groupFinished || !currentItem) return
    const timer = window.setInterval(() => {
      if (sentenceStartedAtRef.current) {
        setElapsedSec((prev) => prev + 1)
      }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [currentItem, groupFinished, isSentenceQuotaReached])

  const advanceSentence = useCallback(
    (entry: GroupResult) => {
      void saveSentenceRecord({
        word: entry.word,
        dict: selectedDictId,
        mode,
        time: entry.timeMs,
        correctCount: entry.correctCount,
        wrongCount: entry.wrongCount,
        mistakes: entry.wrongCount > 0 ? [{ word: entry.word, count: entry.wrongCount, isPeeked: peekedRef.current }] : [],
        isSkipped: entry.skipped,
      })

      setResults((prev) => [...prev, entry])
      setTypedLength(0)
      setWrongCount(0)
      setWrongFlash(false)
      sentenceStartedAtRef.current = null
      peekedRef.current = false

      if (!hasPro) {
        setFreeUsedToday(incrementTodayFreeSentenceCount())
      }

      if (sentenceIndex + 1 < groupSentences.length) {
        setSentenceIndex((prev) => prev + 1)
      } else {
        setGroupFinished(true)
        stopSentenceSpeech()
      }
    },
    [groupSentences.length, hasPro, mode, selectedDictId, sentenceIndex],
  )

  const handleSkip = useCallback(() => {
    if (!currentItem || groupFinished) return
    advanceSentence({
      word: currentItem.word,
      en: currentItem.en,
      zh: currentItem.zh,
      correctCount: typedLength,
      wrongCount,
      timeMs: sentenceStartedAtRef.current ? Date.now() - sentenceStartedAtRef.current : 0,
      skipped: true,
    })
  }, [advanceSentence, currentItem, groupFinished, typedLength, wrongCount])

  useEffect(() => {
    if (isSentenceQuotaReached || groupFinished || !currentItem) return

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return

      if (e.key === 'Tab') {
        e.preventDefault()
        setIsPeekHeld(true)
        if (mode !== 'copy') peekedRef.current = true
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault()
        speakCurrent()
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'ArrowRight') {
        e.preventDefault()
        handleSkip()
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key.length !== 1) return

      e.preventDefault()
      if (!sentenceStartedAtRef.current) {
        sentenceStartedAtRef.current = Date.now()
      }

      const expected = targetText[typedLength]
      if (!expected) return

      const matched = e.key === expected || e.key.toLowerCase() === expected.toLowerCase()
      if (matched) {
        const nextLen = typedLength + 1
        setTypedLength(nextLen)
        setWrongFlash(false)
        if (nextLen >= targetText.length) {
          playHintSound()
          advanceSentence({
            word: currentItem.word,
            en: currentItem.en,
            zh: currentItem.zh,
            correctCount: targetText.length,
            wrongCount,
            timeMs: Date.now() - (sentenceStartedAtRef.current ?? Date.now()),
            skipped: false,
          })
        } else {
          playKeySound()
        }
      } else {
        playBeepSound()
        setWrongCount((prev) => prev + 1)
        setWrongFlash(true)
        if (wrongTimerRef.current) window.clearTimeout(wrongTimerRef.current)
        wrongTimerRef.current = window.setTimeout(() => setWrongFlash(false), 260)
      }
    }

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Tab') {
        e.preventDefault()
        setIsPeekHeld(false)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [
    advanceSentence,
    currentItem,
    groupFinished,
    handleSkip,
    isSentenceQuotaReached,
    mode,
    playBeepSound,
    playHintSound,
    playKeySound,
    speakCurrent,
    targetText,
    typedLength,
    wrongCount,
  ])

  const handleToggleVoiceMode = () => {
    stopSentenceSpeech()
    const next: SentenceVoiceMode = voiceMode === 'sentence' ? 'word' : 'sentence'
    setVoiceMode(next)
    saveSentenceVoiceMode(next)
  }

  const groupStats = useMemo(() => {
    const totalCorrect = results.reduce((sum, r) => sum + r.correctCount, 0)
    const totalWrong = results.reduce((sum, r) => sum + r.wrongCount, 0)
    const totalTimeSec = Math.max(1, Math.round(results.reduce((sum, r) => sum + r.timeMs, 0) / 1000))
    const totalTyped = totalCorrect + totalWrong
    return {
      accuracy: totalTyped > 0 ? Math.round((totalCorrect / totalTyped) * 100) : 100,
      wpm: Math.max(0, Math.round((totalCorrect / 5 / totalTimeSec) * 60)),
      totalTimeSec,
    }
  }, [results])

  const selectedDictName = idDictionaryMap[selectedDictId]?.name || selectedDictId
  const liveAccuracy = typedLength + wrongCount > 0 ? Math.round((typedLength / (typedLength + wrongCount)) * 100) : 100

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      {/* Header */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[var(--kf-border)] px-6 py-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">句子练习</h1>
          {!hasPro && (
            <span className="rounded-md border border-orange-500/20 bg-orange-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-orange-700 dark:text-orange-300">
              今日免费 {Math.min(freeUsedToday, FREE_DAILY_SENTENCE_LIMIT)}/{FREE_DAILY_SENTENCE_LIMIT} 句
            </span>
          )}

          {/* Dict Picker */}
          <Listbox
            value={selectedDictId}
            onChange={(val) => {
              pendingSentenceIndexRef.current = null
              setSelectedDictId(val)
              setGroupIndex(0)
              setSearchParams({ dict: val, group: '0' }, { replace: true })
            }}
          >
            <div className="relative">
              <Listbox.Button className="inline-flex h-8 max-w-[13rem] items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                <span className="truncate">{selectedDictName}</span>
                <IconChevronDown className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              </Listbox.Button>
              <Transition as={Fragment} leave="transition ease-in duration-100" leaveFrom="opacity-100" leaveTo="opacity-0">
                <Listbox.Options className="listbox-options left-0 z-30 max-h-72 w-56 overflow-y-auto">
                  {availableDicts.map((dict) => (
                    <Listbox.Option key={dict.id} value={dict.id}>
                      {({ selected }) => (
                        <div className="flex cursor-pointer items-center justify-between gap-2">
                          <span className="truncate">{dict.name}</span>
                          {selected && <IconCheck className="h-3.5 w-3.5 shrink-0 text-orange-500" />}
                        </div>
                      )}
                    </Listbox.Option>
                  ))}
                </Listbox.Options>
              </Transition>
            </div>
          </Listbox>

          {/* Group Picker */}
          <Listbox
            value={safeGroupIndex}
            onChange={(idx) => {
              pendingSentenceIndexRef.current = null
              setGroupIndex(idx)
              setSearchParams({ dict: selectedDictId, group: String(idx) }, { replace: true })
            }}
          >
            <div className="relative">
              <Listbox.Button className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 font-mono text-xs text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                <span>
                  第 {safeGroupIndex + 1} / {groupCount} 组
                </span>
                <IconChevronDown className="h-3.5 w-3.5 text-zinc-400" />
              </Listbox.Button>
              <Transition as={Fragment} leave="transition ease-in duration-100" leaveFrom="opacity-100" leaveTo="opacity-0">
                <Listbox.Options className="listbox-options left-0 z-30 max-h-64 w-36 overflow-y-auto">
                  {Array.from({ length: groupCount }, (_, idx) => (
                    <Listbox.Option key={idx} value={idx}>
                      {({ selected }) => (
                        <div className="flex cursor-pointer items-center justify-between">
                          <span>第 {idx + 1} 组</span>
                          {selected && <IconCheck className="h-3.5 w-3.5 text-orange-500" />}
                        </div>
                      )}
                    </Listbox.Option>
                  ))}
                </Listbox.Options>
              </Transition>
            </div>
          </Listbox>

          <Link
            to={buildSentenceGalleryUrl(selectedDictId)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-600 transition-colors hover:border-orange-500/40 hover:text-orange-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-orange-500/40 dark:hover:text-orange-400"
          >
            <IconList className="h-3.5 w-3.5" />
            <span>浏览句子库</span>
          </Link>
        </div>

        {/* Mode Switcher + Voice */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100/80 p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
            {MODE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                title={opt.desc}
                onClick={() => setMode(opt.value)}
                className={`h-7 rounded-md px-2.5 text-xs font-medium transition-colors ${
                  mode === opt.value
                    ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-zinc-50'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleToggleVoiceMode}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
          >
            {voiceMode === 'sentence' ? '整句朗读' : '逐词朗读'}
          </button>
          <button
            type="button"
            onClick={() => speakCurrent()}
            title="朗读当前句子 (Ctrl+J)"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:text-orange-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
          >
            <IconVolume className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Stage */}
      <div className="flex min-h-0 flex-1 flex-col items-center justify-between overflow-y-auto px-6 py-8">
        {isSentenceQuotaReached ? (
          <ProGateCard
            title={`今日 ${FREE_DAILY_SENTENCE_LIMIT} 句免费额度已用完`}
            description="明天会自动重置 5 句免费额度；开通 PRO 会员可立即解锁无限句子练习与完整例句语音。"
            features={['无限句子练习（看着打 / 挖空打 / 看中文）', '全部词库双语例句无缝切换', '自然整句朗读与逐词发音']}
          />
        ) : isLoading ? (
          <div className="grid flex-1 place-content-center text-xs text-zinc-500">正在加载例句...</div>
        ) : groupSentences.length === 0 ? (
          <div className="grid flex-1 place-content-center text-xs text-zinc-500">该词典暂无可用英文例句，请切换其他词典</div>
        ) : groupFinished ? (
          <div className="my-auto w-full max-w-2xl rounded-xl border border-zinc-200 bg-white p-7 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/60">
            <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">本组句子练习完成</h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              {selectedDictName} · 第 {safeGroupIndex + 1} 组 · {MODE_OPTIONS.find((m) => m.value === mode)?.label}
            </p>

            <div className="mt-5 grid grid-cols-3 gap-3">
              <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 text-center dark:border-zinc-800 dark:bg-zinc-900">
                <p className="text-[11px] text-zinc-500">正确率</p>
                <p className="mt-1 font-mono text-xl font-bold text-orange-600 dark:text-orange-400">{groupStats.accuracy}%</p>
              </div>
              <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 text-center dark:border-zinc-800 dark:bg-zinc-900">
                <p className="text-[11px] text-zinc-500">平均 WPM</p>
                <p className="mt-1 font-mono text-xl font-bold text-zinc-900 dark:text-zinc-50">{groupStats.wpm}</p>
              </div>
              <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 text-center dark:border-zinc-800 dark:bg-zinc-900">
                <p className="text-[11px] text-zinc-500">总用时</p>
                <p className="mt-1 font-mono text-xl font-bold text-zinc-900 dark:text-zinc-50">{groupStats.totalTimeSec}s</p>
              </div>
            </div>

            <div className="mt-5 max-h-56 space-y-2 overflow-y-auto pr-1">
              {results.map((r, idx) => (
                <div
                  key={`${r.word}-${idx}`}
                  className="flex items-start justify-between gap-3 rounded-lg border border-zinc-100 bg-zinc-50/60 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950/40"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-zinc-900 dark:text-zinc-100">{r.en}</p>
                    <p className="mt-0.5 text-zinc-500 dark:text-zinc-400">{r.zh}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakCurrent(r.en)}
                    className="shrink-0 rounded p-1 text-zinc-400 hover:bg-zinc-200/60 hover:text-orange-600 dark:hover:bg-zinc-800"
                    title="朗读"
                  >
                    <IconVolume className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                onClick={resetGroupState}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-4 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
              >
                <IconRefresh className="h-3.5 w-3.5" />
                再练一遍
              </button>
              {mode === 'copy' && (
                <button type="button" onClick={() => setMode('cloze')} className="my-btn-primary h-9 px-5 text-xs font-semibold">
                  进入挖空再打 →
                </button>
              )}
              {mode === 'cloze' && (
                <button type="button" onClick={() => setMode('translation')} className="my-btn-primary h-9 px-5 text-xs font-semibold">
                  进入看中文复习 →
                </button>
              )}
              {mode === 'translation' && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('copy')
                    setGroupIndex((prev) => (prev + 1 < groupCount ? prev + 1 : 0))
                  }}
                  className="my-btn-primary h-9 px-5 text-xs font-semibold"
                >
                  开始下一组 →
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Progress Dots */}
            <div className="flex items-center gap-2">
              {groupSentences.map((item, idx) => {
                const done = idx < sentenceIndex
                const active = idx === sentenceIndex
                const skipped = results[idx]?.skipped
                return (
                  <span
                    key={`${item.word}-${idx}`}
                    title={`第 ${idx + 1} 句：${item.word}`}
                    className={`h-2 rounded-full transition-all ${
                      active
                        ? 'w-7 bg-orange-600 dark:bg-orange-500'
                        : done
                        ? skipped
                          ? 'w-2 bg-zinc-300 dark:bg-zinc-600'
                          : 'w-2 bg-emerald-500'
                        : 'w-2 bg-zinc-200 dark:bg-zinc-800'
                    }`}
                  />
                )
              })}
            </div>

            {/* Active Sentence Canvas */}
            {currentItem && (
              <div className="my-auto flex w-full max-w-4xl flex-col items-center gap-6 px-4 text-center">
                <div className="flex items-center gap-2">
                  <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 font-mono text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                    来源词：<strong className="text-zinc-950 dark:text-zinc-50">{currentItem.word}</strong>
                  </span>
                  <SourceWordBookmark word={currentItem.word} dictId={selectedDictId} />
                </div>

                {/* Sentence display */}
                <div
                  className={`min-h-[5.5rem] w-full select-none rounded-2xl border px-7 py-6 font-mono text-2xl leading-[2.6rem] tracking-wide transition-colors md:text-[26px] ${
                    wrongFlash
                      ? 'border-rose-400/70 bg-rose-50/40 dark:border-rose-500/50 dark:bg-rose-500/10'
                      : 'border-zinc-200/80 bg-zinc-50/50 dark:border-zinc-800/80 dark:bg-zinc-900/30'
                  }`}
                >
                  {targetText.split('').map((ch, idx) => {
                    const isTyped = idx < typedLength
                    const isActive = idx === typedLength
                    const isMasked = !isTyped && !isPeekHeld && maskSet.has(idx)
                    const isWrongHere = isActive && wrongFlash
                    return (
                      <span key={idx} className="relative inline">
                        {isActive && (
                          <span
                            aria-hidden
                            className="pointer-events-none absolute -left-[1px] top-[0.12em] h-[1.15em] w-[2px] animate-[caret-blink_1s_steps(1,end)_infinite] rounded-sm bg-orange-600 dark:bg-orange-500"
                          />
                        )}
                        <span
                          className={
                            isWrongHere
                              ? 'rounded bg-rose-500/20 text-rose-600 dark:text-rose-400'
                              : isTyped
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : isMasked
                              ? 'mx-[1px] inline-block border-b-2 border-zinc-400/70 text-transparent dark:border-zinc-500/80'
                              : maskSet.has(idx) && mode === 'cloze'
                              ? 'text-orange-600 dark:text-orange-400'
                              : 'text-zinc-700 dark:text-zinc-300'
                          }
                        >
                          {isMasked ? '_' : ch}
                        </span>
                      </span>
                    )
                  })}
                </div>

                {/* Chinese translation */}
                <p
                  className={`max-w-2xl leading-relaxed ${
                    mode === 'translation'
                      ? 'text-lg font-medium text-zinc-900 dark:text-zinc-100'
                      : 'text-sm text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {currentItem.zh}
                </p>

                <button
                  type="button"
                  onClick={handleSkip}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-500 hover:bg-zinc-50 hover:text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                >
                  <IconPlayerSkipForward className="h-3.5 w-3.5" />
                  跳过此句
                </button>
              </div>
            )}

            {/* Footer stats + shortcuts */}
            <div className="flex w-full max-w-2xl flex-col items-center gap-3">
              <div className="grid w-full grid-cols-3 rounded-xl border border-zinc-200 bg-white px-6 py-2.5 text-center dark:border-zinc-800 dark:bg-zinc-900/50">
                <div>
                  <p className="font-mono text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
                    {sentenceIndex + 1} / {groupSentences.length}
                  </p>
                  <p className="text-[10px] text-zinc-400">当前进度</p>
                </div>
                <div>
                  <p className="font-mono text-sm font-semibold tabular-nums text-orange-600 dark:text-orange-400">{liveAccuracy}%</p>
                  <p className="text-[10px] text-zinc-400">本句正确率</p>
                </div>
                <div>
                  <p className="font-mono text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{elapsedSec}s</p>
                  <p className="text-[10px] text-zinc-400">用时</p>
                </div>
              </div>
              <div className="hidden items-center justify-center gap-5 text-[11px] text-zinc-400 dark:text-zinc-500 sm:flex">
                <span className="inline-flex items-center gap-1.5">
                  <kbd className="kf-kbd">Tab</kbd>
                  <span>按住提示</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <kbd className="kf-kbd">Ctrl+J</kbd>
                  <span>重读</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <kbd className="kf-kbd">Ctrl+→</kbd>
                  <span>跳过</span>
                </span>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
