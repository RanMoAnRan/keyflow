begin;

-- ============================================================================
-- 1. 新增全局功能开关表 public.app_settings
--    所有访客与用户可只读获取配置，写入仅允许超管通过 admin-api (service_role)
-- ============================================================================
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;

revoke all on public.app_settings from public, anon, authenticated;
grant select on public.app_settings to anon, authenticated;
grant select, insert, update, delete on public.app_settings to service_role;

drop policy if exists app_settings_public_read on public.app_settings;
create policy app_settings_public_read
  on public.app_settings
  for select
  to anon, authenticated
  using (true);

-- ============================================================================
-- 2. 预置默认开关：词库分层 + 首章免费试练（默认开启）
-- ============================================================================
insert into public.app_settings (key, value, description)
values (
  'dict_tiering_enabled',
  'true'::jsonb,
  '词库分层 + 首章免费试练开关：开启后仅 15 本核心词库全本免费，其余词库仅第 1 章免费试练；关闭后所有词库及章节全部免费开放'
)
on conflict (key) do nothing;

commit;
