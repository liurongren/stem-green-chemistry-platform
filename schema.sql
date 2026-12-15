-- STEM绿色化学在线教学平台数据库初始化脚本
-- 在 Supabase Dashboard -> SQL Editor 中完整执行。
-- 注意：本脚本不会创建教师账号；教师账号需在 Authentication 中创建后再加入 admin_users。

create extension if not exists pgcrypto;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  experiment_id text not null check (experiment_id in ('fruit-battery','thermochromic','fruit-adsorption','plastic-reuse')),
  student_name text not null,
  class_name text not null,
  title text not null,
  objective text not null,
  principle text default '',
  materials text default '',
  variables text default '',
  procedure text not null,
  expected text default '',
  safety text default '',
  data_plan text default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create table if not exists public.submission_files (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  file_path text not null unique,
  file_name text not null,
  file_size bigint not null,
  mime_type text,
  created_at timestamptz not null default now()
);

create index if not exists submissions_status_created_idx on public.submissions(status, created_at desc);
create index if not exists submissions_experiment_idx on public.submissions(experiment_id);
create index if not exists submission_files_submission_idx on public.submission_files(submission_id);

-- 安全辅助函数：允许策略判断待审核记录是否存在，同时不向匿名用户开放待审核记录内容。
create or replace function public.is_pending_submission(submission_uuid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.submissions s
    where s.id = submission_uuid and s.status = 'pending'
  );
$$;

revoke all on function public.is_pending_submission(uuid) from public;
grant execute on function public.is_pending_submission(uuid) to anon, authenticated;


alter table public.admin_users enable row level security;
alter table public.submissions enable row level security;
alter table public.submission_files enable row level security;

-- 管理员身份只能由已登录管理员本人读取；管理员名单由项目负责人通过 SQL 管理。
drop policy if exists "admin reads own record" on public.admin_users;
create policy "admin reads own record" on public.admin_users
for select to authenticated using (user_id = auth.uid());

-- 学生可以匿名提交待审核方案；匿名用户不能指定公开状态。
drop policy if exists "anyone submits pending" on public.submissions;
create policy "anyone submits pending" on public.submissions
for insert to anon, authenticated
with check (status = 'pending');

-- 全体访问者只能读取审核通过的方案；管理员可读取全部方案。
drop policy if exists "read approved or admin" on public.submissions;
create policy "read approved or admin" on public.submissions
for select to anon, authenticated
using (
  status = 'approved'
  or exists (select 1 from public.admin_users a where a.user_id = auth.uid())
);

drop policy if exists "admin updates submissions" on public.submissions;
create policy "admin updates submissions" on public.submissions
for update to authenticated
using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

-- 学生提交附件元数据；管理员或对应已公开方案可读取附件元数据。
drop policy if exists "anyone adds file metadata" on public.submission_files;
create policy "anyone adds file metadata" on public.submission_files
for insert to anon, authenticated
with check (public.is_pending_submission(submission_id));

drop policy if exists "read approved file metadata or admin" on public.submission_files;
create policy "read approved file metadata or admin" on public.submission_files
for select to anon, authenticated
using (
  exists (select 1 from public.submissions s where s.id = submission_id and s.status = 'approved')
  or exists (select 1 from public.admin_users a where a.user_id = auth.uid())
);

-- 创建私有附件桶。文件路径格式：<submission_uuid>/<filename>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'experiment-files', 'experiment-files', false, 15728640,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/png','image/jpeg'
  ]
)
on conflict (id) do update set
  public = false,
  file_size_limit = 15728640,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "anonymous uploads experiment files" on storage.objects;
create policy "anonymous uploads experiment files" on storage.objects
for insert to anon, authenticated
with check (
  bucket_id = 'experiment-files'
  and public.is_pending_submission(((storage.foldername(name))[1])::uuid)
);

drop policy if exists "read approved files or admin" on storage.objects;
create policy "read approved files or admin" on storage.objects
for select to anon, authenticated
using (
  bucket_id = 'experiment-files'
  and (
    exists (
      select 1 from public.submission_files f
      join public.submissions s on s.id = f.submission_id
      where f.file_path = name and s.status = 'approved'
    )
    or exists (select 1 from public.admin_users a where a.user_id = auth.uid())
  )
);

-- 启用实时变更推送（若已存在则忽略）。
do $$
begin
  alter publication supabase_realtime add table public.submissions;
exception when duplicate_object then null;
when undefined_object then null;
end $$;

-- 管理员添加方式示例（先在 Authentication -> Users 创建用户，再执行）：
-- insert into public.admin_users(user_id, display_name)
-- values ('替换为教师Auth用户UUID', '化学教师');
