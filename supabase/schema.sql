-- Shiny Things editorial backend. Run this in the Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.shiny_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);

create table if not exists public.shiny_posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  excerpt text not null default '',
  body_html text not null default '',
  category text not null default 'News' check (category in ('Motors','News','Business','Entertainment','Lifestyle','Opinion')),
  cover_url text,
  cover_path text,
  gallery_paths text[] not null default '{}',
  video_url text,
  video_path text,
  vehicle_make text,
  vehicle_model text,
  vehicle_year integer,
  vehicle_price text,
  vehicle_mileage text,
  vehicle_location text,
  vehicle_contact text,
  status text not null default 'draft' check (status in ('draft','published')),
  published_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.shiny_posts add column if not exists video_url text;
alter table public.shiny_posts add column if not exists gallery_paths text[] not null default '{}';
alter table public.shiny_posts add column if not exists video_path text;
alter table public.shiny_posts add column if not exists vehicle_make text;
alter table public.shiny_posts add column if not exists vehicle_model text;
alter table public.shiny_posts add column if not exists vehicle_year integer;
alter table public.shiny_posts add column if not exists vehicle_price text;
alter table public.shiny_posts add column if not exists vehicle_mileage text;
alter table public.shiny_posts add column if not exists vehicle_location text;
alter table public.shiny_posts add column if not exists vehicle_contact text;
alter table public.shiny_posts drop constraint if exists shiny_posts_category_check;
alter table public.shiny_posts add constraint shiny_posts_category_check
  check (category in ('Motors','News','Business','Entertainment','Lifestyle','Opinion'));

create table if not exists public.shiny_post_metrics (
  post_id uuid primary key references public.shiny_posts(id) on delete cascade,
  view_count bigint not null default 0 check (view_count >= 0)
);

create or replace function public.is_shiny_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.shiny_admins a where a.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_shiny_admin() from public;
grant execute on function public.is_shiny_admin() to anon, authenticated;

alter table public.shiny_admins enable row level security;
alter table public.shiny_posts enable row level security;
alter table public.shiny_post_metrics enable row level security;

revoke all on public.shiny_admins from anon, authenticated;
revoke all on public.shiny_posts from anon, authenticated;
revoke all on public.shiny_post_metrics from anon, authenticated;

grant select on public.shiny_admins to authenticated;
grant select, insert, update, delete on public.shiny_posts to authenticated;
grant select on public.shiny_posts to anon;
grant select on public.shiny_post_metrics to authenticated;

drop policy if exists "admins can read their own admin row" on public.shiny_admins;
create policy "admins can read their own admin row"
  on public.shiny_admins for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "public reads published stories and admins read all" on public.shiny_posts;
create policy "public reads published stories and admins read all"
  on public.shiny_posts for select to anon, authenticated
  using (status = 'published' or public.is_shiny_admin());

drop policy if exists "admins insert stories" on public.shiny_posts;
create policy "admins insert stories"
  on public.shiny_posts for insert to authenticated
  with check (public.is_shiny_admin());

drop policy if exists "admins update stories" on public.shiny_posts;
create policy "admins update stories"
  on public.shiny_posts for update to authenticated
  using (public.is_shiny_admin()) with check (public.is_shiny_admin());

drop policy if exists "admins delete stories" on public.shiny_posts;
create policy "admins delete stories"
  on public.shiny_posts for delete to authenticated
  using (public.is_shiny_admin());

drop policy if exists "admins read private readership totals" on public.shiny_post_metrics;
create policy "admins read private readership totals"
  on public.shiny_post_metrics for select to authenticated
  using (public.is_shiny_admin());

create or replace function public.record_shiny_view(p_post_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.shiny_post_metrics (post_id, view_count)
  select p.id, 1
    from public.shiny_posts p
   where p.id = p_post_id and p.status = 'published'
  on conflict (post_id)
  do update set view_count = public.shiny_post_metrics.view_count + 1;
$$;

revoke all on function public.record_shiny_view(uuid) from public;
grant execute on function public.record_shiny_view(uuid) to anon, authenticated;

create or replace function public.shiny_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists shiny_posts_touch_updated_at on public.shiny_posts;
create trigger shiny_posts_touch_updated_at
before update on public.shiny_posts
for each row execute function public.shiny_touch_updated_at();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-covers', 'post-covers', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 10485760, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-videos', 'post-videos', false, 104857600, array['video/mp4','video/webm','video/quicktime'])
on conflict (id) do update set public = false, file_size_limit = 104857600, allowed_mime_types = array['video/mp4','video/webm','video/quicktime'];

drop policy if exists "public can read published cover files" on storage.objects;
create policy "public can read published cover files"
  on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'post-covers'
    and (
      public.is_shiny_admin()
      or exists (
        select 1 from public.shiny_posts p
         where p.status = 'published'
           and (p.cover_path = storage.objects.name or storage.objects.name = any(p.gallery_paths))
      )
    )
  );

drop policy if exists "admins upload cover files" on storage.objects;
create policy "admins upload cover files"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'post-covers' and public.is_shiny_admin());

drop policy if exists "admins update cover files" on storage.objects;
create policy "admins update cover files"
  on storage.objects for update to authenticated
  using (bucket_id = 'post-covers' and public.is_shiny_admin())
  with check (bucket_id = 'post-covers' and public.is_shiny_admin());

drop policy if exists "admins delete cover files" on storage.objects;
create policy "admins delete cover files"
  on storage.objects for delete to authenticated
  using (bucket_id = 'post-covers' and public.is_shiny_admin());

drop policy if exists "public can read published video files" on storage.objects;
create policy "public can read published video files"
  on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'post-videos'
    and (
      public.is_shiny_admin()
      or exists (
        select 1 from public.shiny_posts p
         where p.video_path = storage.objects.name and p.status = 'published'
      )
    )
  );

drop policy if exists "admins upload video files" on storage.objects;
create policy "admins upload video files"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'post-videos' and public.is_shiny_admin());

drop policy if exists "admins update video files" on storage.objects;
create policy "admins update video files"
  on storage.objects for update to authenticated
  using (bucket_id = 'post-videos' and public.is_shiny_admin())
  with check (bucket_id = 'post-videos' and public.is_shiny_admin());

drop policy if exists "admins delete video files" on storage.objects;
create policy "admins delete video files"
  on storage.objects for delete to authenticated
  using (bucket_id = 'post-videos' and public.is_shiny_admin());

-- After creating an admin under Authentication > Users, grant that user access:
-- insert into public.shiny_admins (user_id) values ('AUTH_USER_UUID_HERE');
