import { getSupabaseClient, isSupabaseConfigured } from '@/utils/supabaseAuth'

export type PlanMeta = {
  code: string
  name: string
  subtitle: string
  days: number
  price: number
  originalPrice: number
  badge?: string
  description: string
  features: string[]
  buyUrl?: string | null
}

export type RedeemCodeResponse = {
  ok: boolean
  code: string
  planName: string
  durationDays: number
  premiumExpiresAt: string
  error?: string
}

export const FALLBACK_PLANS: PlanMeta[] = [
  {
    code: 'monthly',
    name: '月度会员',
    subtitle: '短期冲刺',
    days: 30,
    price: 19,
    originalPrice: 29,
    description: '轻量解锁全部 PRO 深度学习功能，适合短期冲刺练习。',
    features: ['650+ 考试/专业词库全章节解锁', '314 篇双语文章 + 全文语音朗读', '无限句子三阶段听写训练'],
  },
  {
    code: 'quarterly',
    name: '季度会员',
    subtitle: '性价比优选',
    days: 90,
    price: 49,
    originalPrice: 87,
    badge: '推荐',
    description: '学习节奏更稳定，适合持续提升打字、精读与词汇记忆效率。',
    features: ['650+ 词库 + 自然拼读拆解与 AI 助记', '全部 314 篇双语文章 + 粘贴自建文章', '每日间隔复习 & 自定义词库导入'],
  },
  {
    code: 'yearly',
    name: '年度会员',
    subtitle: '长期计划',
    days: 365,
    price: 159,
    originalPrice: 348,
    description: '长期使用成本最低，适合把日常英语与打字训练变成稳定习惯。',
    features: ['全部 PRO 权益全年畅享', '年度学习回顾 & 精美分享海报', '本地文件夹静默自动备份'],
  },
]

const planDisplayMetaMap: Record<string, Omit<PlanMeta, 'code' | 'name' | 'days' | 'price'>> = Object.fromEntries(
  FALLBACK_PLANS.map((plan) => [
    plan.code,
    {
      subtitle: plan.subtitle,
      originalPrice: plan.originalPrice,
      badge: plan.badge,
      description: plan.description,
      features: plan.features,
    },
  ]),
)

export type OrderStatus = 'pending' | 'paid' | 'closed' | 'failed'

export type OrderHistoryItem = {
  id: string
  orderNo: string
  planCode: string
  planName: string
  durationDays: number
  amount: number
  channel: string
  status: OrderStatus | string
  createdAt: string
  paidAt: string | null
  expiresAt: string | null
  qrCode: string | null
}

export type CreatePaymentResponse = {
  ok: boolean
  provider: 'alipay'
  orderNo: string
  planCode: string
  amount: number
  orderStatus: string
  qrCode?: string
  payUrl?: string
  expiresAt?: string | null
  premiumExpiresAt?: string | null
  reused?: boolean
  mock?: boolean
  error?: string
}

export type OrderStatusResponse = {
  ok: boolean
  orderNo: string
  orderStatus: string
  amount: number
  planCode?: string | null
  planName?: string | null
  expiresAt?: string | null
  premiumExpiresAt?: string | null
  paidAt?: string | null
  error?: string
}

export type CancelOrderResponse = {
  ok: boolean
  orderNo: string
  orderStatus: string
  error?: string
}

export function formatOrderStatusLabel(status: string) {
  if (status === 'pending') return '待支付'
  if (status === 'paid') return '已支付'
  if (status === 'closed') return '已关闭'
  if (status === 'failed') return '支付失败'
  if (status === 'expired') return '已超时'
  return status
}

export function getPlanByCode(plans: PlanMeta[], code: string) {
  return plans.find((plan) => plan.code === code) ?? FALLBACK_PLANS.find((plan) => plan.code === code) ?? plans[0] ?? FALLBACK_PLANS[0]
}

async function extractFunctionError(error: unknown, fallback: string) {
  if (error && typeof error === 'object' && 'context' in error) {
    const context = (error as { context?: unknown }).context
    if (context instanceof Response) {
      try {
        const body = (await context.clone().json()) as { error?: string; message?: string }
        if (body?.error) {
          return body.error
        }
        if (body?.message) {
          return body.message
        }
      } catch {
        // ignore JSON parse failure
      }
    }
  }
  if (error instanceof Error && error.message && !error.message.includes('non-2xx')) {
    return error.message
  }
  return fallback
}

export async function fetchActivePlans(): Promise<PlanMeta[]> {
  if (!isSupabaseConfigured()) {
    return FALLBACK_PLANS
  }
  try {
    const supabase = getSupabaseClient()
    let rows: Array<{ code: string; name: string; price_cny: number; duration_days: number; buy_url?: string | null }> | null = null

    const fullRes = await supabase
      .from('plans')
      .select('code, name, price_cny, duration_days, buy_url')
      .eq('is_active', true)
      .order('price_cny', { ascending: true })

    if (!fullRes.error) {
      rows = fullRes.data as Array<{ code: string; name: string; price_cny: number; duration_days: number; buy_url?: string | null }>
    } else {
      // Fallback when migration 007 (buy_url) has not been executed yet
      const legacyRes = await supabase
        .from('plans')
        .select('code, name, price_cny, duration_days')
        .eq('is_active', true)
        .order('price_cny', { ascending: true })
      if (legacyRes.error) {
        return FALLBACK_PLANS
      }
      rows = legacyRes.data as Array<{ code: string; name: string; price_cny: number; duration_days: number }>
    }

    if (!rows || rows.length === 0) {
      return FALLBACK_PLANS
    }

    return rows.map((row) => {
      const displayMeta = planDisplayMetaMap[row.code]
      const price = Number(row.price_cny)
      const days = Number(row.duration_days)
      return {
        code: String(row.code),
        name: String(row.name),
        price: Number.isFinite(price) ? price : 0,
        days: Number.isFinite(days) ? days : 30,
        subtitle: displayMeta?.subtitle ?? '会员套餐',
        originalPrice: displayMeta?.originalPrice ?? Math.round(price * 1.4),
        badge: displayMeta?.badge,
        description: displayMeta?.description ?? '解锁全部会员功能与数据同步。',
        features: displayMeta?.features ?? ['完整词库与文章练习', '打字进度统计', '跨端同步学习记录'],
        buyUrl: row.buy_url ?? null,
      }
    })
  } catch {
    return FALLBACK_PLANS
  }
}

export async function redeemMembershipCode(code: string): Promise<RedeemCodeResponse> {
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase 环境变量未配置，无法兑换会员。')
  }
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.functions.invoke<RedeemCodeResponse>('redeem-code', {
    body: { code: code.trim().toUpperCase() },
  })
  if (error) {
    throw new Error(await extractFunctionError(error, '兑换失败，请检查兑换码是否正确。'))
  }
  if (!data || !data.ok) {
    throw new Error(data?.error || '兑换失败，请稍后重试。')
  }
  return data
}

type RawOrderRow = {
  id: string
  order_no: string
  amount: number
  status: string
  channel: string
  created_at: string
  paid_at: string | null
  expires_at?: string | null
  qr_code?: string | null
  plans?: { code?: string; name?: string; duration_days?: number } | Array<{ code?: string; name?: string; duration_days?: number }> | null
}

function mapOrderRow(row: RawOrderRow): OrderHistoryItem {
  const planObj = Array.isArray(row.plans) ? row.plans[0] : row.plans
  return {
    id: row.id,
    orderNo: row.order_no,
    planCode: planObj?.code || '',
    planName: planObj?.name || '会员套餐',
    durationDays: Number(planObj?.duration_days ?? 0),
    amount: Number(row.amount),
    channel: row.channel,
    status: row.status,
    createdAt: row.created_at,
    paidAt: row.paid_at,
    expiresAt: row.expires_at ?? null,
    qrCode: row.qr_code ?? null,
  }
}

export async function fetchUserOrders(userId: string): Promise<OrderHistoryItem[]> {
  if (!userId || !isSupabaseConfigured()) {
    return []
  }

  const supabase = getSupabaseClient()
  const fullSelect = 'id, order_no, amount, status, channel, created_at, paid_at, expires_at, qr_code, plans(code, name, duration_days)'
  const legacySelect = 'id, order_no, amount, status, channel, created_at, paid_at, plans(code, name, duration_days)'

  const fullResult = await supabase
    .from('orders')
    .select(fullSelect)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(20)

  if (!fullResult.error) {
    return ((fullResult.data ?? []) as RawOrderRow[]).map(mapOrderRow)
  }

  // Fallback when migration 005 (expires_at, qr_code) has not been applied yet
  const legacyResult = await supabase
    .from('orders')
    .select(legacySelect)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(20)

  if (legacyResult.error) {
    return []
  }
  return ((legacyResult.data ?? []) as RawOrderRow[]).map(mapOrderRow)
}

export async function createAlipayOrder(planCode: string): Promise<CreatePaymentResponse> {
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase 环境变量未配置，无法发起支付。')
  }
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.functions.invoke<CreatePaymentResponse>('alipay-payment', {
    body: {
      action: 'create',
      planCode,
    },
  })
  if (error) {
    throw new Error(await extractFunctionError(error, '创建订单失败，请稍后重试。'))
  }
  if (!data || !data.ok) {
    throw new Error(data?.error || '创建订单失败。')
  }
  return data
}

export async function queryAlipayOrderStatus(orderNo: string): Promise<OrderStatusResponse> {
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase 环境变量未配置，无法查询订单。')
  }
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.functions.invoke<OrderStatusResponse>('alipay-payment', {
    body: {
      action: 'status',
      orderNo,
    },
  })
  if (error) {
    throw new Error(await extractFunctionError(error, '查询订单状态失败。'))
  }
  if (!data || !data.ok) {
    throw new Error(data?.error || '查询订单状态失败。')
  }
  return data
}

export async function cancelAlipayOrder(orderNo: string): Promise<CancelOrderResponse> {
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase 环境变量未配置，无法取消订单。')
  }
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.functions.invoke<CancelOrderResponse>('alipay-payment', {
    body: {
      action: 'cancel',
      orderNo,
    },
  })
  if (error) {
    throw new Error(await extractFunctionError(error, '取消订单失败，请稍后重试。'))
  }
  if (!data || !data.ok) {
    throw new Error(data?.error || '取消订单失败。')
  }
  return data
}
