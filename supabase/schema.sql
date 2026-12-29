-- Plan B Team: fresh Supabase schema
-- Run the entire file once in Supabase > SQL Editor > New query.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default 'New teammate',
  email text not null default '',
  role text not null default 'member' check (role in ('admin', 'member')),
  approval_status text not null default 'pending' check (approval_status in ('pending', 'approved', 'rejected')),
  join_message text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  color text not null default '#5fc6b3',
  status text not null default 'active' check (status in ('active', 'completed', 'archived')),
  start_date date,
  due_date date,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects (id) on delete set null,
  title text not null,
  description text not null default '',
  status text not null default 'todo' check (status in ('backlog', 'todo', 'in_progress', 'review', 'done')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  assigned_to uuid references public.profiles (id) on delete set null,
  created_by uuid not null references public.profiles (id),
  due_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 3000),
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  task_id uuid references public.tasks (id) on delete cascade,
  message text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists projects_status_idx on public.projects (status, created_at desc);
create index if not exists tasks_project_status_idx on public.tasks (project_id, status, created_at desc);
create index if not exists tasks_assignee_idx on public.tasks (assigned_to, status, due_date);
create index if not exists comments_task_created_idx on public.comments (task_id, created_at);
create index if not exists notifications_recipient_created_idx on public.notifications (recipient_id, created_at desc);

create or replace function public.is_approved_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.approval_status = 'approved'
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin' and p.approval_status = 'approved'
  );
$$;

grant execute on function public.is_approved_member() to authenticated;
grant execute on function public.is_admin() to authenticated;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email, join_message)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), 'New teammate'),
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'join_message', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
after insert on auth.users
for each row execute procedure public.create_profile_for_new_user();

create or replace function public.touch_task_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists tasks_touch_updated_at on public.tasks;
create trigger tasks_touch_updated_at
before update on public.tasks
for each row execute procedure public.touch_task_updated_at();

-- An assigned teammate may move a task through its workflow, but cannot change its ownership or content.
create or replace function public.guard_task_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    if old.assigned_to = (select auth.uid()) then
      if new.title is distinct from old.title
        or new.description is distinct from old.description
        or new.project_id is distinct from old.project_id
        or new.priority is distinct from old.priority
        or new.assigned_to is distinct from old.assigned_to
        or new.created_by is distinct from old.created_by
        or new.due_date is distinct from old.due_date then
        raise exception 'Assigned members may only update task status.' using errcode = '42501';
      end if;
    elsif old.created_by <> (select auth.uid()) then
      raise exception 'You cannot update this task.' using errcode = '42501';
    elsif new.created_by is distinct from old.created_by then
      raise exception 'Task ownership cannot be changed.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_guard_update on public.tasks;
create trigger tasks_guard_update
before update on public.tasks
for each row execute procedure public.guard_task_update();

create or replace function public.notify_task_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.assigned_to is not null and new.assigned_to <> new.created_by
    and (tg_op = 'INSERT' or old.assigned_to is distinct from new.assigned_to) then
    insert into public.notifications (recipient_id, actor_id, task_id, message)
    values (new.assigned_to, new.created_by, new.id, 'You have been assigned a task: ' || new.title);
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status
    and new.created_by <> (select auth.uid()) then
    insert into public.notifications (recipient_id, actor_id, task_id, message)
    values (new.created_by, (select auth.uid()), new.id, 'A task you created has moved to ' || replace(new.status, '_', ' ') || ': ' || new.title);
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_notify_assignment on public.tasks;
create trigger tasks_notify_assignment
after insert or update of assigned_to, status on public.tasks
for each row execute procedure public.notify_task_assignment();

create or replace function public.notify_task_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  task_row public.tasks%rowtype;
begin
  select * into task_row from public.tasks where id = new.task_id;
  if task_row.created_by <> new.author_id then
    insert into public.notifications (recipient_id, actor_id, task_id, message)
    values (task_row.created_by, new.author_id, new.task_id, 'New comment on your task: ' || task_row.title);
  end if;
  if task_row.assigned_to is not null and task_row.assigned_to <> new.author_id
    and task_row.assigned_to <> task_row.created_by then
    insert into public.notifications (recipient_id, actor_id, task_id, message)
    values (task_row.assigned_to, new.author_id, new.task_id, 'New comment on an assigned task: ' || task_row.title);
  end if;
  return new;
end;
$$;

drop trigger if exists comments_notify on public.comments;
create trigger comments_notify
after insert on public.comments
for each row execute procedure public.notify_task_comment();

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.tasks enable row level security;
alter table public.comments enable row level security;
alter table public.notifications enable row level security;

-- A pending applicant can see only their own profile; admins can review applicants.
drop policy if exists "profile_read_self_or_admin" on public.profiles;
create policy "profile_read_self_or_admin" on public.profiles
for select to authenticated
using (
  id = (select auth.uid())
  or (select public.is_admin())
  or (approval_status = 'approved' and (select public.is_approved_member()))
);

drop policy if exists "admin_manage_profiles" on public.profiles;
create policy "admin_manage_profiles" on public.profiles
for update to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

-- Approved teammates can work with projects; only admins create, edit, or archive them.
drop policy if exists "approved_read_projects" on public.projects;
create policy "approved_read_projects" on public.projects
for select to authenticated
using ((select public.is_approved_member()));

drop policy if exists "admin_insert_projects" on public.projects;
create policy "admin_insert_projects" on public.projects
for insert to authenticated
with check ((select public.is_admin()) and created_by = (select auth.uid()));

drop policy if exists "admin_update_projects" on public.projects;
create policy "admin_update_projects" on public.projects
for update to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

drop policy if exists "admin_delete_projects" on public.projects;
create policy "admin_delete_projects" on public.projects
for delete to authenticated
using ((select public.is_admin()));

-- All approved members can see tasks. Creators/admins manage task details; assignees can move status.
drop policy if exists "approved_read_tasks" on public.tasks;
create policy "approved_read_tasks" on public.tasks
for select to authenticated
using ((select public.is_approved_member()));

drop policy if exists "approved_create_tasks" on public.tasks;
create policy "approved_create_tasks" on public.tasks
for insert to authenticated
with check ((select public.is_approved_member()) and created_by = (select auth.uid()));

drop policy if exists "authorized_update_tasks" on public.tasks;
create policy "authorized_update_tasks" on public.tasks
for update to authenticated
using (
  (select public.is_admin())
  or created_by = (select auth.uid())
  or assigned_to = (select auth.uid())
)
with check ((select public.is_approved_member()));

drop policy if exists "creator_or_admin_delete_tasks" on public.tasks;
create policy "creator_or_admin_delete_tasks" on public.tasks
for delete to authenticated
using ((select public.is_admin()) or created_by = (select auth.uid()));

-- Approved members can read and write comments as themselves.
drop policy if exists "approved_read_comments" on public.comments;
create policy "approved_read_comments" on public.comments
for select to authenticated
using ((select public.is_approved_member()));

drop policy if exists "approved_add_comments" on public.comments;
create policy "approved_add_comments" on public.comments
for insert to authenticated
with check (
  (select public.is_approved_member())
  and author_id = (select auth.uid())
  and exists (select 1 from public.tasks t where t.id = task_id)
);

drop policy if exists "author_or_admin_delete_comments" on public.comments;
create policy "author_or_admin_delete_comments" on public.comments
for delete to authenticated
using ((select public.is_admin()) or author_id = (select auth.uid()));

-- Notifications are private to their recipient; only the recipient marks them read.
drop policy if exists "recipient_read_notifications" on public.notifications;
create policy "recipient_read_notifications" on public.notifications
for select to authenticated
using (recipient_id = (select auth.uid()));

drop policy if exists "recipient_update_notifications" on public.notifications;
create policy "recipient_update_notifications" on public.notifications
for update to authenticated
using (recipient_id = (select auth.uid()))
with check (recipient_id = (select auth.uid()));

-- Optional Realtime feeds. The dashboard also works with ordinary refreshes if Realtime is disabled.
do $$
begin
  alter publication supabase_realtime add table public.profiles;
exception when duplicate_object then null;
end;
$$;
do $$
begin
  alter publication supabase_realtime add table public.projects;
exception when duplicate_object then null;
end;
$$;
do $$
begin
  alter publication supabase_realtime add table public.tasks;
exception when duplicate_object then null;
end;
$$;
do $$
begin
  alter publication supabase_realtime add table public.comments;
exception when duplicate_object then null;
end;
$$;
do $$
begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null;
end;
$$;

-- Bootstrap the first administrator after creating their account in the app:
-- update public.profiles
-- set role = 'admin', approval_status = 'approved'
-- where id = (select id from auth.users where email = 'YOUR_ADMIN_EMAIL');
