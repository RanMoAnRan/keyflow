import { Dialog, DialogContent } from '@/components/ui/dialog'
import { cleanText, countWords } from '@/pages/Articles/cleanText'
import type { Removed } from '@/pages/Articles/cleanText'
import { saveCustomArticle } from '@/utils/db/articles'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'

const REMOVED_LABELS: Record<Removed, string> = {
  chinese: '中文',
  links: '链接',
  times: '时间戳',
  bullets: '列表符号',
  footnotes: '脚注',
  emoji: '表情',
  symbols: '特殊符号',
}

export default function PasteArticleDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [rawText, setRawText] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  const cleaned = useMemo(() => (rawText.trim() ? cleanText(rawText) : null), [rawText])

  const paragraphs = useMemo(() => {
    if (!cleaned || cleaned.lines.length === 0) return []
    const groups = new Map<number, string[]>()
    for (const line of cleaned.lines) {
      const list = groups.get(line.paragraph) ?? []
      list.push(line.text)
      groups.set(line.paragraph, list)
    }
    return Array.from(groups.values()).map((lines) => lines.join(' '))
  }, [cleaned])

  const wordCount = useMemo(() => (cleaned ? countWords(cleaned.lines) : 0), [cleaned])
  const removedItems = useMemo(
    () => (cleaned ? (Object.entries(cleaned.removed) as Array<[Removed, number]>).filter(([, count]) => count > 0) : []),
    [cleaned],
  )

  const handleSave = async () => {
    if (paragraphs.length === 0 || isSaving) return
    setIsSaving(true)
    try {
      const fallbackTitle = paragraphs[0].split(/\s+/).slice(0, 6).join(' ')
      const row = await saveCustomArticle({
        title: title.trim() || fallbackTitle || '自定义英文文章',
        paragraphs,
        wordCount,
      })
      setTitle('')
      setRawText('')
      onOpenChange(false)
      navigate(`/article/custom-${row.id}`)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[46rem] max-w-[94vw] rounded-xl p-6">
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">粘贴自定义英文文章</h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              自动清理中文译文、链接、脚注、网页标签与特殊引号，实时预览后直接开始打字练习
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">文章标题（可选）</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：My Daily Reading Note"
              className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-3 text-xs text-zinc-900 focus:border-orange-500/60 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">原文内容</label>
            <textarea
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              rows={7}
              placeholder="在此粘贴英文文章、新闻或文档段落..."
              className="w-full rounded-xl border border-zinc-200 bg-white p-3.5 text-xs leading-relaxed text-zinc-900 focus:border-orange-500/60 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          {cleaned && (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <span>
                    整理结果：<strong className="font-mono text-orange-600 dark:text-orange-400">{paragraphs.length}</strong> 段
                  </span>
                  <span>
                    共 <strong className="font-mono text-zinc-900 dark:text-zinc-100">{wordCount}</strong> 词
                  </span>
                </div>
                {removedItems.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
                    <span>已自动过滤：</span>
                    {removedItems.map(([key, count]) => (
                      <span key={key} className="rounded bg-zinc-200/70 px-1.5 py-0.5 dark:bg-zinc-800">
                        {REMOVED_LABELS[key]} ×{count}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {paragraphs.length > 0 ? (
                <div className="mt-3 max-h-36 space-y-2 overflow-y-auto pr-1 text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                  {paragraphs.slice(0, 6).map((p, idx) => (
                    <p key={idx} className="rounded-lg bg-white/80 px-3 py-2 dark:bg-zinc-950/60">
                      {p}
                    </p>
                  ))}
                  {paragraphs.length > 6 && (
                    <p className="text-center text-[11px] text-zinc-400">... 其余 {paragraphs.length - 6} 段已就绪</p>
                  )}
                </div>
              ) : (
                <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">未检测到可练习的英文句子，请确认粘贴内容包含英文正文。</p>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="inline-flex h-9 items-center rounded-lg border border-zinc-200 bg-white px-4 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              取消
            </button>
            <button
              type="button"
              disabled={paragraphs.length === 0 || isSaving}
              onClick={() => void handleSave()}
              className="my-btn-primary h-9 px-5 text-xs font-semibold disabled:opacity-40"
            >
              {isSaving ? '保存中...' : '保存并开始练习'}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
