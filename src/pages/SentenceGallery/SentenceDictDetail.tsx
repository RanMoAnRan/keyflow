import { pronunciationConfigAtom } from '@/store'
import type { Dictionary } from '@/typings'
import { toggleWordBook, useIsInWordBook } from '@/utils/db/word-book'
import { splitAtWord } from '@/utils/exampleWord'
import { SENTENCE_GROUP_SIZE, buildSentencePracticeUrl, extractSentencesFromExamples } from '@/utils/sentenceCatalog'
import type { SentenceItem } from '@/utils/sentenceCatalog'
import { getSavedSentenceVoiceMode, speakSentence, stopSentenceSpeech } from '@/utils/sentenceVoice'
import { examplesFetcher, getExampleUrl } from '@/utils/wordListFetcher'
import { Listbox, Transition } from '@headlessui/react'
import { useAtomValue } from 'jotai'
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import useSWR from 'swr'
import IconBookmark from '~icons/tabler/bookmark'
import IconBookmarkFilled from '~icons/tabler/bookmark-filled'
import IconCheck from '~icons/tabler/check'
import IconChevronDown from '~icons/tabler/chevron-down'
import IconChevronLeft from '~icons/tabler/chevron-left'
import IconChevronRight from '~icons/tabler/chevron-right'
import IconPlayerPlay from '~icons/tabler/player-play'
import IconSearch from '~icons/tabler/search'
import IconVolume from '~icons/tabler/volume'
import IconX from '~icons/tabler/x'

const SEARCH_PAGE_SIZE = 50

type IndexedSentenceItem = {
  item: SentenceItem
  groupIdx: number
  idxInGroup: number
}

function SentenceWordBookmark({ word, dictionary }: { word: string; dictionary: Dictionary }) {
  const isSaved = useIsInWordBook({ name: word }, dictionary.language)

  return (
    <button
      type="button"
      onClick={() => void toggleWordBook({ name: word, trans: [], usphone: '', ukphone: '' }, dictionary)}
      title={isSaved ? '移出生词本' : '加入生词本'}
      className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${
        isSaved
          ? 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300'
          : 'border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
      }`}
    >
      {isSaved ? <IconBookmarkFilled className="h-3.5 w-3.5 text-orange-500" /> : <IconBookmark className="h-3.5 w-3.5" />}
      <span>{isSaved ? '已收藏' : '生词'}</span>
    </button>
  )
}

export default function SentenceDictDetail({
  dictionary,
  practicedWords,
}: {
  dictionary: Dictionary
  practicedWords: ReadonlySet<string>
}) {
  const navigate = useNavigate()
  const pronunciationConfig = useAtomValue(pronunciationConfigAtom)

  const [groupIndex, setGroupIndex] = useState(0)
  const [searchText, setSearchText] = useState('')
  const [searchVisibleCount, setSearchVisibleCount] = useState(SEARCH_PAGE_SIZE)

  useEffect(() => {
    setGroupIndex(0)
    setSearchText('')
    setSearchVisibleCount(SEARCH_PAGE_SIZE)
  }, [dictionary.id])

  useEffect(() => {
    setSearchVisibleCount(SEARCH_PAGE_SIZE)
  }, [searchText])

  useEffect(() => {
    return () => {
      stopSentenceSpeech()
    }
  }, [])

  const exampleUrl = getExampleUrl(dictionary.id)
  const { data: examplesData, isLoading } = useSWR(exampleUrl ?? null, examplesFetcher, {
    revalidateOnFocus: false,
  })

  const allSentences = useMemo(() => extractSentencesFromExamples(examplesData), [examplesData])

  const groupCount = Math.max(1, Math.ceil(allSentences.length / SENTENCE_GROUP_SIZE))
  const safeGroupIndex = Math.min(groupIndex, Math.max(0, groupCount - 1))

  const practicedCount = useMemo(() => {
    let count = 0
    for (let i = 0; i < allSentences.length; i += 1) {
      if (practicedWords.has(allSentences[i].word)) count += 1
    }
    return count
  }, [allSentences, practicedWords])

  const trimmedQuery = searchText.trim().toLowerCase()
  const isSearching = trimmedQuery.length > 0

  const searchMatches = useMemo<IndexedSentenceItem[]>(() => {
    if (!isSearching) return []
    const matches: IndexedSentenceItem[] = []
    for (let i = 0; i < allSentences.length; i += 1) {
      const item = allSentences[i]
      if (
        item.word.toLowerCase().includes(trimmedQuery) ||
        item.en.toLowerCase().includes(trimmedQuery) ||
        item.zh.toLowerCase().includes(trimmedQuery)
      ) {
        matches.push({
          item,
          groupIdx: Math.floor(i / SENTENCE_GROUP_SIZE),
          idxInGroup: i % SENTENCE_GROUP_SIZE,
        })
      }
    }
    return matches
  }, [allSentences, isSearching, trimmedQuery])

  const groupItems = useMemo<IndexedSentenceItem[]>(() => {
    const start = safeGroupIndex * SENTENCE_GROUP_SIZE
    return allSentences.slice(start, start + SENTENCE_GROUP_SIZE).map((item, idxInGroup) => ({
      item,
      groupIdx: safeGroupIndex,
      idxInGroup,
    }))
  }, [allSentences, safeGroupIndex])

  const displayedItems = useMemo(
    () => (isSearching ? searchMatches.slice(0, searchVisibleCount) : groupItems),
    [groupItems, isSearching, searchMatches, searchVisibleCount],
  )

  const accent = pronunciationConfig.type === 'uk' ? 'uk' : 'us'

  const handleSpeak = useCallback(
    (en: string) => {
      speakSentence(en, {
        mode: getSavedSentenceVoiceMode(),
        accent,
        volume: pronunciationConfig.volume,
        rate: pronunciationConfig.rate,
      })
    },
    [accent, pronunciationConfig.rate, pronunciationConfig.volume],
  )

  const handleStartGroup = () => {
    stopSentenceSpeech()
    navigate(buildSentencePracticeUrl(dictionary.id, safeGroupIndex, 0))
  }

  const handlePracticeItem = (groupIdx: number, idxInGroup: number) => {
    stopSentenceSpeech()
    navigate(buildSentencePracticeUrl(dictionary.id, groupIdx, idxInGroup))
  }

  const remainingSearchCount = searchMatches.length - searchVisibleCount

  return (
    <div className="flex max-h-[85vh] flex-col overflow-hidden text-zinc-900 dark:text-zinc-100">
      {/* Header */}
      <div className="flex shrink-0 flex-wrap items-end justify-between gap-4 border-b border-zinc-200 bg-zinc-50/60 px-6 py-5 pr-12 dark:border-zinc-800 dark:bg-zinc-900/50">
        <div className="min-w-0 space-y-1">
          <h3 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">{dictionary.name}</h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">{dictionary.description}</p>
          <div className="flex flex-wrap items-center gap-2 pt-1 font-mono text-xs text-zinc-600 dark:text-zinc-300">
            {isLoading ? (
              <span className="text-zinc-400 dark:text-zinc-500">正在统计可用例句...</span>
            ) : (
              <>
                <span>共 {allSentences.length} 句</span>
                <span className="text-zinc-300 dark:text-zinc-700">·</span>
                <span>
                  {groupCount} 组（每组 {SENTENCE_GROUP_SIZE} 句）
                </span>
                {practicedCount > 0 && (
                  <>
                    <span className="text-zinc-300 dark:text-zinc-700">·</span>
                    <span className="text-emerald-600 dark:text-emerald-400">已练 {practicedCount} 句</span>
                  </>
                )}
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={isLoading || allSentences.length === 0}
          onClick={handleStartGroup}
          className="my-btn-primary inline-flex h-9 shrink-0 items-center gap-1.5 px-4 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50"
        >
          <IconPlayerPlay className="h-3.5 w-3.5" />
          开始练习第 {safeGroupIndex + 1} 组
        </button>
      </div>

      {/* Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-zinc-200/80 bg-white px-6 py-3 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="relative min-w-[14rem] max-w-md flex-1">
          <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="搜索本词典英文例句、中文释义或来源词..."
            className="h-8 w-full rounded-lg border border-zinc-200 bg-zinc-50/70 pl-9 pr-8 text-xs text-zinc-900 transition-colors placeholder:text-zinc-400 focus:border-orange-500/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500"
          />
          {searchText && (
            <button
              type="button"
              onClick={() => setSearchText('')}
              aria-label="清空搜索"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              <IconX className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {isSearching ? (
          <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-mono text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
            找到 <strong className="text-orange-600 dark:text-orange-400">{searchMatches.length}</strong> 句
          </span>
        ) : (
          allSentences.length > 0 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safeGroupIndex === 0}
                onClick={() => setGroupIndex((prev) => Math.max(0, prev - 1))}
                aria-label="上一组"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <IconChevronLeft className="h-4 w-4" />
              </button>

              <Listbox value={safeGroupIndex} onChange={setGroupIndex}>
                <div className="relative">
                  <Listbox.Button className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 font-mono text-xs text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                    <span>
                      第 {safeGroupIndex + 1} / {groupCount} 组
                    </span>
                    <IconChevronDown className="h-3.5 w-3.5 text-zinc-400" />
                  </Listbox.Button>
                  <Transition as={Fragment} leave="transition ease-in duration-100" leaveFrom="opacity-100" leaveTo="opacity-0">
                    <Listbox.Options className="listbox-options right-0 z-30 max-h-64 w-36 overflow-y-auto">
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

              <button
                type="button"
                disabled={safeGroupIndex >= groupCount - 1}
                onClick={() => setGroupIndex((prev) => Math.min(groupCount - 1, prev + 1))}
                aria-label="下一组"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <IconChevronRight className="h-4 w-4" />
              </button>
            </div>
          )
        )}
      </div>

      {/* Scrollable Sentence List */}
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
        {isLoading ? (
          <div className="flex h-48 items-center justify-center text-xs text-zinc-500 dark:text-zinc-400">正在加载例句...</div>
        ) : allSentences.length === 0 ? (
          <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50/50 text-center dark:border-zinc-800 dark:bg-zinc-900/30">
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">该词典暂无可用英文例句</p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">可以关闭弹窗后切换其他词典浏览</p>
          </div>
        ) : displayedItems.length === 0 ? (
          <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50/50 text-center dark:border-zinc-800 dark:bg-zinc-900/30">
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">没有匹配的例句</p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">试试换个英文单词、中文关键词，或清空搜索查看分组</p>
          </div>
        ) : (
          <div className="space-y-3 pb-2">
            {displayedItems.map(({ item, groupIdx, idxInGroup }) => {
              const parts = splitAtWord(item.en, item.form || item.word.toLowerCase())
              const isPracticed = practicedWords.has(item.word)
              return (
                <div
                  key={`${item.word}-${groupIdx}-${idxInGroup}`}
                  className="rounded-xl border border-zinc-200/80 bg-zinc-50/40 p-4 transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/40 dark:hover:border-zinc-700"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md border border-zinc-200 bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
                        {isSearching ? `第 ${groupIdx + 1} 组 · #${idxInGroup + 1}` : `#${idxInGroup + 1}`}
                      </span>
                      <span className="rounded-md border border-zinc-200 bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
                        {item.word}
                      </span>
                      {isPracticed && (
                        <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                          已练
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSpeak(item.en)}
                        title="朗读此句"
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-600 transition-colors hover:border-zinc-300 hover:text-orange-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:text-orange-400"
                      >
                        <IconVolume className="h-3.5 w-3.5" />
                        <span>朗读</span>
                      </button>
                      <SentenceWordBookmark word={item.word} dictionary={dictionary} />
                      <button
                        type="button"
                        onClick={() => handlePracticeItem(groupIdx, idxInGroup)}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-orange-500/30 bg-orange-500/10 px-2 text-[11px] font-medium text-orange-700 transition-colors hover:bg-orange-500/20 dark:text-orange-300"
                      >
                        <IconPlayerPlay className="h-3 w-3" />
                        <span>练这句</span>
                      </button>
                    </div>
                  </div>

                  <p className="mt-2.5 select-text text-sm leading-relaxed text-zinc-900 dark:text-zinc-100">
                    {parts.map((part, partIdx) =>
                      part.isWord ? (
                        <span key={partIdx} className="font-semibold text-orange-600 dark:text-orange-400">
                          {part.text}
                        </span>
                      ) : (
                        <span key={partIdx}>{part.text}</span>
                      ),
                    )}
                  </p>
                  <p className="mt-1 select-text text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{item.zh}</p>
                </div>
              )
            })}

            {isSearching && remainingSearchCount > 0 && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => setSearchVisibleCount((prev) => prev + SEARCH_PAGE_SIZE)}
                  className="inline-flex h-8 items-center rounded-lg border border-zinc-200 bg-white px-4 text-xs font-medium text-zinc-700 hover:border-orange-500/40 hover:text-orange-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:text-orange-400"
                >
                  显示更多（还有 {remainingSearchCount} 句）
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
