import { ORDER_STATUS_BADGE, SUB_SOURCE_LABELS } from './shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  type AdminUserDetailResponse,
  type AdminUserItem,
  deleteAdminOrders,
  deleteAdminSubscriptions,
  deleteAdminUser,
  downloadCsv,
  fetchAdminUserDetail,
  grantUserMembership,
  revokeUserMembership,
  setAdminUserRole,
  updateAdminUserProfile,
} from '@/utils/adminApi'
import { formatOrderStatusLabel } from '@/utils/paymentApi'
import { formatDate, formatDateTime } from '@/utils/supabaseAuth'
import { useState } from 'react'
import IconCrown from '~icons/tabler/crown'
import IconDownload from '~icons/tabler/download'
import IconEye from '~icons/tabler/eye'
import IconSearch from '~icons/tabler/search'
import IconTrash from '~icons/tabler/trash'

type Props = {
  currentAdminUserId: string
  users: AdminUserItem[]
  total: number
  userSearch: string
  userFilter: 'all' | 'pro' | 'free' | 'admin'
  roleColumnMissing: boolean
  onSearchChange: (val: string) => void
  onFilterChange: (val: 'all' | 'pro' | 'free' | 'admin') => void
  onSubmitSearch: () => void
  onReload: () => Promise<void>
  onNotify: (type: 'success' | 'error', text: string) => void
}

export default function UsersTab({
  currentAdminUserId,
  users,
  total,
  userSearch,
  userFilter,
  roleColumnMissing,
  onSearchChange,
  onFilterChange,
  onSubmitSearch,
  onReload,
  onNotify,
}: Props) {
  const [busyKey, setBusyKey] = useState<string | null>(null)

  // Grant membership modal
  const [grantTarget, setGrantTarget] = useState<AdminUserItem | null>(null)
  const [grantDays, setGrantDays] = useState('30')
  const [grantReason, setGrantReason] = useState('')
  const [isSubmittingGrant, setIsSubmittingGrant] = useState(false)

  // User detail modal
  const [detailTarget, setDetailTarget] = useState<AdminUserItem | null>(null)
  const [detailData, setDetailData] = useState<AdminUserDetailResponse | null>(null)
  const [isLoadingDetail, setIsLoadingDetail] = useState(false)
  const [editNickname, setEditNickname] = useState('')
  const [isSavingNickname, setIsSavingNickname] = useState(false)

  // Delete user modal
  const [deleteTarget, setDeleteTarget] = useState<AdminUserItem | null>(null)
  const [confirmEmail, setConfirmEmail] = useState('')
  const [isDeletingUser, setIsDeletingUser] = useState(false)

  const openDetail = async (user: AdminUserItem) => {
    setDetailTarget(user)
    setEditNickname(user.nickname)
    setDetailData(null)
    setIsLoadingDetail(true)
    try {
      const res = await fetchAdminUserDetail(user.id)
      setDetailData(res)
      setEditNickname(res.profile.nickname)
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : '加载用户详情失败。')
    } finally {
      setIsLoadingDetail(false)
    }
  }

  const handleSaveNickname = async () => {
    if (!detailTarget) return
    const nextName = editNickname.trim()
    if (!nextName) {
      onNotify('error', '昵称不能为空。')
      return
    }
    setIsSavingNickname(true)
    try {
      await updateAdminUserProfile({ userId: detailTarget.id, nickname: nextName })
      onNotify('success', `已更新 ${detailTarget.email} 的昵称为「${nextName}」。`)
      await Promise.all([onReload(), openDetail({ ...detailTarget, nickname: nextName })])
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : '更新昵称失败。')
    } finally {
      setIsSavingNickname(false)
    }
  }

  const handleDeleteDetailOrder = async (orderId: string, orderNo: string) => {
    if (!detailTarget) return
    if (!window.confirm(`确定永久删除订单 ${orderNo} 及其支付回调事件吗？`)) return
    setBusyKey(`d-ord:${orderId}`)
    try {
      await deleteAdminOrders([orderId])
      onNotify('success', `已删除订单 ${orderNo}。`)
      await Promise.all([onReload(), openDetail(detailTarget)])
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : '删除订单失败。')
    } finally {
      setBusyKey(null)
    }
  }

  const handleDeleteDetailSub = async (subId: string) => {
    if (!detailTarget) return
    if (!window.confirm('确定永久删除该条订阅记录吗？')) return
    setBusyKey(`d-sub:${subId}`)
    try {
      await deleteAdminSubscriptions([subId])
      onNotify('success', '已删除该条订阅记录。')
      await Promise.all([onReload(), openDetail(detailTarget)])
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : '删除订阅失败。')
    } finally {
      setBusyKey(null)
    }
  }

  const handleConfirmGrant = async () => {
    if (!grantTarget) return
    const days = Math.floor(Number(grantDays))
    if (!Number.isInteger(days) || days < 1 || days > 3650) {
      onNotify('error', '请输入 1 到 3650 之间的有效天数。')
      return
    }
    setIsSubmittingGrant(true)
    try {
      const res = await grantUserMembership({
        userId: grantTarget.id,
        days,
        reason: grantReason.trim() || undefined,
      })
      onNotify('success', `已为 ${grantTarget.email} 续期 ${days} 天，到期时间：${formatDate(res.premiumExpiresAt)}`)
      setGrantTarget(null)
      setGrantReason('')
      await onReload()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : '开通会员失败。')
    } finally {
      setIsSubmittingGrant(false)
    }
  }

  const handleRevokeMembership = async (user: AdminUserItem) => {
    if (!window.confirm(`确定要回收 ${user.email} 当前生效中的 PRO 会员吗？`)) return
    setBusyKey(`revoke:${user.id}`)
    try {
      const res = await revokeUserMembership({ userId: user.id, reason: '后台手动回收' })
      onNotify('success', `已回收 ${user.email} 的 ${res.revokedCount} 条有效订阅。`)
      await onReload()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : '回收会员失败。')
    } finally {
      setBusyKey(null)
    }
  }

  const handleToggleRole = async (user: AdminUserItem) => {
    const nextRole = user.role === 'super_admin' ? 'user' : 'super_admin'
    const label = nextRole === 'super_admin' ? '设为超级管理员' : '取消超级管理员'
    if (!window.confirm(`确定要将 ${user.email} ${label}吗？`)) return
    setBusyKey(`role:${user.id}`)
    try {
      await setAdminUserRole({ userId: user.id, role: nextRole })
      onNotify('success', `已将 ${user.email} ${label}。`)
      await onReload()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : '变更角色失败。')
    } finally {
      setBusyKey(null)
    }
  }

  const handleConfirmDeleteUser = async () => {
    if (!deleteTarget) return
    setIsDeletingUser(true)
    try {
      const res = await deleteAdminUser({ userId: deleteTarget.id, confirmEmail })
      onNotify(
        'success',
        `已彻底删除测试用户 ${deleteTarget.email}（连带清理 ${res.deletedOrders} 笔订单、${res.deletedSubscriptions} 条订阅）。`,
      )
      setDeleteTarget(null)
      setConfirmEmail('')
      await onReload()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : '删除用户失败。')
    } finally {
      setIsDeletingUser(false)
    }
  }

  const handleExportCsv = () => {
    downloadCsv(
      `keyflow-users-${new Date().toISOString().slice(0, 10)}.csv`,
      ['用户ID', '邮箱', '昵称', '角色', '会员状态', '会员到期时间', '有效订阅数', '订单数', '累计消费(元)', '注册时间'],
      users.map((u) => [
        u.id,
        u.email,
        u.nickname,
        u.role === 'super_admin' ? '超管' : '普通用户',
        u.isPremium ? 'PRO' : '免费',
        u.premiumExpiresAt ? formatDate(u.premiumExpiresAt) : '',
        u.activeSubscriptionCount,
        u.orderCount,
        u.totalSpentCny,
        formatDateTime(u.createdAt),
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
              ['pro', 'PRO 会员'],
              ['free', '免费用户'],
              ['admin', '超管'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => onFilterChange(val)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                userFilter === val
                  ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950'
                  : 'border-[var(--kf-border)] bg-white text-zinc-600 hover:text-zinc-950 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              {label}
            </button>
          ))}
          <span className="ml-2 font-mono text-xs text-zinc-400">共 {total} 位</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
                value={userSearch}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="搜索邮箱 / 昵称"
                className="h-8 w-52 rounded-lg border border-[var(--kf-border)] bg-white pl-8 pr-3 text-xs text-zinc-900 outline-none focus:border-orange-500 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
            <Button type="submit" size="sm" variant="outline" className="h-8 text-xs">
              搜索
            </Button>
          </form>
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={handleExportCsv} disabled={users.length === 0}>
            <IconDownload className="mr-1 h-3.5 w-3.5" />
            导出 CSV
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[var(--kf-border)] bg-white dark:bg-zinc-950">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--kf-border)] bg-zinc-50/70 text-zinc-500 dark:bg-zinc-900/40 dark:text-zinc-400">
            <tr>
              <th className="px-4 py-3 font-medium">用户</th>
              <th className="px-4 py-3 font-medium">角色</th>
              <th className="px-4 py-3 font-medium">会员状态</th>
              <th className="px-4 py-3 font-medium">累计消费</th>
              <th className="px-4 py-3 font-medium">注册时间</th>
              <th className="px-4 py-3 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--kf-border)]">
            {users.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-zinc-400">
                  没有匹配的用户
                </td>
              </tr>
            ) : (
              users.map((u) => {
                const isSelf = u.id === currentAdminUserId
                const canDelete = !isSelf && u.role !== 'super_admin'
                return (
                  <tr key={u.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-900/30">
                    <td className="px-4 py-3">
                      <div className="font-medium text-zinc-900 dark:text-zinc-100">{u.nickname || u.email}</div>
                      <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">{u.email}</div>
                    </td>
                    <td className="px-4 py-3">
                      {u.role === 'super_admin' ? (
                        <span className="inline-flex rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white dark:bg-zinc-100 dark:text-zinc-950">
                          ADMIN
                        </span>
                      ) : (
                        <span className="text-zinc-500 dark:text-zinc-400">普通用户</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {u.isPremium ? (
                        <div>
                          <span className="inline-flex items-center gap-1 rounded bg-orange-600/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-orange-700 dark:bg-orange-500/20 dark:text-orange-300">
                            <IconCrown className="h-3 w-3" /> PRO
                          </span>
                          <div className="mt-0.5 font-mono text-[10px] text-zinc-500">
                            至 {formatDate(u.premiumExpiresAt)} · {u.activeSubscriptionCount} 条
                          </div>
                        </div>
                      ) : (
                        <span className="text-zinc-400">免费版</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                      ¥{u.totalSpentCny} <span className="text-zinc-400">({u.orderCount} 单)</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-500">{formatDate(u.createdAt)}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-end gap-1">
                        <Button size="sm" variant="ghost" className="h-7 px-2 text-[11px]" onClick={() => void openDetail(u)}>
                          <IconEye className="mr-1 h-3.5 w-3.5" />
                          详情
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2.5 text-[11px]"
                          onClick={() => {
                            setGrantTarget(u)
                            setGrantDays('30')
                            setGrantReason('')
                          }}
                        >
                          续期
                        </Button>
                        {u.isPremium && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-[11px] text-amber-700 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-500/10"
                            disabled={busyKey === `revoke:${u.id}`}
                            onClick={() => void handleRevokeMembership(u)}
                          >
                            回收
                          </Button>
                        )}
                        {!roleColumnMissing && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-[11px] text-zinc-600 dark:text-zinc-400"
                            disabled={isSelf || busyKey === `role:${u.id}`}
                            onClick={() => void handleToggleRole(u)}
                          >
                            {u.role === 'super_admin' ? '降级' : '升超管'}
                          </Button>
                        )}
                        {canDelete && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-[11px] text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/10"
                            onClick={() => {
                              setDeleteTarget(u)
                              setConfirmEmail('')
                            }}
                          >
                            <IconTrash className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Grant Membership Modal */}
      <Dialog open={Boolean(grantTarget)} onOpenChange={(open) => !open && setGrantTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>手动开通 / 续期 PRO 会员</DialogTitle>
            <DialogDescription>
              目标用户：<span className="font-mono text-zinc-900 dark:text-zinc-100">{grantTarget?.email}</span>
              {grantTarget?.isPremium && `（当前至 ${formatDate(grantTarget.premiumExpiresAt)}）`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">快捷时长</label>
              <div className="flex flex-wrap gap-2">
                {['7', '30', '90', '365'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setGrantDays(d)}
                    className={`rounded-lg border px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                      grantDays === d
                        ? 'border-orange-600 bg-orange-600 text-white'
                        : 'border-[var(--kf-border)] text-zinc-700 hover:border-zinc-400 dark:text-zinc-300'
                    }`}
                  >
                    +{d} 天
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">自定义天数（1–3650）</label>
              <input
                type="number"
                min={1}
                max={3650}
                value={grantDays}
                onChange={(e) => setGrantDays(e.target.value)}
                className="h-9 w-full rounded-lg border border-[var(--kf-border)] bg-white px-3 font-mono text-sm dark:bg-zinc-900"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">备注原因（可选）</label>
              <input
                type="text"
                value={grantReason}
                onChange={(e) => setGrantReason(e.target.value)}
                placeholder="例如：内测赠送 / 客服补偿"
                className="h-9 w-full rounded-lg border border-[var(--kf-border)] bg-white px-3 text-sm dark:bg-zinc-900"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGrantTarget(null)}>
              取消
            </Button>
            <Button disabled={isSubmittingGrant} onClick={() => void handleConfirmGrant()}>
              {isSubmittingGrant ? '处理中...' : '确认开通'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* User Detail Modal */}
      <Dialog open={Boolean(detailTarget)} onOpenChange={(open) => !open && setDetailTarget(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>用户详情与关联数据</DialogTitle>
            <DialogDescription>
              <span className="font-mono text-zinc-900 dark:text-zinc-100">{detailTarget?.email}</span>
              <span className="ml-2 font-mono text-[11px] text-zinc-400">ID: {detailTarget?.id}</span>
            </DialogDescription>
          </DialogHeader>

          {isLoadingDetail ? (
            <div className="py-10 text-center text-xs text-zinc-400">加载用户关联数据中...</div>
          ) : (
            <div className="space-y-5 py-2 text-xs">
              {/* Edit nickname */}
              <div className="flex items-end gap-2 rounded-lg border border-[var(--kf-border)] bg-zinc-50/50 p-3 dark:bg-zinc-900/40">
                <div className="flex-1">
                  <label className="mb-1 block text-[11px] font-medium text-zinc-500">用户昵称</label>
                  <input
                    value={editNickname}
                    onChange={(e) => setEditNickname(e.target.value)}
                    className="h-8 w-full rounded-lg border border-[var(--kf-border)] bg-white px-3 text-xs dark:bg-zinc-950"
                  />
                </div>
                <Button size="sm" className="h-8 text-xs" disabled={isSavingNickname} onClick={() => void handleSaveNickname()}>
                  {isSavingNickname ? '保存中...' : '保存昵称'}
                </Button>
              </div>

              {/* User Subscriptions */}
              <div>
                <h3 className="mb-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  订阅记录（{detailData?.subscriptions.length ?? 0}）
                </h3>
                <div className="overflow-x-auto rounded-lg border border-[var(--kf-border)]">
                  <table className="w-full text-left text-[11px]">
                    <thead className="border-b border-[var(--kf-border)] bg-zinc-50/70 text-zinc-500 dark:bg-zinc-900/40">
                      <tr>
                        <th className="px-3 py-2">套餐 / 来源</th>
                        <th className="px-3 py-2">状态</th>
                        <th className="px-3 py-2">到期时间</th>
                        <th className="px-3 py-2 text-right">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--kf-border)]">
                      {(detailData?.subscriptions ?? []).length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-3 py-5 text-center text-zinc-400">
                            暂无订阅记录
                          </td>
                        </tr>
                      ) : (
                        (detailData?.subscriptions ?? []).map((sub) => (
                          <tr key={sub.id}>
                            <td className="px-3 py-2">
                              {sub.planName} <span className="text-zinc-400">· {SUB_SOURCE_LABELS[sub.source] ?? sub.source}</span>
                            </td>
                            <td className="px-3 py-2">
                              {sub.isCurrentlyActive ? (
                                <span className="text-emerald-600 dark:text-emerald-400">生效中</span>
                              ) : (
                                <span className="text-zinc-400">{sub.status === 'revoked' ? '已回收' : '已过期'}</span>
                              )}
                            </td>
                            <td className="px-3 py-2 font-mono">{formatDateTime(sub.endAt)}</td>
                            <td className="px-3 py-2 text-right">
                              <button
                                type="button"
                                disabled={busyKey === `d-sub:${sub.id}`}
                                onClick={() => void handleDeleteDetailSub(sub.id)}
                                className="text-rose-600 hover:underline disabled:opacity-50 dark:text-rose-400"
                              >
                                删除
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* User Orders */}
              <div>
                <h3 className="mb-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  订单记录（{detailData?.orders.length ?? 0}）
                </h3>
                <div className="overflow-x-auto rounded-lg border border-[var(--kf-border)]">
                  <table className="w-full text-left text-[11px]">
                    <thead className="border-b border-[var(--kf-border)] bg-zinc-50/70 text-zinc-500 dark:bg-zinc-900/40">
                      <tr>
                        <th className="px-3 py-2">订单号</th>
                        <th className="px-3 py-2">金额</th>
                        <th className="px-3 py-2">状态</th>
                        <th className="px-3 py-2 text-right">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--kf-border)]">
                      {(detailData?.orders ?? []).length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-3 py-5 text-center text-zinc-400">
                            暂无订单记录
                          </td>
                        </tr>
                      ) : (
                        (detailData?.orders ?? []).map((ord) => (
                          <tr key={ord.id}>
                            <td className="px-3 py-2 font-mono">
                              {ord.orderNo}
                              {ord.isMock && (
                                <span className="ml-1.5 rounded bg-violet-500/10 px-1 py-px text-[9px] font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                                  MOCK
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 font-mono">¥{ord.amount}</td>
                            <td className="px-3 py-2">
                              <span
                                className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                  ORDER_STATUS_BADGE[ord.status] ?? ORDER_STATUS_BADGE.closed
                                }`}
                              >
                                {formatOrderStatusLabel(ord.status)}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-right">
                              <button
                                type="button"
                                disabled={busyKey === `d-ord:${ord.id}`}
                                onClick={() => void handleDeleteDetailOrder(ord.id, ord.orderNo)}
                                className="text-rose-600 hover:underline disabled:opacity-50 dark:text-rose-400"
                              >
                                删除
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete User Confirmation Modal */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-rose-600 dark:text-rose-400">彻底删除测试用户</DialogTitle>
            <DialogDescription>
              此操作会永久删除 <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">{deleteTarget?.email}</span>{' '}
              及其名下全部订单、支付回调、订阅与 Auth 账号，无法撤销。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <label className="block text-xs text-zinc-600 dark:text-zinc-300">请输入该用户的完整邮箱以确认删除：</label>
            <input
              value={confirmEmail}
              onChange={(e) => setConfirmEmail(e.target.value)}
              placeholder={deleteTarget?.email ?? ''}
              className="h-9 w-full rounded-lg border border-rose-300 bg-white px-3 font-mono text-xs outline-none focus:border-rose-500 dark:border-rose-900 dark:bg-zinc-950"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              取消
            </Button>
            <Button
              variant="destructive"
              disabled={isDeletingUser || confirmEmail.trim().toLowerCase() !== (deleteTarget?.email ?? '').toLowerCase()}
              onClick={() => void handleConfirmDeleteUser()}
            >
              {isDeletingUser ? '删除中...' : '确认永久删除'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
