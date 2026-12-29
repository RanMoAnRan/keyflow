import { buildSignContent, getAlipayEnv, parseAmountToCents, verifyRsa2 } from '../_shared/alipay.ts'
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error('缺少 SUPABASE_URL 或 SUPABASE_SERVICE_ROLE_KEY。')
}

const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey)

function plain(text: string, status = 200) {
  return new Response(text, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
}

serve(async (request) => {
  if (request.method !== 'POST') {
    return plain('Method not allowed', 405)
  }

  try {
    const { appId, publicKey } = getAlipayEnv()
    if (!appId || !publicKey) {
      console.error('alipay-notify missing ALIPAY_APP_ID or ALIPAY_PUBLIC_KEY')
      return plain('failure', 500)
    }

    const rawBody = await request.text()
    const formParams = new URLSearchParams(rawBody)
    const params: Record<string, string> = {}
    for (const [key, value] of formParams.entries()) {
      params[key] = value
    }

    const signature = params.sign ?? ''
    if (!signature) {
      return plain('failure', 400)
    }

    const signContent = buildSignContent(params)
    const isValidSignature = await verifyRsa2(signContent, signature, publicKey)
    if (!isValidSignature) {
      console.error('alipay-notify invalid RSA2 signature for out_trade_no:', params.out_trade_no)
      return plain('failure', 400)
    }

    if (params.app_id !== appId) {
      console.error('alipay-notify app_id mismatch:', params.app_id)
      return plain('failure', 400)
    }

    const orderNo = (params.out_trade_no ?? '').trim()
    const tradeStatus = (params.trade_status ?? '').trim()
    if (!orderNo) {
      return plain('failure', 400)
    }

    const { data: order, error: orderError } = await supabaseAdmin
      .from('orders')
      .select('id, order_no, amount, status')
      .eq('order_no', orderNo)
      .maybeSingle()

    if (orderError || !order) {
      console.error('alipay-notify order not found:', orderNo)
      return plain('failure', 404)
    }

    if (tradeStatus === 'TRADE_SUCCESS' || tradeStatus === 'TRADE_FINISHED') {
      const paidCents = parseAmountToCents(params.total_amount)
      const expectedCents = Math.round(Number(order.amount) * 100)
      if (paidCents !== expectedCents) {
        console.error('alipay-notify amount mismatch:', { orderNo, paidCents, expectedCents })
        return plain('failure', 400)
      }

      const providerTxnId = (params.trade_no ?? `ALI_${orderNo}`).trim()
      const { error: rpcError } = await supabaseAdmin.rpc('mark_order_paid', {
        p_order_no: orderNo,
        p_provider: 'alipay',
        p_provider_txn_id: providerTxnId,
        p_paid_amount: Math.round(paidCents / 100),
        p_raw_payload: params,
      })

      if (rpcError) {
        console.error('alipay-notify mark_order_paid failed:', rpcError.message)
        return plain('failure', 500)
      }
      return plain('success', 200)
    }

    if (tradeStatus === 'TRADE_CLOSED' && order.status === 'pending') {
      await supabaseAdmin.from('orders').update({ status: 'closed' }).eq('id', order.id).eq('status', 'pending')
      return plain('success', 200)
    }

    return plain('success', 200)
  } catch (error) {
    console.error('alipay-notify error:', error instanceof Error ? error.message : String(error))
    return plain('failure', 500)
  }
})
