import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
    },
  })
}

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error('缺少 SUPABASE_URL 或 SUPABASE_SERVICE_ROLE_KEY。')
}

const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey)

const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000
const MAX_FAILED_PER_USER = 5
const MAX_FAILED_PER_IP = 15

// Layer 1: In-memory sliding window rate limit (active immediately per isolate)
const failedUserAttempts = new Map<string, number[]>()
const failedIpAttempts = new Map<string, number[]>()

function getClientIp(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip')?.trim()
  if (cfIp) {
    return cfIp
  }
  const forwarded = request.headers.get('x-forwarded-for') ?? ''
  const first = forwarded.split(',')[0]?.trim()
  return first || ''
}

function pruneWindow(timestamps: number[], now: number): number[] {
  const cutoff = now - RATE_LIMIT_WINDOW_MS
  return timestamps.filter((ts) => ts > cutoff)
}

function isMemoryRateLimited(store: Map<string, number[]>, key: string, maxFailures: number, now: number): boolean {
  if (!key) {
    return false
  }
  const recent = pruneWindow(store.get(key) ?? [], now)
  if (recent.length > 0) {
    store.set(key, recent)
  } else {
    store.delete(key)
  }
  return recent.length >= maxFailures
}

function recordMemoryFailure(store: Map<string, number[]>, key: string, now: number) {
  if (!key) {
    return
  }
  const recent = pruneWindow(store.get(key) ?? [], now)
  recent.push(now)
  store.set(key, recent)
}

function isMissingAttemptsTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) {
    return false
  }
  const code = String(error.code ?? '').toUpperCase()
  const msg = String(error.message ?? '').toLowerCase()
  return code === '42P01' || code === 'PGRST205' || msg.includes('redeem_attempts')
}

async function isDbRateLimited(userId: string, clientIp: string, sinceIso: string): Promise<boolean> {
  const userQuery = await supabaseAdmin
    .from('redeem_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('success', false)
    .gte('attempted_at', sinceIso)

  if (userQuery.error) {
    if (isMissingAttemptsTableError(userQuery.error)) {
      return false
    }
    return false
  }

  if ((userQuery.count ?? 0) >= MAX_FAILED_PER_USER) {
    return true
  }

  if (clientIp) {
    const ipQuery = await supabaseAdmin
      .from('redeem_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('client_ip', clientIp)
      .eq('success', false)
      .gte('attempted_at', sinceIso)

    if (!ipQuery.error && (ipQuery.count ?? 0) >= MAX_FAILED_PER_IP) {
      return true
    }
  }

  return false
}

async function recordDbAttempt(userId: string, clientIp: string, success: boolean) {
  const { error } = await supabaseAdmin.from('redeem_attempts').insert({
    user_id: userId,
    client_ip: clientIp || null,
    success,
  })
  if (error && !isMissingAttemptsTableError(error)) {
    console.error('redeem_attempts insert failed:', error.message)
  }
}

function getBearerToken(request: Request) {
  const auth = request.headers.get('Authorization') ?? ''
  if (!auth.startsWith('Bearer ')) {
    return ''
  }
  return auth.slice('Bearer '.length).trim()
}

function mapRedeemError(message: string): { status: number; error: string } {
  const lower = message.toLowerCase()
  if (lower.includes('code_not_found')) {
    return { status: 404, error: '兑换码不存在，请检查是否输入有误。' }
  }
  if (lower.includes('code_already_used')) {
    return { status: 409, error: '该兑换码已被使用，无法重复兑换。' }
  }
  if (lower.includes('code_revoked')) {
    return { status: 400, error: '该兑换码已作废，请联系管理员处理。' }
  }
  if (lower.includes('code_expired')) {
    return { status: 400, error: '该兑换码已过期，请联系管理员更换。' }
  }
  if (lower.includes('redeem_membership_code') || lower.includes('redeem_codes') || lower.includes('pgrst202')) {
    return { status: 503, error: '兑换码系统尚未完成数据库初始化，请联系管理员执行 007 迁移脚本。' }
  }
  return { status: 500, error: `兑换失败：${message}` }
}

serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (request.method !== 'POST') {
    return jsonResponse({ ok: false, error: '仅支持 POST 请求。' }, 405)
  }

  try {
    const token = getBearerToken(request)
    if (!token) {
      return jsonResponse({ ok: false, error: '请先登录后再兑换会员。' }, 401)
    }

    const { data: userData, error: userError } = await supabaseAdmin.auth.getUser(token)
    if (userError || !userData.user) {
      return jsonResponse({ ok: false, error: '登录状态已失效，请重新登录。' }, 401)
    }

    const userId = userData.user.id
    const clientIp = getClientIp(request)
    const now = Date.now()
    const sinceIso = new Date(now - RATE_LIMIT_WINDOW_MS).toISOString()

    // Check Layer 1 (memory) and Layer 2 (persistent DB) rate limits
    if (
      isMemoryRateLimited(failedUserAttempts, userId, MAX_FAILED_PER_USER, now) ||
      isMemoryRateLimited(failedIpAttempts, clientIp, MAX_FAILED_PER_IP, now) ||
      (await isDbRateLimited(userId, clientIp, sinceIso))
    ) {
      return jsonResponse({ ok: false, error: '兑换码错误次数过多，请 10 分钟后再试。' }, 429)
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const rawCode = typeof body.code === 'string' ? body.code.trim().toUpperCase() : ''

    if (rawCode.length < 6 || rawCode.length > 64 || !/^[A-Z0-9-]+$/.test(rawCode)) {
      recordMemoryFailure(failedUserAttempts, userId, now)
      recordMemoryFailure(failedIpAttempts, clientIp, now)
      await recordDbAttempt(userId, clientIp, false)
      return jsonResponse({ ok: false, error: '请输入有效的兑换码（6–64 位字母、数字或连字符）。' }, 400)
    }

    const { data: rpcData, error: rpcError } = await supabaseAdmin.rpc('redeem_membership_code', {
      p_code: rawCode,
      p_user_id: userId,
    })

    if (rpcError) {
      const mapped = mapRedeemError(rpcError.message || '')
      if (mapped.status !== 503 && mapped.status !== 500) {
        recordMemoryFailure(failedUserAttempts, userId, now)
        recordMemoryFailure(failedIpAttempts, clientIp, now)
        await recordDbAttempt(userId, clientIp, false)
      }
      return jsonResponse({ ok: false, error: mapped.error }, mapped.status)
    }

    await recordDbAttempt(userId, clientIp, true)
    failedUserAttempts.delete(userId)

    const row = (Array.isArray(rpcData) ? rpcData[0] : rpcData) as
      | { redeem_code_id: string; plan_id: string; duration_days: number; premium_expires_at: string }
      | undefined

    if (!row) {
      return jsonResponse({ ok: false, error: '兑换结果异常，请刷新会员状态查看。' }, 500)
    }

    let planName = 'PRO 会员'
    if (row.plan_id) {
      const { data: planData } = await supabaseAdmin.from('plans').select('name').eq('id', row.plan_id).maybeSingle()
      if (planData?.name) {
        planName = String(planData.name)
      }
    }

    return jsonResponse({
      ok: true,
      code: rawCode,
      planName,
      durationDays: Number(row.duration_days),
      premiumExpiresAt: row.premium_expires_at,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : '服务器内部错误。'
    return jsonResponse({ ok: false, error: message }, 500)
  }
})
