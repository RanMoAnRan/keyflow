begin;

-- ============================================================================
-- 1. 严重安全加固：收回 SECURITY DEFINER 函数对 public / anon / authenticated 的执行权限
--    防止任何持有 anon key 的人直接调用 RPC 伪造支付成功或绕过注册限流。
-- ============================================================================
do $$
begin
  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'register_user_with_password'
  ) then
    revoke execute on function public.register_user_with_password(text, text) from public, anon, authenticated;
    grant execute on function public.register_user_with_password(text, text) to service_role;
  end if;

  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'mark_order_paid'
  ) then
    revoke execute on function public.mark_order_paid(text, text, text, integer, jsonb) from public, anon, authenticated;
    grant execute on function public.mark_order_paid(text, text, text, integer, jsonb) to service_role;
  end if;

  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'handle_new_user'
  ) then
    revoke execute on function public.handle_new_user() from public, anon, authenticated;
  end if;
end;
$$;

-- 固定触发器函数的 search_path（消除 Supabase Security Advisor 警告）
alter function public.touch_profile_updated_at() set search_path = public;

-- ============================================================================
-- 2. 为暴露在 public schema 但未开启 RLS 的 3 张表开启 RLS，并补充最小权限策略
-- ============================================================================
alter table public.user_daily_plan enable row level security;
alter table public.share_tokens enable row level security;
alter table public.share_redeems enable row level security;

-- user_daily_plan：仅允许用户本人读写自己的每日计划
drop policy if exists user_daily_plan_select_own on public.user_daily_plan;
create policy user_daily_plan_select_own on public.user_daily_plan
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists user_daily_plan_insert_own on public.user_daily_plan;
create policy user_daily_plan_insert_own on public.user_daily_plan
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists user_daily_plan_update_own on public.user_daily_plan;
create policy user_daily_plan_update_own on public.user_daily_plan
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- share_tokens：默认仅允许创建者查看自己创建的分享码（兑换逻辑建议后续走 Edge Function）
drop policy if exists share_tokens_select_own on public.share_tokens;
create policy share_tokens_select_own on public.share_tokens
  for select to authenticated
  using ((select auth.uid()) = owner_user_id);

-- share_redeems：仅允许兑换者本人查看自己的兑换记录
drop policy if exists share_redeems_select_own on public.share_redeems;
create policy share_redeems_select_own on public.share_redeems
  for select to authenticated
  using ((select auth.uid()) = redeemer_user_id);

-- ============================================================================
-- 3. 支付订单增强：保存支付二维码与过期时间，支持未完成订单复用与续付
-- ============================================================================
alter table public.orders
  add column if not exists qr_code text,
  add column if not exists expires_at timestamptz;

create index if not exists idx_orders_user_status_created
  on public.orders(user_id, status, created_at desc);

commit;
