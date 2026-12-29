export type AdminTab = 'overview' | 'users' | 'subscriptions' | 'orders' | 'plans' | 'redeem' | 'cleanup' | 'logs'

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  grant_membership: '开通/续期会员',
  revoke_membership: '回收会员',
  set_user_role: '变更角色',
  update_user_profile: '编辑用户资料',
  delete_user: '删除测试用户',
  manual_mark_order_paid: '手动补单',
  close_order: '关闭订单',
  delete_orders: '删除订单',
  delete_subscriptions: '删除订阅',
  create_plan: '新增套餐',
  update_plan: '更新套餐',
  delete_plan: '删除套餐',
  generate_redeem_codes: '批量生成兑换码',
  revoke_redeem_codes: '作废兑换码',
  delete_redeem_codes: '删除兑换码',
  run_cleanup: '执行数据清理',
  update_app_setting: '变更功能开关',
}

export const ORDER_STATUS_BADGE: Record<string, string> = {
  paid: 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  pending: 'bg-amber-500/10 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  closed: 'bg-zinc-200/80 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400',
  failed: 'bg-rose-500/10 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
}

export const SUB_SOURCE_LABELS: Record<string, string> = {
  alipay: '支付宝',
  redeem_code: '兑换码',
  admin_grant: '后台发放',
  admin_manual: '手动补单',
}

export const CLEANUP_SCOPE_LABELS: Record<string, string> = {
  failed_closed_orders: '失败/已关闭订单',
  expired_pending_orders: '超时待支付订单',
  mock_payment_data: '模拟测试支付数据 (MOCK)',
  inactive_subscriptions: '已过期/已回收订阅',
  audit_logs: '审计操作日志',
  all_business_test_data: '全部业务测试流水',
}

export function formatAuditDetails(details: Record<string, unknown>) {
  const parts: string[] = []
  if (typeof details.scope === 'string') parts.push(CLEANUP_SCOPE_LABELS[details.scope] ?? details.scope)
  if (typeof details.email === 'string' && details.email) parts.push(details.email)
  if (typeof details.nickname === 'string' && details.nickname) parts.push(`昵称：${details.nickname}`)
  if (typeof details.days === 'number') parts.push(`+${details.days} 天`)
  if (typeof details.role === 'string') parts.push(`→ ${details.role === 'super_admin' ? '超管' : '普通用户'}`)
  if (typeof details.amount === 'number') parts.push(`¥${details.amount}`)
  if (typeof details.name === 'string') parts.push(details.name)
  if (typeof details.priceCny === 'number') parts.push(`¥${details.priceCny}`)
  if (typeof details.durationDays === 'number') parts.push(`${details.durationDays} 天`)
  if (typeof details.deletedOrders === 'number' && details.deletedOrders > 0) parts.push(`删订单 ${details.deletedOrders}`)
  if (typeof details.deletedEvents === 'number' && details.deletedEvents > 0) parts.push(`删事件 ${details.deletedEvents}`)
  if (typeof details.deletedSubscriptions === 'number' && details.deletedSubscriptions > 0) {
    parts.push(`删订阅 ${details.deletedSubscriptions}`)
  }
  if (typeof details.count === 'number') parts.push(`${details.count} 个`)
  if (typeof details.batchLabel === 'string' && details.batchLabel) parts.push(`批次：${details.batchLabel}`)
  if (typeof details.reason === 'string' && details.reason) parts.push(`备注：${details.reason}`)
  if (typeof details.revokedCount === 'number') parts.push(`回收 ${details.revokedCount} 条有效订阅`)
  if (details.key === 'dict_tiering_enabled' && typeof details.value === 'boolean') {
    parts.push(`词库分层 + 首章免费试练 → ${details.value ? '开启' : '关闭'}`)
  }
  return parts.length > 0 ? parts.join(' · ') : JSON.stringify(details)
}
