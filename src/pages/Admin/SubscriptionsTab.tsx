import { SUB_SOURCE_LABELS } from './shared'
import { Button } from '@/components/ui/button'
import { type AdminSubscriptionItem, deleteAdminSubscriptions } from '@/utils/adminApi'
import { formatDateTime } from '@/utils/supabaseAuth'
import { useEffect, useState } from 'react'
import IconSearch from '~icons/tabler/search'
import IconTrash from '~icons/tabler/trash'

type Props = {
  items: AdminSubscriptionItem[]
  total: number
  search: string
  statusFilter: 'all' | 'active' | 'expired' | 'revoked'
  onSearchChange: (val: string) => void
  onStatusFilterChange: (val: 'all' | 'active' | 'expired' | 'revoked') => void
  onSubmitSearch: () => void
  onReload: () => Promise<void>
  onNotify: (type: 'success' | 'error', text: string) => void
}

export default function SubscriptionsTab({
  items,
  total,
  search,
  statusFilter,
  onSearchChange,
  onStatusFilterChange,
  onSubmitSearch,
  onReload,
  onNotify,
}: Props) {
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [isDeleting, setIsDeleting] = useState(false)

  useEffect(() => {
    setSelectedIds((prev) => prev.filter((id) => items.some((s) => s.id === id)))
  }, [items])

  const allSelected = items.length > 0 && selectedIds.length === items.length

  const toggleAll = () => {
    setSelectedIds(allSelected ? [] : items.map((s) => s.id))
  }

  const toggleOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
  }

  const handleDelete = async (ids: string[]) => {
    if (ids.length === 0) return
    if (!window.confirm(`确定永久删除选中的 ${ids.length} 条订阅记录吗？此操作不可撤销。`)) return
    setIsDeleting(true)
    try {
      const res = await deleteAdminSubscriptions(ids)
      onNotify('success', `已删除 ${res.deletedSubscriptions} 条订阅记录。`)
      setSelectedIds([])
      await onReload()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : '删除订阅记录失败。')
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', '全部'],
              ['active', '生效中'],
              ['expired', '已过期'],
              ['revoked', '已回收'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => onStatusFilterChange(val)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === val
                  ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950'
                  : 'border-[var(--kf-border)] bg-white text-zinc-600 hover:text-zinc-950 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              {label}
            </button>
          ))}
          <span className="ml-2 font-mono text-xs text-zinc-400">共 {total} 条</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedIds.length > 0 && (
            <Button
              size="sm"
              variant="destructive"
              className="h-8 text-xs"
              disabled={isDeleting}
              onClick={() => void handleDelete(selectedIds)}
            >
              <IconTrash className="mr-1 h-3.5 w-3.5" />
              批量删除 ({selectedIds.length})
            </Button>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              onSubmitSearch()
            }}
            className="flex items-center gap-2"
          >
            <div className="relative">
              <IconSearch className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="搜索用户 / 来源"
                className="h-8 w-48 rounded-lg border border-[var(--kf-border)] bg-white pl-8 pr-3 text-xs text-zinc-900 outline-none focus:border-orange-500 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
            <Button type="submit" size="sm" variant="outline" className="h-8 text-xs">
              搜索
            </Button>
          </form>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[var(--kf-border)] bg-white dark:bg-zinc-950">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--kf-border)] bg-zinc-50/70 text-zinc-500 dark:bg-zinc-900/40 dark:text-zinc-400">
            <tr>
              <th className="w-10 px-4 py-3">
                <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="全选订阅" />
              </th>
              <th className="px-4 py-3 font-medium">用户</th>
              <th className="px-4 py-3 font-medium">套餐 / 来源</th>
              <th className="px-4 py-3 font-medium">状态</th>
              <th className="px-4 py-3 font-medium">开始时间</th>
              <th className="px-4 py-3 font-medium">到期时间</th>
              <th className="px-4 py-3 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--kf-border)]">
            {items.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-zinc-400">
                  暂无订阅记录
                </td>
              </tr>
            ) : (
              items.map((sub) => (
                <tr key={sub.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-900/30">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(sub.id)}
                      onChange={() => toggleOne(sub.id)}
                      aria-label={`选择订阅 ${sub.id}`}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-zinc-900 dark:text-zinc-100">{sub.userNickname || sub.userEmail}</div>
                    <div className="font-mono text-[11px] text-zinc-500">{sub.userEmail}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-zinc-900 dark:text-zinc-100">{sub.planName}</div>
                    <div className="font-mono text-[10px] text-zinc-400">{SUB_SOURCE_LABELS[sub.source] ?? sub.source}</div>
                  </td>
                  <td className="px-4 py-3">
                    {sub.isCurrentlyActive ? (
                      <span className="inline-flex rounded bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                        生效中
                      </span>
                    ) : sub.status === 'revoked' ? (
                      <span className="inline-flex rounded bg-rose-500/10 px-1.5 py-0.5 text-[11px] font-medium text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                        已回收
                      </span>
                    ) : (
                      <span className="inline-flex rounded bg-zinc-200/80 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                        已过期
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-zinc-500">{formatDateTime(sub.startAt)}</td>
                  <td className="px-4 py-3 font-mono text-[11px] text-zinc-700 dark:text-zinc-300">{formatDateTime(sub.endAt)}</td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-[11px] text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/10"
                      disabled={isDeleting}
                      onClick={() => void handleDelete([sub.id])}
                    >
                      <IconTrash className="mr-1 h-3.5 w-3.5" />
                      删除
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
