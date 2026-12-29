# Edge Functions

## Implemented functions

1. `alipay-payment` — Create / query / cancel Alipay precreate orders
2. `alipay-notify` — Alipay async webhook callback with RSA2 public-key verification
3. `wechat-payment` — Scaffold (TODO)

## Implementation rules

- Verify RSA2 signatures for all Alipay callbacks (`alipay-notify`).
- Use idempotency by unique transaction keys (`payment_events(provider, provider_txn_id)`).
- Update `orders` and `subscriptions` inside one DB transaction (`mark_order_paid` RPC).
- Keep raw callback payload in `payment_events` for audit.
- Always format Alipay request timestamps in Beijing Time (`Asia/Shanghai`, UTC+8).

## Alipay payment (`alipay-payment`)

### Request actions

- `POST /functions/v1/alipay-payment` body `{ "action": "create", "planCode": "monthly" }`
- `POST /functions/v1/alipay-payment` body `{ "action": "status", "orderNo": "ALI..." }`
- `POST /functions/v1/alipay-payment` body `{ "action": "cancel", "orderNo": "ALI..." }`

### Required secrets

Set these in Supabase Edge Functions secrets:

- `ALIPAY_ENABLED` (default: `false`; must be explicitly set to `true` to enable real Alipay order creation)
- `ALIPAY_APP_ID`
- `ALIPAY_PRIVATE_KEY` (PKCS#8 application private key)
- `ALIPAY_PUBLIC_KEY` (Alipay public key — required for `alipay-notify` webhook RSA2 verification)
- `ALIPAY_GATEWAY` (optional, default: `https://openapi.alipay.com/gateway.do`)
- `ALIPAY_NOTIFY_URL` (optional, default: `${SUPABASE_URL}/functions/v1/alipay-notify`)

> **Security note:** `ALIPAY_MOCK` has been permanently removed for security reasons and is ignored by the runtime. Online Alipay order creation is disabled unless `ALIPAY_ENABLED=true`.

### Deploy commands

```bash
supabase functions deploy alipay-payment
supabase functions deploy alipay-notify
```
