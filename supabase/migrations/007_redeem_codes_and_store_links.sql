begin;

-- ============================================================================
-- 1. 为 public.plans 增加第三方购买链接字段（爱发电 / 面包多 / 闲鱼等）
-- ============================================================================
alter table public.plans
  add column if not exists buy_url text;

-- ============================================================================
-- 2. 新增兑换码表 public.redeem_codes
--    仅允许服务端 Edge Function (service_role) 读写，禁止 anon / authenticated 直接访问
-- ============================================================================
create table if not exists public.redeem_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  plan_id uuid not null references public.plans(id) on delete restrict,
  duration_days int not null check (duration_days >= 1 and duration_days <= 3650),
  batch_label text,
  status text not null default 'unused' check (status in ('unused', 'used', 'revoked')),
  created_by uuid references auth.users(id) on delete set null,
  redeemed_by uuid references auth.users(id) on delete set null,
  redeemed_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_redeem_codes_status_created
  on public.redeem_codes(status, created_at desc);

create index if not exists idx_redeem_codes_batch_label
  on public.redeem_codes(batch_label);

alter table public.redeem_codes enable row level security;

revoke all on public.redeem_codes from public, anon, authenticated;
grant select, insert, update, delete on public.redeem_codes to service_role;

-- ============================================================================
-- 3. 原子核销兑换码 RPC（加行锁防止并发重复兑换）
-- ============================================================================
create or replace function public.redeem_membership_code(
  p_code text,
  p_user_id uuid
)
returns table (
  redeem_code_id uuid,
  plan_id uuid,
  duration_days int,
  premium_expires_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_normalized text;
  v_code public.redeem_codes%rowtype;
  v_base_end timestamptz;
  v_new_end timestamptz;
begin
  v_normalized := upper(trim(coalesce(p_code, '')));
  if v_normalized = '' then
    raise exception 'code_not_found';
  end if;

  if p_user_id is null then
    raise exception 'user_required';
  end if;

  select *
  into v_code
  from public.redeem_codes
  where code = v_normalized
  for update;

  if not found then
    raise exception 'code_not_found';
  end if;

  if v_code.status = 'used' then
    raise exception 'code_already_used';
  end if;

  if v_code.status = 'revoked' then
    raise exception 'code_revoked';
  end if;

  if v_code.expires_at is not null and v_code.expires_at <= now() then
    raise exception 'code_expired';
  end if;

  update public.redeem_codes
  set
    status = 'used',
    redeemed_by = p_user_id,
    redeemed_at = now()
  where id = v_code.id;

  select greatest(coalesce(max(s.end_at), now()), now())
  into v_base_end
  from public.subscriptions s
  where s.user_id = p_user_id
    and s.status = 'active'
    and s.end_at > now();

  v_new_end := v_base_end + make_interval(days => v_code.duration_days);

  insert into public.subscriptions (
    user_id,
    plan_id,
    status,
    source,
    start_at,
    end_at
  )
  values (
    p_user_id,
    v_code.plan_id,
    'active',
    'redeem_code',
    now(),
    v_new_end
  );

  return query select v_code.id, v_code.plan_id, v_code.duration_days, v_new_end;
end;
$$;

revoke all on function public.redeem_membership_code(text, uuid) from public, anon, authenticated;
grant execute on function public.redeem_membership_code(text, uuid) to service_role;

commit;
