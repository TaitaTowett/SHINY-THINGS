# Shiny Things

Shiny Things is an original, green-and-yellow editorial site for stories about Kenya. Readers see published stories and sharing links. Approved admins use the private editorial desk to draft, edit, publish, and review readership totals.

## View the site

- [Custom domain](https://shinythings.co.ke)
- [GitHub Pages](https://taitatowett.github.io/SHINY-THINGS/)

## Secure admin publishing setup

GitHub Pages serves the public files. Supabase provides shared article storage, admin authentication, and cover-photo storage. The database policies in `supabase/schema.sql` let visitors read published stories only. Drafts, editing, deletes, cover uploads, and view totals require an approved admin user.

1. Create a Supabase project on the Free plan.
2. In the Supabase SQL Editor, run `supabase/schema.sql`.
3. In **Authentication â†’ Users**, create an account for each editor. Public visitors do not get a sign-up form.
4. For each editor, copy the user's UUID from Auth and run `insert into public.shiny_admins (user_id) values ('USER_UUID');` in the SQL Editor.
5. In **Project Settings â†’ API**, copy the Project URL and the public anon/publishable key into `supabase-config.js` as `url` and `anonKey`.
6. Commit and push `supabase-config.js`, then open the [Shiny Things admin desk](https://shinythings.co.ke/?bbsh) and sign in.
7. In Authentication URL Configuration, set the Site URL to `https://shinythings.co.ke/?bbsh` and allow `https://shinythings.co.ke/?bbsh&reset=1` for password recovery redirects.

Admin sign-in uses the password for the approved Supabase Auth user. If it is forgotten, use **Forgot password?** on the admin sign-in screen and follow the email link to choose a new password.

### Motors listings, videos, and flyers

For an existing Supabase project, run [`supabase/migrations/20261231_vehicle_media.sql`](supabase/migrations/20261231_vehicle_media.sql) in the Supabase SQL Editor. A new project can use the updated `supabase/schema.sql`. In the admin desk, choose **Motors**, enter the vehicle details, add a cover photo, and optionally upload an MP4/WebM/MOV video (up to 100 MB) or paste a secure video URL. Publish the listing. Its public story page includes the vehicle details and a **Download vehicle flyer** button; the PNG includes the saved cover photo and listing details.

### Admin posting guide

1. Open [shinythings.co.ke/?bbsh](https://shinythings.co.ke/?bbsh).
2. Sign in with an account created in Supabase **Authentication â†’ Users** and approved in `public.shiny_admins`.
3. Click **New story**. Select **Motors** for a vehicle listing or another section for news.
4. Add a headline, short summary, photos, and story text. Choose several photos at once: the first is the cover and the rest appear in the gallery. For Motors, fill in the make, model, year, price, mileage, location, and seller contact. Add a video if useful.
5. Click **Publish story**. Use **Save draft** to keep it private until it is ready.
6. Open a published vehicle listing and use **Download vehicle flyer** to save its photo flyer as a PNG.

The admin link requires the Supabase URL/key in `supabase-config.js` plus an approved admin user. Do not share an admin password or add a Supabase service-role key to the site.
The `?bbsh` address makes the desk less obvious to casual visitors; Supabase authentication and admin approval still protect access.

For multiple article photos, run `supabase/migrations/20270101_multi_image_gallery.sql` in the Supabase SQL Editor. The editor supports a cover photo plus up to 12 additional photos per save.

Only the public project URL and anon/publishable key belong in `supabase-config.js`. Never put a Supabase `service_role` or secret key in this repository. Row Level Security is the access boundary; keep the SQL policies enabled.

Supabase currently offers a Free plan, with usage limits; inactive Free projects can pause after a week. Check Supabase's [current plan details](https://supabase.com/pricing) before relying on it for a production publication schedule.

## Sharing and readership

Each story has Facebook, X, Threads, and WhatsApp share links using its public `shinythings.co.ke/?story=...` address. **More apps / TikTok** uses the device share sheet when the browser supports it; otherwise it copies the story link. These links open the platform's share composer; they do not automatically publish through platform APIs. GitHub Pages supplies the site's general preview metadata for these links.

Story share links use the `share-story` Edge Function to provide the post title, section, summary, cover, and up to seven gallery images to social previews before opening the story. Deploy it with `supabase functions deploy share-story --project-ref dzxownuuwtfwyunmgrzs`. `supabase-config.js` points to the project's Supabase URL; a custom API domain can replace it for branded share links.

The admin desk shows aggregate readership totals only. The site does not collect visitor names, email addresses, or individual reading histories.

## HTTPS

Keep the GitHub Pages custom domain set to `shinythings.co.ke`. After GitHub has issued the certificate, enable **Settings â†’ Pages â†’ Enforce HTTPS**. The custom-domain certificate is issued by GitHub Pages; it is separate from Supabase.

## Search and site security

The home page includes a square PNG favicon, `WebSite` and `Organization` structured data, canonical metadata, and a branded social preview image. The GitHub Pages workflow refreshes `sitemap.xml` daily from published Supabase story slugs and again on each deployment. Submit `https://shinythings.co.ke/sitemap.xml` in Google Search Console and request indexing after a release. Search placement and Google's choice to show the name or favicon are automated and not guaranteed.

The site uses a browser-safe Supabase publishable key with row-level security; never add a service-role/secret key, `.env`, private key, or account credential to the repository. `.gitignore` blocks common local secret and tooling files from future commits. Ignore rules do not erase files already committed; rotate any credential that was ever exposed. The repository is public because it supplies the static site.

Direct story shares use the `share-story` Edge Function and open the matching story page. The function includes its cover and gallery photos in social metadata. A Supabase custom API domain such as `api.shinythings.co.ke` can provide a branded share URL; custom domains are a paid add-on and require DNS setup.
