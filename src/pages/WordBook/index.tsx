import { ProGateCard } from '@/components/ProGate'
import { NoteKindBadge, useDictNote } from '@/pages/Typing/components/WordPanel/components/Example'
import { idDictionaryMap } from '@/resources/dictionary'
import { practiceQueueAtom } from '@/store'
import { removeKnownWord, restoreKnownWord, useKnownWords } from '@/utils/db/known-words'
import type { IWordBookEntry } from '@/utils/db/record'
import { removeFromWordBook, restoreToWordBook, useWordBook } from '@/utils/db/word-book'
import { useHasProAccess } from '@/utils/entitlements'
import * as ScrollArea from '@radix-ui/react-scroll-area'
import { useSetAtom } from 'jotai'
import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import IconBookmark from '~icons/tabler/bookmark'
import IconCheck from '~icons/tabler/check'
import IconDownload from '~icons/tabler/download'
import IconPlayerPlay from '~icons/tabler/player-play'
import IconSearch from '~icons/tabler/search'
import IconSparkles from '~icons/tabler/sparkles'
import IconTrash from '~icons/tabler/trash'

type TabMode = 'wordbook' | 'known'

function EntryNoteRow({ entry }: { entry: IWordBookEntry }) {
  const { note, isLoading } = useDictNote(entry.dict, entry.name, entry.notation || undefined, true)
  if (isLoading) return <p className="text-xs text-zinc-400">加载助记中...</p>
  if (!note || (!note.m && (!note.c || note.c.length === 0))) {
    return <p className="text-xs text-zinc-400">暂无搭配或助记说明</p>
  }
  return (
    <div className="dark:border-orange-500/15 space-y-2 rounded-lg border border-orange-500/20 bg-orange-50/30 p-3 dark:bg-orange-500/5">
      {note.m && (
        <div className="flex items-start gap-2 text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
          <NoteKindBadge kind={note.k} />
          <span>{note.m}</span>
        </div>
      )}
      {note.c && note.c.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {note.c.map(([phrase, meaning], idx) => (
            <span
              key={`${phrase}-${idx}`}
              className="rounded border border-zinc-200/80 bg-white px-2 py-0.5 text-[11px] text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
            >
              <strong className="font-mono text-zinc-900 dark:text-zinc-100">{phrase}</strong> {meaning}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

export default function WordBookPage() {
  const hasPro = useHasProAccess()
  const navigate = useNavigate()
  const setPracticeQueue = useSetAtom(practiceQueueAtom)
  const wordBookEntries = useWordBook()
  const knownEntries = useKnownWords()

  const [tab, setTab] = useState<TabMode>('wordbook')
  const [search, setSearch] = useState('')
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  const [undoToast, setUndoToast] = useState<{ tab: TabMode; entries: IWordBookEntry[]; label: string } | null>(null)
  const toastTimerRef = useRef<number | null>(null)

  const filteredList = useMemo(() => {
    const activeList = tab === 'wordbook' ? wordBookEntries ?? [] : knownEntries ?? []
    const q = search.trim().toLowerCase()
    if (!q) return activeList
    return activeList.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.trans.join(' ').toLowerCase().includes(q) ||
        (idDictionaryMap[item.dict]?.name || '').toLowerCase().includes(q),
    )
  }, [knownEntries, search, tab, wordBookEntries])

  const showUndo = (nextTab: TabMode, entries: IWordBookEntry[], label: string) => {
    setUndoToast({ tab: nextTab, entries, label })
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setUndoToast(null), 4000)
  }

  const handleRemove = async (entry: IWordBookEntry) => {
    if (tab === 'wordbook') {
      const removed = await removeFromWordBook(entry, entry.language)
      showUndo('wordbook', removed.length > 0 ? removed : [entry], `已移出生词本：${entry.name}`)
    } else {
      const removed = await removeKnownWord(entry, entry.language)
      showUndo('known', removed.length > 0 ? removed : [entry], `已取消标熟：${entry.name}`)
    }
  }

  const handleUndo = async () => {
    if (!undoToast) return
    if (undoToast.tab === 'wordbook') {
      await restoreToWordBook(undoToast.entries)
    } else {
      await restoreKnownWord(undoToast.entries)
    }
    setUndoToast(null)
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
  }

  const handlePracticeWordBook = () => {
    if (!wordBookEntries || wordBookEntries.length === 0) return
    setPracticeQueue({
      mode: 'wordbook',
      title: `生词本练习（${filteredList.length} 词）`,
      words: filteredList.map((e) => ({
        name: e.name,
        trans: e.trans,
        usphone: e.usphone,
        ukphone: e.ukphone,
        notation: e.notation || undefined,
        dict: e.dict,
      })),
    })
    navigate('/')
  }

  const handleExportExcel = async () => {
    if (filteredList.length === 0) return
    const { utils, writeFileXLSX } = await import('xlsx')
    const rows = filteredList.map((entry) => ({
      单词: entry.name,
      美音: entry.usphone,
      英音: entry.ukphone,
      释义: entry.trans.join('；'),
      来源词典: idDictionaryMap[entry.dict]?.name || entry.dict,
      添加时间: new Date(entry.addedAt).toLocaleString('zh-CN'),
    }))
    const ws = utils.json_to_sheet(rows)
    const wb = utils.book_new()
    utils.book_append_sheet(wb, ws, tab === 'wordbook' ? '生词本' : '熟词本')
    writeFileXLSX(wb, `${tab === 'wordbook' ? 'KeyFlow_生词本' : 'KeyFlow_熟词本'}.xlsx`)
  }

  if (!hasPro) {
    return (
      <div className="flex h-full w-full flex-col overflow-hidden">
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--kf-border)] px-6 py-4">
          <div className="flex flex-col gap-0.5">
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">生词 / 熟词本</h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">收藏重点难点词汇，或将已掌握词条标熟自动跳过</p>
          </div>
        </div>
        <ProGateCard
          title="解锁生词本与熟词本管理"
          description="集中沉淀个人难点词与已掌握词，支持一键展开 AI 助记、发起专项重练及导出 Excel 复习表格。"
          features={['跨词典生词收藏与专项练习', '标熟单词全局自动跳过', '一键导出生词/熟词本为 Excel']}
          backTo="/"
          backLabel="返回打字练习"
        />
      </div>
    )
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      {/* Header */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-[var(--kf-border)] px-6 py-4">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">生词 / 熟词本</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {tab === 'wordbook' ? '集中复习收藏的重点单词，支持展开助记与导出' : '标记为熟词的词条将在所有词典练习与每日复习中自动跳过'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100/80 p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => {
                setTab('wordbook')
                setExpandedKey(null)
              }}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
                tab === 'wordbook'
                  ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-zinc-50'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              <IconBookmark className="h-3.5 w-3.5" />
              生词本
              <span className="font-mono text-[10px] text-zinc-400">{wordBookEntries?.length ?? 0}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('known')
                setExpandedKey(null)
              }}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
                tab === 'known'
                  ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-zinc-50'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              <IconCheck className="h-3.5 w-3.5" />
              熟词本
              <span className="font-mono text-[10px] text-zinc-400">{knownEntries?.length ?? 0}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[var(--kf-border)] bg-zinc-50/40 px-6 py-3 dark:bg-zinc-950/30">
        <div className="relative w-full max-w-xs">
          <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索单词、释义或来源词典..."
            className="h-8 w-full rounded-lg border border-zinc-200 bg-white pl-8 pr-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-orange-500/60 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={filteredList.length === 0}
            onClick={() => void handleExportExcel()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <IconDownload className="h-3.5 w-3.5" />
            导出 Excel
          </button>
          {tab === 'wordbook' && (
            <button
              type="button"
              disabled={filteredList.length === 0}
              onClick={handlePracticeWordBook}
              className="my-btn-primary inline-flex h-8 items-center gap-1.5 px-3.5 text-xs font-semibold disabled:opacity-40"
            >
              <IconPlayerPlay className="h-3.5 w-3.5" />
              开始练习生词
            </button>
          )}
        </div>
      </div>

      {/* Entries */}
      <ScrollArea.Root className="min-h-0 flex-1 overflow-y-auto">
        <ScrollArea.Viewport className="h-full w-full px-6 py-5 [&>div]:!block">
          {filteredList.length === 0 ? (
            <div className="grid h-56 place-content-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50/50 text-center dark:border-zinc-800 dark:bg-zinc-900/30">
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                {search.trim() ? '没有匹配的词条' : tab === 'wordbook' ? '生词本还是空的' : '熟词本还是空的'}
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {tab === 'wordbook'
                  ? '在打字练习页面点击单词下方的「生词」即可收藏到这里'
                  : '在打字练习页面点击单词下方的「标熟」即可跨词典自动跳过'}
              </p>
            </div>
          ) : (
            <div className="space-y-2 pb-16">
              {filteredList.map((entry) => {
                const key = `${entry.language}-${entry.name}-${entry.notation}`
                const isExpanded = expandedKey === key
                return (
                  <div
                    key={key}
                    className="rounded-xl border border-zinc-200 bg-white px-4 py-3 transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-zinc-700"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="font-mono text-base font-semibold text-zinc-950 dark:text-zinc-50">{entry.name}</span>
                          {entry.usphone && <span className="font-mono text-xs text-zinc-400">[{entry.usphone}]</span>}
                          <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                            {idDictionaryMap[entry.dict]?.name || entry.dict}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">{entry.trans.join('；')}</p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {tab === 'wordbook' && (
                          <button
                            type="button"
                            onClick={() => setExpandedKey(isExpanded ? null : key)}
                            className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                              isExpanded
                                ? 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300'
                                : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                            }`}
                          >
                            <IconSparkles className="h-3 w-3 text-orange-500" />
                            助记
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleRemove(entry)}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-500 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:border-rose-500/30 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                        >
                          <IconTrash className="h-3 w-3" />
                          {tab === 'wordbook' ? '移出' : '取消标熟'}
                        </button>
                      </div>
                    </div>
                    {isExpanded && tab === 'wordbook' && (
                      <div className="mt-3">
                        <EntryNoteRow entry={entry} />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </ScrollArea.Viewport>
        <ScrollArea.Scrollbar className="flex touch-none select-none bg-transparent" orientation="vertical"></ScrollArea.Scrollbar>
      </ScrollArea.Root>

      {undoToast && (
        <div className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs text-zinc-800 shadow-lg dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
          <span>{undoToast.label}</span>
          <button
            type="button"
            onClick={() => void handleUndo()}
            className="font-semibold text-orange-600 hover:underline dark:text-orange-400"
          >
            撤销
          </button>
        </div>
      )}
    </div>
  )
}
