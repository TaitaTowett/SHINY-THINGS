(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const params = new URLSearchParams(location.search);
  const adminRoute = params.get('admin') === '1';
  const config = window.SHINY_SUPABASE || {};
  const configured = Boolean(config.url && config.anonKey);
  const client = configured && window.supabase?.createClient ? window.supabase.createClient(config.url, config.anonKey) : null;
  let posts = [];
  let adminPosts = [];
  let activeCategory = 'All';
  let pickedCover = null;
  let toastTimer;

  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const safeImageURL = value => {
    if (!value) return '';
    try { const url = new URL(value, location.href); return url.protocol === 'https:' ? url.href : ''; } catch { return ''; }
  };
  const slugify = value => String(value).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 95) || 'story';
  const dateLabel = value => {
    if (!value) return 'Just published';
    const date = new Date(value); return Number.isNaN(date.getTime()) ? 'Just published' : date.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
  };
  const notify = message => {
    const toast = $('#toast'); toast.textContent = message; toast.classList.add('visible');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('visible'), 2500);
  };
  const sanitizeRichHTML = markup => {
    const parsed = new DOMParser().parseFromString(`<div>${markup || ''}</div>`, 'text/html').body.firstElementChild;
    const allowed = new Set(['P', 'BR', 'DIV', 'STRONG', 'B', 'EM', 'I', 'U', 'UL', 'OL', 'LI', 'H2', 'H3', 'BLOCKQUOTE', 'A']);
    const cleanNode = node => {
      if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.textContent || '');
      if (node.nodeType !== Node.ELEMENT_NODE) return document.createTextNode('');
      const tag = node.tagName.toUpperCase();
      if (!allowed.has(tag)) return document.createTextNode(node.textContent || '');
      const result = document.createElement(tag.toLowerCase());
      if (tag === 'A') {
        try { const url = new URL(node.getAttribute('href') || '', location.href); if (['https:', 'http:'].includes(url.protocol)) { result.href = url.href; result.rel = 'noopener noreferrer'; } } catch { /* strip unsafe links */ }
      }
      node.childNodes.forEach(child => result.append(cleanNode(child)));
      return result;
    };
    const out = document.createElement('div'); parsed.childNodes.forEach(node => out.append(cleanNode(node))); return out.innerHTML;
  };
  const coverMarkup = (post, className = '') => {
    const url = safeImageURL(post.cover_url);
    return url ? `<div class="${className}"><img loading="lazy" src="${escapeHTML(url)}" alt="${escapeHTML(post.title)}"></div>` : `<div class="${className}"><div class="photo-placeholder"><img src="logo.svg" alt=""></div></div>`;
  };
  const metaMarkup = post => `<div class="story-meta"><time>${escapeHTML(dateLabel(post.published_at))}</time><span>✦</span><span>Shiny Things</span></div>`;
  const cardMarkup = post => `<a class="story-card" href="?story=${encodeURIComponent(post.slug)}" data-open-story="${escapeHTML(post.slug)}">${coverMarkup(post, 'story-card-photo')}<div class="story-card-copy"><span class="story-category">${escapeHTML(post.category || 'News')}</span><h3>${escapeHTML(post.title)}</h3><p>${escapeHTML(post.excerpt || '')}</p>${metaMarkup(post)}</div></a>`;

  function renderHome() {
    const list = activeCategory === 'All' ? posts : posts.filter(post => post.category === activeCategory);
    $('#listing-title').textContent = activeCategory === 'All' ? 'The latest' : activeCategory;
    $('#story-total').textContent = list.length ? `${list.length} ${list.length === 1 ? 'STORY' : 'STORIES'}` : '';
    const hasStories = list.length > 0;
    $('#empty-state').hidden = hasStories;
    $('#lead-layout').hidden = !hasStories;
    $('#story-grid').innerHTML = '';
    if (!hasStories) { $('#side-stories').innerHTML = ''; $('#lead-story').innerHTML = ''; return; }

    const [lead, ...rest] = list;
    $('#lead-story').innerHTML = `<a class="lead-card" href="?story=${encodeURIComponent(lead.slug)}" data-open-story="${escapeHTML(lead.slug)}">${coverMarkup(lead, 'lead-photo')}<div class="lead-copy"><span class="story-category">${escapeHTML(lead.category || 'News')}</span><h2>${escapeHTML(lead.title)}</h2><p>${escapeHTML(lead.excerpt || '')}</p>${metaMarkup(lead)}</div></a>`;
    const side = rest.slice(0, 3);
    $('#side-stories').innerHTML = side.map(post => `<a class="side-card" href="?story=${encodeURIComponent(post.slug)}" data-open-story="${escapeHTML(post.slug)}">${coverMarkup(post, 'side-photo')}<div class="side-copy"><span class="story-category">${escapeHTML(post.category || 'News')}</span><h3>${escapeHTML(post.title)}</h3><p>${escapeHTML(post.excerpt || '')}</p>${metaMarkup(post)}</div></a>`).join('');
    $('#story-grid').innerHTML = rest.slice(3).map(cardMarkup).join('');
  }

  function publicStoryURL(post) { return `${location.origin}${location.pathname}?story=${encodeURIComponent(post.slug)}`; }
  function shareTarget(post) {
    const base = String(config.url || '').replace(/\/+$/, '');
    return base ? `${base}/functions/v1/share-story?slug=${encodeURIComponent(post.slug)}` : publicStoryURL(post);
  }
  function shareMarkup(post) {
    const url = shareTarget(post);
    const text = `${post.title} — ${post.excerpt || 'Read on Shiny Things'}`;
    const u = encodeURIComponent(url); const t = encodeURIComponent(text);
    return `<div class="share-row"><span>SHARE THIS STORY</span><a class="share-link" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${u}">Facebook</a><a class="share-link" target="_blank" rel="noopener" href="https://x.com/intent/post?text=${t}&url=${u}">X</a><a class="share-link" target="_blank" rel="noopener" href="https://www.threads.net/intent/post?text=${encodeURIComponent(`${text} ${url}`)}">Threads</a><a class="share-link" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}">WhatsApp</a><button class="share-link" type="button" data-native-share="${escapeHTML(post.slug)}">More apps / TikTok</button><button class="share-link" type="button" data-copy-story="${escapeHTML(post.slug)}">Copy link</button></div>`;
  }

  function openStory(slug, pushState = true) {
    const post = posts.find(item => item.slug === slug);
    if (!post) { notify('That story could not be found.'); return; }
    if (pushState) history.pushState({}, '', `?story=${encodeURIComponent(post.slug)}`);
    $('#lead-layout').hidden = true; $('#latest-section').hidden = true; $('#story-view').hidden = false;
    const cover = safeImageURL(post.cover_url);
    $('#story-article').innerHTML = `<article class="article"><header class="article-head"><span class="story-category">${escapeHTML(post.category || 'News')}</span><h1>${escapeHTML(post.title)}</h1><p class="article-excerpt">${escapeHTML(post.excerpt || '')}</p>${metaMarkup(post)}</header>${cover ? `<img class="article-cover" src="${escapeHTML(cover)}" alt="${escapeHTML(post.title)}">` : ''}<div class="article-body">${sanitizeRichHTML(post.body_html)}</div>${shareMarkup(post)}</article>`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (client && !adminRoute) {
      const key = `shiny-view-${post.id}`;
      if (!sessionStorage.getItem(key)) { sessionStorage.setItem(key, '1'); client.rpc('record_shiny_view', { p_post_id: post.id }).then(() => {}).catch(() => {}); }
    }
  }

  async function loadPublicPosts() {
    if (!client) { renderHome(); return; }
    $('#load-error').hidden = true;
    const { data, error } = await client.from('shiny_posts').select('id,slug,title,excerpt,body_html,category,cover_path,status,published_at').eq('status', 'published').order('published_at', { ascending: false });
    if (error) { $('#load-error').hidden = false; renderHome(); return; }
    posts = await Promise.all((data || []).map(async post => {
      if (!post.cover_path) return post;
      const { data: signed } = await client.storage.from('post-covers').createSignedUrl(post.cover_path, 86400);
      return { ...post, cover_url: signed?.signedUrl || null };
    }));
    renderHome();
    const slug = new URLSearchParams(location.search).get('story'); if (slug) openStory(slug, false);
  }

  function setAdminMessage(text, type = 'error') {
    const box = $('#login-message'); box.textContent = text; box.dataset.type = type;
  }
  function showAdminSetup() {
    $('#admin-login').hidden = false; $('#setup-message').hidden = false;
    $('#login-form').hidden = true;
  }
  async function verifyAdmin(user) {
    const { data, error } = await client.from('shiny_admins').select('user_id').eq('user_id', user.id).maybeSingle();
    if (error || !data) { await client.auth.signOut(); setAdminMessage('This account is not approved to manage Shiny Things.'); return false; }
    $('#admin-login').hidden = true; $('#admin-dashboard').hidden = false; await loadAdminPosts(); return true;
  }
  async function startAdmin() {
    $('#public-view').hidden = true; $('#admin-view').hidden = false;
    if (!client) { showAdminSetup(); return; }
    const { data } = await client.auth.getSession();
    if (data.session?.user) await verifyAdmin(data.session.user);
  }
  async function loadAdminPosts() {
    const { data, error } = await client.from('shiny_posts').select('id,slug,title,excerpt,category,cover_path,status,published_at,updated_at,body_html').order('updated_at', { ascending: false });
    if (error) { notify('Could not load the editorial desk. Check the Supabase setup.'); return; }
    const { data: metrics } = await client.from('shiny_post_metrics').select('post_id,view_count');
    const counts = new Map((metrics || []).map(item => [item.post_id, Number(item.view_count || 0)]));
    adminPosts = await Promise.all((data || []).map(async item => {
      const { data: signed } = item.cover_path ? await client.storage.from('post-covers').createSignedUrl(item.cover_path, 86400) : { data: null };
      return { ...item, cover_url: signed?.signedUrl || null, views: counts.get(item.id) || 0 };
    }));
    $('#admin-published').textContent = adminPosts.filter(item => item.status === 'published').length;
    $('#admin-drafts').textContent = adminPosts.filter(item => item.status === 'draft').length;
    $('#admin-views').textContent = adminPosts.reduce((sum, item) => sum + Number(item.views || 0), 0).toLocaleString();
    $('#admin-story-list').innerHTML = adminPosts.length ? adminPosts.map(post => `<div class="admin-story-row"><div><span class="status-pill ${post.status === 'draft' ? 'draft' : ''}">${escapeHTML(post.status)}</span><b>${escapeHTML(post.title)}</b><small>${escapeHTML(post.category)} · ${Number(post.views || 0).toLocaleString()} views</small></div><div class="admin-row-actions"><button type="button" data-edit-story="${post.id}">Edit</button><button type="button" class="delete-story" data-delete-story="${post.id}">Delete</button></div></div>`).join('') : '<p class="setup-message">No stories yet. Write your first one here.</p>';
  }
  function resetEditor() {
    $('#story-form').reset(); $('#story-id').value = ''; $('#existing-cover').value = ''; $('#existing-cover-path').value = ''; $('#existing-published-at').value = ''; $('#story-body').innerHTML = ''; $('#cover-preview').hidden = true; $('#cover-preview').innerHTML = ''; pickedCover = null; $('#editor-heading').textContent = 'New story'; $('#publish-story').textContent = 'Publish story ↗'; $('#editor-message').textContent = '';
  }
  function editStory(post) {
    $('#story-id').value = post.id; $('#existing-cover').value = post.cover_url || ''; $('#existing-cover-path').value = post.cover_path || ''; $('#existing-published-at').value = post.published_at || ''; $('#story-title').value = post.title; $('#story-category').value = post.category || 'News'; $('#story-excerpt').value = post.excerpt || ''; $('#story-body').innerHTML = sanitizeRichHTML(post.body_html || ''); pickedCover = null;
    $('#cover-preview').innerHTML = post.cover_url ? `<img src="${escapeHTML(post.cover_url)}" alt="Cover preview"><button type="button" id="remove-cover">Remove photo</button>` : ''; $('#cover-preview').hidden = !post.cover_url;
    $('#editor-heading').textContent = 'Edit story'; $('#publish-story').textContent = post.status === 'published' ? 'Update story ↗' : 'Publish story ↗'; $('#editor-message').textContent = ''; $('#story-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  async function uploadCover() {
    if (!pickedCover) return { url: null, path: $('#existing-cover-path').value || null };
    const ext = (pickedCover.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
    const path = `covers/${crypto.randomUUID()}.${ext}`;
    const { error } = await client.storage.from('post-covers').upload(path, pickedCover, { cacheControl: '3600', upsert: false, contentType: pickedCover.type });
    if (error) throw error;
    return { url: null, path };
  }
  async function saveStory(status) {
    const title = $('#story-title').value.trim(); const body = sanitizeRichHTML($('#story-body').innerHTML);
    if (!title || !body.replace(/<[^>]*>/g, '').trim()) { $('#editor-message').textContent = 'Add a headline and story text before saving.'; return; }
    $('#editor-message').textContent = 'Saving…'; $('#publish-story').disabled = true; $('#save-draft').disabled = true;
    try {
      const cover = await uploadCover();
      const existingId = $('#story-id').value; const old = adminPosts.find(item => item.id === existingId);
      const payload = { title, slug: old?.slug || `${slugify(title)}-${Date.now().toString(36)}`, excerpt: $('#story-excerpt').value.trim(), category: $('#story-category').value, body_html: body, cover_url: cover.url, cover_path: cover.path, status, published_at: status === 'published' ? (old?.published_at || new Date().toISOString()) : null };
      const result = existingId ? await client.from('shiny_posts').update(payload).eq('id', existingId).select('id').single() : await client.from('shiny_posts').insert(payload).select('id').single();
      if (result.error) throw result.error;
      if (old?.cover_path && old.cover_path !== cover.path) await client.storage.from('post-covers').remove([old.cover_path]);
      resetEditor(); await loadAdminPosts(); await loadPublicPosts(); notify(status === 'published' ? 'Story published.' : 'Draft saved.');
    } catch (error) { $('#editor-message').textContent = error.message || 'Could not save this story.'; }
    finally { $('#publish-story').disabled = false; $('#save-draft').disabled = false; }
  }
  function bindAdmin() {
    $('#login-form').addEventListener('submit', async event => {
      event.preventDefault(); if (!client) return;
      setAdminMessage('Signing in…', 'info');
      const { data, error } = await client.auth.signInWithPassword({ email: $('#admin-email').value.trim(), password: $('#admin-password').value });
      if (error) { setAdminMessage('Sign-in failed. Check your email and password.'); return; }
      if (!await verifyAdmin(data.user)) return;
    });
    $('#sign-out').addEventListener('click', async () => { await client.auth.signOut(); $('#admin-dashboard').hidden = true; $('#admin-login').hidden = false; $('#login-form').reset(); setAdminMessage(''); });
    $('#admin-home').addEventListener('click', () => { location.href = location.pathname; });
    $('#new-story').addEventListener('click', resetEditor);
    $('#save-draft').addEventListener('click', () => saveStory('draft'));
    $('#story-form').addEventListener('submit', event => { event.preventDefault(); saveStory('published'); });
    $('#story-cover').addEventListener('change', event => {
      pickedCover = event.target.files[0] || null; if (!pickedCover) return;
      const preview = URL.createObjectURL(pickedCover); $('#cover-preview').hidden = false; $('#cover-preview').innerHTML = `<img src="${preview}" alt="Cover preview"><button type="button" id="remove-cover">Remove photo</button>`;
    });
    $('#story-body').addEventListener('click', () => { $('#editor-message').textContent = ''; });
    $$('.rich-tools [data-format]').forEach(button => button.addEventListener('click', () => { $('#story-body').focus(); document.execCommand(button.dataset.format, false); }));
    $('#cover-preview').addEventListener('click', event => { if (event.target.id === 'remove-cover') { pickedCover = null; $('#existing-cover').value = ''; $('#existing-cover-path').value = ''; $('#story-cover').value = ''; $('#cover-preview').hidden = true; $('#cover-preview').innerHTML = ''; } });
    $('#admin-story-list').addEventListener('click', async event => {
      const edit = event.target.closest('[data-edit-story]'); if (edit) { const item = adminPosts.find(post => post.id === edit.dataset.editStory); if (item) editStory(item); return; }
      const remove = event.target.closest('[data-delete-story]'); if (!remove) return;
      const item = adminPosts.find(post => post.id === remove.dataset.deleteStory); if (!item || !confirm(`Delete “${item.title}”?`)) return;
      const { error } = await client.from('shiny_posts').delete().eq('id', item.id);
      if (error) { notify('Could not delete this story.'); return; }
      if (item.cover_path) await client.storage.from('post-covers').remove([item.cover_path]);
      resetEditor(); await loadAdminPosts(); await loadPublicPosts(); notify('Story deleted.');
    });
  }

  document.addEventListener('click', async event => {
    const category = event.target.closest('[data-category]');
    if (category) { activeCategory = category.dataset.category; $$('.category-link').forEach(button => button.classList.toggle('selected', button === category)); renderHome(); $('#lead-layout').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const story = event.target.closest('[data-open-story]');
    if (story) { event.preventDefault(); openStory(story.dataset.openStory); return; }
    const back = event.target.closest('#back-to-stories');
    if (back) { history.pushState({}, '', location.pathname); $('#story-view').hidden = true; $('#latest-section').hidden = false; $('#lead-layout').hidden = posts.length === 0; window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    const share = event.target.closest('[data-native-share]');
    if (share) {
      const post = posts.find(item => item.slug === share.dataset.nativeShare); if (!post) return;
      const url = shareTarget(post);
      if (navigator.share) { try { await navigator.share({ title: post.title, text: post.excerpt || post.title, url }); } catch { /* user cancelled the share sheet */ } }
      else { await navigator.clipboard.writeText(`${post.title} ${url}`); notify('Story link copied. You can paste it into TikTok or another app.'); }
      return;
    }
    const copy = event.target.closest('[data-copy-story]');
    if (copy) { const post = posts.find(item => item.slug === copy.dataset.copyStory); if (!post) return; await navigator.clipboard.writeText(shareTarget(post)); notify('Story link copied.'); }
  });
  window.addEventListener('popstate', () => {
    const slug = new URLSearchParams(location.search).get('story');
    if (slug) openStory(slug, false);
    else { $('#story-view').hidden = true; $('#latest-section').hidden = false; $('#lead-layout').hidden = posts.length === 0; }
  });

  renderHome(); bindAdmin();
  if (adminRoute) startAdmin(); else loadPublicPosts();
})();
