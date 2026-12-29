-- 旅遊規劃 Supabase Schema
-- 在 Supabase SQL Editor 執行整份檔案

create table if not exists public.projects (
  id text primary key,
  name text not null default '未命名',
  destination text default '',
  start_date date,
  end_date date,
  archived boolean not null default false,
  owner_id text default '',
  updated_at bigint not null default 0,
  data jsonb not null default '{}'::jsonb
);

create index if not exists idx_projects_updated_at on public.projects (updated_at desc);
create index if not exists idx_projects_archived on public.projects (archived);

alter table public.projects enable row level security;

drop policy if exists "public read projects" on public.projects;
create policy "public read projects"
  on public.projects for select
  using (true);

drop policy if exists "public insert projects" on public.projects;
create policy "public insert projects"
  on public.projects for insert
  with check (true);

drop policy if exists "public update projects" on public.projects;
create policy "public update projects"
  on public.projects for update
  using (true)
  with check (true);

drop policy if exists "public delete projects" on public.projects;
create policy "public delete projects"
  on public.projects for delete
  using (true);

-- 開啟 Realtime（若已加入會報錯，可忽略）
alter publication supabase_realtime add table public.projects;