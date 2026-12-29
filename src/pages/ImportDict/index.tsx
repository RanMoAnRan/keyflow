import type { CheckRow } from './checkRows'
import { toCheckRows } from './checkRows'
import { parseWordList } from './parseWordList'
import type { FileProblem } from './readFile'
import { readFile } from './readFile'
import { ProGateCard } from '@/components/ProGate'
import { CHAPTER_LENGTH } from '@/constants'
import { currentChapterAtom, currentDictIdAtom, customDictsVersionAtom, practiceQueueAtom } from '@/store'
import type { LanguageType } from '@/typings'
import { createCustomDict } from '@/utils/db/custom-dicts'
import { useHasProAccess } from '@/utils/entitlements'
import * as ScrollArea from '@radix-ui/react-scroll-area'
import { useSetAtom } from 'jotai'
import { useRef, useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import IconArrowLeft from '~icons/tabler/arrow-left'
import IconCheck from '~icons/tabler/check'
import IconTrash from '~icons/tabler/trash'
import IconUpload from '~icons/tabler/upload'

const FILE_PROBLEM_MESSAGES: Record<FileProblem, string> = {
  oldExcel: '暂不支持旧版 .xls 二进制格式，请在 Excel 中另存为 .xlsx 或 .csv 后再导入。',
  locked: '该文件设置了密码保护，请解密后再导入。',
  broken: '无法读取文件，请确认文件未损坏且未被其他程序独占。',
  tooLarge: '文件过大，请拆分后再导入。',
  unreadable: '无法识别该文件编码，请另存为 UTF-8 后再试。',
  empty: '文件内容为空，未检测到词条。',
  offline: '解析组件加载失败，请刷新页面后重试。',
}

const LANGUAGE_OPTIONS: Array<{ value: LanguageType; label: string }> = [
  { value: 'en', label: '英语' },
  { value: 'ja', label: '日语' },
  { value: 'de', label: '德语' },
  { value: 'code', label: '编程 / 术语' },
  { value: 'id', label: '印尼语' },
  { value: 'kk', label: '哈萨克语' },
]

export default function ImportDictPage() {
  const hasPro = useHasProAccess()
  const navigate = useNavigate()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const setCurrentDictId = useSetAtom(currentDictIdAtom)
  const setCurrentChapter = useSetAtom(currentChapterAtom)
  const setPracticeQueue = useSetAtom(practiceQueueAtom)
  const setCustomDictsVersion = useSetAtom(customDictsVersionAtom)

  const [step, setStep] = useState<1 | 2>(1)
  const [rawText, setRawText] = useState('')
  const [dictName, setDictName] = useState('')
  const [dictDescription, setDictDescription] = useState('')
  const [language, setLanguage] = useState<LanguageType>('en')
  const [rows, setRows] = useState<CheckRow[]>([])
  const [mergedCount, setMergedCount] = useState(0)
  const [error, setError] = useState('')
  const [isDragging, setIsDragging] = useState(false)
  const [isParsingFile, setIsParsingFile] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  const handleFile = async (file: File) => {
    setError('')
    setIsParsingFile(true)
    try {
      const result = await readFile(file)
      if ('problem' in result) {
        setError(FILE_PROBLEM_MESSAGES[result.problem])
        return
      }
      setRawText(result.text)
      if (!dictName.trim()) {
        setDictName(file.name.replace(/\.[^.]+$/, '').slice(0, 40))
      }
    } finally {
      setIsParsingFile(false)
    }
  }

  const handleNextStep = () => {
    setError('')
    if (!rawText.trim()) {
      setError('请先粘贴词表内容或上传文件。')
      return
    }
    const parsed = parseWordList(rawText)
    if (parsed.rows.length === 0) {
      setError('未解析到有效词条，请检查每行是否包含单词与释义（用 Tab、逗号或空格分隔）。')
      return
    }
    setMergedCount(parsed.merged)
    setRows(toCheckRows(parsed.rows))
    if (!dictName.trim()) {
      setDictName('我的自定义词库')
    }
    setStep(2)
  }

  const activeRows = rows.filter((row) => !row.isRemoved && row.name.trim())
  const chapterCount = Math.max(1, Math.ceil(activeRows.length / CHAPTER_LENGTH))

  const handleUpdateRow = (key: number, patch: Partial<Pick<CheckRow, 'name' | 'trans' | 'isRemoved'>>) => {
    setRows((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  }

  const handleSave = async () => {
    setError('')
    if (activeRows.length === 0) {
      setError('至少需要保留 1 个有效词条。')
      return
    }
    setIsSaving(true)
    try {
      const newId = await createCustomDict({
        name: dictName.trim() || '我的自定义词库',
        description: dictDescription.trim(),
        language,
        words: activeRows.map((row) => ({
          name: row.name.trim(),
          trans: row.trans
            .split(/[；;]/)
            .map((part) => part.trim())
            .filter(Boolean),
          usphone: row.usphone.trim(),
          ukphone: row.ukphone.trim(),
        })),
      })
      setCustomDictsVersion((v) => v + 1)
      setPracticeQueue(null)
      setCurrentDictId(newId)
      setCurrentChapter(0)
      navigate('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存词库失败，请稍后重试。')
    } finally {
      setIsSaving(false)
    }
  }

  if (!hasPro) {
    return (
      <div className="flex h-full w-full flex-col overflow-hidden">
        <div className="flex shrink-0 items-center gap-3 border-b border-[var(--kf-border)] px-6 py-4">
          <NavLink
            to="/gallery"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 transition-colors hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
            title="返回词库"
          >
            <IconArrowLeft className="h-4 w-4" />
          </NavLink>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">导入自定义词库</h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">支持 Excel / CSV / TSV / TXT / Markdown 词表导入</p>
          </div>
        </div>
        <ProGateCard
          title="解锁自定义词库导入"
          description="将你的专业术语、错题清单或自制词表一键导入 KeyFlow，自动分章并支持编辑与导出。"
          features={['拖拽上传 .xlsx / .csv / .txt / .md 文件', '自动去重与释义合并校对', '无限创建与编辑个人词库']}
          backTo="/gallery"
          backLabel="返回内置词库"
        />
      </div>
    )
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      {/* Header */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-[var(--kf-border)] px-6 py-4">
        <div className="flex items-center gap-3">
          <NavLink
            to="/gallery"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 transition-colors hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            title="返回词库"
          >
            <IconArrowLeft className="h-4 w-4" />
          </NavLink>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">导入自定义词库</h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {step === 1 ? '支持拖拽 .xlsx / .csv / .tsv / .txt / .md 或直接粘贴词表' : '校对解析结果后保存到本地浏览器'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span
            className={`inline-flex h-6 items-center rounded-full px-2.5 font-medium ${
              step === 1
                ? 'bg-orange-500/15 text-orange-700 dark:text-orange-300'
                : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            1. 导入文本
          </span>
          <span className="text-zinc-300 dark:text-zinc-700">→</span>
          <span
            className={`inline-flex h-6 items-center rounded-full px-2.5 font-medium ${
              step === 2
                ? 'bg-orange-500/15 text-orange-700 dark:text-orange-300'
                : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'
            }`}
          >
            2. 预览与保存
          </span>
        </div>
      </div>

      <ScrollArea.Root className="min-h-0 flex-1 overflow-y-auto">
        <ScrollArea.Viewport className="h-full w-full px-6 py-6 [&>div]:!block">
          <div className="mx-auto max-w-4xl space-y-5 pb-12">
            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {error}
              </div>
            )}

            {step === 1 ? (
              <>
                <div
                  onDragOver={(e) => {
                    e.preventDefault()
                    setIsDragging(true)
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault()
                    setIsDragging(false)
                    const file = e.dataTransfer.files?.[0]
                    if (file) void handleFile(file)
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
                    isDragging
                      ? 'border-orange-500 bg-orange-50/50 dark:bg-orange-500/10'
                      : 'border-zinc-200 bg-zinc-50/60 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/40 dark:hover:border-zinc-700'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv,.tsv,.txt,.md"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) void handleFile(file)
                    }}
                  />
                  <IconUpload className="mb-2 h-6 w-6 text-orange-500" />
                  <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                    {isParsingFile ? '正在解析文件...' : '点击选择文件，或拖拽词表到这里'}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">支持 Excel (.xlsx)、CSV、TSV、TXT、Markdown 表格</p>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">或直接粘贴词表内容</label>
                  <textarea
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    rows={11}
                    placeholder={'示例：\nabandon\t放弃；遗弃\nresilient\t有弹性的；适应力强的\npragma, 实用主义的'}
                    className="focus:ring-orange-500/15 w-full rounded-xl border border-zinc-200 bg-white p-4 font-mono text-xs leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:border-orange-500/60 focus:outline-none focus:ring-2 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>

                <div className="flex justify-end">
                  <button type="button" onClick={handleNextStep} className="my-btn-primary h-10 px-6 text-xs font-semibold">
                    下一步：预览与校对
                  </button>
                </div>
              </>
            ) : (
              <>
                {/* Dict metadata */}
                <div className="grid grid-cols-1 gap-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/40 md:grid-cols-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">词库名称</label>
                    <input
                      type="text"
                      value={dictName}
                      onChange={(e) => setDictName(e.target.value)}
                      className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50/50 px-3 text-xs text-zinc-900 focus:border-orange-500/60 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">简介（可选）</label>
                    <input
                      type="text"
                      value={dictDescription}
                      onChange={(e) => setDictDescription(e.target.value)}
                      placeholder="例如：本周阅读生词整理"
                      className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50/50 px-3 text-xs text-zinc-900 focus:border-orange-500/60 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">语种</label>
                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as LanguageType)}
                      className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50/50 px-3 text-xs text-zinc-900 focus:border-orange-500/60 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                    >
                      {LANGUAGE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Parsed stats bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50/70 px-4 py-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-900/50">
                  <div className="flex flex-wrap items-center gap-4">
                    <span>
                      有效词条 <strong className="font-mono text-orange-600 dark:text-orange-400">{activeRows.length}</strong>
                    </span>
                    <span>
                      自动分章 <strong className="font-mono text-zinc-900 dark:text-zinc-100">{chapterCount}</strong>
                    </span>
                    {mergedCount > 0 && <span className="text-zinc-500">已合并重复 {mergedCount} 条</span>}
                  </div>
                  <span className="text-[11px] text-zinc-400">点击单元格可直接修正单词或释义</span>
                </div>

                {/* Preview table */}
                <div className="max-h-[420px] overflow-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/40">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 z-10 border-b border-zinc-200 bg-zinc-50 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                      <tr>
                        <th className="w-12 px-3 py-2">#</th>
                        <th className="w-52 px-3 py-2">单词</th>
                        <th className="px-3 py-2">释义</th>
                        <th className="w-20 px-3 py-2 text-right">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                      {rows.map((row, idx) => (
                        <tr key={row.key} className={row.isRemoved ? 'opacity-45 bg-zinc-50/50 dark:bg-zinc-900/20' : ''}>
                          <td className="px-3 py-2 font-mono text-[11px] text-zinc-400">{idx + 1}</td>
                          <td className="px-3 py-1.5">
                            <input
                              type="text"
                              disabled={row.isRemoved}
                              value={row.name}
                              onChange={(e) => handleUpdateRow(row.key, { name: e.target.value })}
                              className="h-7 w-full rounded border border-transparent bg-transparent px-1.5 font-mono font-medium text-zinc-900 focus:border-orange-500/40 focus:bg-white focus:outline-none dark:text-zinc-100 dark:focus:bg-zinc-900"
                            />
                          </td>
                          <td className="px-3 py-1.5">
                            <input
                              type="text"
                              disabled={row.isRemoved}
                              value={row.trans}
                              onChange={(e) => handleUpdateRow(row.key, { trans: e.target.value })}
                              className="h-7 w-full rounded border border-transparent bg-transparent px-1.5 text-zinc-700 focus:border-orange-500/40 focus:bg-white focus:outline-none dark:text-zinc-300 dark:focus:bg-zinc-900"
                            />
                          </td>
                          <td className="px-3 py-1.5 text-right">
                            <button
                              type="button"
                              onClick={() => handleUpdateRow(row.key, { isRemoved: !row.isRemoved })}
                              title={row.isRemoved ? '恢复该词' : '剔除该词'}
                              className="inline-flex h-7 w-7 items-center justify-center rounded text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                            >
                              {row.isRemoved ? (
                                <IconCheck className="h-3.5 w-3.5 text-emerald-500" />
                              ) : (
                                <IconTrash className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex h-10 items-center rounded-lg border border-zinc-200 bg-white px-4 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    返回修改文本
                  </button>
                  <button
                    type="button"
                    disabled={isSaving || activeRows.length === 0}
                    onClick={() => void handleSave()}
                    className="my-btn-primary h-10 px-6 text-xs font-semibold disabled:opacity-40"
                  >
                    {isSaving ? '保存中...' : '保存词库并开始练习'}
                  </button>
                </div>
              </>
            )}
          </div>
        </ScrollArea.Viewport>
        <ScrollArea.Scrollbar className="flex touch-none select-none bg-transparent" orientation="vertical"></ScrollArea.Scrollbar>
      </ScrollArea.Root>
    </div>
  )
}
