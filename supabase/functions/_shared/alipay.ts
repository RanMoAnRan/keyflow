export type JsonValue = string | number | boolean | null | JsonObject | JsonValue[]
export type JsonObject = { [key: string]: JsonValue }

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

export function jsonResponse(data: JsonObject, status = 200) {
  return Response.json(data, {
    status,
    headers: corsHeaders,
  })
}

function normalizePem(pem: string) {
  return pem.replace(/\\n/g, '\n').trim()
}

function getPemContent(pem: string) {
  return normalizePem(pem)
    .replace(/-----BEGIN [^-]+-----/g, '')
    .replace(/-----END [^-]+-----/g, '')
    .replace(/\s+/g, '')
}

function fromBase64(base64: string) {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

function toBase64(bytes: Uint8Array) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary)
}

export async function signRsa2(content: string, privateKeyPem: string) {
  const keyData = fromBase64(getPemContent(privateKeyPem))
  const cryptoKey = await crypto.subtle.importKey('pkcs8', keyData.buffer, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', cryptoKey, new TextEncoder().encode(content))
  return toBase64(new Uint8Array(signature))
}

export async function verifyRsa2(content: string, signatureBase64: string, publicKeyPem: string) {
  try {
    const keyData = fromBase64(getPemContent(publicKeyPem))
    const cryptoKey = await crypto.subtle.importKey('spki', keyData.buffer, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, [
      'verify',
    ])
    const signature = fromBase64(signatureBase64.replace(/\s+/g, ''))
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', cryptoKey, signature, new TextEncoder().encode(content))
  } catch {
    return false
  }
}

/**
 * Alipay requires timestamp in Beijing Time (UTC+8) format: yyyy-MM-dd HH:mm:ss
 */
export function formatAlipayTimestamp(date = new Date()) {
  const shanghaiMs = date.getTime() + 8 * 60 * 60 * 1000
  const shanghai = new Date(shanghaiMs)
  const year = shanghai.getUTCFullYear()
  const month = String(shanghai.getUTCMonth() + 1).padStart(2, '0')
  const day = String(shanghai.getUTCDate()).padStart(2, '0')
  const hour = String(shanghai.getUTCHours()).padStart(2, '0')
  const minute = String(shanghai.getUTCMinutes()).padStart(2, '0')
  const second = String(shanghai.getUTCSeconds()).padStart(2, '0')
  return `${year}-${month}-${day} ${hour}:${minute}:${second}`
}

export function buildSignContent(params: Record<string, string>) {
  return Object.keys(params)
    .filter((key) => key !== 'sign' && key !== 'sign_type' && params[key] !== undefined && params[key] !== '')
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&')
}

export function parseAmountToCents(value: unknown): number {
  const raw = String(value ?? '').trim()
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
    throw new Error('支付宝返回金额格式异常。')
  }
  const [whole, frac = ''] = raw.split('.')
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'))
  if (!Number.isSafeInteger(cents) || cents <= 0) {
    throw new Error('支付宝返回金额异常。')
  }
  return cents
}

export function getAlipayEnv() {
  const supabaseUrl = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/+$/, '')
  const enabled = (Deno.env.get('ALIPAY_ENABLED') ?? '').toLowerCase() === 'true'
  const appId = Deno.env.get('ALIPAY_APP_ID') ?? ''
  const privateKey = Deno.env.get('ALIPAY_PRIVATE_KEY') ?? ''
  const publicKey = Deno.env.get('ALIPAY_PUBLIC_KEY') ?? ''
  const gateway = Deno.env.get('ALIPAY_GATEWAY') || 'https://openapi.alipay.com/gateway.do'
  const notifyUrl = Deno.env.get('ALIPAY_NOTIFY_URL') || (supabaseUrl ? `${supabaseUrl}/functions/v1/alipay-notify` : '')

  return {
    enabled,
    appId,
    privateKey,
    publicKey,
    gateway,
    notifyUrl,
  }
}

export async function callAlipayApi(params: { method: string; bizContent: JsonObject; notifyUrl?: string }) {
  const { appId, privateKey, gateway } = getAlipayEnv()
  if (!appId || !privateKey) {
    throw new Error('支付宝参数未配置，请设置 ALIPAY_APP_ID 和 ALIPAY_PRIVATE_KEY。')
  }

  const requestParams: Record<string, string> = {
    app_id: appId,
    method: params.method,
    format: 'JSON',
    charset: 'utf-8',
    sign_type: 'RSA2',
    timestamp: formatAlipayTimestamp(),
    version: '1.0',
    biz_content: JSON.stringify(params.bizContent),
  }

  if (params.notifyUrl) {
    requestParams.notify_url = params.notifyUrl
  }

  const signContent = buildSignContent(requestParams)
  const sign = await signRsa2(signContent, privateKey)
  const formData = new URLSearchParams({ ...requestParams, sign })

  const response = await fetch(gateway, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8',
    },
    body: formData,
  })

  if (!response.ok) {
    throw new Error(`支付宝网关请求失败：HTTP ${response.status}`)
  }

  const json = (await response.json()) as Record<string, unknown>
  const responseKey = `${params.method.replace(/\./g, '_')}_response`
  const data = json[responseKey] as Record<string, unknown> | undefined
  if (!data) {
    throw new Error('支付宝返回格式异常。')
  }

  if (String(data.code ?? '') !== '10000') {
    const subCode = String(data.sub_code ?? '')
    const errorMessage = String(data.sub_msg ?? data.msg ?? '支付宝返回失败')
    const err = new Error(errorMessage) as Error & { subCode?: string }
    err.subCode = subCode
    throw err
  }

  return data
}
