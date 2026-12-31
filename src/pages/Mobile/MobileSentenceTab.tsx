import TouchKeyboard from './TouchKeyboard'
import useKeySounds from '@/hooks/useKeySounds'
import { idDictionaryMap } from '@/resources/dictionary'
import { currentDictIdAtom } from '@/store'
import type { SentenceMode } from '@/utils/db/sentences'
import { saveSentenceRecord } from '@/utils/db/sentences'
import { splitAtWord } from '@/utils/exampleWord'
import { SENTENCE_GROUP_SIZE, extractSentencesFromExamples, getSentenceDictionaries, isSentenceDictionary } from '@/utils/sentenceCatalog'
import { speakSentence } from '@/utils/sentenceVoice'
import { examplesFetcher, getExampleUrl } from '@/utils/wordListFetcher'
import { useAtomValue } from 'jotai'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import useSWR from 'swr'
import IconChevronDown from '~icons/tabler/chevron-down'
import IconChevronLeft from '~icons/tabler/chevron-left'
import IconChevronRight from '~icons/tabler/chevron-right'
import IconSearch from '~icons/tabler/search'
import IconX from '~icons/tabler/x'

type OverlayMode = 'none' | 'dict' | 'sentence'
type SentencePickerView = 'list' | 'groups'

type PersistedSentenceState = {
  dictId: string
  groupIndex: number
  sentenceIndex: number
  mode: SentenceMode
}

const STORAGE_KEY = 'keyflow:mobile-sentence-state'
const MAX_SEARCH_RESULTS = 60

const MODE_OPTIONS: ReadonlyArray<{ value: SentenceMode; label: string }> = [
  { value: 'copy', label: '看着打' },
  { value: 'cloze', label: '挖空' },
  { value: 'translation', label: '看中文' },
]

function loadPersistedState(): Partial<PersistedSentenceState> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Partial<PersistedSentenceState>
    return typeof parsed === 'object' && parsed !== null ? parsed : {}
  } catch {
    return {}
  }
}

function savePersistedState(state: PersistedSentenceState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore storage access errors
  }
}

export default function MobileSentenceTab() {
  const currentWordDictId = useAtomValue(currentDictIdAtom)
  const availableDicts = useMemo(() => getSentenceDictionaries(), [])
  const initialState = useMemo(() => loadPersistedState(), [])

  const [dictId, setDictId] = useState<string>(() => {
    if (initialState.dictId && isSentenceDictionary(idDictionaryMap[initialState.dictId])) {
      return initialState.dictId
    }
    if (isSentenceDictionary(idDictionaryMap[currentWordDictId])) {
      return currentWordDictId
    }
    return availableDicts[0]?.id ?? 'cet4'
  })
  const [groupIndex, setGroupIndex] = useState<number>(() => {
    const val = initialState.groupIndex
    return typeof val === 'number' && Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0
  })
  const [sentenceIndex, setSentenceIndex] = useState<number>(() => {
    const val = initialState.sentenceIndex
    return typeof val === 'number' && Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0
  })
  const [mode, setMode] = useState<SentenceMode>(() => {
    const m = initialState.mode
    return m === 'copy' || m === 'cloze' || m === 'translation' ? m : 'copy'
  })

  const [overlay, setOverlay] = useState<OverlayMode>('none')
  const [dictSearch, setDictSearch] = useState('')
  const [sentenceSearch, setSentenceSearch] = useState('')
  const [viewingGroup, setViewingGroup] = useState(groupIndex)
  const [sentencePickerView, setSentencePickerView] = useState<SentencePickerView>('list')
  const [typedLen, setTypedLen] = useState(0)
  const [wrongFlash, setWrongFlash] = useState(false)

  const [playKeySound, playBeepSound, playHintSound] = useKeySounds()
  const startedAtRef = useRef<number | null>(null)
  const advanceTimerRef = useRef<number | null>(null)
  const wrongTimerRef = useRef<number | null>(null)

  const currentDict = idDictionaryMap[dictId] ?? availableDicts[0] ?? idDictionaryMap.cet4
  const exampleUrl = getExampleUrl(currentDict.id)
  const { data: examplesData, isLoading } = useSWR(exampleUrl ?? null, examplesFetcher, { revalidateOnFocus: false })

  const allItems = useMemo(() => extractSentencesFromExamples(examplesData), [examplesData])
  const totalGroups = Math.max(1, Math.ceil(allItems.length / SENTENCE_GROUP_SIZE))
  const safeGroupIndex = Math.min(Math.max(0, groupIndex), totalGroups - 1)
  const groupItems = useMemo(
    () => allItems.slice(safeGroupIndex * SENTENCE_GROUP_SIZE, (safeGroupIndex + 1) * SENTENCE_GROUP_SIZE),
    [allItems, safeGroupIndex],
  )
  const safeSentenceIndex = Math.min(Math.max(0, sentenceIndex), Math.max(0, groupItems.length - 1))
  const current = groupItems[safeSentenceIndex]
  const target = current?.en ?? ''

  const clearTimers = useCallback(() => {
    if (advanceTimerRef.current) {
      window.clearTimeout(advanceTimerRef.current)
      advanceTimerRef.current = null
    }
    if (wrongTimerRef.current) {
      window.clearTimeout(wrongTimerRef.current)
      wrongTimerRef.current = null
    }
  }, [])

  useEffect(() => clearTimers, [clearTimers])

  useEffect(() => {
    savePersistedState({
      dictId: currentDict.id,
      groupIndex: safeGroupIndex,
      sentenceIndex: safeSentenceIndex,
      mode,
    })
  }, [currentDict.id, mode, safeGroupIndex, safeSentenceIndex])

  const extraKeys = useMemo(() => {
    if (!target) return []
    const chars = new Set<string>()
    for (const ch of target) {
      if (!/[a-zA-Z ,.']/.test(ch)) {
        chars.add(ch)
      }
    }
    return Array.from(chars).slice(0, 4)
  }, [target])

  const clozeSet = useMemo(() => {
    const s = new Set<number>()
    if (!current || mode !== 'cloze') return s
    const parts = splitAtWord(target, current.form || current.word.toLowerCase())
    let cursor = 0
    for (const p of parts) {
      if (p.isWord) {
        for (let i = 0; i < p.text.length; i += 1) s.add(cursor + i)
      }
      cursor += p.text.length
    }
    return s
  }, [current, mode, target])

  const filteredDicts = useMemo(() => {
    const q = dictSearch.trim().toLowerCase()
    if (!q) return availableDicts
    return availableDicts.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q) ||
        d.tags.some((t) => t.toLowerCase().includes(q)),
    )
  }, [availableDicts, dictSearch])

  const searchResults = useMemo(() => {
    const q = sentenceSearch.trim().toLowerCase()
    if (!q) return []
    const results: Array<{ groupIdx: number; itemIdx: number; word: string; en: string; zh: string }> = []
    for (let idx = 0; idx < allItems.length; idx += 1) {
      const item = allItems[idx]
      if (item.word.toLowerCase().includes(q) || item.en.toLowerCase().includes(q) || item.zh.toLowerCase().includes(q)) {
        results.push({
          groupIdx: Math.floor(idx / SENTENCE_GROUP_SIZE),
          itemIdx: idx % SENTENCE_GROUP_SIZE,
          word: item.word,
          en: item.en,
          zh: item.zh,
        })
        if (results.length >= MAX_SEARCH_RESULTS) break
      }
    }
    return results
  }, [allItems, sentenceSearch])

  const safeViewingGroup = Math.min(Math.max(0, viewingGroup), totalGroups - 1)
  const viewingItems = useMemo(
    () => allItems.slice(safeViewingGroup * SENTENCE_GROUP_SIZE, (safeViewingGroup + 1) * SENTENCE_GROUP_SIZE),
    [allItems, safeViewingGroup],
  )

  const selectSentence = useCallback(
    (nextGroup: number, nextSentence: number) => {
      clearTimers()
      setTypedLen(0)
      setWrongFlash(false)
      startedAtRef.current = null
      setGroupIndex(Math.min(Math.max(0, nextGroup), totalGroups - 1))
      setSentenceIndex(Math.max(0, nextSentence))
      setOverlay('none')
    },
    [clearTimers, totalGroups],
  )

  const handleSelectDict = useCallback(
    (nextDictId: string) => {
      clearTimers()
      setDictId(nextDictId)
      setGroupIndex(0)
      setSentenceIndex(0)
      setViewingGroup(0)
      setTypedLen(0)
      setWrongFlash(false)
      setSentenceSearch('')
      startedAtRef.current = null
      setOverlay('none')
    },
    [clearTimers],
  )

  const openSentenceOverlay = useCallback(() => {
    setViewingGroup(safeGroupIndex)
    setSentencePickerView('list')
    setOverlay('sentence')
  }, [safeGroupIndex])

  const nextSentence = useCallback(() => {
    clearTimers()
    setTypedLen(0)
    setWrongFlash(false)
    startedAtRef.current = null
    if (safeSentenceIndex + 1 < groupItems.length) {
      setSentenceIndex(safeSentenceIndex + 1)
    } else if (totalGroups > 1) {
      setGroupIndex((safeGroupIndex + 1) % totalGroups)
      setSentenceIndex(0)
    } else {
      setSentenceIndex(0)
    }
  }, [clearTimers, groupItems.length, safeGroupIndex, safeSentenceIndex, totalGroups])

  const prevSentence = useCallback(() => {
    clearTimers()
    setTypedLen(0)
    setWrongFlash(false)
    startedAtRef.current = null
    if (safeSentenceIndex > 0) {
      setSentenceIndex(safeSentenceIndex - 1)
    } else if (safeGroupIndex > 0) {
      const prevGroup = safeGroupIndex - 1
      setGroupIndex(prevGroup)
      setSentenceIndex(SENTENCE_GROUP_SIZE - 1)
    }
  }, [clearTimers, safeGroupIndex, safeSentenceIndex])

  const handleKey = useCallback(
    (key: string) => {
      if (!current) return
      if (!startedAtRef.current) startedAtRef.current = Date.now()
      const expected = target[typedLen]
      if (!expected) return
      if (key.toLowerCase() === expected.toLowerCase()) {
        const next = typedLen + 1
        setTypedLen(next)
        setWrongFlash(false)
        if (next >= target.length) {
          playHintSound()
          void saveSentenceRecord({
            word: current.word,
            dict: currentDict.id,
            mode,
            time: Date.now() - (startedAtRef.current ?? Date.now()),
            correctCount: target.length,
            wrongCount: 0,
            mistakes: [],
          })
          if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current)
          advanceTimerRef.current = window.setTimeout(nextSentence, 220)
        } else {
          playKeySound()
        }
      } else {
        playBeepSound()
        setWrongFlash(true)
        if (wrongTimerRef.current) window.clearTimeout(wrongTimerRef.current)
        wrongTimerRef.current = window.setTimeout(() => setWrongFlash(false), 220)
      }
    },
    [current, currentDict.id, mode, nextSentence, playBeepSound, playHintSound, playKeySound, target, typedLen],
  )

  if (overlay === 'dict') {
    return (
      <div className="flex min-h-0 flex-1 flex-col p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">切换句库</h2>
          <button
            type="button"
            onClick={() => setOverlay('none')}
            className="min-h-[32px] rounded-md px-2 text-xs font-medium text-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 dark:text-orange-400"
          >
            完成
          </button>
        </div>
        <div className="relative mb-2.5">
          <label htmlFor="mobile-sentence-dict-search" className="sr-only">
            搜索句库
          </label>
          <IconSearch
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
          />
          <input
            id="mobile-sentence-dict-search"
            value={dictSearch}
            onChange={(e) => setDictSearch(e.target.value)}
            placeholder="搜索支持例句的词库..."
            className="h-9 w-full rounded-lg border border-zinc-200 bg-white pl-8 pr-8 text-xs text-zinc-900 focus:border-orange-500/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/20 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          />
          {dictSearch && (
            <button
              type="button"
              onClick={() => setDictSearch('')}
              aria-label="清空搜索"
              className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
            >
              <IconX aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="mb-2 flex items-center justify-between px-0.5 text-[11px] text-zinc-400">
          <span>含例句的英语词库</span>
          <span className="font-mono tabular-nums">{filteredDicts.length} 本</span>
        </div>
        <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
          {filteredDicts.length === 0 ? (
            <p className="py-10 text-center text-xs text-zinc-500">没有找到匹配的句库</p>
          ) : (
            filteredDicts.map((d) => {
              const active = d.id === currentDict.id
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => handleSelectDict(d.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 ${
                    active
                      ? 'border-orange-500/50 bg-orange-50/50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-300'
                      : 'border-zinc-200 bg-white text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-semibold">{d.name}</span>
                      {d.category && (
                        <span className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                          {d.category}
                        </span>
                      )}
                    </div>
                    {d.description && <p className="mt-0.5 truncate text-[11px] text-zinc-500 dark:text-zinc-400">{d.description}</p>}
                  </div>
                  <span className="shrink-0 font-mono text-[10px] tabular-nums text-zinc-400">{d.length}</span>
                </button>
              )
            })
          )}
        </div>
      </div>
    )
  }

  if (overlay === 'sentence') {
    const isSearching = sentenceSearch.trim().length > 0
    return (
      <div className="flex min-h-0 flex-1 flex-col p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-50">{currentDict.name} · 选句</h2>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              共 {allItems.length} 句 · {totalGroups} 组
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOverlay('none')}
            className="min-h-[32px] shrink-0 rounded-md px-2 text-xs font-medium text-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 dark:text-orange-400"
          >
            完成
          </button>
        </div>

        <div className="relative mb-2.5">
          <label htmlFor="mobile-sentence-search" className="sr-only">
            搜索句子或关键词
          </label>
          <IconSearch
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
          />
          <input
            id="mobile-sentence-search"
            value={sentenceSearch}
            onChange={(e) => setSentenceSearch(e.target.value)}
            placeholder="搜索本库英文句子、中文或目标词..."
            className="h-9 w-full rounded-lg border border-zinc-200 bg-white pl-8 pr-8 text-xs text-zinc-900 focus:border-orange-500/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/20 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          />
          {sentenceSearch && (
            <button
              type="button"
              onClick={() => setSentenceSearch('')}
              aria-label="清空搜索"
              className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
            >
              <IconX aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {isSearching ? (
          <>
            <p className="mb-2 px-0.5 text-[11px] text-zinc-400">
              匹配 {searchResults.length} 条{searchResults.length >= MAX_SEARCH_RESULTS ? '（仅展示前 60 条）' : ''}
            </p>
            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
              {searchResults.length === 0 ? (
                <p className="py-10 text-center text-xs text-zinc-500">没有找到匹配的句子</p>
              ) : (
                searchResults.map((item) => {
                  const active = item.groupIdx === safeGroupIndex && item.itemIdx === safeSentenceIndex
                  return (
                    <button
                      key={`${item.groupIdx}-${item.itemIdx}-${item.word}`}
                      type="button"
                      onClick={() => selectSentence(item.groupIdx, item.itemIdx)}
                      className={`w-full rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 ${
                        active
                          ? 'border-orange-500/50 bg-orange-50/50 dark:bg-orange-500/10'
                          : 'border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900'
                      }`}
                    >
                      <div className="mb-1 flex items-center justify-between gap-2 text-[10px]">
                        <span className="font-mono text-zinc-400">
                          第 {item.groupIdx + 1} 组 · #{item.itemIdx + 1}
                        </span>
                        <span className="truncate rounded bg-zinc-100 px-1.5 py-0.5 font-mono font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                          {item.word}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-zinc-900 dark:text-zinc-100">{item.en}</p>
                      <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">{item.zh}</p>
                    </button>
                  )
                })
              )}
            </div>
          </>
        ) : (
          <>
            <div className="mb-2.5 flex items-center gap-1.5">
              <button
                type="button"
                aria-pressed={sentencePickerView === 'list'}
                onClick={() => setSentencePickerView('list')}
                className={`min-h-[32px] flex-1 rounded-lg border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 ${
                  sentencePickerView === 'list'
                    ? 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300'
                    : 'border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400'
                }`}
              >
                本组句子 ({viewingItems.length})
              </button>
              <button
                type="button"
                aria-pressed={sentencePickerView === 'groups'}
                onClick={() => setSentencePickerView('groups')}
                className={`min-h-[32px] flex-1 rounded-lg border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 ${
                  sentencePickerView === 'groups'
                    ? 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300'
                    : 'border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400'
                }`}
              >
                全部分组 ({totalGroups})
              </button>
            </div>

            {sentencePickerView === 'list' ? (
              <>
                <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 dark:border-zinc-800 dark:bg-zinc-900/60">
                  <button
                    type="button"
                    disabled={safeViewingGroup <= 0}
                    onClick={() => setViewingGroup((g) => Math.max(0, g - 1))}
                    className="inline-flex h-7 items-center gap-0.5 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    <IconChevronLeft aria-hidden="true" className="h-3.5 w-3.5" />
                    上一组
                  </button>
                  <button
                    type="button"
                    onClick={() => setSentencePickerView('groups')}
                    className="font-mono text-[11px] font-semibold tabular-nums text-zinc-700 dark:text-zinc-200"
                  >
                    第 {safeViewingGroup + 1} / {totalGroups} 组
                  </button>
                  <button
                    type="button"
                    disabled={safeViewingGroup >= totalGroups - 1}
                    onClick={() => setViewingGroup((g) => Math.min(totalGroups - 1, g + 1))}
                    className="inline-flex h-7 items-center gap-0.5 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    下一组
                    <IconChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
                  {viewingItems.length === 0 ? (
                    <p className="py-10 text-center text-xs text-zinc-500">{isLoading ? '正在加载句子...' : '当前分组暂无句子'}</p>
                  ) : (
                    viewingItems.map((item, idx) => {
                      const active = safeViewingGroup === safeGroupIndex && idx === safeSentenceIndex
                      return (
                        <button
                          key={`${safeViewingGroup}-${idx}-${item.word}`}
                          type="button"
                          onClick={() => selectSentence(safeViewingGroup, idx)}
                          className={`w-full rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 ${
                            active
                              ? 'border-orange-500/50 bg-orange-50/50 dark:bg-orange-500/10'
                              : 'border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900'
                          }`}
                        >
                          <div className="mb-1 flex items-center justify-between gap-2 text-[10px]">
                            <span className="flex items-center gap-1.5">
                              <span className="font-mono font-semibold text-zinc-400">#{idx + 1}</span>
                              {active && (
                                <span className="bg-orange-500/15 rounded px-1.5 py-px font-medium text-orange-700 dark:text-orange-300">
                                  当前
                                </span>
                              )}
                            </span>
                            <span className="truncate rounded bg-zinc-100 px-1.5 py-0.5 font-mono font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                              {item.word}
                            </span>
                          </div>
                          <p className="text-xs leading-relaxed text-zinc-900 dark:text-zinc-100">{item.en}</p>
                          <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">{item.zh}</p>
                        </button>
                      )
                    })
                  )}
                </div>
              </>
            ) : (
              <div className="grid min-h-0 flex-1 grid-cols-3 content-start gap-2 overflow-y-auto">
                {Array.from({ length: totalGroups }, (_, g) => {
                  const start = g * SENTENCE_GROUP_SIZE + 1
                  const end = Math.min(allItems.length, (g + 1) * SENTENCE_GROUP_SIZE)
                  const active = g === safeGroupIndex
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => {
                        setViewingGroup(g)
                        setSentencePickerView('list')
                      }}
                      className={`flex flex-col items-center justify-center rounded-lg border px-2 py-2.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 ${
                        active
                          ? 'dark:bg-orange-500/15 border-orange-500/60 bg-orange-50 text-orange-700 dark:text-orange-300'
                          : 'border-zinc-200 bg-white text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200'
                      }`}
                    >
                      <span className="text-xs font-semibold">第 {g + 1} 组</span>
                      <span className="mt-0.5 font-mono text-[10px] tabular-nums text-zinc-400">
                        {allItems.length > 0 ? `${start}–${end}` : '—'}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </>
        )}
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Compact Top Toolbar matching MobileWordTab */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--kf-border)] px-3 py-2 text-xs">
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setOverlay('dict')}
            aria-label="切换句库"
            className="inline-flex h-8 max-w-[8.5rem] items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 font-medium text-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <span className="truncate">{currentDict.name}</span>
            <IconChevronDown aria-hidden="true" className="h-3 w-3 shrink-0 text-zinc-400" />
          </button>
          <button
            type="button"
            onClick={openSentenceOverlay}
            aria-label="选择分组与句子"
            className="inline-flex h-8 shrink-0 items-center gap-0.5 rounded-md border border-zinc-200 bg-zinc-50 px-2 font-mono text-[11px] font-medium tabular-nums text-zinc-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
          >
            <span>
              第 {safeGroupIndex + 1} 组 · {safeSentenceIndex + 1}/{Math.max(1, groupItems.length)}
            </span>
            <IconChevronDown aria-hidden="true" className="h-3 w-3 text-zinc-400" />
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={prevSentence}
            disabled={safeGroupIndex === 0 && safeSentenceIndex === 0}
            aria-label="上一句"
            className="disabled:opacity-35 flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
          >
            <IconChevronLeft aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={nextSentence}
            aria-label="下一句"
            className="flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
          >
            <IconChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main Typing Area */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-900">
            {MODE_OPTIONS.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                onClick={() => {
                  setMode(value)
                  setTypedLen(0)
                }}
                className={`min-h-[26px] rounded-md px-2.5 py-0.5 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 ${
                  mode === value ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-zinc-50' : 'text-zinc-500'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {current?.word && (
            <span className="truncate rounded-md border border-zinc-200/80 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
              {current.word}
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col items-center justify-center py-2 text-center">
          {!current ? (
            <p className="text-xs text-zinc-500">{isLoading ? '正在加载句子...' : '当前句库暂无可练习句子'}</p>
          ) : (
            <>
              <p className={`font-mono text-lg leading-8 ${wrongFlash ? 'text-rose-500' : ''}`}>
                {target.split('').map((ch, i) => {
                  const isTyped = i < typedLen
                  const isHidden = !isTyped && (mode === 'translation' || clozeSet.has(i)) && ch !== ' '
                  return (
                    <span
                      key={i}
                      className={
                        isTyped
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : i === typedLen
                          ? 'border-b-2 border-orange-500 text-zinc-900 dark:text-zinc-50'
                          : isHidden
                          ? 'border-b border-zinc-400/70 text-transparent'
                          : 'text-zinc-700 dark:text-zinc-300'
                      }
                    >
                      {isHidden ? '_' : ch}
                    </span>
                  )
                })}
              </p>
              <p className="mt-4 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{current.zh}</p>
            </>
          )}
        </div>
      </div>

      <TouchKeyboard
        punctuations
        extraKeys={extraKeys}
        onKey={handleKey}
        onBackspace={() => setTypedLen((prev) => Math.max(0, prev - 1))}
        onSpeak={() => current && speakSentence(current.en, { mode: 'sentence' })}
        onSkip={nextSentence}
      />
    </div>
  )
}
