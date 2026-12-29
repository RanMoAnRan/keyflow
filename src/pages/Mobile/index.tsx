import TouchKeyboard from './TouchKeyboard'
import { CHAPTER_LENGTH } from '@/constants'
import useKeySounds from '@/hooks/useKeySounds'
import { dictionaries, idDictionaryMap } from '@/resources/dictionary'
import { libraryArticles } from '@/resources/libraryArticles'
import { currentChapterAtom, currentDictIdAtom, isOpenDarkModeAtom, pronunciationConfigAtom } from '@/store'
import { businessSessionAtom } from '@/store/businessAtom'
import type { Word, WordExample } from '@/typings'
import { saveArticlePracticeRecord } from '@/utils/db/articles'
import { addKnownWord } from '@/utils/db/known-words'
import type { SentenceMode } from '@/utils/db/sentences'
import { saveSentenceRecord } from '@/utils/db/sentences'
import { toggleWordBook, useIsInWordBook, useWordBook } from '@/utils/db/word-book'
import { splitAtWord } from '@/utils/exampleWord'
import { getReviewSummary } from '@/utils/review'
import { speakSentence } from '@/utils/sentenceVoice'
import { isPremiumActive } from '@/utils/supabaseAuth'
import { examplesFetcher, fetchJson, getExampleUrl, wordListFetcher } from '@/utils/wordListFetcher'
import { useAtom, useAtomValue } from 'jotai'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { NavLink } from 'react-router-dom'
import useSWR from 'swr'
import IconBook from '~icons/tabler/book'
import IconBookmark from '~icons/tabler/bookmark'
import IconBookmarkFilled from '~icons/tabler/bookmark-filled'
import IconCheck from '~icons/tabler/check'
import IconCrown from '~icons/tabler/crown'
import IconKeyboard from '~icons/tabler/keyboard'
import IconMenu2 from '~icons/tabler/menu-2'
import IconMoon from '~icons/tabler/moon'
import IconQuote from '~icons/tabler/quote'
import IconSearch from '~icons/tabler/search'
import IconSun from '~icons/tabler/sun'
import IconUser from '~icons/tabler/user'

type MobileTab = 'word' | 'sentence' | 'article' | 'more'

function normalizeText(text: string): string {
  return text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[—–‐‑]/g, '-')
    .replace(/…/g, '...')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function MobileWordTab() {
  const [dictId, setDictId] = useAtom(currentDictIdAtom)
  const [chapter, setChapter] = useAtom(currentChapterAtom)
  const pronunciationConfig = useAtomValue(pronunciationConfigAtom)
  const [playKeySound, playBeepSound, playHintSound] = useKeySounds()
  const [pickerOpen, setPickerOpen] = useState(false)
  const [dictSearch, setDictSearch] = useState('')
  const [wordIndex, setWordIndex] = useState(0)
  const [typedLen, setTypedLen] = useState(0)
  const [wrongFlash, setWrongFlash] = useState(false)

  const currentDict = idDictionaryMap[dictId] ?? idDictionaryMap.cet4
  const { data: allWords } = useSWR(currentDict.url, wordListFetcher)
  const exampleUrl = getExampleUrl(currentDict.id)
  const { data: examples } = useSWR(exampleUrl ?? null, examplesFetcher, { revalidateOnFocus: false })

  const chapterWords = useMemo<Word[]>(() => {
    if (!allWords || allWords.length === 0) return []
    const sec = currentDict.sections?.[chapter]
    if (sec) return allWords.slice(sec.start, sec.end)
    return allWords.slice(chapter * CHAPTER_LENGTH, (chapter + 1) * CHAPTER_LENGTH)
  }, [allWords, chapter, currentDict.sections])

  const word = chapterWords[wordIndex]
  const target = word?.name ?? ''
  const isSaved = useIsInWordBook(word, currentDict.language)
  const ex = word && examples ? (examples[word.name] as WordExample | undefined) : undefined

  const filteredDicts = useMemo(() => {
    const q = dictSearch.trim().toLowerCase()
    const base = dictionaries.filter((d) => d.language === 'en')
    const matched = q ? base.filter((d) => d.name.toLowerCase().includes(q) || d.description.toLowerCase().includes(q)) : base
    return matched.slice(0, 30)
  }, [dictSearch])

  const speakWord = useCallback(() => {
    if (!target) return
    speakSentence(target, {
      mode: 'word',
      accent: pronunciationConfig.type === 'uk' ? 'uk' : 'us',
      volume: pronunciationConfig.volume,
      rate: pronunciationConfig.rate,
    })
  }, [pronunciationConfig.rate, pronunciationConfig.type, pronunciationConfig.volume, target])

  const nextWord = useCallback(() => {
    setTypedLen(0)
    setWrongFlash(false)
    setWordIndex((prev) => (prev + 1 < chapterWords.length ? prev + 1 : 0))
  }, [chapterWords.length])

  const handleKey = useCallback(
    (key: string) => {
      if (!target) return
      const expected = target[typedLen]
      if (!expected) return
      if (key.toLowerCase() === expected.toLowerCase()) {
        const next = typedLen + 1
        setTypedLen(next)
        setWrongFlash(false)
        if (next >= target.length) {
          playHintSound()
          window.setTimeout(nextWord, 180)
        } else {
          playKeySound()
        }
      } else {
        playBeepSound()
        setWrongFlash(true)
        window.setTimeout(() => {
          setWrongFlash(false)
          setTypedLen(0)
        }, 260)
      }
    },
    [nextWord, playBeepSound, playHintSound, playKeySound, target, typedLen],
  )

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (pickerOpen) return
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
  }, [handleKey, pickerOpen])

  if (pickerOpen) {
    return (
      <div className="flex min-h-0 flex-1 flex-col p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">切换词库</h2>
          <button type="button" onClick={() => setPickerOpen(false)} className="text-xs font-medium text-orange-600 dark:text-orange-400">
            完成
          </button>
        </div>
        <div className="relative mb-3">
          <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            value={dictSearch}
            onChange={(e) => setDictSearch(e.target.value)}
            placeholder="搜索词典名称..."
            className="h-9 w-full rounded-lg border border-zinc-200 bg-white pl-8 pr-3 text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </div>
        <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
          {filteredDicts.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                setDictId(d.id)
                setChapter(0)
                setWordIndex(0)
                setTypedLen(0)
                setPickerOpen(false)
              }}
              className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left text-xs ${
                d.id === currentDict.id
                  ? 'border-orange-500/50 bg-orange-50/50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-300'
                  : 'border-zinc-200 bg-white text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200'
              }`}
            >
              <span className="truncate font-medium">{d.name}</span>
              <span className="ml-2 shrink-0 font-mono text-[10px] text-zinc-400">{d.length}</span>
            </button>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--kf-border)] px-4 py-2 text-xs">
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="max-w-[60%] truncate rounded-md border border-zinc-200 bg-white px-2.5 py-1 font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
        >
          {currentDict.name}
        </button>
        <div className="flex items-center gap-2 font-mono text-[11px] text-zinc-500">
          <span>第 {chapter + 1} 章</span>
          <span>
            {wordIndex + 1}/{Math.max(1, chapterWords.length)}
          </span>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-5 py-4 text-center">
        {!word ? (
          <p className="text-xs text-zinc-500">正在加载词库...</p>
        ) : (
          <>
            <div className={`font-mono text-4xl font-semibold tracking-wider ${wrongFlash ? 'text-rose-500' : ''}`}>
              {target.split('').map((ch, idx) => (
                <span
                  key={idx}
                  className={
                    idx < typedLen
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : idx === typedLen
                      ? 'border-b-2 border-orange-500 text-zinc-900 dark:text-zinc-50'
                      : 'text-zinc-400 dark:text-zinc-500'
                  }
                >
                  {ch}
                </span>
              ))}
            </div>
            {(word.usphone || word.ukphone) && <p className="mt-2 font-mono text-xs text-zinc-400">[{word.usphone || word.ukphone}]</p>}
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">{word.trans.join('；')}</p>
            {ex?.en && (
              <div className="mt-3 max-w-sm rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900/50">
                <p className="text-zinc-700 dark:text-zinc-300">{ex.en}</p>
                {ex.zh && <p className="mt-1 text-[11px] text-zinc-500">{ex.zh}</p>}
              </div>
            )}
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => void toggleWordBook(word, currentDict)}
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
                  void addKnownWord(word, currentDict)
                  nextWord()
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
        onKey={handleKey}
        onBackspace={() => setTypedLen((prev) => Math.max(0, prev - 1))}
        onSpeak={speakWord}
        onSkip={nextWord}
      />
    </div>
  )
}

function MobileSentenceTab() {
  const currentDictId = useAtomValue(currentDictIdAtom)
  const dictId = getExampleUrl(currentDictId) ? currentDictId : 'cet4'
  const exampleUrl = getExampleUrl(dictId)
  const { data: examplesData } = useSWR(exampleUrl ?? null, examplesFetcher, { revalidateOnFocus: false })
  const [playKeySound, playBeepSound, playHintSound] = useKeySounds()
  const [mode, setMode] = useState<SentenceMode>('copy')
  const [idx, setIdx] = useState(0)
  const [typedLen, setTypedLen] = useState(0)
  const [wrongFlash, setWrongFlash] = useState(false)
  const startedAtRef = useRef<number | null>(null)

  const items = useMemo(() => {
    if (!examplesData) return []
    return Object.entries(examplesData)
      .map(([key, ex]) => {
        const e = ex as WordExample | undefined
        if (!e?.en || !e?.zh) return null
        return { word: key.split('\t')[0], en: normalizeText(e.en), zh: e.zh.trim(), form: e.form }
      })
      .filter((x): x is { word: string; en: string; zh: string; form: string | string[] | undefined } => Boolean(x && x.en.length < 100))
      .slice(0, 80)
  }, [examplesData])

  const current = items[idx]
  const target = current?.en ?? ''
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

  const nextSentence = useCallback(() => {
    setTypedLen(0)
    setWrongFlash(false)
    startedAtRef.current = null
    setIdx((prev) => (prev + 1 < items.length ? prev + 1 : 0))
  }, [items.length])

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
            dict: dictId,
            mode,
            time: Date.now() - (startedAtRef.current ?? Date.now()),
            correctCount: target.length,
            wrongCount: 0,
            mistakes: [],
          })
          window.setTimeout(nextSentence, 220)
        } else {
          playKeySound()
        }
      } else {
        playBeepSound()
        setWrongFlash(true)
        window.setTimeout(() => setWrongFlash(false), 220)
      }
    },
    [current, dictId, mode, nextSentence, playBeepSound, playHintSound, playKeySound, target, typedLen],
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between border-b border-[var(--kf-border)] px-4 py-2">
        <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-900">
          {(
            [
              ['copy', '看着打'],
              ['cloze', '挖空'],
              ['translation', '看中文'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => {
                setMode(val)
                setTypedLen(0)
              }}
              className={`rounded-md px-2.5 py-1 font-medium ${
                mode === val ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-zinc-50' : 'text-zinc-500'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="font-mono text-[11px] text-zinc-400">
          {idx + 1}/{Math.max(1, items.length)}
        </span>
      </div>

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-4 text-center">
        {!current ? (
          <p className="text-xs text-zinc-500">正在加载句子...</p>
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

      <TouchKeyboard
        punctuations
        onKey={handleKey}
        onBackspace={() => setTypedLen((prev) => Math.max(0, prev - 1))}
        onSpeak={() => current && speakSentence(current.en, { mode: 'sentence' })}
        onSkip={nextSentence}
      />
    </div>
  )
}

function MobileArticleTab() {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [lines, setLines] = useState<Array<{ en: string; zh: string }>>([])
  const [lineIdx, setLineIdx] = useState(0)
  const [typedLen, setTypedLen] = useState(0)
  const [playKeySound, playBeepSound, playHintSound] = useKeySounds()
  const startedAtRef = useRef<number | null>(null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (
      q ? libraryArticles.filter((a) => a.title.toLowerCase().includes(q) || a.titleZh.toLowerCase().includes(q)) : libraryArticles
    ).slice(0, 40)
  }, [search])

  const openArticle = async (id: string) => {
    setSelectedId(id)
    setLineIdx(0)
    setTypedLen(0)
    startedAtRef.current = Date.now()
    const paras = await fetchJson<Array<Array<{ en: string; zh: string }>>>(`/article-texts/${encodeURIComponent(id)}.json`)
    setLines(paras.flat().map((s) => ({ en: normalizeText(s.en), zh: s.zh })))
  }

  const currentMeta = libraryArticles.find((a) => a.id === selectedId)
  const currentLine = lines[lineIdx]

  if (!selectedId) {
    return (
      <div className="flex min-h-0 flex-1 flex-col p-4">
        <div className="relative mb-3">
          <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索 314 篇公版文章..."
            className="h-9 w-full rounded-lg border border-zinc-200 bg-white pl-8 pr-3 text-xs dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </div>
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
          {filtered.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => void openArticle(item.id)}
              className="flex w-full items-center justify-between rounded-xl border border-zinc-200 bg-white p-3 text-left dark:border-zinc-800 dark:bg-zinc-900/60"
            >
              <div className="min-w-0 pr-3">
                <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">{item.titleZh}</p>
                <p className="truncate text-[11px] text-zinc-500">{item.title}</p>
              </div>
              <span className="shrink-0 font-mono text-[10px] text-zinc-400">{item.wordCount} 词</span>
            </button>
          ))}
        </div>
      </div>
    )
  }

  const target = currentLine?.en ?? ''
  const nextLine = () => {
    setTypedLen(0)
    if (lineIdx + 1 < lines.length) {
      setLineIdx((prev) => prev + 1)
    } else if (currentMeta) {
      const elapsedSec = Math.max(1, Math.round((Date.now() - (startedAtRef.current ?? Date.now())) / 1000))
      void saveArticlePracticeRecord({
        articleId: `lib-${currentMeta.id}`,
        title: currentMeta.title,
        time: elapsedSec,
        wpm: Math.max(1, Math.round((currentMeta.wordCount / elapsedSec) * 60)),
        accuracy: 100,
        wordCount: currentMeta.wordCount,
      })
      setSelectedId(null)
    }
  }

  const handleKey = (key: string) => {
    if (!target) return
    const expected = target[typedLen]
    if (!expected) return
    if (key.toLowerCase() === expected.toLowerCase()) {
      const next = typedLen + 1
      setTypedLen(next)
      if (next >= target.length) {
        playHintSound()
        window.setTimeout(nextLine, 200)
      } else {
        playKeySound()
      }
    } else {
      playBeepSound()
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between border-b border-[var(--kf-border)] px-4 py-2 text-xs">
        <button type="button" onClick={() => setSelectedId(null)} className="font-medium text-orange-600 dark:text-orange-400">
          ← 文章列表
        </button>
        <span className="truncate px-2 font-medium text-zinc-700 dark:text-zinc-200">{currentMeta?.titleZh}</span>
        <span className="shrink-0 font-mono text-[11px] text-zinc-400">
          {lineIdx + 1}/{Math.max(1, lines.length)}
        </span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-4 text-center">
        {!currentLine ? (
          <p className="text-xs text-zinc-500">加载文章中...</p>
        ) : (
          <>
            <p className="font-mono text-lg leading-8">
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
            <p className="mt-4 text-xs leading-relaxed text-zinc-500">{currentLine.zh}</p>
          </>
        )}
      </div>
      <TouchKeyboard
        punctuations
        onKey={handleKey}
        onBackspace={() => setTypedLen((prev) => Math.max(0, prev - 1))}
        onSpeak={() => currentLine && speakSentence(currentLine.en, { mode: 'sentence' })}
        onSkip={nextLine}
      />
    </div>
  )
}

function MobileMoreTab() {
  const session = useAtomValue(businessSessionAtom)
  const wordBook = useWordBook()
  const [summary, setSummary] = useState<{ dueCount: number; streakDays: number } | null>(null)

  useEffect(() => {
    void getReviewSummary().then((s) => setSummary({ dueCount: s.dueCount, streakDays: s.streakDays }))
  }, [])

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-zinc-200 bg-white p-3 text-center dark:border-zinc-800 dark:bg-zinc-900/60">
          <p className="font-mono text-lg font-bold text-orange-600 dark:text-orange-400">{summary?.dueCount ?? 0}</p>
          <p className="text-[10px] text-zinc-500">待复习</p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-3 text-center dark:border-zinc-800 dark:bg-zinc-900/60">
          <p className="font-mono text-lg font-bold text-zinc-900 dark:text-zinc-50">{wordBook?.length ?? 0}</p>
          <p className="text-[10px] text-zinc-500">生词数</p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-3 text-center dark:border-zinc-800 dark:bg-zinc-900/60">
          <p className="font-mono text-lg font-bold text-emerald-600 dark:text-emerald-400">{summary?.streakDays ?? 0}</p>
          <p className="text-[10px] text-zinc-500">连续天数</p>
        </div>
      </div>

      <div className="divide-y divide-zinc-100 overflow-hidden rounded-xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900/60">
        <NavLink
          to="/go-premium"
          className="flex items-center justify-between px-4 py-3.5 text-sm font-medium text-zinc-900 dark:text-zinc-100"
        >
          <span className="flex items-center gap-2.5">
            <IconCrown className="h-4 w-4 text-orange-500" />
            会员中心
          </span>
          {session && isPremiumActive(session.premiumExpiresAt) && (
            <span className="bg-orange-500/15 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold text-orange-600 dark:text-orange-300">
              PRO
            </span>
          )}
        </NavLink>
        <NavLink
          to={session ? '/profile' : '/login'}
          className="flex items-center justify-between px-4 py-3.5 text-sm font-medium text-zinc-900 dark:text-zinc-100"
        >
          <span className="flex items-center gap-2.5">
            <IconUser className="h-4 w-4 text-zinc-500" />
            {session ? session.displayName : '登录 / 注册账号'}
          </span>
          <span className="text-xs text-zinc-400">{session ? '个人资料 →' : '→'}</span>
        </NavLink>
      </div>
    </div>
  )
}

export default function MobilePage() {
  const [tab, setTab] = useState<MobileTab>('word')
  const [darkMode, setDarkMode] = useAtom(isOpenDarkModeAtom)

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[var(--kf-canvas)] text-[var(--kf-text)]">
      {/* Top Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--kf-border)] bg-[var(--kf-sidebar)] px-4">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-zinc-900 font-mono text-[11px] font-bold text-white dark:bg-zinc-50 dark:text-zinc-950">
            K
          </span>
          <span className="text-sm font-bold tracking-tight text-zinc-950 dark:text-zinc-50">KeyFlow</span>
        </div>
        <button
          type="button"
          onClick={() => setDarkMode((prev) => !prev)}
          aria-label="切换深色模式"
          className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
        >
          {darkMode ? <IconSun className="h-4 w-4" /> : <IconMoon className="h-4 w-4" />}
        </button>
      </header>

      {/* Active View */}
      {tab === 'word' && <MobileWordTab />}
      {tab === 'sentence' && <MobileSentenceTab />}
      {tab === 'article' && <MobileArticleTab />}
      {tab === 'more' && <MobileMoreTab />}

      {/* Bottom 4-tab bar */}
      <nav className="grid h-14 shrink-0 grid-cols-4 border-t border-[var(--kf-border)] bg-[var(--kf-sidebar)]">
        {(
          [
            { id: 'word', label: '单词', icon: IconKeyboard },
            { id: 'sentence', label: '句子', icon: IconQuote },
            { id: 'article', label: '文章', icon: IconBook },
            { id: 'more', label: '更多', icon: IconMenu2 },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = tab === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                active ? 'text-orange-600 dark:text-orange-400' : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <Icon className="h-4.5 w-4.5" />
              <span>{label}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}
