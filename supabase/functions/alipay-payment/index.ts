import { type JsonObject, callAlipayApi, corsHeaders, getAlipayEnv, jsonResponse, parseAmountToCents } from '../_shared/alipay.ts'
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'

type PaymentAction = 'create' | 'status' | 'cancel'

type PlanRecord = {
  id: string
  code: string
  name: string
  price_cny: number
  duration_days: number
}

type OrderRecord = {
  id: string
  order_no: string
  user_id: string
  plan_id: string
  channel: string
  amount: number
  status: string
  created_at: string
  paid_at: string | null
  expires_at?: string | null
  qr_code?: string | null
}

const ORDER_TIMEOUT_MINUTES = 15
const REUSE_WINDOW_MINUTES = 10

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error('缺少 SUPABASE_URL 或 SUPABASE_SERVICE_ROLE_KEY。')
}

const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey)

function getAuthorizationToken(request: Request) {
  const authorization = request.headers.get('Authorization') ?? ''
  if (!authorization.startsWith('Bearer ')) {
    return ''
  }
  return authorization.slice('Bearer '.length).trim()
}

async function requireUserId(request: Request) {
  const token = getAuthorizationToken(request)
  if (!token) {
    throw new Error('未登录，无法操作订单。')
  }
  const { data, error } = await supabaseAdmin.auth.getUser(token)
  if (error || !data.user) {
    throw new Error('登录态失效，请重新登录。')
  }
  return data.user.id
}

function generateOrderNo() {
  const now = Date.now()
  const random = Math.random().toString(36).slice(2, 8).toUpperCase()
  return `ALI${now}${random}`
}

function parsePlanCode(value: unknown) {
  const code = typeof value === 'string' ? value.trim() : ''
  return code || 'monthly'
}

function resolveOrderExpiresAt(order: OrderRecord) {
  if (order.expires_at) {
    return order.expires_at
  }
  const createdMs = new Date(order.created_at).getTime()
  return new Date(createdMs + ORDER_TIMEOUT_MINUTES * 60 * 1000).toISOString()
}

async function getPlanByCode(planCode: string) {
  const { data, error } = await supabaseAdmin
    .from('plans')
    .select('id, code, name, price_cny, duration_days')
    .eq('code', planCode)
    .eq('is_active', true)
    .single<PlanRecord>()
  if (error || !data) {
    throw new Error(`套餐不可用：${planCode}`)
  }
  return data
}

async function getPlanById(planId: string) {
  const { data } = await supabaseAdmin
    .from('plans')
    .select('id, code, name, price_cny, duration_days')
    .eq('id', planId)
    .maybeSingle<PlanRecord>()
  return data ?? null
}

async function markOrderPaid(args: { orderNo: string; providerTxnId: string; paidAmount: number; rawPayload: JsonObject }) {
  const { data, error } = await supabaseAdmin.rpc('mark_order_paid', {
    p_order_no: args.orderNo,
    p_provider: 'alipay',
    p_provider_txn_id: args.providerTxnId,
    p_paid_amount: args.paidAmount,
    p_raw_payload: args.rawPayload,
  })

  if (error) {
    throw new Error(error.message)
  }

  const row = Array.isArray(data) ? data[0] : null
  return {
    premiumExpiresAt: (row?.premium_expires_at as string | undefined) ?? null,
    alreadyPaid: Boolean(row?.already_paid),
  }
}

async function findReusablePendingOrder(userId: string, planId: string): Promise<OrderRecord | null> {
  const minCreatedAt = new Date(Date.now() - REUSE_WINDOW_MINUTES * 60 * 1000).toISOString()
  const { data, error } = await supabaseAdmin
    .from('orders')
    .select('id, order_no, user_id, plan_id, channel, amount, status, created_at, paid_at, expires_at, qr_code')
    .eq('user_id', userId)
    .eq('plan_id', planId)
    .eq('channel', 'alipay')
    .eq('status', 'pending')
    .gte('created_at', minCreatedAt)
    .not('qr_code', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle<OrderRecord>()

  if (error || !data || !data.qr_code) {
    return null
  }
  const expiresMs = new Date(resolveOrderExpiresAt(data)).getTime()
  if (expiresMs <= Date.now() + 60 * 1000) {
    return null
  }
  return data
}

async function createOrder(request: Request, payload: Record<string, unknown>) {
  const userId = await requireUserId(request)
  const planCode = parsePlanCode(payload.planCode)
  const plan = await getPlanByCode(planCode)
  const { mockMode, notifyUrl } = getAlipayEnv()

  if (!mockMode) {
    const existing = await findReusablePendingOrder(userId, plan.id)
    if (existing && existing.qr_code) {
      return jsonResponse({
        ok: true,
        provider: 'alipay',
        orderNo: existing.order_no,
        planCode: plan.code,
        amount: existing.amount,
        orderStatus: 'pending',
        qrCode: existing.qr_code,
        payUrl: existing.qr_code,
        expiresAt: resolveOrderExpiresAt(existing),
        reused: true,
      })
    }
  }

  const orderNo = generateOrderNo()
  const expiresAt = new Date(Date.now() + ORDER_TIMEOUT_MINUTES * 60 * 1000).toISOString()

  let createdOrder: OrderRecord | null = null
  const fullInsert = await supabaseAdmin
    .from('orders')
    .insert({
      order_no: orderNo,
      user_id: userId,
      plan_id: plan.id,
      channel: 'alipay',
      amount: plan.price_cny,
      status: 'pending',
      expires_at: expiresAt,
    })
    .select('id, order_no, user_id, plan_id, channel, amount, status, created_at, paid_at, expires_at, qr_code')
    .single<OrderRecord>()

  if (!fullInsert.error && fullInsert.data) {
    createdOrder = fullInsert.data
  } else {
    // Graceful fallback if migration 005 has not been applied yet
    const legacyInsert = await supabaseAdmin
      .from('orders')
      .insert({
        order_no: orderNo,
        user_id: userId,
        plan_id: plan.id,
        channel: 'alipay',
        amount: plan.price_cny,
        status: 'pending',
      })
      .select('id, order_no, user_id, plan_id, channel, amount, status, created_at, paid_at')
      .single<OrderRecord>()

    if (legacyInsert.error || !legacyInsert.data) {
      throw new Error(legacyInsert.error?.message || fullInsert.error?.message || '创建订单失败。')
    }
    createdOrder = legacyInsert.data
  }

  if (mockMode) {
    const paid = await markOrderPaid({
      orderNo,
      providerTxnId: `MOCK_${orderNo}`,
      paidAmount: plan.price_cny,
      rawPayload: { mock: true, order_no: orderNo },
    })
    return jsonResponse({
      ok: true,
      provider: 'alipay',
      orderNo,
      planCode: plan.code,
      amount: plan.price_cny,
      orderStatus: 'paid',
      expiresAt,
      premiumExpiresAt: paid.premiumExpiresAt,
      mock: true,
    })
  }

  try {
    const alipayResponse = await callAlipayApi({
      method: 'alipay.trade.precreate',
      notifyUrl: notifyUrl || undefined,
      bizContent: {
        out_trade_no: orderNo,
        total_amount: String(plan.price_cny),
        subject: `KeyFlow ${plan.name}`,
        timeout_express: `${ORDER_TIMEOUT_MINUTES}m`,
      },
    })

    const qrCode = String(alipayResponse.qr_code ?? '')
    if (!qrCode) {
      throw new Error('支付宝未返回支付二维码。')
    }

    // Best-effort save qr_code for order reuse/resume (ignored if column missing before migration 005)
    await supabaseAdmin.from('orders').update({ qr_code: qrCode }).eq('id', createdOrder.id)

    return jsonResponse({
      ok: true,
      provider: 'alipay',
      orderNo,
      planCode: plan.code,
      amount: plan.price_cny,
      orderStatus: 'pending',
      qrCode,
      payUrl: qrCode,
      expiresAt,
    })
  } catch (error) {
    await supabaseAdmin.from('orders').update({ status: 'failed' }).eq('id', createdOrder.id)
    throw error
  }
}

async function fetchOrderForUser(orderNo: string, userId: string): Promise<OrderRecord | null> {
  const fullQuery = await supabaseAdmin
    .from('orders')
    .select('id, order_no, user_id, plan_id, channel, amount, status, created_at, paid_at, expires_at, qr_code')
    .eq('order_no', orderNo)
    .eq('user_id', userId)
    .maybeSingle<OrderRecord>()

  if (!fullQuery.error) {
    return fullQuery.data ?? null
  }

  const legacyQuery = await supabaseAdmin
    .from('orders')
    .select('id, order_no, user_id, plan_id, channel, amount, status, created_at, paid_at')
    .eq('order_no', orderNo)
    .eq('user_id', userId)
    .maybeSingle<OrderRecord>()

  return legacyQuery.data ?? null
}

async function refreshPendingOrder(order: OrderRecord) {
  const alipayResponse = await callAlipayApi({
    method: 'alipay.trade.query',
    bizContent: {
      out_trade_no: order.order_no,
    },
  })

  const tradeStatus = String(alipayResponse.trade_status ?? '')
  if (tradeStatus === 'TRADE_SUCCESS' || tradeStatus === 'TRADE_FINISHED') {
    const paidCents = parseAmountToCents(alipayResponse.total_amount)
    const expectedCents = Math.round(Number(order.amount) * 100)
    if (paidCents !== expectedCents) {
      throw new Error('支付金额与订单金额不一致。')
    }
    const paid = await markOrderPaid({
      orderNo: order.order_no,
      providerTxnId: String(alipayResponse.trade_no ?? `ALI_${order.order_no}`),
      paidAmount: Math.round(paidCents / 100),
      rawPayload: alipayResponse as JsonObject,
    })
    return {
      orderStatus: 'paid',
      premiumExpiresAt: paid.premiumExpiresAt,
    }
  }

  const expiresMs = new Date(resolveOrderExpiresAt(order)).getTime()
  if (tradeStatus === 'TRADE_CLOSED' || (tradeStatus === 'WAIT_BUYER_PAY' && Date.now() >= expiresMs)) {
    await supabaseAdmin.from('orders').update({ status: 'closed' }).eq('id', order.id)
    return {
      orderStatus: 'closed',
      premiumExpiresAt: null,
    }
  }

  return {
    orderStatus: order.status,
    premiumExpiresAt: null,
  }
}

async function getOrderStatus(request: Request, payload: Record<string, unknown>) {
  const userId = await requireUserId(request)
  const orderNo = typeof payload.orderNo === 'string' ? payload.orderNo.trim() : ''
  if (!orderNo) {
    return jsonResponse({ ok: false, error: '缺少 orderNo。' }, 400)
  }

  const order = await fetchOrderForUser(orderNo, userId)
  if (!order) {
    return jsonResponse({ ok: false, error: '订单不存在。' }, 404)
  }

  const plan = await getPlanById(order.plan_id)
  let orderStatus = order.status
  let premiumExpiresAt: string | null = null

  if (order.status === 'pending') {
    const { mockMode } = getAlipayEnv()
    if (mockMode) {
      const paid = await markOrderPaid({
        orderNo,
        providerTxnId: `MOCK_${orderNo}`,
        paidAmount: order.amount,
        rawPayload: { mock: true, order_no: orderNo },
      })
      orderStatus = 'paid'
      premiumExpiresAt = paid.premiumExpiresAt
    } else {
      try {
        const refreshed = await refreshPendingOrder(order)
        orderStatus = refreshed.orderStatus
        premiumExpiresAt = refreshed.premiumExpiresAt
      } catch (queryErr) {
        const subCode = (queryErr as { subCode?: string })?.subCode
        const expiresMs = new Date(resolveOrderExpiresAt(order)).getTime()
        if (subCode === 'ACQ.TRADE_NOT_EXIST' && Date.now() >= expiresMs) {
          await supabaseAdmin.from('orders').update({ status: 'closed' }).eq('id', order.id)
          orderStatus = 'closed'
        } else if (subCode !== 'ACQ.TRADE_NOT_EXIST') {
          throw queryErr
        }
      }
    }
  }

  if (!premiumExpiresAt && orderStatus === 'paid') {
    const { data: subscription } = await supabaseAdmin
      .from('subscriptions')
      .select('end_at')
      .eq('user_id', userId)
      .eq('status', 'active')
      .order('end_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    premiumExpiresAt = subscription?.end_at ?? null
  }

  return jsonResponse({
    ok: true,
    orderNo: order.order_no,
    orderStatus,
    amount: order.amount,
    planCode: plan?.code ?? null,
    planName: plan?.name ?? null,
    expiresAt: resolveOrderExpiresAt(order),
    premiumExpiresAt,
    paidAt: order.paid_at,
  })
}

async function cancelOrder(request: Request, payload: Record<string, unknown>) {
  const userId = await requireUserId(request)
  const orderNo = typeof payload.orderNo === 'string' ? payload.orderNo.trim() : ''
  if (!orderNo) {
    return jsonResponse({ ok: false, error: '缺少 orderNo。' }, 400)
  }

  const order = await fetchOrderForUser(orderNo, userId)
  if (!order) {
    return jsonResponse({ ok: false, error: '订单不存在。' }, 404)
  }

  if (order.status === 'paid') {
    return jsonResponse({ ok: false, error: '已支付订单无法取消。' }, 400)
  }

  if (order.status === 'closed') {
    return jsonResponse({
      ok: true,
      orderNo: order.order_no,
      orderStatus: 'closed',
    })
  }

  const { mockMode } = getAlipayEnv()
  if (!mockMode) {
    try {
      await callAlipayApi({
        method: 'alipay.trade.close',
        bizContent: {
          out_trade_no: order.order_no,
        },
      })
    } catch (closeErr) {
      const subCode = (closeErr as { subCode?: string })?.subCode
      // Trade never scanned/created on Alipay side can still be safely closed locally
      if (subCode !== 'ACQ.TRADE_NOT_EXIST' && subCode !== 'ACQ.TRADE_STATUS_ERROR') {
        throw closeErr
      }
    }
  }

  await supabaseAdmin.from('orders').update({ status: 'closed' }).eq('id', order.id).eq('status', 'pending')

  return jsonResponse({
    ok: true,
    orderNo: order.order_no,
    orderStatus: 'closed',
  })
}

serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (request.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405)
  }

  try {
    const payload = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const action = (typeof payload.action === 'string' ? payload.action : 'create') as PaymentAction

    if (action === 'status') {
      return await getOrderStatus(request, payload)
    }

    if (action === 'cancel') {
      return await cancelOrder(request, payload)
    }

    return await createOrder(request, payload)
  } catch (error) {
    const message = error instanceof Error ? error.message : '支付请求失败。'
    return jsonResponse({ ok: false, error: message }, 400)
  }
})
