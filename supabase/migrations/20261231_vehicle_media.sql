-- Run once in the Supabase SQL Editor to enable Motors listings and video uploads.
alter table public.shiny_posts add column if not exists video_url text;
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

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-videos', 'post-videos', false, 104857600, array['video/mp4','video/webm','video/quicktime'])
on conflict (id) do update set public = false, file_size_limit = 104857600, allowed_mime_types = array['video/mp4','video/webm','video/quicktime'];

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
create policy "admins delete video files" on storage.objects for delete to authenticated
  using (bucket_id = 'post-videos' and public.is_shiny_admin());
