import { ProGateCard } from '@/components/ProGate'
import { currentChapterAtom, currentDictIdAtom, customDictsVersionAtom, practiceQueueAtom } from '@/store'
import type { ICustomDict, ICustomWord } from '@/utils/db/custom-dict-db'
import {
  addWordToCustomDict,
  deleteCustomDict,
  deleteCustomWord,
  getCustomDictMeta,
  readCustomWordRows,
  renameCustomDict,
  updateCustomWord,
} from '@/utils/db/custom-dicts'
import { useHasProAccess } from '@/utils/entitlements'
import * as ScrollArea from '@radix-ui/react-scroll-area'
import { useSetAtom } from 'jotai'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { NavLink, useNavigate, useParams } from 'react-router-dom'
import IconArrowLeft from '~icons/tabler/arrow-left'
import IconCheck from '~icons/tabler/check'
import IconDownload from '~icons/tabler/download'
import IconPlayerPlay from '~icons/tabler/player-play'
import IconPlus from '~icons/tabler/plus'
import IconSearch from '~icons/tabler/search'
import IconTrash from '~icons/tabler/trash'

export default function OwnDictPage() {
  const hasPro = useHasProAccess()
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const setCurrentDictId = useSetAtom(currentDictIdAtom)
  const setCurrentChapter = useSetAtom(currentChapterAtom)
  const setPracticeQueue = useSetAtom(practiceQueueAtom)
  const setCustomDictsVersion = useSetAtom(customDictsVersionAtom)

  const [meta, setMeta] = useState<ICustomDict | null>(null)
  const [rows, setRows] = useState<ICustomWord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [nameDraft, setNameDraft] = useState('')
  const [newWord, setNewWord] = useState('')
  const [newPhonetic, setNewPhonetic] = useState('')
  const [newTrans, setNewTrans] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState({ name: '', trans: '', phonetic: '' })

  const loadDict = useCallback(async () => {
    if (!id) return
    setIsLoading(true)
    try {
      const [dictMeta, wordRows] = await Promise.all([getCustomDictMeta(id), readCustomWordRows(id)])
      setMeta(dictMeta ?? null)
      setNameDraft(dictMeta?.name ?? '')
      setRows(wordRows)
    } finally {
      setIsLoading(false)
    }
  }, [id])

  useEffect(() => {
    void loadDict()
  }, [loadDict])

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((row) => row.name.toLowerCase().includes(q) || row.trans.join(' ').toLowerCase().includes(q))
  }, [rows, search])

  const handleRename = async () => {
    if (!id || !meta || !nameDraft.trim() || nameDraft.trim() === meta.name) return
    await renameCustomDict(id, nameDraft.trim())
    setCustomDictsVersion((v) => v + 1)
    setMeta((prev) => (prev ? { ...prev, name: nameDraft.trim() } : prev))
  }

  const handleAddWord = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!id || !newWord.trim()) return
    await addWordToCustomDict(id, {
      name: newWord.trim(),
      phonetic: newPhonetic.trim(),
      trans: newTrans
        .split(/[；;]/)
        .map((t) => t.trim())
        .filter(Boolean),
    })
    setNewWord('')
    setNewPhonetic('')
    setNewTrans('')
    setCustomDictsVersion((v) => v + 1)
    await loadDict()
  }

  const handleSaveEdit = async (wordId: string) => {
    if (!id || !editDraft.name.trim()) return
    await updateCustomWord(id, wordId, {
      name: editDraft.name,
      phonetic: editDraft.phonetic,
      trans: editDraft.trans.split(/[；;]/).map((t) => t.trim()),
    })
    setEditingId(null)
    setCustomDictsVersion((v) => v + 1)
    await loadDict()
  }

  const handleDeleteWord = async (wordId: string) => {
    if (!id) return
    await deleteCustomWord(id, wordId)
    setCustomDictsVersion((v) => v + 1)
    await loadDict()
  }

  const handleDeleteDict = async () => {
    if (!id || !meta) return
    if (!window.confirm(`确定删除词库「${meta.name}」吗？历史练习统计仍会保留。`)) return
    await deleteCustomDict(id)
    setCustomDictsVersion((v) => v + 1)
    setCurrentDictId((prev) => (prev === id ? 'cet4' : prev))
    navigate('/gallery')
  }

  const handleExport = async () => {
    if (!meta || rows.length === 0) return
    const { utils, writeFileXLSX } = await import('xlsx')
    const data = rows.map((row) => ({
      章节: row.chapter + 1,
      单词: row.name,
      音标: row.usphone,
      释义: row.trans.join('；'),
    }))
    const ws = utils.json_to_sheet(data)
    const wb = utils.book_new()
    utils.book_append_sheet(wb, ws, '词库')
    writeFileXLSX(wb, `${meta.name}.xlsx`)
  }

  if (!hasPro) {
    return (
      <ProGateCard
        title="解锁自定义词库管理"
        description="开通 PRO 后可继续编辑、扩充、导出与练习你的个人自定义词库。"
        backTo="/gallery"
        backLabel="返回内置词库"
      />
    )
  }

  if (isLoading) {
    return <div className="grid h-full place-content-center text-xs text-zinc-500">加载词库中...</div>
  }

  if (!meta || meta.deletedAt) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
        <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">未找到该自定义词库或已被删除</p>
        <NavLink to="/gallery" className="my-btn-primary inline-flex h-9 items-center px-4 text-xs font-semibold">
          返回词库
        </NavLink>
      </div>
    )
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      {/* Header */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-[var(--kf-border)] px-6 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <NavLink
            to="/gallery"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
            title="返回词库"
          >
            <IconArrowLeft className="h-4 w-4" />
          </NavLink>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onBlur={() => void handleRename()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleRename()
                }}
                className="w-56 truncate rounded border border-transparent bg-transparent text-lg font-semibold text-zinc-900 focus:border-zinc-300 focus:bg-white focus:px-2 focus:outline-none dark:text-zinc-50 dark:focus:border-zinc-700 dark:focus:bg-zinc-900"
              />
              <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                {rows.length} 词
              </span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">{meta.description || '点击标题可直接重命名'}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={() => void handleExport()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
          >
            <IconDownload className="h-3.5 w-3.5" />
            导出 Excel
          </button>
          <button
            type="button"
            onClick={() => void handleDeleteDict()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:bg-zinc-900 dark:text-rose-400 dark:hover:bg-rose-500/10"
          >
            <IconTrash className="h-3.5 w-3.5" />
            删除词库
          </button>
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={() => {
              setPracticeQueue(null)
              setCurrentDictId(meta.id)
              setCurrentChapter(0)
              navigate('/')
            }}
            className="my-btn-primary inline-flex h-9 items-center gap-1.5 px-4 text-xs font-semibold disabled:opacity-40"
          >
            <IconPlayerPlay className="h-3.5 w-3.5" />
            开始练习
          </button>
        </div>
      </div>

      {/* Add word bar */}
      <form
        onSubmit={(e) => void handleAddWord(e)}
        className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[var(--kf-border)] bg-zinc-50/40 px-6 py-3 dark:bg-zinc-950/30"
      >
        <input
          type="text"
          value={newWord}
          onChange={(e) => setNewWord(e.target.value)}
          placeholder="新增单词"
          className="h-8 w-36 rounded-lg border border-zinc-200 bg-white px-2.5 font-mono text-xs text-zinc-900 focus:border-orange-500/60 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
        />
        <input
          type="text"
          value={newPhonetic}
          onChange={(e) => setNewPhonetic(e.target.value)}
          placeholder="音标（可选）"
          className="h-8 w-28 rounded-lg border border-zinc-200 bg-white px-2.5 font-mono text-xs text-zinc-900 focus:border-orange-500/60 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
        />
        <input
          type="text"
          value={newTrans}
          onChange={(e) => setNewTrans(e.target.value)}
          placeholder="释义（多条用分号分隔）"
          className="h-8 min-w-[180px] flex-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs text-zinc-900 focus:border-orange-500/60 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
        />
        <button
          type="submit"
          disabled={!newWord.trim()}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-800 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
        >
          <IconPlus className="h-3.5 w-3.5 text-orange-500" />
          添加
        </button>
        <div className="relative ml-auto w-48">
          <IconSearch className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="筛选词条..."
            className="h-8 w-full rounded-lg border border-zinc-200 bg-white pl-8 pr-2.5 text-xs text-zinc-900 focus:border-orange-500/60 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </div>
      </form>

      {/* Word table */}
      <ScrollArea.Root className="min-h-0 flex-1 overflow-y-auto">
        <ScrollArea.Viewport className="h-full w-full px-6 py-4 [&>div]:!block">
          <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/40">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/70 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400">
                  <th className="w-16 px-4 py-2.5">章节</th>
                  <th className="w-48 px-4 py-2.5">单词</th>
                  <th className="px-4 py-2.5">释义</th>
                  <th className="w-28 px-4 py-2.5 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {filteredRows.map((row) => {
                  const isEditing = editingId === row.id
                  return (
                    <tr key={row.id} className="dark:hover:bg-zinc-800/35 hover:bg-zinc-50/70">
                      <td className="px-4 py-2 font-mono text-[11px] text-zinc-400">{row.chapter + 1}</td>
                      <td className="px-4 py-2">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editDraft.name}
                            onChange={(e) => setEditDraft((prev) => ({ ...prev, name: e.target.value }))}
                            className="h-7 w-full rounded border border-orange-500/40 bg-white px-2 font-mono text-xs dark:bg-zinc-900"
                          />
                        ) : (
                          <div>
                            <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">{row.name}</span>
                            {row.usphone && <span className="ml-2 font-mono text-[11px] text-zinc-400">[{row.usphone}]</span>}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editDraft.trans}
                            onChange={(e) => setEditDraft((prev) => ({ ...prev, trans: e.target.value }))}
                            className="h-7 w-full rounded border border-orange-500/40 bg-white px-2 text-xs dark:bg-zinc-900"
                          />
                        ) : (
                          <span className="text-zinc-600 dark:text-zinc-300">{row.trans.join('；')}</span>
                        )}
                      </td>
                      <td className="px-4 py-2 text-right">
                        {isEditing ? (
                          <button
                            type="button"
                            onClick={() => void handleSaveEdit(row.id)}
                            className="inline-flex h-7 items-center gap-1 rounded bg-orange-600 px-2.5 text-[11px] font-medium text-white hover:bg-orange-500"
                          >
                            <IconCheck className="h-3 w-3" />
                            保存
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(row.id)
                                setEditDraft({ name: row.name, trans: row.trans.join('；'), phonetic: row.usphone })
                              }}
                              className="text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                            >
                              编辑
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteWord(row.id)}
                              className="text-[11px] font-medium text-rose-500 hover:text-rose-700"
                            >
                              删除
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {filteredRows.length === 0 && <div className="py-12 text-center text-xs text-zinc-400">暂无匹配词条</div>}
          </div>
        </ScrollArea.Viewport>
        <ScrollArea.Scrollbar className="flex touch-none select-none bg-transparent" orientation="vertical"></ScrollArea.Scrollbar>
      </ScrollArea.Root>
    </div>
  )
}
