import { AUDIT_ACTION_LABELS, formatAuditDetails } from './shared'
import type { AdminAuditLogItem } from '@/utils/adminApi'
import { formatDateTime } from '@/utils/supabaseAuth'
import { useMemo, useState } from 'react'

type Props = {
  logs: AdminAuditLogItem[]
  auditTableMissing: boolean
}

export default function AuditLogsTab({ logs, auditTableMissing }: Props) {
  const [actionFilter, setActionFilter] = useState<string>('all')

  const availableActions = useMemo(() => Array.from(new Set(logs.map((l) => l.action))), [logs])
  const filtered = useMemo(() => (actionFilter === 'all' ? logs : logs.filter((l) => l.action === actionFilter)), [actionFilter, logs])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setActionFilter('all')}
          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
            actionFilter === 'all'
              ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950'
              : 'border-[var(--kf-border)] bg-white text-zinc-600 hover:text-zinc-950 dark:bg-zinc-950 dark:text-zinc-400'
          }`}
        >
          全部动作
        </button>
        {availableActions.map((act) => (
          <button
            key={act}
            type="button"
            onClick={() => setActionFilter(act)}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              actionFilter === act
                ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950'
                : 'border-[var(--kf-border)] bg-white text-zinc-600 hover:text-zinc-950 dark:bg-zinc-950 dark:text-zinc-400'
            }`}
          >
            {AUDIT_ACTION_LABELS[act] ?? act}
          </button>
        ))}
        <span className="ml-2 font-mono text-xs text-zinc-400">共 {filtered.length} 条</span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[var(--kf-border)] bg-white dark:bg-zinc-950">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--kf-border)] bg-zinc-50/70 text-zinc-500 dark:bg-zinc-900/40 dark:text-zinc-400">
            <tr>
              <th className="px-4 py-3 font-medium">时间</th>
              <th className="px-4 py-3 font-medium">操作人</th>
              <th className="px-4 py-3 font-medium">动作</th>
              <th className="px-4 py-3 font-medium">目标</th>
              <th className="px-4 py-3 font-medium">详情</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--kf-border)]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-zinc-400">
                  {auditTableMissing ? '尚未创建审计日志表，请先执行 006_super_admin_system.sql' : '暂无操作日志'}
                </td>
              </tr>
            ) : (
              filtered.map((log) => (
                <tr key={log.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-900/30">
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-zinc-500">{formatDateTime(log.createdAt)}</td>
                  <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-300">{log.adminEmail}</td>
                  <td className="px-4 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                    {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-zinc-500">
                    {log.targetType}:{log.targetId.slice(0, 16)}
                  </td>
                  <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-400">{formatAuditDetails(log.details)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
