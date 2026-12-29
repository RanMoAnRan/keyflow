import DictDetail from './DictDetail'
import DictionaryComponent from './DictionaryWithoutCover'
import { findKnownNames, hasSearchText, prepareSearch, searchDictionaries } from './searchDictionaries'
import { arrangedTabs, getShelfPosition } from './shelves'
import { ProBadge } from '@/components/ProGate'
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog'
import { dictionaries, idDictionaryMap } from '@/resources/dictionary'
import type { DictionarySet } from '@/resources/dictionaryShelves'
import { currentDictIdAtom, currentDictInfoAtom, customDictsVersionAtom, dictPlacesAtom } from '@/store'
import type { Dictionary } from '@/typings'
import { listCustomDictEntries } from '@/utils/db/custom-dicts'
import { isProDictionary, useDictTieringEnabled, useHasProAccess } from '@/utils/entitlements'
import * as ScrollArea from '@radix-ui/react-scroll-area'
import { useAtomValue } from 'jotai'
import { useEffect, useMemo, useState } from 'react'
import { NavLink } from 'react-router-dom'
import IconBooks from '~icons/tabler/books'
import IconClock from '~icons/tabler/clock'
import IconSearch from '~icons/tabler/search'
import IconUpload from '~icons/tabler/upload'
import IconX from '~icons/tabler/x'

function DictionarySetRow({ set }: { set: DictionarySet }) {
  const hasPro = useHasProAccess()
  const dictTieringEnabled = useDictTieringEnabled()
  const currentDictId = useAtomValue(currentDictIdAtom)
  const dictPlaces = useAtomValue(dictPlacesAtom)
  const validVolumes = useMemo(
    () =>
      set.volumes
        .map(([id, label]) => ({ id, label, dict: idDictionaryMap[id] }))
        .filter((item): item is { id: string; label: string; dict: Dictionary } => Boolean(item.dict)),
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
          const isSelected = currentDictId === id
          const savedChapter = dictPlaces[id]
          const hasProgress = savedChapter !== undefined && savedChapter > 0
          return (
            <Dialog key={id}>
              <DialogTrigger asChild>
                <button
                  type="button"
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 ${
                    isSelected
                      ? 'border-orange-500/70 bg-orange-500/10 text-orange-700 dark:border-orange-500/60 dark:text-orange-300'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-800'
                  }`}
                >
                  <span>{label}</span>
                  <span className="font-mono text-[10px] text-zinc-400 dark:text-zinc-500">{dict.length}</span>
                  {dictTieringEnabled && !hasPro && isProDictionary(dict.id) && <ProBadge />}
                  {hasProgress && !isSelected && (
                    <span className="h-1.5 w-1.5 rounded-full bg-orange-500" title={`已学至第 ${savedChapter + 1} 章`} />
                  )}
                </button>
              </DialogTrigger>
              <DialogContent className="w-[60rem] max-w-[92vw] rounded-xl p-0">
                <DictDetail dictionary={dict} />
              </DialogContent>
            </Dialog>
          )
        })}
      </div>
    </div>
  )
}

export default function GalleryPage() {
  const currentDictInfo = useAtomValue(currentDictInfoAtom)
  const dictPlaces = useAtomValue(dictPlacesAtom)
  const customDictsVersion = useAtomValue(customDictsVersionAtom)
  const [activeTabIndex, setActiveTabIndex] = useState(0)
  const [searchQuery, setSearchQuery] = useState('')
  const MY_TAB_INDEX = arrangedTabs.length

  const uniqueDictCount = useMemo(() => new Set(dictionaries.map((d) => d.id)).size, [])
  const customDicts = useMemo(() => {
    void customDictsVersion
    return listCustomDictEntries()
      .map((entry) => idDictionaryMap[entry.id])
      .filter((d): d is Dictionary => Boolean(d))
  }, [customDictsVersion])

  useEffect(() => {
    if (currentDictInfo?.id) {
      const pos = getShelfPosition(currentDictInfo.id)
      if (pos.tab >= 0 && pos.tab <= arrangedTabs.length) {
        setActiveTabIndex(pos.tab)
      }
    }
  }, [currentDictInfo?.id])

  const isSearching = hasSearchText(searchQuery)
  const searchResults = useMemo(() => (isSearching ? searchDictionaries(searchQuery) : []), [isSearching, searchQuery])
  const knownSuggestions = useMemo(
    () => (isSearching && searchResults.length === 0 ? findKnownNames(searchQuery) : []),
    [isSearching, searchResults.length, searchQuery],
  )

  const recentDicts = useMemo(() => {
    const ids = new Set<string>()
    if (currentDictInfo?.id) ids.add(currentDictInfo.id)
    Object.keys(dictPlaces).forEach((id) => ids.add(id))
    return Array.from(ids)
      .map((id) => idDictionaryMap[id])
      .filter((d): d is Dictionary => Boolean(d))
      .slice(0, 6)
  }, [currentDictInfo?.id, dictPlaces])

  const activeTab = arrangedTabs[activeTabIndex] ?? arrangedTabs[0]

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      {/* Header */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-[var(--kf-border)] px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">词库</h1>
              <span className="rounded-md border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                {uniqueDictCount} 本
              </span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">按学习用途分类整理，支持别名搜索与教材分册</p>
          </div>
        </div>

        {/* Search Input + Import */}
        <div className="flex w-full max-w-lg items-center gap-2.5">
          <div className="relative flex-1">
            <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => prepareSearch()}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索词典、别名（如红宝书、雅思、人教版）"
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
            to="/import-dict"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 transition-colors hover:border-orange-500/40 hover:text-orange-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-orange-500/40 dark:hover:text-orange-400"
          >
            <IconUpload className="h-3.5 w-3.5" />
            导入词库
          </NavLink>
        </div>
      </div>

      {/* Category Shelf Tabs (hidden while searching) */}
      {!isSearching && (
        <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-[var(--kf-border)] bg-zinc-50/40 px-6 py-2.5 dark:bg-zinc-950/40">
          {arrangedTabs.map((tab, idx) => {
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
          <button
            type="button"
            onClick={() => setActiveTabIndex(MY_TAB_INDEX)}
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors focus:outline-none ${
              activeTabIndex === MY_TAB_INDEX
                ? 'border-orange-500/40 bg-white text-zinc-950 shadow-sm dark:border-orange-500/40 dark:bg-zinc-800 dark:text-zinc-50'
                : 'border-transparent text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/50 dark:hover:text-zinc-100'
            }`}
          >
            我的词库
            {customDicts.length > 0 && (
              <span className="bg-orange-500/15 rounded px-1 font-mono text-[10px] text-orange-700 dark:text-orange-300">
                {customDicts.length}
              </span>
            )}
          </button>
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
                  <span className="font-mono font-semibold text-orange-600 dark:text-orange-400">{searchResults.length}</span> 本词典
                </p>
              </div>

              {searchResults.length > 0 ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {searchResults.map((dict) => (
                    <DictionaryComponent key={dict.id} dictionary={dict} />
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50/50 px-6 py-16 text-center dark:border-zinc-800 dark:bg-zinc-900/30">
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">没有找到匹配的词典</p>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">可以试试简短关键词，例如“四级”“雅思”“高考”“Python”</p>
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
          ) : activeTabIndex === MY_TAB_INDEX ? (
            <div className="space-y-4 pb-8">
              {customDicts.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50/50 px-6 py-16 text-center dark:border-zinc-800 dark:bg-zinc-900/30">
                  <IconUpload className="mb-3 h-7 w-7 text-zinc-400" />
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">还没有导入自定义词库</p>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">支持拖拽 Excel / CSV / TXT / Markdown，或直接粘贴词表</p>
                  <NavLink
                    to="/import-dict"
                    className="my-btn-primary mt-5 inline-flex h-9 items-center gap-1.5 px-4 text-xs font-semibold"
                  >
                    <IconUpload className="h-3.5 w-3.5" />
                    导入我的词库
                  </NavLink>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {customDicts.map((dict) => (
                    <div key={dict.id} className="flex flex-col gap-1.5">
                      <DictionaryComponent dictionary={dict} />
                      <NavLink
                        to={`/own-dict/${dict.id}`}
                        className="inline-flex justify-end px-1 text-[11px] font-medium text-zinc-500 hover:text-orange-600 dark:text-zinc-400 dark:hover:text-orange-400"
                      >
                        管理词条 →
                      </NavLink>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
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
                      const isCurrent = dict.id === currentDictInfo?.id
                      const chapterIdx = dictPlaces[dict.id] ?? 0
                      return (
                        <Dialog key={dict.id}>
                          <DialogTrigger asChild>
                            <button
                              type="button"
                              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                                isCurrent
                                  ? 'border-orange-500/60 bg-orange-50/70 text-orange-700 dark:border-orange-500/50 dark:bg-orange-500/10 dark:text-orange-300'
                                  : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-700'
                              }`}
                            >
                              <span>{dict.name}</span>
                              <span className="font-mono text-[10px] text-zinc-400 dark:text-zinc-500">第 {chapterIdx + 1} 章</span>
                            </button>
                          </DialogTrigger>
                          <DialogContent className="w-[60rem] max-w-[92vw] rounded-xl p-0">
                            <DictDetail dictionary={dict} />
                          </DialogContent>
                        </Dialog>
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
                        return <DictionarySetRow key={`${shelf.name}-set-${block.set.name}-${blockIdx}`} set={block.set} />
                      }
                      const validDicts = block.dictionaries.filter(Boolean)
                      if (validDicts.length === 0) return null
                      return (
                        <div
                          key={`${shelf.name}-grid-${blockIdx}`}
                          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
                        >
                          {validDicts.map((dict) => (
                            <DictionaryComponent key={dict.id} dictionary={dict} />
                          ))}
                        </div>
                      )
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </ScrollArea.Viewport>
        <ScrollArea.Scrollbar className="flex touch-none select-none bg-transparent" orientation="vertical"></ScrollArea.Scrollbar>
      </ScrollArea.Root>
    </div>
  )
}
