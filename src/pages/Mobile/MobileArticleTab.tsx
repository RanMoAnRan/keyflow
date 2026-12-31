import TouchKeyboard from './TouchKeyboard'
import useKeySounds from '@/hooks/useKeySounds'
import type { Article } from '@/resources/articles'
import type { ArticleKind } from '@/resources/libraryArticles'
import { libraryArticles } from '@/resources/libraryArticles'
import { useArticles } from '@/resources/useArticles'
import type { ICustomArticleText } from '@/utils/db/articles'
import { getCustomArticle, saveArticlePracticeRecord, useCustomArticles } from '@/utils/db/articles'
import { normalizeSentenceText } from '@/utils/sentenceCatalog'
import { speakSentence } from '@/utils/sentenceVoice'
import { fetchJson } from '@/utils/wordListFetcher'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import IconCheck from '~icons/tabler/check'
import IconChevronDown from '~icons/tabler/chevron-down'
import IconChevronLeft from '~icons/tabler/chevron-left'
import IconChevronRight from '~icons/tabler/chevron-right'
import IconRefresh from '~icons/tabler/refresh'
import IconSearch from '~icons/tabler/search'
import IconX from '~icons/tabler/x'

type ArticleSourceTab = 'library' | 'curated' | 'custom'
type OverlayMode = 'none' | 'article' | 'line'

type ArticleLine = {
  en: string
  zh: string
}

type ArticleMeta = {
  key: string
  source: ArticleSourceTab
  rawId: string
  title: string
  titleZh?: string
  levelLabel: string
  categoryLabel: string
  wordCount: number
  searchText: string
}

type PersistedArticleState = {
  articleKey?: string
  lineIdx?: number
  sourceTab?: ArticleSourceTab
}

const STORAGE_KEY = 'keyflow:mobile-article-state'
const INITIAL_VISIBLE_COUNT = 30
const VISIBLE_STEP = 40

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

const LIB_LEVEL_LABELS: Record<1 | 2 | 3, string> = {
  1: '入门',
  2: '进阶',
  3: '高级',
}

const LEVEL_FILTER_OPTIONS = ['All', '入门', '进阶', '高级'] as const
const CURATED_CATEGORY_OPTIONS = ['All', '商业', '技术', '文化', '日常生活'] as const

function loadPersistedState(): PersistedArticleState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as PersistedArticleState
    return typeof parsed === 'object' && parsed !== null ? parsed : {}
  } catch {
    return {}
  }
}

function savePersistedState(state: PersistedArticleState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore storage access errors
  }
}

function splitParagraphSentences(enText: string, zhText?: string): ArticleLine[] {
  const enSentences = enText
    .split(/(?<=[.!?])\s+/)
    .map((s) => normalizeSentenceText(s))
    .filter(Boolean)
  if (enSentences.length === 0) return []

  const trimmedZh = zhText?.trim() ?? ''
  if (!trimmedZh) {
    return enSentences.map((en) => ({ en, zh: '' }))
  }

  const zhSentences = trimmedZh
    .split(/(?<=[。！？])\s*/)
    .map((s) => s.trim())
    .filter(Boolean)

  if (zhSentences.length === enSentences.length) {
    return enSentences.map((en, idx) => ({ en, zh: zhSentences[idx] }))
  }

  return enSentences.map((en) => ({ en, zh: trimmedZh }))
}

function buildCuratedLines(article: Article): ArticleLine[] {
  return article.paragraphs.flatMap((para, idx) => splitParagraphSentences(para, article.paragraphsZh?.[idx]))
}

function buildCustomLines(article: ICustomArticleText): ArticleLine[] {
  return article.paragraphs.flatMap((para) => splitParagraphSentences(para))
}

function countCuratedWords(article: Article): number {
  return article.paragraphs.join(' ').trim().split(/\s+/).filter(Boolean).length
}

export default function MobileArticleTab() {
  const { articles: curatedArticles, isLoading: curatedLoading } = useArticles()
  const customArticlesRaw = useCustomArticles()
  const customArticles = useMemo(() => customArticlesRaw ?? [], [customArticlesRaw])
  const initialState = useMemo(() => loadPersistedState(), [])

  const [sourceTab, setSourceTab] = useState<ArticleSourceTab>(() => {
    const s = initialState.sourceTab
    return s === 'library' || s === 'curated' || s === 'custom' ? s : 'library'
  })
  const [overlay, setOverlay] = useState<OverlayMode>(() => (initialState.articleKey ? 'none' : 'article'))
  const [search, setSearch] = useState('')
  const [levelFilter, setLevelFilter] = useState<string>('All')
  const [categoryFilter, setCategoryFilter] = useState<string>('All')
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_COUNT)

  const [activeKey, setActiveKey] = useState<string | null>(() => initialState.articleKey ?? null)
  const [lines, setLines] = useState<ArticleLine[]>([])
  const [isLoadingLines, setIsLoadingLines] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [lineIdx, setLineIdx] = useState<number>(() => {
    const v = initialState.lineIdx
    return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0
  })
  const [typedLen, setTypedLen] = useState(0)
  const [wrongFlash, setWrongFlash] = useState(false)
  const [completed, setCompleted] = useState(false)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [reloadNonce, setReloadNonce] = useState(0)

  const [playKeySound, playBeepSound, playHintSound] = useKeySounds()
  const startedAtRef = useRef<number | null>(null)
  const advanceTimerRef = useRef<number | null>(null)
  const wrongTimerRef = useRef<number | null>(null)
  const loadRequestRef = useRef(0)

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

  const libraryMetas = useMemo<ArticleMeta[]>(
    () =>
      libraryArticles.map((a) => ({
        key: `lib-${a.id}`,
        source: 'library',
        rawId: a.id,
        title: a.title,
        titleZh: a.titleZh,
        levelLabel: LIB_LEVEL_LABELS[a.level],
        categoryLabel: KIND_LABELS[a.kind] || a.kind,
        wordCount: a.wordCount,
        searchText: `${a.title} ${a.titleZh} ${a.author} ${a.authorZh ?? ''} ${a.about}`.toLowerCase(),
      })),
    [],
  )

  const curatedMetas = useMemo<ArticleMeta[]>(
    () =>
      curatedArticles.map((a) => ({
        key: `curated-${a.id}`,
        source: 'curated',
        rawId: a.id,
        title: a.title,
        titleZh: a.titleZh,
        levelLabel: a.level,
        categoryLabel: a.category,
        wordCount: countCuratedWords(a),
        searchText: `${a.title} ${a.titleZh ?? ''} ${a.summary} ${a.summaryZh ?? ''} ${a.tags.join(' ')}`.toLowerCase(),
      })),
    [curatedArticles],
  )

  const customMetas = useMemo<ArticleMeta[]>(
    () =>
      customArticles.map((a) => ({
        key: `custom-${a.id}`,
        source: 'custom',
        rawId: a.id,
        title: a.title,
        levelLabel: '自定义',
        categoryLabel: '我的文章',
        wordCount: a.wordCount,
        searchText: a.title.toLowerCase(),
      })),
    [customArticles],
  )

  const allMetas = useMemo(() => [...libraryMetas, ...curatedMetas, ...customMetas], [curatedMetas, customMetas, libraryMetas])
  const activeMeta = useMemo(() => allMetas.find((m) => m.key === activeKey) ?? null, [activeKey, allMetas])

  const sourceMetas = sourceTab === 'library' ? libraryMetas : sourceTab === 'curated' ? curatedMetas : customMetas

  const filteredMetas = useMemo(() => {
    const q = search.trim().toLowerCase()
    return sourceMetas.filter((item) => {
      if (q && !item.searchText.includes(q)) return false
      if (sourceTab !== 'custom') {
        if (levelFilter !== 'All' && item.levelLabel !== levelFilter) return false
        if (categoryFilter !== 'All' && item.categoryLabel !== categoryFilter) return false
      }
      return true
    })
  }, [categoryFilter, levelFilter, search, sourceMetas, sourceTab])

  const visibleMetas = useMemo(() => filteredMetas.slice(0, visibleCount), [filteredMetas, visibleCount])

  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE_COUNT)
  }, [categoryFilter, levelFilter, search, sourceTab])

  useEffect(() => {
    savePersistedState({
      articleKey: activeKey ?? undefined,
      lineIdx,
      sourceTab,
    })
  }, [activeKey, lineIdx, sourceTab])

  // Load article lines whenever activeKey changes (including initial restore from localStorage)
  useEffect(() => {
    if (!activeKey) return
    const reqId = (loadRequestRef.current += 1)
    setLoadError(null)

    if (activeKey.startsWith('lib-')) {
      const rawId = activeKey.slice(4)
      const exists = libraryArticles.some((a) => a.id === rawId)
      if (!exists) {
        setLines([])
        setIsLoadingLines(false)
        setLoadError('未找到该公版文章')
        return
      }
      setIsLoadingLines(true)
      fetchJson<Array<Array<{ en: string; zh: string }>>>(`/article-texts/${encodeURIComponent(rawId)}.json`)
        .then((paras) => {
          if (loadRequestRef.current !== reqId) return
          const nextLines = paras
            .flat()
            .map((s) => ({ en: normalizeSentenceText(s.en), zh: (s.zh ?? '').trim() }))
            .filter((s) => s.en.length > 0)
          setLines(nextLines)
          setLineIdx((prev) => (nextLines.length > 0 ? Math.min(prev, nextLines.length - 1) : 0))
          if (!startedAtRef.current) startedAtRef.current = Date.now()
        })
        .catch(() => {
          if (loadRequestRef.current !== reqId) return
          setLines([])
          setLoadError('加载文章正文失败，请重试')
        })
        .finally(() => {
          if (loadRequestRef.current === reqId) setIsLoadingLines(false)
        })
      return
    }

    if (activeKey.startsWith('curated-')) {
      const rawId = activeKey.slice(8)
      if (curatedLoading && curatedArticles.length === 0) {
        setIsLoadingLines(true)
        return
      }
      const found = curatedArticles.find((a) => a.id === rawId)
      if (!found) {
        setLines([])
        setIsLoadingLines(false)
        setLoadError('未找到该精选文章')
        return
      }
      const nextLines = buildCuratedLines(found)
      setLines(nextLines)
      setLineIdx((prev) => (nextLines.length > 0 ? Math.min(prev, nextLines.length - 1) : 0))
      setIsLoadingLines(false)
      if (!startedAtRef.current) startedAtRef.current = Date.now()
      return
    }

    if (activeKey.startsWith('custom-')) {
      const rawId = activeKey.slice(7)
      setIsLoadingLines(true)
      getCustomArticle(rawId)
        .then((row) => {
          if (loadRequestRef.current !== reqId) return
          if (!row) {
            setLines([])
            setLoadError('未找到该自定义文章')
            return
          }
          const nextLines = buildCustomLines(row)
          setLines(nextLines)
          setLineIdx((prev) => (nextLines.length > 0 ? Math.min(prev, nextLines.length - 1) : 0))
          if (!startedAtRef.current) startedAtRef.current = Date.now()
        })
        .catch(() => {
          if (loadRequestRef.current !== reqId) return
          setLines([])
          setLoadError('读取自定义文章失败')
        })
        .finally(() => {
          if (loadRequestRef.current === reqId) setIsLoadingLines(false)
        })
    }
  }, [activeKey, curatedArticles, curatedLoading, reloadNonce])

  const safeLineIdx = lines.length > 0 ? Math.min(Math.max(0, lineIdx), lines.length - 1) : 0
  const currentLine = lines[safeLineIdx]
  const target = currentLine?.en ?? ''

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

  const selectArticle = useCallback(
    (meta: ArticleMeta) => {
      clearTimers()
      setSourceTab(meta.source)
      setActiveKey(meta.key)
      setLines([])
      setLineIdx(0)
      setTypedLen(0)
      setWrongFlash(false)
      setCompleted(false)
      setLoadError(null)
      startedAtRef.current = Date.now()
      setOverlay('none')
    },
    [clearTimers],
  )

  const handleSwitchSource = (next: ArticleSourceTab) => {
    setSourceTab(next)
    setLevelFilter('All')
    setCategoryFilter('All')
  }

  const nextLine = useCallback(() => {
    clearTimers()
    setTypedLen(0)
    setWrongFlash(false)
    if (safeLineIdx + 1 < lines.length) {
      setLineIdx(safeLineIdx + 1)
    } else if (activeMeta && lines.length > 0) {
      const elapsed = Math.max(1, Math.round((Date.now() - (startedAtRef.current ?? Date.now())) / 1000))
      setElapsedSec(elapsed)
      setCompleted(true)
      void saveArticlePracticeRecord({
        articleId: activeMeta.key,
        title: activeMeta.title,
        time: elapsed,
        wpm: Math.max(1, Math.round((activeMeta.wordCount / elapsed) * 60)),
        accuracy: 100,
        wordCount: activeMeta.wordCount,
      })
    }
  }, [activeMeta, clearTimers, lines.length, safeLineIdx])

  const prevLine = useCallback(() => {
    clearTimers()
    setTypedLen(0)
    setWrongFlash(false)
    if (safeLineIdx > 0) {
      setLineIdx(safeLineIdx - 1)
    }
  }, [clearTimers, safeLineIdx])

  const handleKey = useCallback(
    (key: string) => {
      if (!target || completed) return
      if (!startedAtRef.current) startedAtRef.current = Date.now()
      const expected = target[typedLen]
      if (!expected) return
      if (key.toLowerCase() === expected.toLowerCase()) {
        const next = typedLen + 1
        setTypedLen(next)
        setWrongFlash(false)
        if (next >= target.length) {
          playHintSound()
          if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current)
          advanceTimerRef.current = window.setTimeout(nextLine, 200)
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
    [completed, nextLine, playBeepSound, playHintSound, playKeySound, target, typedLen],
  )

  const nextArticleInList = useMemo(() => {
    if (!activeMeta) return null
    const list = activeMeta.source === 'library' ? libraryMetas : activeMeta.source === 'curated' ? curatedMetas : customMetas
    const idx = list.findIndex((item) => item.key === activeMeta.key)
    if (idx < 0 || idx + 1 >= list.length) return null
    return list[idx + 1]
  }, [activeMeta, curatedMetas, customMetas, libraryMetas])

  if (overlay === 'article') {
    const categoryOptions =
      sourceTab === 'library' ? ['All', ...Object.values(KIND_LABELS)] : sourceTab === 'curated' ? CURATED_CATEGORY_OPTIONS : []

    return (
      <div className="flex min-h-0 flex-1 flex-col p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">选择文章</h2>
          {activeKey && (
            <button
              type="button"
              onClick={() => setOverlay('none')}
              className="min-h-[32px] rounded-md px-2 text-xs font-medium text-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 dark:text-orange-400"
            >
              完成
            </button>
          )}
        </div>

        {/* Source Segmented Tabs */}
        <div className="mb-2.5 grid grid-cols-3 gap-1 rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-900">
          {(
            [
              { id: 'library', label: `公版库 (${libraryMetas.length})` },
              { id: 'curated', label: `精选 (${curatedMetas.length})` },
              { id: 'custom', label: `我的 (${customMetas.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={sourceTab === tab.id}
              onClick={() => handleSwitchSource(tab.id)}
              className={`min-h-[30px] rounded-md px-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 ${
                sourceTab === tab.id ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-zinc-50' : 'text-zinc-500'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative mb-2.5">
          <label htmlFor="mobile-article-search" className="sr-only">
            搜索文章
          </label>
          <IconSearch
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
          />
          <input
            id="mobile-article-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={sourceTab === 'library' ? '搜索标题、作者或简介...' : '搜索文章标题...'}
            className="h-9 w-full rounded-lg border border-zinc-200 bg-white pl-8 pr-8 text-xs text-zinc-900 focus:border-orange-500/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/20 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="清空搜索"
              className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
            >
              <IconX aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Filters */}
        {sourceTab !== 'custom' && (
          <div className="mb-2.5 space-y-1.5">
            <div className="flex shrink-0 gap-1.5 overflow-x-auto pb-0.5">
              {LEVEL_FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={levelFilter === opt}
                  onClick={() => setLevelFilter(opt)}
                  className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 ${
                    levelFilter === opt
                      ? 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300'
                      : 'border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400'
                  }`}
                >
                  {opt === 'All' ? '全部难度' : opt}
                </button>
              ))}
              <span className="ml-auto self-center whitespace-nowrap font-mono text-[10px] tabular-nums text-zinc-400">
                共 {filteredMetas.length} 篇
              </span>
            </div>
            <div className="flex shrink-0 gap-1.5 overflow-x-auto pb-0.5">
              {categoryOptions.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={categoryFilter === opt}
                  onClick={() => setCategoryFilter(opt)}
                  className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 ${
                    categoryFilter === opt
                      ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950'
                      : 'border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400'
                  }`}
                >
                  {opt === 'All' ? '全部分类' : opt}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* List */}
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
          {sourceTab === 'custom' && customMetas.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50/70 px-4 py-10 text-center dark:border-zinc-700 dark:bg-zinc-900/40">
              <p className="text-xs font-medium text-zinc-700 dark:text-zinc-200">暂无自定义文章</p>
              <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">可在电脑端「文章库」粘贴导入英文文章</p>
            </div>
          ) : sourceTab === 'curated' && curatedLoading && curatedMetas.length === 0 ? (
            <p className="py-10 text-center text-xs text-zinc-500">正在加载精选文章...</p>
          ) : visibleMetas.length === 0 ? (
            <p className="py-10 text-center text-xs text-zinc-500">没有找到匹配的文章</p>
          ) : (
            <>
              {visibleMetas.map((item) => {
                const active = item.key === activeKey
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => selectArticle(item)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 ${
                      active
                        ? 'border-orange-500/50 bg-orange-50/50 dark:bg-orange-500/10'
                        : 'border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/60'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">{item.titleZh || item.title}</p>
                      {item.titleZh && <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">{item.title}</p>}
                      <div className="mt-1.5 flex items-center gap-1.5 text-[10px]">
                        <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                          {item.levelLabel}
                        </span>
                        <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                          {item.categoryLabel}
                        </span>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] tabular-nums text-zinc-400">{item.wordCount} 词</span>
                  </button>
                )
              })}
              {visibleCount < filteredMetas.length && (
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + VISIBLE_STEP)}
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                >
                  加载更多（剩余 {filteredMetas.length - visibleCount} 篇）
                </button>
              )}
            </>
          )}
        </div>
      </div>
    )
  }

  if (overlay === 'line') {
    return (
      <div className="flex min-h-0 flex-1 flex-col p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-50">
              {activeMeta?.titleZh || activeMeta?.title || '本篇句子目录'}
            </h2>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">共 {lines.length} 句 · 点击任意一句跳转</p>
          </div>
          <button
            type="button"
            onClick={() => setOverlay('none')}
            className="min-h-[32px] shrink-0 rounded-md px-2 text-xs font-medium text-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 dark:text-orange-400"
          >
            完成
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
          {lines.length === 0 ? (
            <p className="py-10 text-center text-xs text-zinc-500">{isLoadingLines ? '加载句子中...' : '暂无句子'}</p>
          ) : (
            lines.map((line, idx) => {
              const active = idx === safeLineIdx
              return (
                <button
                  key={`${idx}-${line.en.slice(0, 16)}`}
                  type="button"
                  onClick={() => {
                    clearTimers()
                    setLineIdx(idx)
                    setTypedLen(0)
                    setWrongFlash(false)
                    setCompleted(false)
                    setOverlay('none')
                  }}
                  className={`w-full rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 ${
                    active
                      ? 'border-orange-500/50 bg-orange-50/50 dark:bg-orange-500/10'
                      : 'border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900'
                  }`}
                >
                  <div className="mb-1 flex items-center gap-1.5 text-[10px]">
                    <span className="font-mono font-semibold text-zinc-400">#{idx + 1}</span>
                    {active && (
                      <span className="bg-orange-500/15 rounded px-1.5 py-px font-medium text-orange-700 dark:text-orange-300">当前</span>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed text-zinc-900 dark:text-zinc-100">{line.en}</p>
                  {line.zh && <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">{line.zh}</p>}
                </button>
              )
            })
          )}
        </div>
      </div>
    )
  }

  if (completed) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto p-6">
        <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <IconCheck aria-hidden="true" className="h-5 w-5" />
          </div>
          <h2 className="text-base font-bold text-zinc-950 dark:text-zinc-50">本篇练习完成</h2>
          <p className="mt-1 truncate text-xs text-zinc-500 dark:text-zinc-400">{activeMeta?.titleZh || activeMeta?.title}</p>

          <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-zinc-100 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/50">
            <div>
              <p className="font-mono text-lg font-bold tabular-nums text-zinc-900 dark:text-zinc-50">{lines.length}</p>
              <p className="text-[10px] text-zinc-500">完成句数</p>
            </div>
            <div>
              <p className="font-mono text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {activeMeta?.wordCount ?? 0}
              </p>
              <p className="text-[10px] text-zinc-500">词数</p>
            </div>
            <div>
              <p className="font-mono text-lg font-bold tabular-nums text-orange-600 dark:text-orange-400">{elapsedSec}s</p>
              <p className="text-[10px] text-zinc-500">用时</p>
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-2">
            {nextArticleInList && (
              <button
                type="button"
                onClick={() => selectArticle(nextArticleInList)}
                className="my-btn-primary h-10 w-full text-xs font-semibold"
              >
                下一篇：{nextArticleInList.titleZh || nextArticleInList.title}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                clearTimers()
                setLineIdx(0)
                setTypedLen(0)
                setWrongFlash(false)
                setCompleted(false)
                startedAtRef.current = Date.now()
              }}
              className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              再练一遍
            </button>
            <button
              type="button"
              onClick={() => setOverlay('article')}
              className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-300"
            >
              切换其他文章
            </button>
          </div>
        </div>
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
            onClick={() => setOverlay('article')}
            aria-label="切换文章"
            className="inline-flex h-8 max-w-[11rem] items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 font-medium text-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <span className="truncate">{activeMeta?.titleZh || activeMeta?.title || '选择文章'}</span>
            <IconChevronDown aria-hidden="true" className="h-3 w-3 shrink-0 text-zinc-400" />
          </button>
          <button
            type="button"
            onClick={() => setOverlay('line')}
            aria-label="选择文章句子"
            disabled={lines.length === 0}
            className="inline-flex h-8 shrink-0 items-center gap-0.5 rounded-md border border-zinc-200 bg-zinc-50 px-2 font-mono text-[11px] font-medium tabular-nums text-zinc-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
          >
            <span>
              {safeLineIdx + 1}/{Math.max(1, lines.length)}
            </span>
            <IconChevronDown aria-hidden="true" className="h-3 w-3 text-zinc-400" />
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={prevLine}
            disabled={safeLineIdx <= 0}
            aria-label="上一句"
            className="disabled:opacity-35 flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
          >
            <IconChevronLeft aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={nextLine}
            disabled={safeLineIdx + 1 >= lines.length}
            aria-label="下一句"
            className="disabled:opacity-35 flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
          >
            <IconChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main Typing Area */}
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-4 text-center">
        {loadError ? (
          <div className="space-y-3">
            <p className="text-xs text-rose-500">{loadError}</p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
              >
                <IconRefresh aria-hidden="true" className="h-3.5 w-3.5" />
                重试
              </button>
              <button
                type="button"
                onClick={() => setOverlay('article')}
                className="inline-flex h-8 items-center rounded-md bg-orange-600 px-3 text-xs font-medium text-white"
              >
                重选文章
              </button>
            </div>
          </div>
        ) : !currentLine ? (
          <p className="text-xs text-zinc-500">{isLoadingLines ? '加载文章中...' : '请选择一篇文章开始练习'}</p>
        ) : (
          <>
            <p className={`font-mono text-lg leading-8 ${wrongFlash ? 'text-rose-500' : ''}`}>
              {target.split('').map((ch, i) => (
                <span
                  key={i}
                  className={
                    i < typedLen
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : i === typedLen
                      ? 'border-b-2 border-orange-500 text-zinc-900 dark:text-zinc-50'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }
                >
                  {ch}
                </span>
              ))}
            </p>
            {currentLine.zh && <p className="mt-4 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{currentLine.zh}</p>}
          </>
        )}
      </div>

      <TouchKeyboard
        punctuations
        extraKeys={extraKeys}
        onKey={handleKey}
        onBackspace={() => setTypedLen((prev) => Math.max(0, prev - 1))}
        onSpeak={() => currentLine && speakSentence(currentLine.en, { mode: 'sentence' })}
        onSkip={nextLine}
      />
    </div>
  )
}
