-- Run once in the Supabase SQL Editor to enable additional post photos.
alter table public.shiny_posts
  add column if not exists gallery_paths text[] not null default '{}';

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
