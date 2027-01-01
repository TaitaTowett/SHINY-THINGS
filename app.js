(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const params = new URLSearchParams(location.search);
  const siteRoot = 'https://shinythings.co.ke/';
  const recoveryRoute = params.has('reset') || new URLSearchParams(location.hash.slice(1)).get('type') === 'recovery';
  const adminRoute = params.has('bbsh') || recoveryRoute;
  const config = window.SHINY_SUPABASE || {};
  const configured = Boolean(config.url && config.anonKey);
  const client = configured && window.supabase?.createClient ? window.supabase.createClient(config.url, config.anonKey) : null;
  let posts = [];
  let adminPosts = [];
  let activeCategory = 'All';
  let pickedCover = null;
  let pickedCoverExtras = [];
  let pickedVideo = null;
  let pickedGallery = [];
  let galleryImages = [];
  let toastTimer;

  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const safeImageURL = value => {
    if (!value) return '';
    try { const url = new URL(value, location.href); return url.protocol === 'https:' ? url.href : ''; } catch { return ''; }
  };
  const safeVideoURL = value => {
    if (!value) return '';
    try { const url = new URL(value, location.href); return url.protocol === 'https:' ? url.href : ''; } catch { return ''; }
  };
  const slugify = value => String(value).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 95) || 'story';
  const dateLabel = value => {
    if (!value) return 'Just published';
    const date = new Date(value); return Number.isNaN(date.getTime()) ? 'Just published' : date.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
  };
  function setPageMetadata(post = null) {
    const pageUrl = post ? publicStoryURL(post) : siteRoot;
    const title = post ? `${post.title} | Shiny Things Kenya` : 'Shiny Things Kenya';
    const description = post ? (post.excerpt || `${post.title} · Shiny Things Kenya.`) : 'Vehicles and stories from Kenya.';
    const images = post ? [post.cover_url, ...(post.gallery_urls || [])].map(safeImageURL).filter(Boolean) : [];
    const image = images[0] || '';
    const shareImage = image || `${siteRoot}social-card.png`;
    document.title = title;
    $('#page-description').content = description;
    $('#page-canonical').href = pageUrl;
    $('#og-type').content = post ? 'article' : 'website';
    $('#og-title').content = title;
    $('#og-description').content = description;
    $('#og-url').content = pageUrl;
    $('#og-image').content = shareImage;
    $('#twitter-title').content = title;
    $('#twitter-description').content = description;
    $('#twitter-image').content = shareImage;
    $$('meta[data-story-og-image]').forEach(meta => meta.remove());
    images.slice(1).forEach(url => {
      const meta = document.createElement('meta'); meta.dataset.storyOgImage = 'true'; meta.setAttribute('property', 'og:image'); meta.content = url; document.head.append(meta);
    });
    const structured = $('#story-structured-data');
    if (!post) { structured.textContent = ''; return; }
    const article = {
      '@context': 'https://schema.org', '@type': 'Article',
      headline: post.title, description,
      image: [post.cover_url, ...(post.gallery_urls || [])].filter(Boolean),
      datePublished: post.published_at || undefined,
      mainEntityOfPage: pageUrl,
      publisher: { '@id': `${siteRoot}#organization` }
    };
    if (post.category === 'Motors') {
      article.about = {
        '@type': 'Vehicle', name: [post.vehicle_year, post.vehicle_make, post.vehicle_model].filter(Boolean).join(' ') || post.title,
        brand: post.vehicle_make ? { '@type': 'Brand', name: post.vehicle_make } : undefined,
        model: post.vehicle_model || undefined,
        modelDate: post.vehicle_year ? String(post.vehicle_year) : undefined,
        image: [post.cover_url, ...(post.gallery_urls || [])].filter(Boolean)
      };
    }
    structured.textContent = JSON.stringify(article);
  }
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
  const vehicleMarkup = post => {
    if (post.category !== 'Motors') return '';
    const items = [
      ['Make & model', [post.vehicle_make, post.vehicle_model].filter(Boolean).join(' ')],
      ['Year', post.vehicle_year], ['Price', post.vehicle_price ? `KES ${post.vehicle_price}` : ''],
      ['Mileage', post.vehicle_mileage], ['Location', post.vehicle_location]
    ].filter(([, value]) => value);
    const contact = String(post.vehicle_contact || '').replace(/[^\d+]/g, '');
    const contactLink = contact.replace(/^00/, '').replace(/^\+/, '');
    return `<section class="vehicle-detail-card"><span class="eyebrow">VEHICLE DETAILS</span><dl>${items.map(([label, value]) => `<div><dt>${escapeHTML(label)}</dt><dd>${escapeHTML(value)}</dd></div>`).join('')}</dl>${contact ? `<a class="vehicle-contact" href="https://wa.me/${escapeHTML(contactLink)}" target="_blank" rel="noopener">Message seller on WhatsApp ↗</a>` : ''}</section>`;
  };
  const videoMarkup = post => {
    const url = safeVideoURL(post.video_url || post.video_play_url);
    return url ? `<div class="article-video"><video controls playsinline preload="metadata" src="${escapeHTML(url)}">Your browser does not support video playback.</video></div>` : '';
  };
  const galleryMarkup = post => {
    const images = (post.gallery_urls || []).filter(Boolean);
    return images.length ? `<div class="article-gallery" aria-label="More photos">${images.map((url, index) => `<img loading="lazy" src="${escapeHTML(url)}" alt="${escapeHTML(post.title)} photo ${index + 2}">`).join('')}</div>` : '';
  };
  const metaMarkup = post => `<div class="story-meta"><time>${escapeHTML(dateLabel(post.published_at))}</time><span>Shiny Things</span></div>`;
  const cardMarkup = post => `<a class="story-card" href="?story=${encodeURIComponent(post.slug)}" data-open-story="${escapeHTML(post.slug)}">${coverMarkup(post, 'story-card-photo')}<div class="story-card-copy"><span class="story-category">${escapeHTML(post.category || 'News')}</span><h3>${escapeHTML(post.title)}</h3><p>${escapeHTML(post.excerpt || '')}</p>${metaMarkup(post)}</div></a>`;

  function renderHome() {
    setPageMetadata(null);
    if ($('#site-share')) $('#site-share').innerHTML = siteShareMarkup();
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

  function publicStoryURL(post) { return `${siteRoot}?story=${encodeURIComponent(post.slug)}`; }
  function shareTarget(post) {
    const shareOrigin = String(config.shareUrl || '').trim().replace(/\/+$/, '');
    return shareOrigin ? `${shareOrigin}/functions/v1/share-story?slug=${encodeURIComponent(post.slug)}` : publicStoryURL(post);
  }
  function shareMarkup(post) {
    const url = shareTarget(post);
    const text = `${post.title} — ${post.excerpt || 'Read on Shiny Things'}`;
    const u = encodeURIComponent(url); const t = encodeURIComponent(text);
    return `<div class="share-row"><span>SHARE THIS STORY</span><a class="share-link" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${u}">Facebook</a><a class="share-link" target="_blank" rel="noopener" href="https://x.com/intent/post?text=${t}&url=${u}">X</a><a class="share-link" target="_blank" rel="noopener" href="https://www.threads.net/intent/post?text=${encodeURIComponent(`${text} ${url}`)}">Threads</a><a class="share-link" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}">WhatsApp</a><button class="share-link" type="button" data-native-share="${escapeHTML(post.slug)}">More apps / TikTok</button><button class="share-link" type="button" data-copy-story="${escapeHTML(post.slug)}">Copy link</button></div>`;
  }
  function siteShareMarkup() {
    const url = siteRoot;
    const encoded = encodeURIComponent(url);
    const text = encodeURIComponent('Read stories and browse vehicles on Shiny Things');
    return `<div class="site-share"><span>SHARE SHINY THINGS</span><a class="share-link" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${encoded}">Facebook</a><a class="share-link" target="_blank" rel="noopener" href="https://x.com/intent/post?text=${text}&url=${encoded}">X</a><a class="share-link" target="_blank" rel="noopener" href="https://www.threads.net/intent/post?text=${encodeURIComponent(`Shiny Things: ${url}`)}">Threads</a><a class="share-link" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`Shiny Things: ${url}`)}">WhatsApp</a><button class="share-link" type="button" data-copy-site>Copy site link</button><button class="share-link" type="button" data-share-site>More apps</button></div>`;
  }
  function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 3) {
    const words = String(text || '').split(/\s+/).filter(Boolean); let line = ''; let lines = 0;
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > maxWidth && line) { ctx.fillText(line, x, y); y += lineHeight; lines++; line = word; if (lines >= maxLines) return; }
      else line = next;
    }
    if (line && lines < maxLines) ctx.fillText(line, x, y);
  }
  async function downloadVehicleFlyer(post) {
    const cover = safeImageURL(post.cover_url);
    if (!cover) { notify('Add a vehicle photo before downloading its flyer.'); return; }
    const photo = new Image(); photo.crossOrigin = 'anonymous'; photo.src = cover;
    try { await photo.decode(); } catch { notify('The vehicle photo could not be loaded for the flyer.'); return; }
    const logo = new Image(); logo.src = 'logo.png';
    try { await logo.decode(); } catch { /* the flyer can still render if the logo file is unavailable */ }
    const canvas = document.createElement('canvas'); canvas.width = 1080; canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    const cropHeight = 750; const scale = Math.max(1080 / photo.naturalWidth, cropHeight / photo.naturalHeight);
    const drawWidth = photo.naturalWidth * scale; const drawHeight = photo.naturalHeight * scale;
    ctx.drawImage(photo, (1080 - drawWidth) / 2, (cropHeight - drawHeight) / 2, drawWidth, drawHeight);
    ctx.fillStyle = '#10251a'; ctx.fillRect(0, cropHeight, 1080, 600);
    if (logo.complete && logo.naturalWidth) ctx.drawImage(logo, 64, 785, 72, 72);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 25px Arial'; ctx.fillText('SHINY THINGS', 155, 818);
    ctx.fillStyle = '#bdcbbf'; ctx.font = '500 18px Arial'; ctx.fillText('MOTORS  /  KENYA', 155, 847);
    ctx.fillStyle = '#f0c942'; ctx.fillRect(64, 884, 68, 6);
    const heading = [post.vehicle_year, post.vehicle_make, post.vehicle_model].filter(Boolean).join(' ') || post.title;
    ctx.fillStyle = '#ffffff'; ctx.font = '700 50px Arial'; wrapCanvasText(ctx, heading, 64, 953, 950, 58, 2);
    ctx.fillStyle = '#b8ed62'; ctx.font = '700 36px Arial'; ctx.fillText(post.vehicle_price ? `KES ${post.vehicle_price}` : 'AVAILABLE NOW', 64, 1065, 940);
    ctx.fillStyle = '#1a3826'; ctx.fillRect(64, 1090, 952, 108);
    const specs = [['YEAR', post.vehicle_year || 'N/A'], ['MILEAGE', post.vehicle_mileage || 'N/A'], ['LOCATION', post.vehicle_location || 'N/A']];
    const specXs = [86, 385, 700];
    specs.forEach(([label, value], index) => {
      ctx.fillStyle = '#a9b8aa'; ctx.font = '700 15px Arial'; ctx.fillText(label, specXs[index], 1124);
      ctx.fillStyle = '#ffffff'; ctx.font = '600 22px Arial'; ctx.fillText(String(value), specXs[index], 1166, index === 2 ? 285 : 260);
    });
    const contact = post.vehicle_contact ? `CALL / WHATSAPP  ${post.vehicle_contact}` : 'VIEW AT SHINYTHINGS.CO.KE';
    ctx.fillStyle = '#ffffff'; ctx.font = '700 23px Arial'; ctx.fillText(contact, 64, 1260, 950);
    ctx.fillStyle = '#a9b8aa'; ctx.font = '600 17px Arial'; ctx.fillText('SHINYTHINGS.CO.KE', 64, 1310);
    try {
      const blob = await new Promise((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('Flyer export failed')), 'image/png'));
      const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `${slugify(heading)}-shiny-things.png`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch { notify('The photo could not be embedded in the flyer. Check the image storage CORS settings.'); }
  }
  function openStory(slug, pushState = true) {
    const post = posts.find(item => item.slug === slug);
    if (!post) { notify('That story could not be found.'); return; }
    setPageMetadata(post);
    if (pushState) history.pushState({}, '', `?story=${encodeURIComponent(post.slug)}`);
    $('#lead-layout').hidden = true; $('#latest-section').hidden = true; $('#story-view').hidden = false;
    const cover = safeImageURL(post.cover_url);
    $('#story-article').innerHTML = `<article class="article"><header class="article-head"><span class="story-category">${escapeHTML(post.category || 'News')}</span><h1>${escapeHTML(post.title)}</h1><p class="article-excerpt">${escapeHTML(post.excerpt || '')}</p>${metaMarkup(post)}</header>${cover ? `<img class="article-cover" src="${escapeHTML(cover)}" alt="${escapeHTML(post.title)}">` : ''}${vehicleMarkup(post)}${videoMarkup(post)}<div class="article-body">${sanitizeRichHTML(post.body_html)}</div>${post.category === 'Motors' ? `<div class="flyer-actions"><button type="button" class="green-button" data-download-flyer="${escapeHTML(post.slug)}" ${cover ? '' : 'disabled'}>Download vehicle flyer <span>↓</span></button><small>${cover ? 'Includes the saved vehicle photo and listing details.' : 'Add a vehicle photo to enable the flyer.'}</small></div>` : ''}${shareMarkup(post)}</article>`;
    const gallery = galleryMarkup(post);
    if (gallery) {
      const coverElement = $('#story-article .article-cover');
      (coverElement || $('#story-article .article-head')).insertAdjacentHTML('afterend', gallery);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (client && !adminRoute) {
      const key = `shiny-view-${post.id}`;
      if (!sessionStorage.getItem(key)) { sessionStorage.setItem(key, '1'); client.rpc('record_shiny_view', { p_post_id: post.id }).then(() => {}).catch(() => {}); }
    }
  }

  async function loadPublicPosts() {
    if (!client) { renderHome(); return; }
    $('#load-error').hidden = true;
    const { data, error } = await client.from('shiny_posts').select('id,slug,title,excerpt,body_html,category,cover_path,gallery_paths,video_url,video_path,vehicle_make,vehicle_model,vehicle_year,vehicle_price,vehicle_mileage,vehicle_location,vehicle_contact,status,published_at').eq('status', 'published').order('published_at', { ascending: false });
    if (error) { $('#load-error').hidden = false; renderHome(); return; }
    posts = await Promise.all((data || []).map(async post => {
      const [coverResult, videoResult, galleryResults] = await Promise.all([
        post.cover_path ? client.storage.from('post-covers').createSignedUrl(post.cover_path, 86400) : Promise.resolve({ data: null }),
        post.video_path ? client.storage.from('post-videos').createSignedUrl(post.video_path, 86400) : Promise.resolve({ data: null }),
        Promise.all((post.gallery_paths || []).map(path => client.storage.from('post-covers').createSignedUrl(path, 86400)))
      ]);
      return { ...post, cover_url: coverResult.data?.signedUrl || null, video_play_url: videoResult.data?.signedUrl || null, gallery_urls: galleryResults.map(result => result.data?.signedUrl).filter(Boolean) };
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
    $('#show-forgot-password').hidden = true;
    $('#forgot-password-form').hidden = true;
  }
  function showPasswordRecovery() {
    $('#admin-login').hidden = false;
    $('#admin-dashboard').hidden = true;
    $('#login-form').hidden = true;
    $('#show-forgot-password').hidden = true;
    $('#forgot-password-form').hidden = true;
    $('#setup-message').hidden = true;
    $('#recovery-form').hidden = false;
    $('#new-password').focus();
  }
  async function verifyAdmin(user) {
    const { data, error } = await client.from('shiny_admins').select('user_id').eq('user_id', user.id).maybeSingle();
    if (error || !data) { await client.auth.signOut(); setAdminMessage('This account is not approved to manage Shiny Things.'); return false; }
    $('#admin-login').hidden = true; $('#admin-dashboard').hidden = false; await loadAdminPosts(); return true;
  }
  async function startAdmin() {
    $('#public-view').hidden = true; $('#admin-view').hidden = false;
    if (!client) { showAdminSetup(); return; }
    client.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') showPasswordRecovery();
    });
    const { data } = await client.auth.getSession();
    if (recoveryRoute) {
      showPasswordRecovery();
      if (!data.session) {
        $('#recovery-message').textContent = 'This reset link is expired or incomplete. Request a new password reset link and open it from your email.';
        $('#recovery-message').dataset.type = 'error';
      }
      return;
    }
    if (data.session?.user) await verifyAdmin(data.session.user);
  }
  async function loadAdminPosts() {
    const { data, error } = await client.from('shiny_posts').select('id,slug,title,excerpt,category,cover_path,gallery_paths,video_path,video_url,vehicle_make,vehicle_model,vehicle_year,vehicle_price,vehicle_mileage,vehicle_location,vehicle_contact,status,published_at,updated_at,body_html').order('updated_at', { ascending: false });
    if (error) { notify('Could not load the editorial desk. Check the Supabase setup.'); return; }
    const { data: metrics } = await client.from('shiny_post_metrics').select('post_id,view_count');
    const counts = new Map((metrics || []).map(item => [item.post_id, Number(item.view_count || 0)]));
    adminPosts = await Promise.all((data || []).map(async item => {
      const [coverResult, videoResult, galleryResults] = await Promise.all([
        item.cover_path ? client.storage.from('post-covers').createSignedUrl(item.cover_path, 86400) : Promise.resolve({ data: null }),
        item.video_path ? client.storage.from('post-videos').createSignedUrl(item.video_path, 86400) : Promise.resolve({ data: null }),
        Promise.all((item.gallery_paths || []).map(path => client.storage.from('post-covers').createSignedUrl(path, 86400)))
      ]);
      return { ...item, cover_url: coverResult.data?.signedUrl || null, video_play_url: videoResult.data?.signedUrl || null, gallery_urls: galleryResults.map(result => result.data?.signedUrl).filter(Boolean), views: counts.get(item.id) || 0 };
    }));
    $('#admin-published').textContent = adminPosts.filter(item => item.status === 'published').length;
    $('#admin-drafts').textContent = adminPosts.filter(item => item.status === 'draft').length;
    $('#admin-views').textContent = adminPosts.reduce((sum, item) => sum + Number(item.views || 0), 0).toLocaleString();
    $('#admin-story-list').innerHTML = adminPosts.length ? adminPosts.map(post => `<div class="admin-story-row"><div><span class="status-pill ${post.status === 'draft' ? 'draft' : ''}">${escapeHTML(post.status)}</span><b>${escapeHTML(post.title)}</b><small>${escapeHTML(post.category)} · ${Number(post.views || 0).toLocaleString()} views</small></div><div class="admin-row-actions">${post.category === 'Motors' ? `<button type="button" data-admin-download-flyer="${post.id}" ${post.cover_path ? '' : 'disabled'}>Flyer</button>` : ''}<button type="button" data-edit-story="${post.id}">Edit</button><button type="button" class="delete-story" data-delete-story="${post.id}">Delete</button></div></div>`).join('') : '<p class="setup-message">No stories yet. Write your first one here.</p>';
    adminPosts.filter(post => post.status === 'published').forEach(post => {
      const editButton = $('#admin-story-list').querySelector(`[data-edit-story="${post.id}"]`);
      const actions = editButton?.closest('.admin-story-row')?.querySelector('.admin-row-actions');
      if (!actions) return;
      const copyButton = document.createElement('button'); copyButton.type = 'button'; copyButton.textContent = 'Copy link'; copyButton.dataset.adminCopyStory = post.id;
      const shareButton = document.createElement('button'); shareButton.type = 'button'; shareButton.textContent = 'Share'; shareButton.dataset.adminShareStory = post.id;
      actions.prepend(shareButton, copyButton);
    });
  }
  function resetEditor() {
    pickedGallery = []; pickedCoverExtras = []; galleryImages = []; $('#story-gallery').value = ''; $('#story-cover').value = ''; renderGalleryPreview();
    $('#story-form').reset(); $('#story-id').value = ''; $('#existing-cover').value = ''; $('#existing-cover-path').value = ''; $('#existing-published-at').value = ''; $('#story-body').innerHTML = ''; $('#cover-preview').hidden = true; $('#cover-preview').innerHTML = ''; pickedCover = null; $('#editor-heading').textContent = 'New story'; $('#publish-story').textContent = 'Publish story ↗'; $('#editor-message').textContent = '';
  }
  function editStory(post) {
    pickedGallery = []; pickedCoverExtras = []; galleryImages = (post.gallery_paths || []).map((path, index) => ({ path, url: post.gallery_urls?.[index] || '' })); $('#story-gallery').value = ''; $('#story-cover').value = ''; renderGalleryPreview();
    $('#existing-video-path').value = post.video_path || ''; $('#vehicle-fields').hidden = post.category !== 'Motors';
    $('#vehicle-make').value = post.vehicle_make || ''; $('#vehicle-model').value = post.vehicle_model || ''; $('#vehicle-year').value = post.vehicle_year || ''; $('#vehicle-price').value = post.vehicle_price || ''; $('#vehicle-mileage').value = post.vehicle_mileage || ''; $('#vehicle-location').value = post.vehicle_location || ''; $('#vehicle-contact').value = post.vehicle_contact || ''; $('#video-url').value = post.video_url || ''; pickedVideo = null;
    $('#story-id').value = post.id; $('#existing-cover').value = post.cover_url || ''; $('#existing-cover-path').value = post.cover_path || ''; $('#existing-published-at').value = post.published_at || ''; $('#story-title').value = post.title; $('#story-category').value = post.category || 'News'; $('#story-excerpt').value = post.excerpt || ''; $('#story-body').innerHTML = sanitizeRichHTML(post.body_html || ''); pickedCover = null;
    $('#cover-preview').innerHTML = post.cover_url ? `<img src="${escapeHTML(post.cover_url)}" alt="Cover preview"><button type="button" id="remove-cover">Remove photo</button>` : ''; $('#cover-preview').hidden = !post.cover_url;
    $('#video-preview').innerHTML = post.video_play_url ? `<video controls preload="metadata" src="${escapeHTML(post.video_play_url)}"></video><button type="button" id="remove-video">Remove video</button>` : (post.video_url ? `<a href="${escapeHTML(post.video_url)}" target="_blank" rel="noopener">Saved video link</a><button type="button" id="remove-video">Remove video</button>` : ''); $('#video-preview').hidden = !post.video_play_url && !post.video_url;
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
  async function uploadVideo() {
    if (!pickedVideo) return { path: $('#existing-video-path').value || null };
    const ext = (pickedVideo.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
    const path = `videos/${crypto.randomUUID()}.${ext}`;
    const { error } = await client.storage.from('post-videos').upload(path, pickedVideo, { cacheControl: '3600', upsert: false, contentType: pickedVideo.type });
    if (error) throw error;
    return { path };
  }
  function renderGalleryPreview() {
    const preview = $('#gallery-preview');
    if (!preview) return;
    const saved = galleryImages.map((image, index) => `<div class="gallery-thumb"><img src="${escapeHTML(image.url)}" alt="Saved additional photo"><button type="button" data-remove-saved-gallery="${index}" aria-label="Remove photo">×</button></div>`).join('');
    const pending = [...pickedCoverExtras, ...pickedGallery].map((file, index) => `<div class="gallery-thumb"><img src="${escapeHTML(URL.createObjectURL(file))}" alt="Selected additional photo"><button type="button" data-remove-pending-gallery="${index}" aria-label="Remove photo">&times;</button></div>`).join('');
    preview.innerHTML = saved + pending;
    preview.hidden = !saved && !pending;
  }
  async function uploadGallery() {
    const paths = [];
    for (const file of [...pickedCoverExtras, ...pickedGallery]) {
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
      const path = `gallery/${crypto.randomUUID()}.${ext}`;
      const { error } = await client.storage.from('post-covers').upload(path, file, { cacheControl: '3600', upsert: false, contentType: file.type });
      if (error) throw error;
      paths.push(path);
    }
    return paths;
  }
  async function saveStory(status) {
    const title = $('#story-title').value.trim(); const body = sanitizeRichHTML($('#story-body').innerHTML);
    if (!title || !body.replace(/<[^>]*>/g, '').trim()) { $('#editor-message').textContent = 'Add a headline and story text before saving.'; return; }
    const videoLink = $('#video-url').value.trim();
    if (videoLink) { try { if (new URL(videoLink).protocol !== 'https:') throw new Error(); } catch { $('#editor-message').textContent = 'Use a valid HTTPS video link.'; return; } }
    $('#editor-message').textContent = 'Saving…'; $('#publish-story').disabled = true; $('#save-draft').disabled = true;
    try {
      const cover = await uploadCover(); const video = await uploadVideo(); const newGalleryPaths = await uploadGallery();
      const existingId = $('#story-id').value; const old = adminPosts.find(item => item.id === existingId);
      const payload = { title, slug: old?.slug || `${slugify(title)}-${Date.now().toString(36)}`, excerpt: $('#story-excerpt').value.trim(), category: $('#story-category').value, body_html: body, cover_url: cover.url, cover_path: cover.path, gallery_paths: [...galleryImages.map(image => image.path), ...newGalleryPaths], video_url: videoLink || null, video_path: video.path, vehicle_make: $('#vehicle-make').value.trim() || null, vehicle_model: $('#vehicle-model').value.trim() || null, vehicle_year: $('#vehicle-year').value ? Number($('#vehicle-year').value) : null, vehicle_price: $('#vehicle-price').value.trim() || null, vehicle_mileage: $('#vehicle-mileage').value.trim() || null, vehicle_location: $('#vehicle-location').value.trim() || null, vehicle_contact: $('#vehicle-contact').value.trim() || null, status, published_at: status === 'published' ? (old?.published_at || new Date().toISOString()) : null };
      const result = existingId ? await client.from('shiny_posts').update(payload).eq('id', existingId).select('id').single() : await client.from('shiny_posts').insert(payload).select('id').single();
      if (result.error) throw result.error;
      if (old?.cover_path && old.cover_path !== cover.path) await client.storage.from('post-covers').remove([old.cover_path]);
      const removedGallery = (old?.gallery_paths || []).filter(path => !payload.gallery_paths.includes(path));
      if (removedGallery.length) await client.storage.from('post-covers').remove(removedGallery);
      if (old?.video_path && old.video_path !== video.path) await client.storage.from('post-videos').remove([old.video_path]);
      resetEditor(); await loadAdminPosts(); await loadPublicPosts(); notify(status === 'published' ? 'Story published.' : 'Draft saved.');
    } catch (error) { $('#editor-message').textContent = error.message || 'Could not save this story.'; }
    finally { $('#publish-story').disabled = false; $('#save-draft').disabled = false; }
  }
  function bindAdmin() {
    $('#vehicle-fields').hidden = $('#story-category').value !== 'Motors';
    $('#show-forgot-password').addEventListener('click', () => {
      $('#login-form').hidden = true;
      $('#show-forgot-password').hidden = true;
      $('#forgot-password-form').hidden = false;
      $('#reset-email').value = $('#admin-email').value.trim();
      $('#forgot-password-message').textContent = '';
      $('#reset-email').focus();
    });
    $('#back-to-login').addEventListener('click', () => {
      $('#forgot-password-form').hidden = true;
      $('#login-form').hidden = false;
      $('#show-forgot-password').hidden = false;
      $('#admin-email').focus();
    });
    $('#forgot-password-form').addEventListener('submit', async event => {
      event.preventDefault();
      const message = $('#forgot-password-message');
      message.textContent = 'Sending reset link…'; message.dataset.type = 'info';
      const redirectTo = `${location.origin}${location.pathname}?bbsh&reset=1`;
      const { error } = await client.auth.resetPasswordForEmail($('#reset-email').value.trim(), { redirectTo });
      if (error) { message.textContent = error.message || 'Could not send the reset email. Try again later.'; message.dataset.type = 'error'; return; }
      message.textContent = 'If that admin account exists, a reset link is on the way. Check your inbox and spam folder.'; message.dataset.type = 'success';
    });
    $('#story-form').addEventListener('reset', () => { pickedCover = null; pickedCoverExtras = []; pickedVideo = null; $('#vehicle-fields').hidden = true; $('#video-preview').hidden = true; $('#video-preview').innerHTML = ''; $('#existing-video-path').value = ''; queueMicrotask(() => { $('#vehicle-fields').hidden = $('#story-category').value !== 'Motors'; }); });
    $('#login-form').addEventListener('submit', async event => {
      event.preventDefault(); if (!client) return;
      setAdminMessage('Signing in…', 'info');
      const { data, error } = await client.auth.signInWithPassword({ email: $('#admin-email').value.trim(), password: $('#admin-password').value });
      if (error) { setAdminMessage('Sign-in failed. Check your email and password.'); return; }
      if (!await verifyAdmin(data.user)) return;
    });
    $('#recovery-form').addEventListener('submit', async event => {
      event.preventDefault();
      const password = $('#new-password').value;
      const message = $('#recovery-message');
      if (password !== $('#confirm-password').value) { message.textContent = 'The passwords do not match.'; return; }
      const { data: sessionData } = await client.auth.getSession();
      if (!sessionData.session) { message.textContent = 'Your reset session is missing or expired. Request a new reset email and open its link in this same browser.'; message.dataset.type = 'error'; return; }
      message.textContent = 'Saving your new passwordâ€¦'; message.dataset.type = 'info';
      const { data, error } = await client.auth.updateUser({ password });
      if (error) { message.textContent = error.message || 'Could not update the password. Request a new recovery email and try again.'; message.dataset.type = 'error'; return; }
      message.textContent = 'Password updated. Opening the editorial deskâ€¦'; message.dataset.type = 'success';
      history.replaceState({}, '', `${location.pathname}?bbsh`);
      if (data.user) await verifyAdmin(data.user);
    });
    $('#sign-out').addEventListener('click', async () => { await client.auth.signOut(); $('#admin-dashboard').hidden = true; $('#admin-login').hidden = false; $('#login-form').hidden = false; $('#show-forgot-password').hidden = false; $('#forgot-password-form').hidden = true; $('#recovery-form').hidden = true; $('#login-form').reset(); setAdminMessage(''); });
    $('#admin-home').addEventListener('click', () => { location.href = location.pathname; });
    $('#new-story').addEventListener('click', resetEditor);
    $('#save-draft').addEventListener('click', () => saveStory('draft'));
    $('#story-form').addEventListener('submit', event => { event.preventDefault(); saveStory('published'); });
    $('#story-category').addEventListener('change', () => { $('#vehicle-fields').hidden = $('#story-category').value !== 'Motors'; });
    $('#story-cover').addEventListener('change', event => {
      const files = [...event.target.files];
      if (files.some(file => file.size > 10 * 1024 * 1024) || files.length + galleryImages.length + pickedGallery.length > 13) { event.target.value = ''; $('#editor-message').textContent = 'Choose up to 13 photos total, 10 MB or smaller each.'; return; }
      pickedCover = files[0] || null; pickedCoverExtras = files.slice(1);
      $('#cover-preview').hidden = !pickedCover;
      $('#cover-preview').innerHTML = pickedCover ? `<img src="${escapeHTML(URL.createObjectURL(pickedCover))}" alt="Cover preview"><button type="button" id="remove-cover">Remove cover</button>` : '';
      renderGalleryPreview();
    });
    $('#story-gallery').addEventListener('change', event => {
      const files = [...event.target.files];
      if (files.length + galleryImages.length + pickedCoverExtras.length > 12) { event.target.value = ''; $('#editor-message').textContent = 'Add up to 12 gallery photos total.'; return; }
      if (files.some(file => file.size > 10 * 1024 * 1024)) { event.target.value = ''; $('#editor-message').textContent = 'Each photo must be 10 MB or smaller.'; return; }
      pickedGallery = files; renderGalleryPreview();
    });
    $('#gallery-preview').addEventListener('click', event => {
      const saved = event.target.closest('[data-remove-saved-gallery]');
      if (saved) { galleryImages.splice(Number(saved.dataset.removeSavedGallery), 1); renderGalleryPreview(); return; }
      const pending = event.target.closest('[data-remove-pending-gallery]');
      if (pending) {
        const index = Number(pending.dataset.removePendingGallery);
        if (index < pickedCoverExtras.length) pickedCoverExtras.splice(index, 1); else pickedGallery.splice(index - pickedCoverExtras.length, 1);
        $('#story-gallery').value = ''; renderGalleryPreview();
      }
    });
    $('#story-video').addEventListener('change', event => {
      pickedVideo = event.target.files[0] || null; if (!pickedVideo) return;
      if (pickedVideo.size > 100 * 1024 * 1024) { pickedVideo = null; event.target.value = ''; $('#editor-message').textContent = 'Video files must be 100 MB or smaller.'; return; }
      if (!['video/mp4', 'video/webm', 'video/quicktime'].includes(pickedVideo.type)) { pickedVideo = null; event.target.value = ''; $('#editor-message').textContent = 'Choose an MP4, WebM, or MOV video.'; return; }
      $('#video-url').value = ''; $('#existing-video-path').value = ''; const preview = URL.createObjectURL(pickedVideo);
      $('#video-preview').innerHTML = `<video controls preload="metadata" src="${preview}"></video><button type="button" id="remove-video">Remove video</button>`; $('#video-preview').hidden = false;
    });
    $('#video-url').addEventListener('input', () => { if ($('#video-url').value.trim()) { pickedVideo = null; $('#story-video').value = ''; $('#existing-video-path').value = ''; $('#video-preview').innerHTML = `<a href="${escapeHTML($('#video-url').value.trim())}" target="_blank" rel="noopener">Video link entered</a><button type="button" id="remove-video">Remove video</button>`; $('#video-preview').hidden = false; } });
    $('#story-body').addEventListener('click', () => { $('#editor-message').textContent = ''; });
    $$('.rich-tools [data-format]').forEach(button => button.addEventListener('click', () => { $('#story-body').focus(); document.execCommand(button.dataset.format, false); }));
    $('#cover-preview').addEventListener('click', event => { if (event.target.id === 'remove-cover') { pickedCover = null; pickedCoverExtras = []; $('#existing-cover').value = ''; $('#existing-cover-path').value = ''; $('#story-cover').value = ''; $('#cover-preview').hidden = true; $('#cover-preview').innerHTML = ''; renderGalleryPreview(); } });
    $('#video-preview').addEventListener('click', event => { if (event.target.id === 'remove-video') { pickedVideo = null; $('#existing-video-path').value = ''; $('#video-url').value = ''; $('#story-video').value = ''; $('#video-preview').hidden = true; $('#video-preview').innerHTML = ''; } });
    $('#admin-story-list').addEventListener('click', async event => {
      const flyer = event.target.closest('[data-admin-download-flyer]');
      if (flyer) { const item = adminPosts.find(post => post.id === flyer.dataset.adminDownloadFlyer); if (item) await downloadVehicleFlyer(item); return; }
      const edit = event.target.closest('[data-edit-story]'); if (edit) { const item = adminPosts.find(post => post.id === edit.dataset.editStory); if (item) editStory(item); return; }
      const remove = event.target.closest('[data-delete-story]'); if (!remove) return;
      const item = adminPosts.find(post => post.id === remove.dataset.deleteStory); if (!item || !confirm(`Delete “${item.title}”?`)) return;
      const { error } = await client.from('shiny_posts').delete().eq('id', item.id);
      if (error) { notify('Could not delete this story.'); return; }
      if (item.cover_path) await client.storage.from('post-covers').remove([item.cover_path]);
      if (item.gallery_paths?.length) await client.storage.from('post-covers').remove(item.gallery_paths);
      if (item.video_path) await client.storage.from('post-videos').remove([item.video_path]);
      resetEditor(); await loadAdminPosts(); await loadPublicPosts(); notify('Story deleted.');
    });
  }

  document.addEventListener('click', async event => {
    const category = event.target.closest('[data-category]');
    if (category) { activeCategory = category.dataset.category; $$('.category-link').forEach(button => button.classList.toggle('selected', button === category)); renderHome(); $('#lead-layout').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const story = event.target.closest('[data-open-story]');
    if (story) { event.preventDefault(); openStory(story.dataset.openStory); return; }
    const back = event.target.closest('#back-to-stories');
    if (back) { history.pushState({}, '', location.pathname); setPageMetadata(null); $('#story-view').hidden = true; $('#latest-section').hidden = false; $('#lead-layout').hidden = posts.length === 0; window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    const share = event.target.closest('[data-native-share]');
    if (share) {
      const post = posts.find(item => item.slug === share.dataset.nativeShare); if (!post) return;
      const url = shareTarget(post);
      if (navigator.share) { try { await navigator.share({ title: post.title, text: post.excerpt || post.title, url }); } catch { /* user cancelled the share sheet */ } }
      else { await navigator.clipboard.writeText(`${post.title} ${url}`); notify('Story link copied. You can paste it into TikTok or another app.'); }
      return;
    }
    const adminCopy = event.target.closest('[data-admin-copy-story]');
    if (adminCopy) {
      const post = adminPosts.find(item => item.id === adminCopy.dataset.adminCopyStory); if (!post) return;
      await navigator.clipboard.writeText(shareTarget(post)); notify('Story link copied.'); return;
    }
    const adminShare = event.target.closest('[data-admin-share-story]');
    if (adminShare) {
      const post = adminPosts.find(item => item.id === adminShare.dataset.adminShareStory); if (!post) return;
      const url = shareTarget(post);
      if (navigator.share) { try { await navigator.share({ title: post.title, text: post.excerpt || post.title, url }); } catch { /* user cancelled the share sheet */ } }
      else { await navigator.clipboard.writeText(shareTarget(post)); notify('Story link copied.'); }
      return;
    }
    if (event.target.closest('[data-copy-site]')) { await navigator.clipboard.writeText(siteRoot); notify('Site link copied.'); return; }
    if (event.target.closest('[data-share-site]')) {
      const url = siteRoot;
      if (navigator.share) { try { await navigator.share({ title: 'Shiny Things', text: 'Stories and vehicles from Kenya', url }); } catch { /* user cancelled the share sheet */ } }
      else { await navigator.clipboard.writeText(url); notify('Site link copied.'); }
      return;
    }
    const copy = event.target.closest('[data-copy-story]');
    if (copy) { const post = posts.find(item => item.slug === copy.dataset.copyStory); if (!post) return; await navigator.clipboard.writeText(shareTarget(post)); notify('Story link copied.'); }
    const flyer = event.target.closest('[data-download-flyer]');
    if (flyer) { const post = posts.find(item => item.slug === flyer.dataset.downloadFlyer); if (post) await downloadVehicleFlyer(post); }
  });
  window.addEventListener('popstate', () => {
    const slug = new URLSearchParams(location.search).get('story');
    if (slug) openStory(slug, false);
    else { setPageMetadata(null); $('#story-view').hidden = true; $('#latest-section').hidden = false; $('#lead-layout').hidden = posts.length === 0; }
  });

  renderHome(); bindAdmin();
  if (adminRoute) startAdmin(); else loadPublicPosts();
})();
