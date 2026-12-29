import { ORDER_STATUS_BADGE } from './shared'
import { Button } from '@/components/ui/button'
import { type AdminOrderItem, deleteAdminOrders, downloadCsv, updateAdminOrderStatus } from '@/utils/adminApi'
import { formatOrderStatusLabel } from '@/utils/paymentApi'
import { formatDate, formatDateTime } from '@/utils/supabaseAuth'
import { useEffect, useState } from 'react'
import IconDownload from '~icons/tabler/download'
import IconSearch from '~icons/tabler/search'
import IconTrash from '~icons/tabler/trash'

type Props = {
  orders: AdminOrderItem[]
  total: number
  orderSearch: string
  orderStatusFilter: 'all' | 'pending' | 'paid' | 'closed' | 'failed'
  mockOnly: boolean
  onSearchChange: (val: string) => void
  onStatusFilterChange: (val: 'all' | 'pending' | 'paid' | 'closed' | 'failed') => void
  onMockOnlyChange: (val: boolean) => void
  onSubmitSearch: () => void
  onReload: () => Promise<void>
  onNotify: (type: 'success' | 'error', text: string) => void
}

export default function OrdersTab({
  orders,
  total,
  orderSearch,
  orderStatusFilter,
  mockOnly,
  onSearchChange,
  onStatusFilterChange,
  onMockOnlyChange,
  onSubmitSearch,
  onReload,
  onNotify,
}: Props) {
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [busyKey, setBusyKey] = useState<string | null>(null)

  useEffect(() => {
    setSelectedIds((prev) => prev.filter((id) => orders.some((o) => o.id === id)))
  }, [orders])

  const allSelected = orders.length > 0 && selectedIds.length === orders.length

  const toggleAll = () => {
    setSelectedIds(allSelected ? [] : orders.map((o) => o.id))
  }

  const toggleOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
  }

  const handleOrderAction = async (order: AdminOrderItem, targetStatus: 'paid' | 'closed') => {
    const tip =
      targetStatus === 'paid'
        ? `确定手动补单 ${order.orderNo}（¥${order.amount}）并立即为 ${order.userEmail} 发放会员权益吗？`
        : `确定关闭待支付订单 ${order.orderNo} 吗？`
    if (!window.confirm(tip)) return
    setBusyKey(`order:${order.orderNo}`)
    try {
      await updateAdminOrderStatus({
        orderNo: order.orderNo,
        targetStatus,
        reason: targetStatus === 'paid' ? '后台手动补单' : '后台手动关闭',
      })
      onNotify('success', targetStatus === 'paid' ? `订单 ${order.orderNo} 已补单并开通权益。` : `订单 ${order.orderNo} 已关闭。`)
      await onReload()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : '操作订单失败。')
    } finally {
      setBusyKey(null)
    }
  }

  const handleDeleteOrders = async (ids: string[]) => {
    if (ids.length === 0) return
    if (!window.confirm(`确定永久删除选中的 ${ids.length} 笔订单及其关联的支付事件记录吗？此操作不可撤销。`)) return
    setBusyKey('delete')
    try {
      const res = await deleteAdminOrders(ids)
      onNotify('success', `已删除 ${res.deletedOrders} 笔订单与 ${res.deletedEvents} 条支付回调事件。`)
      setSelectedIds([])
      await onReload()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : '删除订单失败。')
    } finally {
      setBusyKey(null)
    }
  }

  const handleExportCsv = () => {
    downloadCsv(
      `keyflow-orders-${new Date().toISOString().slice(0, 10)}.csv`,
      ['订单号', '用户邮箱', '套餐', '渠道', '金额(元)', '状态', '是否模拟单', '渠道流水号', '创建时间', '支付时间'],
      orders.map((o) => [
        o.orderNo,
        o.userEmail,
        o.planName,
        o.channel,
        o.amount,
        formatOrderStatusLabel(o.status),
        o.isMock ? 'MOCK' : '正式',
        o.providerTxnId ?? '',
        formatDateTime(o.createdAt),
        o.paidAt ? formatDateTime(o.paidAt) : '',
      ]),
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', '全部'],
              ['pending', '待支付'],
              ['paid', '已支付'],
              ['closed', '已关闭'],
              ['failed', '失败'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => onStatusFilterChange(val)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                orderStatusFilter === val
                  ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950'
                  : 'border-[var(--kf-border)] bg-white text-zinc-600 hover:text-zinc-950 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onMockOnlyChange(!mockOnly)}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              mockOnly
                ? 'border-violet-600 bg-violet-600 text-white'
                : 'border-[var(--kf-border)] bg-white text-violet-700 hover:border-violet-400 dark:bg-zinc-950 dark:text-violet-300'
            }`}
          >
            仅看模拟单 (MOCK)
          </button>
          <span className="ml-2 font-mono text-xs text-zinc-400">共 {total} 笔</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedIds.length > 0 && (
            <Button
              size="sm"
              variant="destructive"
              className="h-8 text-xs"
              disabled={busyKey === 'delete'}
              onClick={() => void handleDeleteOrders(selectedIds)}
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
                value={orderSearch}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="搜索订单号 / 邮箱"
                className="h-8 w-48 rounded-lg border border-[var(--kf-border)] bg-white pl-8 pr-3 text-xs text-zinc-900 outline-none focus:border-orange-500 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
            <Button type="submit" size="sm" variant="outline" className="h-8 text-xs">
              搜索
            </Button>
          </form>
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={handleExportCsv} disabled={orders.length === 0}>
            <IconDownload className="mr-1 h-3.5 w-3.5" />
            导出 CSV
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[var(--kf-border)] bg-white dark:bg-zinc-950">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--kf-border)] bg-zinc-50/70 text-zinc-500 dark:bg-zinc-900/40 dark:text-zinc-400">
            <tr>
              <th className="w-10 px-4 py-3">
                <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="全选订单" />
              </th>
              <th className="px-4 py-3 font-medium">订单号</th>
              <th className="px-4 py-3 font-medium">用户</th>
              <th className="px-4 py-3 font-medium">套餐 / 渠道</th>
              <th className="px-4 py-3 font-medium">金额</th>
              <th className="px-4 py-3 font-medium">状态</th>
              <th className="px-4 py-3 font-medium">创建时间</th>
              <th className="px-4 py-3 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--kf-border)]">
            {orders.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-zinc-400">
                  暂无订单记录
                </td>
              </tr>
            ) : (
              orders.map((o) => (
                <tr key={o.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-900/30">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(o.id)}
                      onChange={() => toggleOne(o.id)}
                      aria-label={`选择订单 ${o.orderNo}`}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5 font-mono text-[11px] font-medium text-zinc-900 dark:text-zinc-100">
                      <span>{o.orderNo}</span>
                      {o.isMock && (
                        <span className="rounded bg-violet-500/10 px-1 py-px text-[9px] font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                          MOCK
                        </span>
                      )}
                    </div>
                    {o.providerTxnId && <div className="font-mono text-[10px] text-zinc-400">{o.providerTxnId}</div>}
                  </td>
                  <td className="px-4 py-3 text-zinc-900 dark:text-zinc-100">{o.userEmail || o.userId}</td>
                  <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300">
                    {o.planName} <span className="font-mono text-[10px] text-zinc-400">· {o.channel}</span>
                  </td>
                  <td className="px-4 py-3 font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">¥{o.amount}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded px-1.5 py-0.5 text-[11px] font-medium ${
                        ORDER_STATUS_BADGE[o.status] ?? ORDER_STATUS_BADGE.closed
                      }`}
                    >
                      {formatOrderStatusLabel(o.status)}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-zinc-500">
                    <div>{formatDateTime(o.createdAt)}</div>
                    {o.paidAt && <div className="text-[10px] text-zinc-400">付于 {formatDate(o.paidAt)}</div>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      {(o.status === 'pending' || o.status === 'failed') && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[11px]"
                            disabled={busyKey === `order:${o.orderNo}`}
                            onClick={() => void handleOrderAction(o, 'paid')}
                          >
                            补单
                          </Button>
                          {o.status === 'pending' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-[11px] text-zinc-500"
                              disabled={busyKey === `order:${o.orderNo}`}
                              onClick={() => void handleOrderAction(o, 'closed')}
                            >
                              关闭
                            </Button>
                          )}
                        </>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-[11px] text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/10"
                        disabled={busyKey === 'delete'}
                        title="删除订单"
                        onClick={() => void handleDeleteOrders([o.id])}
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
