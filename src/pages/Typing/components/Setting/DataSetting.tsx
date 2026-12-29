import styles from './index.module.css'
import { ProBadge, ProInlineNotice } from '@/components/ProGate'
import type { ImportSummary } from '@/utils/db/backup'
import {
  canUndoLastImport,
  disconnectBackupFolder,
  downloadFullBackup,
  getBackupFolderInfo,
  isFolderBackupSupported,
  mergeOrReplaceBackupFile,
  pickBackupFolder,
  syncBackupToFolder,
  undoLastImport,
} from '@/utils/db/backup'
import { useHasProAccess } from '@/utils/entitlements'
import * as ScrollArea from '@radix-ui/react-scroll-area'
import { useEffect, useRef, useState } from 'react'

export default function DataSetting() {
  const hasPro = useHasProAccess()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const importModeRef = useRef<'merge' | 'replace'>('merge')

  const [folderSupported] = useState(() => isFolderBackupSupported())
  const [folderInfo, setFolderInfo] = useState<{ name: string; lastSavedAt?: number } | null>(null)
  const [statusMessage, setStatusMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const [canUndo, setCanUndo] = useState(() => canUndoLastImport())

  useEffect(() => {
    if (!folderSupported) return
    void getBackupFolderInfo().then(setFolderInfo)
  }, [folderSupported])

  const formatSummary = (summary: ImportSummary) => {
    const modeLabel = summary.mode === 'merge' ? '智能合并完成' : '覆盖导入完成'
    return `${modeLabel}：单词 ${summary.addedWords}、章节 ${summary.addedChapters}、生词 ${summary.addedWordBook}、熟词 ${summary.addedKnown}、句子 ${summary.addedSentences}、文章 ${summary.addedArticles}、自定义词库 ${summary.addedCustomDicts}`
  }

  const runAction = async (fn: () => Promise<void>) => {
    setErrorMessage('')
    setStatusMessage('')
    setIsBusy(true)
    try {
      await fn()
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return
      setErrorMessage(err instanceof Error ? err.message : '操作失败，请稍后重试。')
    } finally {
      setIsBusy(false)
    }
  }

  const handlePickFolder = () =>
    void runAction(async () => {
      const info = await pickBackupFolder()
      setFolderInfo(info)
      setStatusMessage(`已绑定文件夹「${info.name}」并完成首次备份。`)
    })

  const handleSyncFolder = () =>
    void runAction(async () => {
      const lastSavedAt = await syncBackupToFolder()
      setFolderInfo((prev) => (prev ? { ...prev, lastSavedAt } : prev))
      setStatusMessage('已立即备份到本地文件夹。')
    })

  const handleDisconnectFolder = () =>
    void runAction(async () => {
      await disconnectBackupFolder()
      setFolderInfo(null)
      setStatusMessage('已断开本地自动备份文件夹。')
    })

  const handleExportFull = () =>
    void runAction(async () => {
      const counts = await downloadFullBackup()
      setStatusMessage(
        `全量备份已导出：单词记录 ${counts.wordRecords}、生词 ${counts.wordBook}、熟词 ${counts.knownWords}、句子 ${counts.sentenceRecords}、自定义词库 ${counts.customDicts}。`,
      )
    })

  const triggerImport = (mode: 'merge' | 'replace') => {
    importModeRef.current = mode
    fileInputRef.current?.click()
  }

  const handleFileSelected = (file: File) =>
    void runAction(async () => {
      const summary = await mergeOrReplaceBackupFile(file, importModeRef.current)
      setCanUndo(canUndoLastImport())
      setStatusMessage(formatSummary(summary))
    })

  const handleUndo = () =>
    void runAction(async () => {
      await undoLastImport()
      setCanUndo(canUndoLastImport())
      setStatusMessage('已撤销上次导入，并恢复导入前的所有本地数据。')
    })

  return (
    <ScrollArea.Root className="flex-1 select-none overflow-y-auto">
      <ScrollArea.Viewport className="h-full w-full px-3">
        <input
          ref={fileInputRef}
          type="file"
          accept=".gz,.json,application/gzip,application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) handleFileSelected(file)
            e.target.value = ''
          }}
        />
        <div className={styles.tabContent}>
          {statusMessage && (
            <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
              {statusMessage}
            </div>
          )}
          {errorMessage && (
            <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              {errorMessage}
            </div>
          )}

          {/* Local Folder Auto-Backup */}
          <div className={styles.section}>
            <span className="inline-flex items-center gap-2">
              <span className={styles.sectionLabel}>本地文件夹自动备份</span>
              {!hasPro && <ProBadge />}
            </span>
            <span className={styles.sectionDescription}>
              绑定电脑上的任意文件夹（如 iCloud / OneDrive
              同步目录）后，每次完成章节、句子或文章练习都会静默更新备份，清空浏览器也能找回进度。
            </span>
            {!hasPro ? (
              <ProInlineNotice
                compact
                title="本地文件夹静默自动备份为 PRO 专享"
                description="你仍可免费使用下方「导出 / 导入全量备份」手动保存数据。"
              />
            ) : !folderSupported ? (
              <p className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
                当前浏览器不支持直接写入本地文件夹，推荐使用新版 Chrome / Edge，或使用下方「导出全量备份」手动保存。
              </p>
            ) : folderInfo ? (
              <div className="space-y-2.5 rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-900/50">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-zinc-900 dark:text-zinc-100">已绑定：{folderInfo.name}</span>
                  {folderInfo.lastSavedAt && (
                    <span className="font-mono text-[11px] text-zinc-400">
                      {new Date(folderInfo.lastSavedAt).toLocaleString('zh-CN', { hour12: false })}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleSyncFolder}
                    className="my-btn-primary h-8 px-3 text-xs disabled:opacity-40"
                  >
                    立即备份
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleDisconnectFolder}
                    className="inline-flex h-8 items-center rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                  >
                    断开绑定
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" disabled={isBusy} onClick={handlePickFolder} className="my-btn-primary mt-1 disabled:opacity-40">
                选择自动备份文件夹
              </button>
            )}
          </div>

          {/* Full Multi-DB Export */}
          <div className={styles.section}>
            <span className={styles.sectionLabel}>全量备份导出</span>
            <span className={styles.sectionDescription}>
              打包导出全部 6 个本地数据库（单词记录、生词本、熟词本、自定义词库、句子与文章记录）为单一压缩文件 <code>.json.gz</code>。
            </span>
            <button className="my-btn-primary mt-1 disabled:opacity-40" type="button" onClick={handleExportFull} disabled={isBusy}>
              导出全量备份
            </button>
          </div>

          {/* Merge / Replace Import + Undo */}
          <div className={styles.section}>
            <span className={styles.sectionLabel}>智能合并导入与撤销</span>
            <span className={styles.sectionDescription}>
              推荐使用<strong>合并导入</strong>，自动按唯一键去重并保留现有进度；同时也兼容旧版 <code>.gz</code> 备份文件。
            </span>
            <div className="mt-1 flex flex-wrap gap-2">
              <button className="my-btn-primary disabled:opacity-40" type="button" onClick={() => triggerImport('merge')} disabled={isBusy}>
                合并导入（推荐）
              </button>
              <button
                className="inline-flex h-9 items-center rounded-lg border border-rose-200 bg-white px-3.5 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:border-rose-500/30 dark:bg-zinc-900 dark:text-rose-400"
                type="button"
                onClick={() => triggerImport('replace')}
                disabled={isBusy}
              >
                覆盖导入
              </button>
              {canUndo && (
                <button
                  className="inline-flex h-9 items-center rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                  type="button"
                  onClick={handleUndo}
                  disabled={isBusy}
                >
                  撤销上次导入
                </button>
              )}
            </div>
          </div>
        </div>
      </ScrollArea.Viewport>
      <ScrollArea.Scrollbar className="flex touch-none select-none bg-transparent" orientation="vertical"></ScrollArea.Scrollbar>
    </ScrollArea.Root>
  )
}
