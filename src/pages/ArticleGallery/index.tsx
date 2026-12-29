import PasteArticleDialog from './PasteArticleDialog'
import { ProBadge, ProInlineNotice } from '@/components/ProGate'
import {
  getArticleCategoryLabel,
  getArticleCategoryList,
  getArticleLevelLabel,
  getArticleLevelList,
  getArticleTagList,
} from '@/resources/articles'
import type { ArticleKind } from '@/resources/libraryArticles'
import { getByline, libraryArticles } from '@/resources/libraryArticles'
import { useArticles } from '@/resources/useArticles'
import { useArticleRecommendations } from '@/utils/articleWords'
import { deleteCustomArticle, useArticlePracticeRecords, useCustomArticles } from '@/utils/db/articles'
import { FREE_CURATED_ARTICLE_LIMIT, useHasProAccess } from '@/utils/entitlements'
import { Listbox, Transition } from '@headlessui/react'
import { Fragment, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import IconCheck from '~icons/tabler/check'
import IconChevronDown from '~icons/tabler/chevron-down'
import IconPlus from '~icons/tabler/plus'
import IconSearch from '~icons/tabler/search'
import IconSparkles from '~icons/tabler/sparkles'
import IconTrash from '~icons/tabler/trash'

type SourceTab = 'library' | 'curated' | 'custom'

type FilterOption = { value: string; label: string }

const KIND_LABELS: Record<ArticleKind, string> = {
  fable: '寓言',
  life: '生活',
  classic: '经典',
  poem: '诗歌',
  speech: '演讲',
  tech: '技术',
  story: '故事',
  nonfiction: '非虚构',
  science: '科学',
}

const LIB_LEVEL_LABELS: Record<1 | 2 | 3, string> = { 1: '入门', 2: '进阶', 3: '高级' }

function getFirstSentence(text?: string): string {
  if (!text) return ''
  const trimmed = text.trim()
  const match = trimmed.match(/^(.+?[.!?。！？])(?:\s|$)/)
  return match ? match[1] : trimmed
}

function FilterListbox({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: string
  onChange: (value: string) => void
  options: FilterOption[]
  ariaLabel: string
}) {
  const currentLabel = options.find((opt) => opt.value === value)?.label ?? options[0]?.label ?? ''
  return (
    <Listbox value={value} onChange={onChange}>
      <div className="relative">
        <Listbox.Button
          aria-label={ariaLabel}
          className="flex h-9 w-full items-center justify-between rounded-lg border border-zinc-200 bg-white px-3 text-xs text-zinc-700 transition-colors hover:border-zinc-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/30 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-zinc-600"
        >
          <span className="truncate">{currentLabel}</span>
          <IconChevronDown className="ml-2 h-3.5 w-3.5 shrink-0 text-zinc-400" />
        </Listbox.Button>
        <Transition as={Fragment} leave="transition ease-in duration-100" leaveFrom="opacity-100" leaveTo="opacity-0">
          <Listbox.Options className="listbox-options z-30 w-full">
            {options.map((option) => (
              <Listbox.Option key={option.value} value={option.value}>
                {({ selected }) => (
                  <div className="flex cursor-pointer items-center justify-between">
                    {selected ? (
                      <span className="listbox-options-icon">
                        <IconCheck className="h-3.5 w-3.5" />
                      </span>
                    ) : null}
                    <span className="truncate">{option.label}</span>
                  </div>
                )}
              </Listbox.Option>
            ))}
          </Listbox.Options>
        </Transition>
      </div>
    </Listbox>
  )
}

export default function ArticleGalleryPage() {
  const navigate = useNavigate()
  const hasPro = useHasProAccess()
  const { articles, error, isLoading } = useArticles()
  const customArticlesRaw = useCustomArticles()
  const practiceRecordsRaw = useArticlePracticeRecords()
  const customArticles = useMemo(() => customArticlesRaw ?? [], [customArticlesRaw])
  const practiceRecords = useMemo(() => practiceRecordsRaw ?? [], [practiceRecordsRaw])
  const { recommendations } = useArticleRecommendations(4)

  const [sourceTab, setSourceTab] = useState<SourceTab>(() => (hasPro ? 'library' : 'curated'))
  const [pasteOpen, setPasteOpen] = useState(false)
  const [searchText, setSearchText] = useState('')
  const [libKind, setLibKind] = useState<string>('All')
  const [libLevel, setLibLevel] = useState<string>('All')
  const [libVisibleCount, setLibVisibleCount] = useState(24)

  const [selectedCategory, setSelectedCategory] = useState<string>('All')
  const [selectedLevel, setSelectedLevel] = useState<string>('All')
  const [selectedTag, setSelectedTag] = useState<string>('All')

  const practicedIds = useMemo(() => new Set(practiceRecords.map((r) => r.articleId)), [practiceRecords])

  // Public 314 library filters
  const libKindOptions = useMemo<FilterOption[]>(
    () => [{ value: 'All', label: '全部分类' }, ...Object.entries(KIND_LABELS).map(([value, label]) => ({ value, label }))],
    [],
  )
  const libLevelOptions = useMemo<FilterOption[]>(
    () => [
      { value: 'All', label: '全部难度' },
      { value: '1', label: '入门' },
      { value: '2', label: '进阶' },
      { value: '3', label: '高级' },
    ],
    [],
  )

  const filteredLibrary = useMemo(() => {
    const q = searchText.trim().toLowerCase()
    return libraryArticles.filter((item) => {
      const matchesQ =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.titleZh.toLowerCase().includes(q) ||
        item.author.toLowerCase().includes(q) ||
        (item.authorZh ?? '').toLowerCase().includes(q) ||
        item.about.toLowerCase().includes(q)
      const matchesKind = libKind === 'All' || item.kind === libKind
      const matchesLevel = libLevel === 'All' || String(item.level) === libLevel
      return matchesQ && matchesKind && matchesLevel
    })
  }, [libKind, libLevel, searchText])

  // Curated articles filters
  const articleCategoryList = useMemo(() => getArticleCategoryList(articles), [articles])
  const articleLevelList = useMemo(() => getArticleLevelList(articles), [articles])
  const articleTagList = useMemo(() => getArticleTagList(articles), [articles])

  const categoryOptions = useMemo<FilterOption[]>(
    () => [
      { value: 'All', label: '全部分类' },
      ...articleCategoryList.map((item) => ({ value: item, label: getArticleCategoryLabel(item) })),
    ],
    [articleCategoryList],
  )
  const levelOptions = useMemo<FilterOption[]>(
    () => [{ value: 'All', label: '全部难度' }, ...articleLevelList.map((item) => ({ value: item, label: getArticleLevelLabel(item) }))],
    [articleLevelList],
  )
  const tagOptions = useMemo<FilterOption[]>(
    () => [{ value: 'All', label: '全部标签' }, ...articleTagList.map((item) => ({ value: item, label: `#${item}` }))],
    [articleTagList],
  )

  const curatedList = useMemo(() => {
    const keyword = searchText.trim().toLowerCase()
    return articles.filter((item) => {
      const matchesKeyword =
        !keyword ||
        item.title.toLowerCase().includes(keyword) ||
        item.titleZh?.toLowerCase().includes(keyword) ||
        item.summary.toLowerCase().includes(keyword) ||
        item.summaryZh?.toLowerCase().includes(keyword) ||
        item.tags.some((tag) => tag.toLowerCase().includes(keyword))
      const matchesCategory = selectedCategory === 'All' || item.category === selectedCategory
      const matchesLevel = selectedLevel === 'All' || item.level === selectedLevel
      const matchesTag = selectedTag === 'All' || item.tags.includes(selectedTag)
      return matchesKeyword && matchesCategory && matchesLevel && matchesTag
    })
  }, [articles, searchText, selectedCategory, selectedLevel, selectedTag])

  const filteredCustom = useMemo(() => {
    const q = searchText.trim().toLowerCase()
    if (!q) return customArticles
    return customArticles.filter((item) => item.title.toLowerCase().includes(q))
  }, [customArticles, searchText])

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      {/* Header */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-[var(--kf-border)] px-6 py-4">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">文章库</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">314 篇公版双语文章、精选精读与自定义粘贴练习</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100/80 p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setSourceTab('library')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
                sourceTab === 'library'
                  ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-zinc-50'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400'
              }`}
            >
              <span>公版文库 ({libraryArticles.length})</span>
              {!hasPro && <ProBadge />}
            </button>
            <button
              type="button"
              onClick={() => setSourceTab('curated')}
              className={`h-8 rounded-md px-3 text-xs font-medium transition-colors ${
                sourceTab === 'curated'
                  ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-zinc-50'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400'
              }`}
            >
              精选精读 ({articles.length})
            </button>
            <button
              type="button"
              onClick={() => setSourceTab('custom')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
                sourceTab === 'custom'
                  ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-zinc-50'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400'
              }`}
            >
              <span>我的文章 ({customArticles.length})</span>
              {!hasPro && <ProBadge />}
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!hasPro) {
                navigate('/go-premium')
                return
              }
              setPasteOpen(true)
            }}
            className="my-btn-primary inline-flex h-9 items-center gap-1.5 px-3.5 text-xs font-semibold"
          >
            <IconPlus className="h-3.5 w-3.5" />
            粘贴英文文章
            {!hasPro && <ProBadge className="bg-white/20 text-white dark:bg-zinc-950/20 dark:text-zinc-950" />}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div
        className={`relative z-20 grid shrink-0 gap-2.5 border-b border-[var(--kf-border)] bg-zinc-50/50 px-6 py-3 dark:bg-zinc-900/30 ${
          sourceTab === 'curated'
            ? 'md:grid-cols-[2fr_1fr_1fr_1fr]'
            : sourceTab === 'library'
            ? 'md:grid-cols-[2fr_1fr_1fr]'
            : 'md:grid-cols-1'
        }`}
      >
        <label className="relative flex h-9 items-center">
          <IconSearch className="pointer-events-none absolute left-3 h-4 w-4 text-zinc-400" />
          <input
            className="kf-input h-9 pl-9 text-xs"
            onChange={(event) => {
              setSearchText(event.target.value)
              setLibVisibleCount(24)
            }}
            placeholder={sourceTab === 'library' ? '搜索英文/中文标题、作者或简介...' : '搜索标题、摘要或标签...'}
            value={searchText}
          />
        </label>
        {sourceTab === 'library' && (
          <>
            <FilterListbox
              value={libKind}
              onChange={(val) => {
                setLibKind(val)
                setLibVisibleCount(24)
              }}
              options={libKindOptions}
              ariaLabel="筛选文库分类"
            />
            <FilterListbox
              value={libLevel}
              onChange={(val) => {
                setLibLevel(val)
                setLibVisibleCount(24)
              }}
              options={libLevelOptions}
              ariaLabel="筛选文库难度"
            />
          </>
        )}
        {sourceTab === 'curated' && (
          <>
            <FilterListbox value={selectedCategory} onChange={setSelectedCategory} options={categoryOptions} ariaLabel="筛选分类" />
            <FilterListbox value={selectedLevel} onChange={setSelectedLevel} options={levelOptions} ariaLabel="筛选难度" />
            <FilterListbox value={selectedTag} onChange={setSelectedTag} options={tagOptions} ariaLabel="筛选标签" />
          </>
        )}
      </div>

      {/* Content */}
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
        {sourceTab === 'library' && (
          <div className="space-y-6 pb-8">
            {!hasPro && (
              <ProInlineNotice
                title="公版文库为 PRO 会员专享"
                description={`当前可免费浏览并精读「精选精读」前 ${FREE_CURATED_ARTICLE_LIMIT} 篇文章，开通 PRO 解锁全部 ${libraryArticles.length} 篇双语文章与语音朗读。`}
              />
            )}
            {/* Smart recommendations */}
            {!searchText.trim() && libKind === 'All' && libLevel === 'All' && recommendations.length > 0 && (
              <section className="dark:border-orange-500/15 space-y-3 rounded-xl border border-orange-500/20 bg-orange-50/30 p-4 dark:bg-orange-500/5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-orange-700 dark:text-orange-300">
                  <IconSparkles className="h-4 w-4" />
                  <span>为你推荐（包含你已练习过的单词）</span>
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
                  {recommendations.map(({ article, matchedWords, matchCount }) => (
                    <Link
                      key={article.id}
                      to={`/article/lib-${article.id}`}
                      className="group rounded-lg border border-orange-200/70 bg-white p-3.5 transition-colors hover:border-orange-400 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-orange-500/40"
                    >
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-medium text-orange-600 dark:text-orange-400">命中 {matchCount} 词</span>
                        <span className="font-mono text-zinc-400">{article.wordCount} 词</span>
                      </div>
                      <p className="mt-1.5 truncate text-sm font-semibold text-zinc-900 group-hover:text-orange-600 dark:text-zinc-100">
                        {article.titleZh}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-zinc-500">{article.title}</p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {matchedWords.slice(0, 4).map((w) => (
                          <span
                            key={w}
                            className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                          >
                            {w}
                          </span>
                        ))}
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {filteredLibrary.length === 0 ? (
              <div className="grid h-56 place-content-center rounded-xl border border-dashed border-zinc-200 text-sm text-zinc-500 dark:border-zinc-800">
                没有符合筛选条件的公版文章
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {filteredLibrary.slice(0, libVisibleCount).map((item) => {
                    const isPracticed = practicedIds.has(`lib-${item.id}`)
                    return (
                      <Link
                        key={item.id}
                        to={`/article/lib-${item.id}`}
                        className="group flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-5 transition-all duration-150 hover:border-zinc-300 hover:bg-zinc-50/60 dark:border-zinc-800 dark:bg-zinc-900/40 dark:hover:border-zinc-700 dark:hover:bg-zinc-900/80"
                      >
                        <div>
                          <div className="mb-3 flex items-center gap-1.5">
                            <span className="rounded-md bg-orange-500/10 px-2 py-0.5 text-[11px] font-medium text-orange-700 dark:text-orange-300">
                              {LIB_LEVEL_LABELS[item.level]}
                            </span>
                            <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                              {KIND_LABELS[item.kind]}
                            </span>
                            {isPracticed && (
                              <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                                已练
                              </span>
                            )}
                            {!hasPro && <ProBadge />}
                            <span className="ml-auto font-mono text-[11px] tabular-nums text-zinc-400">{item.wordCount} 词</span>
                          </div>
                          <h2 className="text-base font-semibold leading-snug text-zinc-900 transition-colors group-hover:text-orange-600 dark:text-zinc-100 dark:group-hover:text-orange-400">
                            {item.title}
                          </h2>
                          <p className="mt-1 text-xs font-medium text-zinc-600 dark:text-zinc-300">{item.titleZh}</p>
                          <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{item.about}</p>
                        </div>
                        <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3 text-[11px] text-zinc-400 dark:border-zinc-800/80">
                          <span className="truncate">{getByline(item, false)}</span>
                          <span className="shrink-0 font-mono">{item.lineCount} 句</span>
                        </div>
                      </Link>
                    )
                  })}
                </div>
                {filteredLibrary.length > libVisibleCount && (
                  <div className="flex justify-center pt-2">
                    <button
                      type="button"
                      onClick={() => setLibVisibleCount((prev) => prev + 24)}
                      className="inline-flex h-9 items-center rounded-lg border border-zinc-200 bg-white px-5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                    >
                      加载更多（剩余 {filteredLibrary.length - libVisibleCount} 篇）
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {sourceTab === 'curated' &&
          (error ? (
            <div className="grid h-64 place-content-center rounded-xl border border-rose-200 bg-rose-50/70 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              文章数据加载失败，请稍后重试
            </div>
          ) : isLoading ? (
            <div className="grid h-64 place-content-center rounded-xl border border-zinc-200 bg-zinc-50/70 text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
              正在加载文章库...
            </div>
          ) : curatedList.length === 0 ? (
            <div className="grid h-64 place-content-center rounded-xl border border-dashed border-zinc-200 text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              没有符合筛选条件的文章
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 pb-8 md:grid-cols-2 xl:grid-cols-3">
              {curatedList.map((item) => {
                const rawIndex = articles.findIndex((a) => a.id === item.id)
                const isLocked = !hasPro && rawIndex >= FREE_CURATED_ARTICLE_LIMIT
                return (
                  <Link
                    className="group flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-5 transition-all duration-150 hover:border-zinc-300 hover:bg-zinc-50/60 dark:border-zinc-800 dark:bg-zinc-900/40 dark:hover:border-zinc-700 dark:hover:bg-zinc-900/80"
                    key={item.id}
                    to={`/article/${item.id}`}
                  >
                    <div>
                      <div className="mb-3 flex items-center gap-1.5">
                        <span className="rounded-md bg-orange-500/10 px-2 py-0.5 text-[11px] font-medium text-orange-700 dark:text-orange-300">
                          {getArticleLevelLabel(item.level)}
                        </span>
                        <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                          {getArticleCategoryLabel(item.category)}
                        </span>
                        {isLocked ? (
                          <ProBadge />
                        ) : !hasPro ? (
                          <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                            免费
                          </span>
                        ) : null}
                        <span className="ml-auto font-mono text-[11px] tabular-nums text-zinc-400 dark:text-zinc-500">
                          {item.minutes} min
                        </span>
                      </div>
                      <h2 className="text-base font-semibold leading-snug text-zinc-900 transition-colors group-hover:text-orange-600 dark:text-zinc-100 dark:group-hover:text-orange-400">
                        {item.title}
                      </h2>
                      {item.titleZh && <p className="mt-1 text-xs font-medium text-zinc-600 dark:text-zinc-300">{item.titleZh}</p>}
                      <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                        {getFirstSentence(item.paragraphs?.[0] || item.summary)}
                      </p>
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-zinc-400 dark:text-zinc-500">
                        {getFirstSentence(item.paragraphsZh?.[0] || item.summaryZh)}
                      </p>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-1.5 border-t border-zinc-100 pt-3 dark:border-zinc-800/80">
                      {item.tags.map((tag) => (
                        <span
                          className="rounded-md bg-zinc-100/80 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:bg-zinc-800/70 dark:text-zinc-400"
                          key={tag}
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  </Link>
                )
              })}
            </div>
          ))}

        {sourceTab === 'custom' &&
          (!hasPro ? (
            <ProInlineNotice
              title="自定义粘贴英文文章为 PRO 会员专享"
              description="开通 PRO 后可粘贴任意英文博客、新闻或文档，自动清洗并生成打字段落与朗读语音。"
            />
          ) : filteredCustom.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50/50 px-6 py-16 text-center dark:border-zinc-800 dark:bg-zinc-900/30">
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">还没有粘贴过自定义文章</p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">粘贴任意英文文章，系统会自动清洗杂音并生成打字段落</p>
              <button
                type="button"
                onClick={() => setPasteOpen(true)}
                className="my-btn-primary mt-5 inline-flex h-9 items-center gap-1.5 px-4 text-xs font-semibold"
              >
                <IconPlus className="h-3.5 w-3.5" />
                粘贴英文文章
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 pb-8 md:grid-cols-2 xl:grid-cols-3">
              {filteredCustom.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/40"
                >
                  <Link to={`/article/custom-${item.id}`} className="group block">
                    <div className="mb-2 flex items-center justify-between text-[11px] text-zinc-400">
                      <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">自定义</span>
                      <span className="font-mono">{item.wordCount} 词</span>
                    </div>
                    <h2 className="text-base font-semibold text-zinc-900 group-hover:text-orange-600 dark:text-zinc-100">{item.title}</h2>
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-zinc-500">{item.paragraphs[0]}</p>
                  </Link>
                  <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3 text-[11px] text-zinc-400 dark:border-zinc-800/80">
                    <span>{new Date(item.createdAt).toLocaleDateString('zh-CN')}</span>
                    <button
                      type="button"
                      onClick={() => void deleteCustomArticle(item.id)}
                      className="inline-flex items-center gap-1 text-rose-500 hover:text-rose-700"
                    >
                      <IconTrash className="h-3 w-3" />
                      删除
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ))}
      </div>

      <PasteArticleDialog open={pasteOpen} onOpenChange={setPasteOpen} />
    </div>
  )
}
