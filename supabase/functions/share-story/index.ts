import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.121.0';

const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

Deno.serve(async request => {
  const url = new URL(request.url);
  const slug = (url.searchParams.get('slug') || '').slice(0, 120);
  const site = 'https://shinythings.co.ke/';
  const fallback = `${site}?story=${encodeURIComponent(slug)}`;
  const headers = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300', 'x-content-type-options': 'nosniff' };

  if (!/^[a-z0-9-]+$/i.test(slug)) return new Response(null, { status: 302, headers: { ...headers, location: site } });

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!supabaseUrl || !anonKey) return new Response(null, { status: 302, headers: { ...headers, location: fallback } });

  const supabase = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: post } = await supabase.from('shiny_posts').select('slug,title,excerpt,category,cover_path,gallery_paths').eq('slug', slug).eq('status', 'published').maybeSingle();
  if (!post) return new Response(null, { status: 302, headers: { ...headers, location: fallback } });

  const imagePaths = [...new Set([post.cover_path, ...(post.gallery_paths || [])].filter(Boolean))].slice(0, 8);
  const signedImages = await Promise.all(imagePaths.map(async path => {
    const { data } = await supabase.storage.from('post-covers').createSignedUrl(path, 604800);
    return data?.signedUrl || null;
  }));
  const images = [...signedImages.filter(Boolean), `${site}social-card.png`];
  const imageMeta = images.map(image => `<meta property="og:image" content="${esc(image)}"><meta property="og:image:alt" content="${esc(post.title)} | Shiny Things">`).join('');
  const title = `${post.title} | Shiny Things Kenya`;
  const section = post.category || 'News';
  const description = `${section} · ${post.excerpt || 'Read this story from Shiny Things Kenya.'}`;
  const target = `${site}?story=${encodeURIComponent(post.slug)}`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(description)}"><meta property="og:type" content="article"><meta property="og:site_name" content="Shiny Things"><meta property="article:section" content="${esc(section)}">${imageMeta}<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(request.url)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(description)}"><meta name="twitter:image" content="${esc(images[0])}"><meta http-equiv="refresh" content="0;url=${esc(target)}"></head><body><p><a href="${esc(target)}">Read ${esc(post.title)} on Shiny Things</a></p><script>location.replace(${JSON.stringify(target)})</script></body></html>`;
  return new Response(html, { status: 200, headers });
});
