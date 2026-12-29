begin;

-- ============================================================================
-- 1. 纵深防御：显式收回 anon / authenticated 对核心计费表的冗余写权限
--    保留必要的只读权限，写操作仅允许服务端 Edge Function (service_role) 执行
-- ============================================================================
revoke insert, update, delete, truncate on public.subscriptions, public.orders, public.plans from public, anon, authenticated;
revoke all on public.payment_events from public, anon, authenticated;

grant select on public.plans to anon, authenticated;
grant select on public.subscriptions, public.orders to authenticated;
grant select, insert, update, delete on public.subscriptions, public.orders, public.plans, public.payment_events to service_role;

-- ============================================================================
-- 2. 新增跨实例持久化兑换码尝试日志表 public.redeem_attempts
--    用于 Edge Function 按用户/IP 做 10 分钟滑动窗口失败限流，防止高频爆破或撞库
-- ============================================================================
create table if not exists public.redeem_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  client_ip text,
  success boolean not null default false,
  attempted_at timestamptz not null default now()
);

create index if not exists idx_redeem_attempts_user_time
  on public.redeem_attempts(user_id, attempted_at desc)
  where not success;

create index if not exists idx_redeem_attempts_ip_time
  on public.redeem_attempts(client_ip, attempted_at desc)
  where not success and client_ip is not null;

alter table public.redeem_attempts enable row level security;

revoke all on public.redeem_attempts from public, anon, authenticated;
grant select, insert, delete on public.redeem_attempts to service_role;

commit;
