import SentenceDictDetail from './SentenceDictDetail'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { findKnownNames, hasSearchText, prepareSearch, searchDictionaries } from '@/pages/Gallery-N/searchDictionaries'
import { arrangedTabs, getShelfPosition } from '@/pages/Gallery-N/shelves'
import type { ArrangedTab, ShelfBlock } from '@/pages/Gallery-N/shelves'
import { idDictionaryMap } from '@/resources/dictionary'
import type { DictionarySet } from '@/resources/dictionaryShelves'
import { currentDictIdAtom } from '@/store'
import type { Dictionary } from '@/typings'
import { useSentenceRecords } from '@/utils/db/sentences'
import { SENTENCE_GROUP_SIZE, getSentenceDictionaries, isSentenceDictionary } from '@/utils/sentenceCatalog'
import * as Progress from '@radix-ui/react-progress'
import * as ScrollArea from '@radix-ui/react-scroll-area'
import { useAtomValue } from 'jotai'
import { useEffect, useMemo, useState } from 'react'
import { NavLink, useSearchParams } from 'react-router-dom'
import IconBooks from '~icons/tabler/books'
import IconClock from '~icons/tabler/clock'
import IconQuote from '~icons/tabler/quote'
import IconSearch from '~icons/tabler/search'
import IconX from '~icons/tabler/x'

const EMPTY_SET: ReadonlySet<string> = new Set<string>()

function SentenceDictCard({
  dictionary,
  isCurrent,
  practicedCount,
  onSelect,
}: {
  dictionary: Dictionary
  isCurrent: boolean
  practicedCount: number
  onSelect: (dictId: string) => void
}) {
  const approxGroups = Math.max(1, Math.ceil(dictionary.length / SENTENCE_GROUP_SIZE))
  const progress = dictionary.length > 0 ? Math.min(100, Math.ceil((practicedCount / dictionary.length) * 100)) : 0

  return (
    <button
      type="button"
      onClick={() => onSelect(dictionary.id)}
      className={`group flex min-h-[132px] w-full cursor-pointer flex-col justify-between overflow-hidden rounded-xl border p-4 text-left transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 active:scale-[0.99] ${
        isCurrent
          ? 'border-orange-500/70 bg-orange-50/40 dark:border-orange-500/60 dark:bg-orange-500/10'
          : 'border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-zinc-700 dark:hover:bg-zinc-900'
      }`}
    >
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-2">
          <h3
            className={`truncate text-[15px] font-semibold transition-colors ${
              isCurrent
                ? 'text-zinc-950 dark:text-zinc-50'
                : 'text-zinc-900 group-hover:text-orange-600 dark:text-zinc-100 dark:group-hover:text-orange-400'
            }`}
          >
            {dictionary.name}
          </h3>
          {isCurrent && (
            <span className="shrink-0 rounded-md bg-orange-600/10 px-1.5 py-0.5 text-[10px] font-semibold text-orange-700 dark:bg-orange-500/20 dark:text-orange-300">
              当前词典
            </span>
          )}
        </div>
        <TooltipProvider>
          <Tooltip delayDuration={400}>
            <TooltipTrigger asChild>
              <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{dictionary.description}</p>
            </TooltipTrigger>
            <TooltipContent>
              <p>{dictionary.description}</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>

      <div className="mt-4 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-mono font-medium tabular-nums text-zinc-600 dark:text-zinc-300">
            约 {dictionary.length} 词 · {approxGroups} 组
          </span>
          {practicedCount > 0 && (
            <span className="font-mono text-[11px] tabular-nums text-orange-600 dark:text-orange-400">已练 {practicedCount} 句</span>
          )}
        </div>
        <Progress.Root value={progress} max={100} className="h-1 w-full overflow-hidden rounded-full bg-zinc-200/80 dark:bg-zinc-800">
          <Progress.Indicator
            className="h-full rounded-full bg-orange-600 transition-all duration-300 dark:bg-orange-500"
            style={{ width: `${progress}%` }}
          />
        </Progress.Root>
      </div>
    </button>
  )
}

function SentenceSetRow({
  set,
  currentDictId,
  practicedWordsByDict,
  onSelect,
}: {
  set: DictionarySet
  currentDictId: string
  practicedWordsByDict: Map<string, Set<string>>
  onSelect: (dictId: string) => void
}) {
  const validVolumes = useMemo(
    () =>
      set.volumes
        .map(([id, label]) => ({ id, label, dict: idDictionaryMap[id] }))
        .filter((item): item is { id: string; label: string; dict: Dictionary } => isSentenceDictionary(item.dict)),
    [set.volumes],
  )

  if (validVolumes.length === 0) return null

  return (
    <div className="dark:bg-zinc-900/35 rounded-xl border border-zinc-200 bg-zinc-50/50 p-4 dark:border-zinc-800">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-center gap-2">
          <IconBooks className="h-4 w-4 text-orange-600 dark:text-orange-400" />
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{set.name}</h3>
          <span className="rounded bg-zinc-200/70 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
            {validVolumes.length} 册
          </span>
        </div>
        {set.note && <p className="text-xs text-zinc-500 dark:text-zinc-400">{set.note}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {validVolumes.map(({ id, label, dict }) => {
          const isCurrent = currentDictId === id
          const practicedCount = practicedWordsByDict.get(id)?.size ?? 0
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 ${
                isCurrent
                  ? 'border-orange-500/70 bg-orange-500/10 text-orange-700 dark:border-orange-500/60 dark:text-orange-300'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-800'
              }`}
            >
              <span>{label}</span>
              <span className="font-mono text-[10px] text-zinc-400 dark:text-zinc-500">{dict.length}</span>
              {practicedCount > 0 && !isCurrent && (
                <span className="h-1.5 w-1.5 rounded-full bg-orange-500" title={`已练 ${practicedCount} 句`} />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default function SentenceGalleryPage() {
  const currentDictId = useAtomValue(currentDictIdAtom)
  const sentenceRecordsRaw = useSentenceRecords()
  const [searchParams, setSearchParams] = useSearchParams()

  const sentenceTabs = useMemo<ArrangedTab[]>(() => {
    const filtered: ArrangedTab[] = []
    arrangedTabs.forEach((tab) => {
      const shelves = tab.shelves
        .map((shelf) => {
          const blocks: ShelfBlock[] = []
          shelf.blocks.forEach((block) => {
            if ('set' in block) {
              const volumes = block.set.volumes.filter(([id]) => isSentenceDictionary(idDictionaryMap[id]))
              if (volumes.length > 0) {
                blocks.push({ set: { ...block.set, volumes } })
              }
            } else {
              const dicts = block.dictionaries.filter((d) => isSentenceDictionary(d))
              if (dicts.length > 0) {
                blocks.push({ dictionaries: dicts })
              }
            }
          })
          return { ...shelf, blocks }
        })
        .filter((shelf) => shelf.blocks.length > 0)
      if (shelves.length > 0) {
        filtered.push({ ...tab, shelves })
      }
    })
    return filtered
  }, [])

  const eligibleDictCount = useMemo(() => getSentenceDictionaries().length, [])

  const [activeTabIndex, setActiveTabIndex] = useState(() => {
    if (currentDictId && isSentenceDictionary(idDictionaryMap[currentDictId])) {
      const pos = getShelfPosition(currentDictId)
      const tabName = arrangedTabs[pos.tab]?.name
      const idx = sentenceTabs.findIndex((t) => t.name === tabName)
      if (idx >= 0) return idx
    }
    return 0
  })

  const [searchQuery, setSearchQuery] = useState('')
  const [activeDictId, setActiveDictId] = useState<string | null>(() => searchParams.get('dict'))

  useEffect(() => {
    const dictParam = searchParams.get('dict')
    setActiveDictId(dictParam)
  }, [searchParams])

  const handleOpenDict = (dictId: string) => {
    setActiveDictId(dictId)
    const next = new URLSearchParams(searchParams)
    next.set('dict', dictId)
    setSearchParams(next, { replace: true })
  }

  const handleCloseDict = () => {
    setActiveDictId(null)
    if (searchParams.has('dict')) {
      const next = new URLSearchParams(searchParams)
      next.delete('dict')
      setSearchParams(next, { replace: true })
    }
  }

  const { practicedWordsByDict, recentDicts } = useMemo(() => {
    const byDict = new Map<string, Set<string>>()
    const recent: Dictionary[] = []
    const seenRecent = new Set<string>()
    const records = sentenceRecordsRaw ?? []

    for (let i = 0; i < records.length; i += 1) {
      const r = records[i]
      if (!byDict.has(r.dict)) {
        byDict.set(r.dict, new Set<string>())
      }
      byDict.get(r.dict)?.add(r.word)

      if (!seenRecent.has(r.dict) && recent.length < 6) {
        const dict = idDictionaryMap[r.dict]
        if (isSentenceDictionary(dict)) {
          seenRecent.add(r.dict)
          recent.push(dict)
        }
      }
    }
    return { practicedWordsByDict: byDict, recentDicts: recent }
  }, [sentenceRecordsRaw])

  const isSearching = hasSearchText(searchQuery)
  const searchResults = useMemo(
    () => (isSearching ? searchDictionaries(searchQuery).filter((d) => isSentenceDictionary(d)) : []),
    [isSearching, searchQuery],
  )
  const knownSuggestions = useMemo(
    () => (isSearching && searchResults.length === 0 ? findKnownNames(searchQuery) : []),
    [isSearching, searchResults.length, searchQuery],
  )

  const activeTab = sentenceTabs[activeTabIndex] ?? sentenceTabs[0]
  const activeDict = activeDictId && isSentenceDictionary(idDictionaryMap[activeDictId]) ? idDictionaryMap[activeDictId] : null

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      {/* Header */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-[var(--kf-border)] px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">句子库</h1>
              <span className="rounded-md border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                {eligibleDictCount} 本
              </span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              按学习用途分类浏览双语例句，支持搜索词典、预览中英句子、朗读与按组开练
            </p>
          </div>
        </div>

        <div className="flex w-full max-w-lg items-center gap-2.5">
          <div className="relative flex-1">
            <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => prepareSearch()}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索词典、别名（如红宝书、雅思、四级、人教版）"
              className="h-9 w-full rounded-lg border border-zinc-200 bg-white pl-9 pr-8 text-xs text-zinc-900 transition-colors placeholder:text-zinc-400 focus:border-orange-500/60 focus:outline-none focus:ring-2 focus:ring-orange-500/20 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="清空搜索"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                <IconX className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <NavLink
            to="/sentence"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 transition-colors hover:border-orange-500/40 hover:text-orange-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-orange-500/40 dark:hover:text-orange-400"
          >
            <IconQuote className="h-3.5 w-3.5" />
            前往句子练习
          </NavLink>
        </div>
      </div>

      {/* Category Shelf Tabs (hidden while searching) */}
      {!isSearching && sentenceTabs.length > 0 && (
        <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-[var(--kf-border)] bg-zinc-50/40 px-6 py-2.5 dark:bg-zinc-950/40">
          {sentenceTabs.map((tab, idx) => {
            const active = idx === activeTabIndex
            return (
              <button
                key={tab.name}
                type="button"
                onClick={() => setActiveTabIndex(idx)}
                className={`inline-flex h-8 shrink-0 items-center rounded-lg border px-3 text-xs font-medium transition-colors focus:outline-none ${
                  active
                    ? 'border-orange-500/40 bg-white text-zinc-950 shadow-sm dark:border-orange-500/40 dark:bg-zinc-800 dark:text-zinc-50'
                    : 'border-transparent text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/50 dark:hover:text-zinc-100'
                }`}
              >
                {tab.name}
              </button>
            )
          })}
        </div>
      )}

      {/* Main Content */}
      <ScrollArea.Root className="min-h-0 flex-1 overflow-y-auto">
        <ScrollArea.Viewport className="h-full w-full px-6 py-6 [&>div]:!block">
          {isSearching ? (
            <div className="space-y-4 pb-8">
              <div className="flex items-center justify-between">
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  搜索 “<span className="font-medium text-zinc-900 dark:text-zinc-100">{searchQuery.trim()}</span>”，共找到{' '}
                  <span className="font-mono font-semibold text-orange-600 dark:text-orange-400">{searchResults.length}</span> 本句子词典
                </p>
              </div>

              {searchResults.length > 0 ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {searchResults.map((dict) => (
                    <SentenceDictCard
                      key={dict.id}
                      dictionary={dict}
                      isCurrent={dict.id === currentDictId}
                      practicedCount={practicedWordsByDict.get(dict.id)?.size ?? 0}
                      onSelect={handleOpenDict}
                    />
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50/50 px-6 py-16 text-center dark:border-zinc-800 dark:bg-zinc-900/30">
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">没有找到匹配的句子词典</p>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">可以试试简短关键词，例如“四级”“雅思”“高考”“托福”</p>
                  {knownSuggestions.length > 0 && (
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      <span className="text-xs text-zinc-400">试试搜：</span>
                      {knownSuggestions.map((name) => (
                        <button
                          key={name}
                          type="button"
                          onClick={() => setSearchQuery(name)}
                          className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:border-orange-500/40 hover:text-orange-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                        >
                          {name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : activeTab ? (
            <div className="flex flex-col gap-8 pb-8">
              {/* Recent practiced strip */}
              {recentDicts.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center gap-2">
                    <IconClock className="h-4 w-4 text-zinc-400" />
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">最近练习</h2>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {recentDicts.map((dict) => {
                      const isCurrent = dict.id === currentDictId
                      const practicedCount = practicedWordsByDict.get(dict.id)?.size ?? 0
                      return (
                        <button
                          key={dict.id}
                          type="button"
                          onClick={() => handleOpenDict(dict.id)}
                          className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                            isCurrent
                              ? 'border-orange-500/60 bg-orange-50/70 text-orange-700 dark:border-orange-500/50 dark:bg-orange-500/10 dark:text-orange-300'
                              : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-700'
                          }`}
                        >
                          <span>{dict.name}</span>
                          <span className="font-mono text-[10px] text-zinc-400 dark:text-zinc-500">已练 {practicedCount} 句</span>
                        </button>
                      )
                    })}
                  </div>
                </section>
              )}

              {/* Shelf sections */}
              {activeTab.shelves.map((shelf) => (
                <section key={shelf.name} className="space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-zinc-100 pb-2 dark:border-zinc-800/80">
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{shelf.name}</h2>
                    {shelf.hint && <p className="text-xs text-zinc-500 dark:text-zinc-400">{shelf.hint}</p>}
                  </div>
                  <div className="space-y-4">
                    {shelf.blocks.map((block, blockIdx) => {
                      if ('set' in block) {
                        return (
                          <SentenceSetRow
                            key={`${shelf.name}-set-${block.set.name}-${blockIdx}`}
                            set={block.set}
                            currentDictId={currentDictId}
                            practicedWordsByDict={practicedWordsByDict}
                            onSelect={handleOpenDict}
                          />
                        )
                      }
                      const validDicts = block.dictionaries.filter(Boolean)
                      if (validDicts.length === 0) return null
                      return (
                        <div
                          key={`${shelf.name}-grid-${blockIdx}`}
                          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
                        >
                          {validDicts.map((dict) => (
                            <SentenceDictCard
                              key={dict.id}
                              dictionary={dict}
                              isCurrent={dict.id === currentDictId}
                              practicedCount={practicedWordsByDict.get(dict.id)?.size ?? 0}
                              onSelect={handleOpenDict}
                            />
                          ))}
                        </div>
                      )
                    })}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="flex h-48 items-center justify-center text-xs text-zinc-500 dark:text-zinc-400">暂无可用句子词典</div>
          )}
        </ScrollArea.Viewport>
        <ScrollArea.Scrollbar className="flex touch-none select-none bg-transparent" orientation="vertical"></ScrollArea.Scrollbar>
      </ScrollArea.Root>

      {/* Single Controlled Dialog */}
      <Dialog
        open={Boolean(activeDict)}
        onOpenChange={(open) => {
          if (!open) handleCloseDict()
        }}
      >
        <DialogContent className="w-[64rem] max-w-[94vw] rounded-xl p-0">
          {activeDict && (
            <SentenceDictDetail dictionary={activeDict} practicedWords={practicedWordsByDict.get(activeDict.id) ?? EMPTY_SET} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
