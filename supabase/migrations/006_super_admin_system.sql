begin;

-- ============================================================================
-- 1. 为 public.profiles 增加 role 字段（user | super_admin）
--    默认全部为普通用户 'user'，仅允许服务端或 SQL Editor 手动提权为 'super_admin'
-- ============================================================================
alter table public.profiles
  add column if not exists role text not null default 'user';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_role_check'
  ) then
    alter table public.profiles
      add constraint profiles_role_check check (role in ('user', 'super_admin'));
  end if;
end;
$$;

create index if not exists idx_profiles_role
  on public.profiles(role)
  where role = 'super_admin';

-- 防止普通用户通过 REST API 或客户端 update 篡改自己的 role 字段
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.role is distinct from old.role then
    if current_user not in ('postgres', 'supabase_admin', 'service_role')
       and coalesce(auth.role(), '') <> 'service_role' then
      raise exception 'permission_denied: role can only be changed by server or database admin';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_role on public.profiles;
create trigger trg_protect_profile_role
before update on public.profiles
for each row
execute function public.protect_profile_role();

-- 更新 profiles RLS 策略：使用 TO authenticated + (select auth.uid())，并锁定新建记录角色为 'user'
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id and role = 'user');

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- ============================================================================
-- 2. 新增超管操作审计日志表 public.admin_audit_logs
--    仅允许服务端 Edge Function (service_role) 读写，彻底禁止 anon / authenticated 访问
-- ============================================================================
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid not null references auth.users(id) on delete restrict,
  action text not null,
  target_type text not null,
  target_id text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_audit_logs_created_at
  on public.admin_audit_logs(created_at desc);

alter table public.admin_audit_logs enable row level security;

revoke all on public.admin_audit_logs from public, anon, authenticated;
grant select, insert on public.admin_audit_logs to service_role;

commit;

-- ============================================================================
-- 3. 指定超管账号（请在上方迁移执行成功后，将邮箱改成你的账号邮箱并单独执行）
-- ============================================================================
-- update public.profiles
-- set role = 'super_admin'
-- where email = '你的超管邮箱@example.com';
--
-- 可选：验证当前超管列表
-- select id, email, nickname, role, created_at from public.profiles where role = 'super_admin';
