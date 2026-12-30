# Shiny Things

Shiny Things is an original, green-and-yellow editorial site for stories about Kenya. Readers see published stories and sharing links. Approved admins use the private editorial desk to draft, edit, publish, and review readership totals.

## View the site

- [Custom domain](https://shinythings.co.ke)
- [GitHub Pages](https://taitatowett.github.io/SHINY-THINGS/)

## Secure admin publishing setup

GitHub Pages serves the public files. Supabase provides shared article storage, admin authentication, and cover-photo storage. The database policies in `supabase/schema.sql` let visitors read published stories only. Drafts, editing, deletes, cover uploads, and view totals require an approved admin user.

1. Create a Supabase project on the Free plan.
2. In the Supabase SQL Editor, run `supabase/schema.sql`.
3. In **Authentication → Users**, create an account for each editor. Public visitors do not get a sign-up form.
4. For each editor, copy the user's UUID from Auth and run `insert into public.shiny_admins (user_id) values ('USER_UUID');` in the SQL Editor.
5. In **Project Settings → API**, copy the Project URL and the public anon/publishable key into `supabase-config.js` as `url` and `anonKey`.
6. Install the Supabase CLI, run `supabase login`, then run `supabase link --project-ref YOUR_PROJECT_REF` from this repository and `supabase functions deploy share-story`. This enables story-specific social preview titles and cover photos.
7. Commit and push `supabase-config.js`, then open `https://shinythings.co.ke/?admin=1` and sign in.

Only the public project URL and anon/publishable key belong in `supabase-config.js`. Never put a Supabase `service_role` or secret key in this repository. Row Level Security is the access boundary; keep the SQL policies enabled.

Supabase currently offers a Free plan, with usage limits; inactive Free projects can pause after a week. Check Supabase's [current plan details](https://supabase.com/pricing) before relying on it for a production publication schedule.

## Sharing and readership

Each story has Facebook, X, Threads, and WhatsApp share links. The `share-story` Edge Function supplies each link's headline and cover image to social previews, then sends readers to the article. **More apps / TikTok** uses the device share sheet when the browser supports it; otherwise it copies the story link. These links open the platform's share composer; they do not automatically publish through platform APIs.

The admin desk shows aggregate readership totals only. The site does not collect visitor names, email addresses, or individual reading histories.

## HTTPS

Keep the GitHub Pages custom domain set to `shinythings.co.ke`. After GitHub has issued the certificate, enable **Settings → Pages → Enforce HTTPS**. The custom-domain certificate is issued by GitHub Pages; it is separate from Supabase.
