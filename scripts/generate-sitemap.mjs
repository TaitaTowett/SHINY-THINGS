import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const configPath = path.join(root, 'supabase-config.js');
const sitemapPath = path.join(root, 'sitemap.xml');
const baseURL = 'https://shinythings.co.ke/';
const xmlEscape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
const entries = new Map([[baseURL, null]]);

try {
  const configText = await readFile(configPath, 'utf8');
  const projectURL = configText.match(/url:\s*'([^']+)'/)?.[1];
  const publicKey = configText.match(/anonKey:\s*'([^']+)'/)?.[1];
  if (!projectURL || !publicKey) throw new Error('Public Supabase configuration was not found.');

  let offset = 0;
  const pageSize = 1000;
  while (offset < 50000) {
    const endpoint = new URL('/rest/v1/shiny_posts', projectURL);
    endpoint.searchParams.set('select', 'slug,updated_at,published_at');
    endpoint.searchParams.set('status', 'eq.published');
    endpoint.searchParams.set('order', 'published_at.desc');
    endpoint.searchParams.set('limit', String(pageSize));
    endpoint.searchParams.set('offset', String(offset));
    const response = await fetch(endpoint, {
      headers: { apikey: publicKey, authorization: `Bearer ${publicKey}` }
    });
    if (!response.ok) throw new Error(`Supabase returned HTTP ${response.status}.`);
    const posts = await response.json();
    for (const post of posts) {
      if (!post.slug || !/^[a-z0-9-]+$/i.test(post.slug)) continue;
      const url = `${baseURL}?story=${encodeURIComponent(post.slug)}`;
      entries.set(url, post.updated_at || post.published_at || null);
    }
    if (posts.length < pageSize) break;
    offset += pageSize;
  }
} catch (error) {
  console.warn(`Could not refresh published story URLs; keeping the homepage in the sitemap. ${error.message}`);
}

const urls = [...entries].map(([url, modified]) => `  <url><loc>${xmlEscape(url)}</loc>${modified ? `<lastmod>${xmlEscape(new Date(modified).toISOString().slice(0, 10))}</lastmod>` : ''}</url>`).join('\n');
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
await writeFile(sitemapPath, sitemap, 'utf8');
console.log(`Wrote sitemap.xml with ${entries.size} public URLs.`);
