import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { type AdminCleanupPreview, type AdminCleanupScope, runAdminCleanup } from '@/utils/adminApi'
import { useState } from 'react'
import IconAlertTriangle from '~icons/tabler/alert-triangle'
import IconTrash from '~icons/tabler/trash'

type Props = {
  preview: AdminCleanupPreview | null
  onUpdated: (preview: AdminCleanupPreview) => void
  onReloadOverview: () => Promise<void>
  onNotify: (type: 'success' | 'error', text: string) => void
}

export default function CleanupTab({ preview, onUpdated, onReloadOverview, onNotify }: Props) {
  const [includeMockSubs, setIncludeMockSubs] = useState(true)
  const [busyScope, setBusyScope] = useState<AdminCleanupScope | null>(null)
  const [showNuclearDialog, setShowNuclearDialog] = useState(false)
  const [confirmText, setConfirmText] = useState('')

  const executeCleanup = async (scope: AdminCleanupScope, label: string, extra?: { confirmText?: string }) => {
    if (scope !== 'all_business_test_data') {
      if (!window.confirm(`确定执行「${label}」吗？删除后无法恢复。`)) return
    }
    setBusyScope(scope)
    try {
      const res = await runAdminCleanup({
        scope,
        includeMockSubscriptions: includeMockSubs,
        confirmText: extra?.confirmText,
      })
      onUpdated(res.preview)
      const parts: string[] = []
      if (res.deleted.orders > 0) parts.push(`订单 ${res.deleted.orders} 笔`)
      if (res.deleted.paymentEvents > 0) parts.push(`支付事件 ${res.deleted.paymentEvents} 条`)
      if (res.deleted.subscriptions > 0) parts.push(`订阅 ${res.deleted.subscriptions} 条`)
      if (res.deleted.auditLogs > 0) parts.push(`日志 ${res.deleted.auditLogs} 条`)
      onNotify('success', `「${label}」已完成：${parts.length > 0 ? `共清理 ${parts.join('、')}` : '无需要清理的数据'}。`)
      if (scope === 'all_business_test_data') {
        setShowNuclearDialog(false)
        setConfirmText('')
      }
      await onReloadOverview()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : '数据清理失败。')
    } finally {
      setBusyScope(null)
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[var(--kf-border)] bg-zinc-50/70 p-4 text-xs text-zinc-600 dark:bg-zinc-900/40 dark:text-zinc-400">
        所有清理操作均在服务端按外键安全顺序执行，不会误删正式用户账号或套餐配置；每次清理都会自动记录审计日志（清空审计日志本身除外）。
      </div>

      {/* Live Inventory */}
      <div className="grid gap-3 sm:grid-cols-4">
        <SummaryChip label="当前订单总数" value={preview?.totalOrders ?? 0} />
        <SummaryChip label="当前支付事件" value={preview?.totalPaymentEvents ?? 0} />
        <SummaryChip label="当前订阅总数" value={preview?.totalSubscriptions ?? 0} />
        <SummaryChip label="当前审计日志" value={preview?.totalAuditLogs ?? 0} />
      </div>

      {/* Scoped Cleanup Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        <CleanupCard
          title="清理失败 / 已关闭订单"
          description="删除 status 为 failed 或 closed 的废单及其关联支付事件，不影响已支付正式订单。"
          countLabel={`${preview?.failedAndClosedOrders ?? 0} 笔`}
          disabled={!preview || preview.failedAndClosedOrders === 0 || busyScope !== null}
          loading={busyScope === 'failed_closed_orders'}
          onClick={() => void executeCleanup('failed_closed_orders', '清理失败/已关闭订单')}
        />

        <CleanupCard
          title="清理超时未支付订单"
          description="删除创建超过 30 分钟仍处于 pending 状态的过期订单。"
          countLabel={`${preview?.expiredPendingOrders ?? 0} 笔`}
          disabled={!preview || preview.expiredPendingOrders === 0 || busyScope !== null}
          loading={busyScope === 'expired_pending_orders'}
          onClick={() => void executeCleanup('expired_pending_orders', '清理超时未支付订单')}
        />

        <div className="flex flex-col justify-between rounded-xl border border-violet-200 bg-white p-5 dark:border-violet-900/60 dark:bg-zinc-950">
          <div>
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">清理模拟测试支付数据 (MOCK)</h3>
              <span className="shrink-0 rounded bg-violet-500/10 px-2 py-0.5 font-mono text-xs font-semibold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                {preview?.mockOrders ?? 0} 笔模拟单
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              精准识别流水号以 <code className="rounded bg-zinc-100 px-1 py-0.5 font-mono dark:bg-zinc-800">MOCK_</code>{' '}
              开头的测试支付事件（当前 {preview?.mockPaymentEvents ?? 0} 条）与对应订单。
            </p>
            <label className="mt-3 flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
              <input type="checkbox" checked={includeMockSubs} onChange={(e) => setIncludeMockSubs(e.target.checked)} />
              同步清理关联的模拟订阅（{preview?.mockLinkedSubscriptions ?? 0} 条）
            </label>
          </div>
          <div className="mt-4 flex justify-end">
            <Button
              size="sm"
              disabled={!preview || (preview.mockOrders === 0 && preview.mockPaymentEvents === 0) || busyScope !== null}
              onClick={() => void executeCleanup('mock_payment_data', '清理模拟测试支付数据 (MOCK)')}
            >
              <IconTrash className="mr-1.5 h-3.5 w-3.5" />
              {busyScope === 'mock_payment_data' ? '清理中...' : '一键清理模拟数据'}
            </Button>
          </div>
        </div>

        <CleanupCard
          title="清理已过期 / 已回收订阅"
          description="删除已到期或状态为 revoked 的历史订阅记录，保留当前生效中的 PRO 会员。"
          countLabel={`${preview?.inactiveSubscriptions ?? 0} 条`}
          disabled={!preview || preview.inactiveSubscriptions === 0 || busyScope !== null}
          loading={busyScope === 'inactive_subscriptions'}
          onClick={() => void executeCleanup('inactive_subscriptions', '清理已过期/已回收订阅')}
        />

        <CleanupCard
          title="清空审计操作日志"
          description="删除 admin_audit_logs 中的历史后台操作记录（建议仅在测试上线前执行）。"
          countLabel={`${preview?.totalAuditLogs ?? 0} 条`}
          disabled={!preview || preview.totalAuditLogs === 0 || busyScope !== null}
          loading={busyScope === 'audit_logs'}
          onClick={() => void executeCleanup('audit_logs', '清空审计操作日志')}
        />
      </div>

      {/* Danger Zone */}
      <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-5 dark:border-rose-900/60 dark:bg-rose-950/20">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400">
              <IconAlertTriangle className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-rose-900 dark:text-rose-200">危险区：一键清空全部业务测试流水</h3>
              <p className="mt-1 text-xs leading-relaxed text-rose-700/90 dark:text-rose-300/80">
                正式上线前初始化使用：会一次性清空 <strong>orders / payment_events / subscriptions / user_daily_plan / share_tokens</strong>{' '}
                的全部记录；<strong>保留</strong>所有用户账号（profiles / auth.users）与套餐定价（plans）。
              </p>
            </div>
          </div>
          <Button
            variant="destructive"
            size="sm"
            disabled={busyScope !== null}
            onClick={() => {
              setConfirmText('')
              setShowNuclearDialog(true)
            }}
          >
            清空全部业务流水
          </Button>
        </div>
      </div>

      <Dialog open={showNuclearDialog} onOpenChange={(open) => !open && setShowNuclearDialog(false)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-rose-600 dark:text-rose-400">确认清空全部业务测试流水</DialogTitle>
            <DialogDescription>
              即将永久删除 {preview?.totalOrders ?? 0} 笔订单、{preview?.totalPaymentEvents ?? 0} 条支付事件和{' '}
              {preview?.totalSubscriptions ?? 0} 条订阅记录。用户账号和套餐配置会保留。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <label className="block text-xs text-zinc-600 dark:text-zinc-300">
              请输入 <code className="rounded bg-rose-100 px-1.5 py-0.5 font-mono font-bold text-rose-700">DELETE</code> 以确认：
            </label>
            <input
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="DELETE"
              className="h-9 w-full rounded-lg border border-rose-300 bg-white px-3 font-mono text-sm outline-none focus:border-rose-500 dark:border-rose-900 dark:bg-zinc-950"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowNuclearDialog(false)}>
              取消
            </Button>
            <Button
              variant="destructive"
              disabled={confirmText.trim() !== 'DELETE' || busyScope === 'all_business_test_data'}
              onClick={() => void executeCleanup('all_business_test_data', '清空全部业务测试流水', { confirmText: confirmText.trim() })}
            >
              {busyScope === 'all_business_test_data' ? '清空中...' : '确认清空'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function SummaryChip({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-[var(--kf-border)] bg-white px-3.5 py-2.5 dark:bg-zinc-950">
      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">{label}</div>
      <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-zinc-950 dark:text-zinc-50">{value}</div>
    </div>
  )
}

function CleanupCard({
  title,
  description,
  countLabel,
  disabled,
  loading,
  onClick,
}: {
  title: string
  description: string
  countLabel: string
  disabled: boolean
  loading: boolean
  onClick: () => void
}) {
  return (
    <div className="flex flex-col justify-between rounded-xl border border-[var(--kf-border)] bg-white p-5 dark:bg-zinc-950">
      <div>
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">{title}</h3>
          <span className="shrink-0 rounded bg-zinc-100 px-2 py-0.5 font-mono text-xs font-medium text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
            {countLabel}
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{description}</p>
      </div>
      <div className="mt-4 flex justify-end">
        <Button size="sm" variant="outline" disabled={disabled} onClick={onClick}>
          <IconTrash className="mr-1.5 h-3.5 w-3.5" />
          {loading ? '清理中...' : '执行清理'}
        </Button>
      </div>
    </div>
  )
}
