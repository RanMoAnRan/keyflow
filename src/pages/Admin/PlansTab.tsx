import { Button } from '@/components/ui/button'
import { type AdminPlanItem, deleteAdminPlan, upsertAdminPlan } from '@/utils/adminApi'
import { useState } from 'react'
import IconPlus from '~icons/tabler/plus'
import IconTrash from '~icons/tabler/trash'

type Draft = { name: string; priceCny: string; durationDays: string; isActive: boolean; buyUrl: string }

type Props = {
  plans: AdminPlanItem[]
  planDrafts: Record<string, Draft>
  buyUrlMissing?: boolean
  onDraftChange: (planId: string, next: Draft) => void
  onReload: () => Promise<void>
  onNotify: (type: 'success' | 'error', text: string) => void
}

export default function PlansTab({ plans, planDrafts, buyUrlMissing = false, onDraftChange, onReload, onNotify }: Props) {
  const [showNewPlanForm, setShowNewPlanForm] = useState(false)
  const [newPlan, setNewPlan] = useState({ code: '', name: '', priceCny: '19', durationDays: '30', isActive: true, buyUrl: '' })
  const [savingPlanKey, setSavingPlanKey] = useState<string | null>(null)

  const handleSavePlan = async (plan: AdminPlanItem) => {
    const draft = planDrafts[plan.id]
    if (!draft) return
    setSavingPlanKey(plan.id)
    try {
      await upsertAdminPlan({
        id: plan.id,
        code: plan.code,
        name: draft.name.trim(),
        priceCny: Math.floor(Number(draft.priceCny)),
        durationDays: Math.floor(Number(draft.durationDays)),
        isActive: draft.isActive,
        buyUrl: draft.buyUrl.trim() || null,
      })
      onNotify('success', `套餐「${draft.name.trim()}」已保存。`)
      await onReload()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : '保存套餐失败。')
    } finally {
      setSavingPlanKey(null)
    }
  }

  const handleDeletePlan = async (plan: AdminPlanItem) => {
    if (!window.confirm(`确定永久删除套餐「${plan.name}（${plan.code}）」吗？（已被订单/订阅引用的套餐无法删除，建议下架）`)) {
      return
    }
    setSavingPlanKey(`del:${plan.id}`)
    try {
      await deleteAdminPlan(plan.id)
      onNotify('success', `已删除套餐「${plan.name}」。`)
      await onReload()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : '删除套餐失败。')
    } finally {
      setSavingPlanKey(null)
    }
  }

  const handleCreatePlan = async () => {
    setSavingPlanKey('new')
    try {
      await upsertAdminPlan({
        code: newPlan.code.trim().toLowerCase(),
        name: newPlan.name.trim(),
        priceCny: Math.floor(Number(newPlan.priceCny)),
        durationDays: Math.floor(Number(newPlan.durationDays)),
        isActive: newPlan.isActive,
        buyUrl: newPlan.buyUrl.trim() || null,
      })
      onNotify('success', `新套餐「${newPlan.name.trim()}」已创建。`)
      setNewPlan({ code: '', name: '', priceCny: '19', durationDays: '30', isActive: true, buyUrl: '' })
      setShowNewPlanForm(false)
      await onReload()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : '创建套餐失败。')
    } finally {
      setSavingPlanKey(null)
    }
  }

  return (
    <div className="space-y-4">
      {buyUrlMissing && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
          尚未执行 <span className="font-mono">supabase/migrations/007_redeem_codes_and_store_links.sql</span>，暂无法保存第三方购买链接。
        </div>
      )}

      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          为套餐配置爱发电 / 面包多等商品链接后，会员中心会直接引导用户跳转购买兑换码并粘贴激活。
        </p>
        <Button size="sm" onClick={() => setShowNewPlanForm((prev) => !prev)}>
          <IconPlus className="mr-1.5 h-3.5 w-3.5" />
          新增套餐
        </Button>
      </div>

      {showNewPlanForm && (
        <div className="rounded-xl border border-orange-300/70 bg-orange-50/40 p-4 dark:border-orange-500/30 dark:bg-orange-500/5">
          <h3 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100">创建新套餐</h3>
          <div className="grid gap-3 sm:grid-cols-4">
            <input
              value={newPlan.code}
              onChange={(e) => setNewPlan((prev) => ({ ...prev, code: e.target.value }))}
              placeholder="编码 (如 lifetime)"
              className="h-9 rounded-lg border border-[var(--kf-border)] bg-white px-3 text-xs dark:bg-zinc-950"
            />
            <input
              value={newPlan.name}
              onChange={(e) => setNewPlan((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="套餐名称"
              className="h-9 rounded-lg border border-[var(--kf-border)] bg-white px-3 text-xs dark:bg-zinc-950"
            />
            <input
              type="number"
              min={1}
              value={newPlan.priceCny}
              onChange={(e) => setNewPlan((prev) => ({ ...prev, priceCny: e.target.value }))}
              placeholder="价格 (元)"
              className="h-9 rounded-lg border border-[var(--kf-border)] bg-white px-3 font-mono text-xs dark:bg-zinc-950"
            />
            <input
              type="number"
              min={1}
              value={newPlan.durationDays}
              onChange={(e) => setNewPlan((prev) => ({ ...prev, durationDays: e.target.value }))}
              placeholder="天数"
              className="h-9 rounded-lg border border-[var(--kf-border)] bg-white px-3 font-mono text-xs dark:bg-zinc-950"
            />
          </div>
          <div className="mt-3">
            <input
              value={newPlan.buyUrl}
              onChange={(e) => setNewPlan((prev) => ({ ...prev, buyUrl: e.target.value }))}
              placeholder="购买链接（可选，如 https://afdian.com/... 或 https://mbd.pub/...）"
              className="h-9 w-full rounded-lg border border-[var(--kf-border)] bg-white px-3 text-xs dark:bg-zinc-950"
            />
          </div>
          <div className="mt-3 flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={newPlan.isActive}
                onChange={(e) => setNewPlan((prev) => ({ ...prev, isActive: e.target.checked }))}
              />
              立即上架销售
            </label>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setShowNewPlanForm(false)}>
                取消
              </Button>
              <Button size="sm" disabled={savingPlanKey === 'new'} onClick={() => void handleCreatePlan()}>
                保存套餐
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {plans.map((plan) => {
          const draft = planDrafts[plan.id] ?? {
            name: plan.name,
            priceCny: String(plan.priceCny),
            durationDays: String(plan.durationDays),
            isActive: plan.isActive,
            buyUrl: plan.buyUrl ?? '',
          }
          return (
            <div key={plan.id} className="rounded-xl border border-[var(--kf-border)] bg-white p-4 dark:bg-zinc-950">
              <div className="mb-3 flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-zinc-500 dark:text-zinc-400">{plan.code}</span>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      draft.isActive
                        ? 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                        : 'bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
                    }`}
                  >
                    {draft.isActive ? '上架中' : '已下架'}
                  </span>
                  <button
                    type="button"
                    disabled={savingPlanKey === `del:${plan.id}`}
                    onClick={() => void handleDeletePlan(plan)}
                    title="删除未引用的套餐"
                    className="rounded p-1 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                  >
                    <IconTrash className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500">名称</label>
                  <input
                    value={draft.name}
                    onChange={(e) => onDraftChange(plan.id, { ...draft, name: e.target.value })}
                    className="h-9 w-full rounded-lg border border-[var(--kf-border)] bg-zinc-50/50 px-3 text-xs text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-500">价格（元）</label>
                    <input
                      type="number"
                      min={1}
                      value={draft.priceCny}
                      onChange={(e) => onDraftChange(plan.id, { ...draft, priceCny: e.target.value })}
                      className="h-9 w-full rounded-lg border border-[var(--kf-border)] bg-zinc-50/50 px-3 font-mono text-xs text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-500">时长（天）</label>
                    <input
                      type="number"
                      min={1}
                      value={draft.durationDays}
                      onChange={(e) => onDraftChange(plan.id, { ...draft, durationDays: e.target.value })}
                      className="h-9 w-full rounded-lg border border-[var(--kf-border)] bg-zinc-50/50 px-3 font-mono text-xs text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500">购买链接（爱发电 / 面包多）</label>
                  <input
                    value={draft.buyUrl}
                    onChange={(e) => onDraftChange(plan.id, { ...draft, buyUrl: e.target.value })}
                    placeholder="https://afdian.com/..."
                    className="h-9 w-full rounded-lg border border-[var(--kf-border)] bg-zinc-50/50 px-3 font-mono text-[11px] text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div className="flex items-center justify-between pt-1">
                  <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                    <input
                      type="checkbox"
                      checked={draft.isActive}
                      onChange={(e) => onDraftChange(plan.id, { ...draft, isActive: e.target.checked })}
                    />
                    启用销售
                  </label>
                  <Button size="sm" disabled={savingPlanKey === plan.id} onClick={() => void handleSavePlan(plan)}>
                    {savingPlanKey === plan.id ? '保存中...' : '保存'}
                  </Button>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
