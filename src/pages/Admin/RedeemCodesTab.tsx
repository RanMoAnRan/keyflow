import { Button } from '@/components/ui/button'
import {
  type AdminPlanItem,
  type AdminRedeemCodeItem,
  deleteAdminRedeemCodes,
  downloadCsv,
  generateAdminRedeemCodes,
  revokeAdminRedeemCodes,
} from '@/utils/adminApi'
import { formatDateTime } from '@/utils/supabaseAuth'
import { useEffect, useState } from 'react'
import IconCopy from '~icons/tabler/copy'
import IconDownload from '~icons/tabler/download'
import IconPlus from '~icons/tabler/plus'
import IconSearch from '~icons/tabler/search'
import IconTrash from '~icons/tabler/trash'

type Props = {
  plans: AdminPlanItem[]
  items: AdminRedeemCodeItem[]
  counts: { unused: number; used: number; revoked: number }
  redeemTableMissing: boolean
  statusFilter: 'all' | 'unused' | 'used' | 'revoked'
  search: string
  onStatusFilterChange: (val: 'all' | 'unused' | 'used' | 'revoked') => void
  onSearchChange: (val: string) => void
  onSubmitSearch: () => void
  onReload: () => Promise<void>
  onNotify: (type: 'success' | 'error', text: string) => void
}

const STATUS_BADGE: Record<string, string> = {
  unused: 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  used: 'bg-zinc-200/80 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400',
  revoked: 'bg-rose-500/10 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
}

const STATUS_LABEL: Record<string, string> = {
  unused: '未使用',
  used: '已兑换',
  revoked: '已作废',
}

export default function RedeemCodesTab({
  plans,
  items,
  counts,
  redeemTableMissing,
  statusFilter,
  search,
  onStatusFilterChange,
  onSearchChange,
  onSubmitSearch,
  onReload,
  onNotify,
}: Props) {
  const [planId, setPlanId] = useState('')
  const [count, setCount] = useState('10')
  const [batchLabel, setBatchLabel] = useState('')
  const [expiresAt, setExpiresAt] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [latestCodes, setLatestCodes] = useState<string[]>([])

  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [isBusy, setIsBusy] = useState(false)

  useEffect(() => {
    if (!planId && plans.length > 0) {
      setPlanId(plans[0].id)
    }
  }, [planId, plans])

  useEffect(() => {
    setSelectedIds((prev) => prev.filter((id) => items.some((i) => i.id === id)))
  }, [items])

  const allSelected = items.length > 0 && selectedIds.length === items.length

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      onNotify('success', label)
    } catch {
      onNotify('error', '复制失败，请手动选中复制。')
    }
  }

  const handleGenerate = async () => {
    if (!planId) {
      onNotify('error', '请先选择关联套餐。')
      return
    }
    const n = Math.floor(Number(count))
    if (!Number.isInteger(n) || n < 1 || n > 200) {
      onNotify('error', '单次生成数量必须为 1–200。')
      return
    }
    setIsGenerating(true)
    try {
      const res = await generateAdminRedeemCodes({
        planId,
        count: n,
        batchLabel: batchLabel.trim() || undefined,
        expiresAt: expiresAt ? new Date(`${expiresAt}T23:59:59+08:00`).toISOString() : undefined,
      })
      setLatestCodes(res.codes)
      setBatchLabel('')
      onNotify('success', `已生成 ${res.count} 个「${res.planName}（${res.durationDays} 天）」兑换码。`)
      await onReload()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : '生成兑换码失败。')
    } finally {
      setIsGenerating(false)
    }
  }

  const handleRevoke = async (ids: string[]) => {
    if (ids.length === 0) return
    if (!window.confirm(`确定作废选中的 ${ids.length} 条兑换码吗？（仅作废未使用状态的兑换码）`)) return
    setIsBusy(true)
    try {
      const res = await revokeAdminRedeemCodes(ids)
      onNotify('success', `已作废 ${res.revokedCount} 条未使用兑换码。`)
      setSelectedIds([])
      await onReload()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : '作废兑换码失败。')
    } finally {
      setIsBusy(false)
    }
  }

  const handleDelete = async (ids: string[]) => {
    if (ids.length === 0) return
    if (!window.confirm(`确定永久删除选中的 ${ids.length} 条兑换码记录吗？`)) return
    setIsBusy(true)
    try {
      const res = await deleteAdminRedeemCodes(ids)
      onNotify('success', `已删除 ${res.deletedCount} 条兑换码记录。`)
      setSelectedIds([])
      await onReload()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : '删除兑换码失败。')
    } finally {
      setIsBusy(false)
    }
  }

  const handleExportCsv = () => {
    downloadCsv(
      `keyflow-redeem-codes-${new Date().toISOString().slice(0, 10)}.csv`,
      ['兑换码', '套餐', '时长(天)', '状态', '批次', '兑换用户', '兑换时间', '过期时间', '创建时间'],
      items.map((r) => [
        r.code,
        r.planName,
        r.durationDays,
        STATUS_LABEL[r.status] ?? r.status,
        r.batchLabel,
        r.redeemedByEmail,
        r.redeemedAt ? formatDateTime(r.redeemedAt) : '',
        r.expiresAt ? formatDateTime(r.expiresAt) : '',
        formatDateTime(r.createdAt),
      ]),
    )
  }

  return (
    <div className="space-y-5">
      {redeemTableMissing && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
          尚未执行 <span className="font-mono">supabase/migrations/007_redeem_codes_and_store_links.sql</span>
          ，请先在 Supabase SQL Editor 运行该迁移脚本后再生成兑换码。
        </div>
      )}

      {/* Batch Generator */}
      <section className="rounded-xl border border-[var(--kf-border)] bg-white p-5 dark:bg-zinc-950">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">批量生成兑换码</h2>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              生成后可直接一键复制每行一个，粘贴到爱发电 / 面包多 / 闲鱼等平台的「自动发货」库存中。
            </p>
          </div>
          <div className="flex items-center gap-3 font-mono text-[11px] text-zinc-500">
            <span>未使用 {counts.unused}</span>
            <span>已兑换 {counts.used}</span>
            <span>已作废 {counts.revoked}</span>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-[11px] text-zinc-500">关联套餐</label>
            <select
              value={planId}
              onChange={(e) => setPlanId(e.target.value)}
              className="h-9 w-full rounded-lg border border-[var(--kf-border)] bg-zinc-50/50 px-2.5 text-xs dark:bg-zinc-900"
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}（{p.durationDays} 天 / ¥{p.priceCny}）
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-zinc-500">生成数量（1–200）</label>
            <div className="flex gap-1.5">
              <input
                type="number"
                min={1}
                max={200}
                value={count}
                onChange={(e) => setCount(e.target.value)}
                className="h-9 w-full rounded-lg border border-[var(--kf-border)] bg-zinc-50/50 px-3 font-mono text-xs dark:bg-zinc-900"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-zinc-500">批次备注（可选）</label>
            <input
              value={batchLabel}
              onChange={(e) => setBatchLabel(e.target.value)}
              placeholder="如：爱发电-12月月卡"
              className="h-9 w-full rounded-lg border border-[var(--kf-border)] bg-zinc-50/50 px-3 text-xs dark:bg-zinc-900"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-zinc-500">码有效期至（可选）</label>
            <input
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="h-9 w-full rounded-lg border border-[var(--kf-border)] bg-zinc-50/50 px-3 font-mono text-xs dark:bg-zinc-900"
            />
          </div>
          <div className="flex items-end">
            <Button
              className="h-9 w-full"
              disabled={isGenerating || redeemTableMissing || plans.length === 0}
              onClick={() => void handleGenerate()}
            >
              <IconPlus className="mr-1.5 h-3.5 w-3.5" />
              {isGenerating ? '生成中...' : '生成兑换码'}
            </Button>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
          <span>快捷数量：</span>
          {['1', '10', '20', '50', '100'].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setCount(n)}
              className={`rounded border px-2 py-0.5 font-mono transition-colors ${
                count === n
                  ? 'border-orange-500 bg-orange-500/10 text-orange-700 dark:text-orange-300'
                  : 'border-[var(--kf-border)] hover:border-zinc-400'
              }`}
            >
              {n}
            </button>
          ))}
        </div>

        {latestCodes.length > 0 && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/20">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                本次已生成 {latestCodes.length} 个兑换码（每行一个，可直接贴入自动发货）：
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => void copyText(latestCodes.join('\n'), `已复制 ${latestCodes.length} 个兑换码。`)}
                >
                  <IconCopy className="mr-1 h-3.5 w-3.5" />
                  复制全部
                </Button>
                <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setLatestCodes([])}>
                  收起
                </Button>
              </div>
            </div>
            <textarea
              readOnly
              value={latestCodes.join('\n')}
              rows={Math.min(8, Math.max(3, latestCodes.length))}
              className="w-full rounded-lg border border-emerald-200 bg-white p-2.5 font-mono text-xs text-zinc-900 dark:border-emerald-900 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
        )}
      </section>

      {/* Filter & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', '全部'],
              ['unused', `未使用 (${counts.unused})`],
              ['used', `已兑换 (${counts.used})`],
              ['revoked', `已作废 (${counts.revoked})`],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => onStatusFilterChange(val)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === val
                  ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950'
                  : 'border-[var(--kf-border)] bg-white text-zinc-600 hover:text-zinc-950 dark:bg-zinc-950 dark:text-zinc-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedIds.length > 0 && (
            <>
              <Button size="sm" variant="outline" className="h-8 text-xs" disabled={isBusy} onClick={() => void handleRevoke(selectedIds)}>
                批量作废 ({selectedIds.length})
              </Button>
              <Button
                size="sm"
                variant="destructive"
                className="h-8 text-xs"
                disabled={isBusy}
                onClick={() => void handleDelete(selectedIds)}
              >
                <IconTrash className="mr-1 h-3.5 w-3.5" />
                删除
              </Button>
            </>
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
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="搜兑换码 / 批次 / 邮箱"
                className="h-8 w-48 rounded-lg border border-[var(--kf-border)] bg-white pl-8 pr-3 text-xs dark:bg-zinc-950"
              />
            </div>
            <Button type="submit" size="sm" variant="outline" className="h-8 text-xs">
              搜索
            </Button>
          </form>
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={handleExportCsv} disabled={items.length === 0}>
            <IconDownload className="mr-1 h-3.5 w-3.5" />
            导出 CSV
          </Button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-[var(--kf-border)] bg-white dark:bg-zinc-950">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--kf-border)] bg-zinc-50/70 text-zinc-500 dark:bg-zinc-900/40 dark:text-zinc-400">
            <tr>
              <th className="w-10 px-4 py-3">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={() => setSelectedIds(allSelected ? [] : items.map((i) => i.id))}
                  aria-label="全选兑换码"
                />
              </th>
              <th className="px-4 py-3 font-medium">兑换码</th>
              <th className="px-4 py-3 font-medium">套餐 / 时长</th>
              <th className="px-4 py-3 font-medium">批次</th>
              <th className="px-4 py-3 font-medium">状态</th>
              <th className="px-4 py-3 font-medium">兑换信息</th>
              <th className="px-4 py-3 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--kf-border)]">
            {items.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-zinc-400">
                  {redeemTableMissing ? '请先执行 007 迁移脚本创建 redeem_codes 表' : '暂无兑换码记录'}
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-900/30">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(item.id)}
                      onChange={() =>
                        setSelectedIds((prev) => (prev.includes(item.id) ? prev.filter((x) => x !== item.id) : [...prev, item.id]))
                      }
                      aria-label={`选择兑换码 ${item.code}`}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-zinc-900 dark:text-zinc-100">
                      <span>{item.code}</span>
                      <button
                        type="button"
                        onClick={() => void copyText(item.code, `已复制兑换码 ${item.code}`)}
                        title="复制兑换码"
                        className="text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                      >
                        <IconCopy className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-zinc-700 dark:text-zinc-300">
                    {item.planName} <span className="font-mono text-[10px] text-zinc-400">· {item.durationDays} 天</span>
                  </td>
                  <td className="px-4 py-3 text-[11px] text-zinc-500">{item.batchLabel || '—'}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded px-1.5 py-0.5 text-[11px] font-medium ${
                        STATUS_BADGE[item.status] ?? STATUS_BADGE.used
                      }`}
                    >
                      {STATUS_LABEL[item.status] ?? item.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[11px] text-zinc-500">
                    {item.status === 'used' ? (
                      <div>
                        <div className="font-mono text-zinc-700 dark:text-zinc-300">{item.redeemedByEmail || item.redeemedBy}</div>
                        <div className="font-mono text-[10px] text-zinc-400">{formatDateTime(item.redeemedAt)}</div>
                      </div>
                    ) : item.expiresAt ? (
                      <span className="font-mono text-[10px]">过期：{formatDateTime(item.expiresAt)}</span>
                    ) : (
                      '长期有效'
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      {item.status === 'unused' && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-[11px] text-amber-700 hover:bg-amber-50 dark:text-amber-400"
                          disabled={isBusy}
                          onClick={() => void handleRevoke([item.id])}
                        >
                          作废
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-[11px] text-rose-600 hover:bg-rose-50 dark:text-rose-400"
                        disabled={isBusy}
                        onClick={() => void handleDelete([item.id])}
                      >
                        <IconTrash className="h-3.5 w-3.5" />
                      </Button>
                    </div>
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
