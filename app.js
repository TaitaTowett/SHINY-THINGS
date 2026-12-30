(() => {
  const $ = (q, root = document) => root.querySelector(q);
  const $$ = (q, root = document) => [...root.querySelectorAll(q)];
  const storeKey = 'shiny-things-community-v1';
  let state = { posts: [], flyers: 0 };
  let postImage = null;
  let flyerImage = null;
  let toastTimer;
  try { state = { ...state, ...JSON.parse(localStorage.getItem(storeKey) || '{}') }; } catch { /* use a clean local session */ }
  const save = () => localStorage.setItem(storeKey, JSON.stringify(state));
  const escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const cleanMarkup = markup => {
    const source = new DOMParser().parseFromString(`<div>${markup}</div>`, 'text/html').body.firstElementChild;
    const allowed = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'BR', 'DIV', 'P', 'SPAN', 'FONT']);
    const cleanNode = node => {
      if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.textContent);
      if (node.nodeType !== Node.ELEMENT_NODE) return document.createTextNode('');
      const tag = node.tagName.toUpperCase();
      if (!allowed.has(tag)) return document.createTextNode(node.textContent || '');
      const clean = document.createElement(tag.toLowerCase());
      const style = node.getAttribute('style') || '';
      const safeStyle = style.split(';').map(rule => rule.trim()).filter(rule => /^(color|font-family|font-weight|font-style|text-decoration)\s*:\s*[#(),.%\w\s"'-]+$/i.test(rule)).join(';');
      if (safeStyle) clean.setAttribute('style', safeStyle);
      if (tag === 'FONT' && /^#[0-9a-f]{3,8}$/i.test(node.getAttribute('color') || '')) clean.setAttribute('color', node.getAttribute('color'));
      node.childNodes.forEach(child => clean.append(cleanNode(child)));
      return clean;
    };
    const result = document.createElement('div'); source.childNodes.forEach(node => result.append(cleanNode(node))); return result.innerHTML;
  };
  const formatDate = value => {
    const elapsed = Date.now() - new Date(value).getTime();
    if (elapsed < 60_000) return 'Just now';
    if (elapsed < 3_600_000) return `${Math.floor(elapsed / 60_000)}m ago`;
    if (elapsed < 86_400_000) return `${Math.floor(elapsed / 3_600_000)}h ago`;
    return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };
  const notify = message => {
    const toast = $('#toast'); toast.textContent = message; toast.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 2400);
  };
  const persist = () => { save(); renderFeed(); updateStats(); };
  const renderFeed = () => {
    const feed = $('#feed');
    $('#feed-count').textContent = state.posts.length;
    if (!state.posts.length) {
      feed.innerHTML = '<div class="empty-state"><div class="empty-art">✳</div><h3>Your community starts here.</h3><p>Share the first thought, photo, or question to get things glowing.</p><a href="#compose">Create your first post <span>↗</span></a></div>';
      return;
    }
    feed.innerHTML = [...state.posts].reverse().map(post => {
      const content = post.type === 'poll' ? `<div class="feed-copy"><b>${escapeHTML(post.question)}</b></div><div class="poll-options" data-post="${post.id}">${post.options.map((option, i) => {
        const votes = post.votes || post.options.map(() => 0); const total = votes.reduce((a, b) => a + b, 0); const pct = total ? Math.round(votes[i] / total * 100) : 0;
        return `<button class="poll-vote" data-index="${i}" style="--vote:${pct}%" ${post.voted ? 'disabled' : ''}><span>${escapeHTML(option)}</span><b>${post.voted ? `${pct}%` : 'Vote'}</b></button>`;
      }).join('')}</div><div class="poll-note">${post.votes.reduce((a, b) => a + b, 0)} votes · Ends in ${escapeHTML(post.duration)}</div>` : `<div class="feed-copy">${post.text || ''}</div>${post.image ? `<img class="feed-image" src="${post.image}" alt="Photo shared by Shiny Creator">` : ''}`;
      const title = post.type === 'poll' ? post.question : (post.title || post.text.replace(/<[^>]*>/g, '').trim().split(/\s+/).slice(0, 8).join(' '));
      const safeTitle = escapeHTML(title || 'A shiny thought');
      const previewImage = post.image || flyerDataURL(safeTitle, 'A little inspiration from Shiny Things.');
      return `<article class="feed-card" id="post-${post.id}" data-id="${post.id}"><div class="feed-card-head"><div class="avatar">ST</div><div><b>Shiny Creator</b><small>Community admin · ${formatDate(post.createdAt)}</small></div><button class="share-button" data-share="${post.id}" title="Share this post on Facebook">↗ &nbsp;Share</button></div>${content}<div class="link-preview"><img src="${previewImage}" alt=""><div><b>${safeTitle}</b><small>SHINY THINGS · COMMUNITY</small></div></div><div class="feed-actions"><button data-react="${post.id}">♡ &nbsp;Like <span>${post.likes || 0}</span></button><button data-flyer="${post.id}">▧ &nbsp;Make a flyer</button><span>✦ &nbsp; Share a little shine</span></div></article>`;
    }).join('');
  };
  const updateStats = () => {
    $('#post-count').textContent = state.posts.filter(p => p.type !== 'poll').length;
    $('#poll-count').textContent = state.posts.filter(p => p.type === 'poll').length;
    $('#flyer-count').textContent = state.flyers || 0;
  };

  $('#jump-compose').addEventListener('click', () => { $('#compose').scrollIntoView({ behavior: 'smooth' }); setTimeout(() => $('#post-editor').focus(), 350); });
  $$('.mode-tab').forEach(tab => tab.addEventListener('click', () => {
    $$('.mode-tab').forEach(item => item.classList.toggle('active', item === tab));
    const isPoll = tab.dataset.mode === 'poll'; $('#post-editor').classList.toggle('hidden', isPoll); $('.toolbar').classList.toggle('hidden', isPoll); $('.composer-extras').classList.toggle('hidden', isPoll); $('#poll-form').classList.toggle('hidden', !isPoll);
  }));
  $$('.format-tools [data-command]').forEach(button => button.addEventListener('click', () => { $('#post-editor').focus(); document.execCommand(button.dataset.command, false); }));
  $('#font-select').addEventListener('change', e => { $('#post-editor').focus(); document.execCommand('fontName', false, e.target.value); });
  $('#text-color').addEventListener('input', e => { $('#post-editor').focus(); document.execCommand('foreColor', false, e.target.value); });
  const readImage = (file, done) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { notify('Please choose an image file.'); return; }
    const reader = new FileReader(); reader.onload = () => {
      const image = new Image(); image.onload = () => {
        const scale = Math.min(1, 1800 / Math.max(image.width, image.height)); const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(image.width * scale)); c.height = Math.max(1, Math.round(image.height * scale));
        c.getContext('2d').drawImage(image, 0, 0, c.width, c.height); done(c.toDataURL('image/jpeg', .84));
      }; image.onerror = () => notify('That photo could not be opened. Try another image.'); image.src = reader.result;
    }; reader.readAsDataURL(file);
  };
  $('#post-image').addEventListener('change', e => readImage(e.target.files[0], data => {
    postImage = data; $('#post-image-preview').innerHTML = `<img src="${data}" alt="Post photo preview"><button type="button" id="remove-post-image">Remove</button>`;
    $('#remove-post-image').addEventListener('click', () => { postImage = null; $('#post-image-preview').innerHTML = ''; $('#post-image').value = ''; });
  }));
  $('#publish-button').addEventListener('click', () => {
    const text = cleanMarkup($('#post-editor').innerHTML.trim());
    if (!text && !postImage) { notify('Add a thought or a photo to your post.'); $('#post-editor').focus(); return; }
    const plain = $('#post-editor').innerText.trim();
    const title = plain.split(/\s+/).slice(0, 8).join(' ') || 'A little photo from Shiny Things';
    state.posts.push({ id: crypto.randomUUID(), type: 'post', text, title, image: postImage, createdAt: new Date().toISOString(), likes: 0 });
    persist(); $('#post-editor').innerHTML = ''; postImage = null; $('#post-image-preview').innerHTML = ''; $('#post-image').value = ''; notify('Your post is live. Go spread a little shine!');
  });
  $('#add-option').addEventListener('click', () => {
    const options = $$('.poll-option'); if (options.length >= 6) { notify('A survey can have up to 6 options.'); return; }
    const input = document.createElement('input'); input.className = 'text-input poll-option'; input.placeholder = `Option ${options.length + 1}`; $('#poll-options').append(input); input.focus();
  });
  $('#publish-poll').addEventListener('click', () => {
    const question = $('#poll-question').value.trim(); const options = $$('.poll-option').map(x => x.value.trim()).filter(Boolean);
    if (!question || options.length < 2) { notify('Add a question and at least two survey options.'); return; }
    state.posts.push({ id: crypto.randomUUID(), type: 'poll', question, options, votes: options.map(() => 0), duration: $('#poll-duration').value, createdAt: new Date().toISOString(), likes: 0 });
    persist(); $('#poll-question').value = ''; $('#poll-options').innerHTML = '<input class="text-input poll-option" placeholder="Option 1"><input class="text-input poll-option" placeholder="Option 2">'; notify('Your survey is live.');
  });
  $('#feed').addEventListener('click', e => {
    const vote = e.target.closest('.poll-vote');
    if (vote) {
      const post = state.posts.find(p => p.id === vote.closest('.poll-options').dataset.post); if (!post || post.voted) return;
      post.votes[Number(vote.dataset.index)]++; post.voted = true; persist(); return;
    }
    const react = e.target.closest('[data-react]');
    if (react) { const post = state.posts.find(p => p.id === react.dataset.react); if (post) { post.likes = (post.likes || 0) + 1; persist(); } return; }
    const makeFlyer = e.target.closest('[data-flyer]');
    if (makeFlyer) {
      const post = state.posts.find(p => p.id === makeFlyer.dataset.flyer); if (!post) return;
      const copy = post.type === 'poll' ? post.question : post.text.replace(/<[^>]*>/g, '').trim();
      $('#flyer-title').value = (post.title || copy).slice(0, 80); $('#flyer-body').value = copy.slice(0, 260); flyerImage = post.image || null;
      $('#flyer-image-name').textContent = post.image ? 'Using the photo from your post' : ''; renderFlyer(); $('#flyer').scrollIntoView({ behavior: 'smooth' }); notify('Your post is ready in Flyer Studio.'); return;
    }
    const share = e.target.closest('[data-share]');
    if (share) {
      const post = state.posts.find(p => p.id === share.dataset.share); if (!post) return;
      const url = `${location.origin}${location.pathname}#post-${post.id}`;
      window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`, '_blank', 'noopener,noreferrer,width=650,height=500');
    }
  });

  // Draw a self-contained flyer at 1080 × 1350, so the downloaded graphic includes uploaded photos and typography.
  const canvas = $('#flyer-canvas'); const ctx = canvas.getContext('2d');
  const themes = {
    green: { bg: '#173b27', accent: '#c2ec70', text: '#f6f8ed', secondary: '#b9c9b5', dot: '#82ad52' },
    sunshine: { bg: '#f2cd4f', accent: '#1f5b35', text: '#173a26', secondary: '#476545', dot: '#fff3bd' },
    midnight: { bg: '#16243b', accent: '#d9ec7e', text: '#f5f4e9', secondary: '#c0c9d2', dot: '#738ba5' },
    paper: { bg: '#f5f4e9', accent: '#478a46', text: '#1c3927', secondary: '#657667', dot: '#d9e9c8' }
  };
  const drawWrapped = (text, x, y, maxWidth, lineHeight, maxLines) => {
    ctx.textAlign = 'left'; const words = text.trim().split(/\s+/).filter(Boolean); let line = ''; let lines = 0;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) { ctx.fillText(line, x, y); y += lineHeight; lines++; line = word; if (lines >= maxLines) break; } else line = test;
    }
    if (line && lines < maxLines) ctx.fillText(line, x, y);
  };
  const renderFlyer = () => {
    const theme = themes[$('#flyer-theme').value]; const title = $('#flyer-title').value.trim() || 'Good things happen here.'; const body = $('#flyer-body').value.trim() || 'Share something bright with your community.'; const font = $('#flyer-font').value;
    ctx.fillStyle = theme.bg; ctx.fillRect(0, 0, 1080, 1350);
    ctx.globalAlpha = .19; ctx.strokeStyle = theme.dot; ctx.lineWidth = 2;
    for (let x = 70; x < 1080; x += 34) for (let y = 70; y < 1350; y += 34) { ctx.beginPath(); ctx.arc(x, y, 1.5, 0, Math.PI * 2); ctx.fillStyle = theme.dot; ctx.fill(); }
    ctx.globalAlpha = 1;
    // A layered brand frame and spark details create a finished flyer even before copy is entered.
    ctx.strokeStyle = theme.accent; ctx.globalAlpha = .5; ctx.lineWidth = 2; ctx.strokeRect(33, 33, 1014, 1284); ctx.globalAlpha = 1;
    ctx.fillStyle = theme.accent; ctx.font = `700 28px "${font}"`; ctx.fillText('✦  SHINY THINGS', 76, 99);
    ctx.font = `700 15px "${font}"`; ctx.textAlign = 'right'; ctx.fillText('MAKE GOOD THINGS HAPPEN', 1003, 97); ctx.textAlign = 'left';
    // Decorative glow.
    const glow = ctx.createRadialGradient(830, 252, 2, 830, 252, 265); glow.addColorStop(0, theme.accent + '38'); glow.addColorStop(1, theme.bg + '00'); ctx.fillStyle = glow; ctx.fillRect(550, 20, 530, 510);
    ctx.fillStyle = theme.accent; ctx.beginPath(); ctx.arc(940, 160, 12, 0, Math.PI * 2); ctx.fill();
    ctx.font = `700 90px "${font}"`; ctx.fillStyle = theme.text; drawWrapped(title, 76, 213, 850, 102, 3);
    ctx.fillStyle = theme.accent; ctx.fillRect(76, 500, 92, 7);
    if (flyerImage) {
      const image = new Image(); image.onload = () => {
        const top = 556, height = 505, width = 928; const ratio = Math.max(width / image.width, height / image.height); const sw = width / ratio, sh = height / ratio;
        ctx.save(); ctx.beginPath(); ctx.roundRect(76, top, width, height, 10); ctx.clip(); ctx.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, 76, top, width, height); ctx.restore();
        paintFlyerBottom(theme, body, font); updatePostPreview();
      }; image.src = flyerImage;
    } else {
      // Graphic panel when a photo is not selected.
      ctx.fillStyle = theme.accent + '18'; ctx.beginPath(); ctx.roundRect(76, 556, 928, 505, 10); ctx.fill();
      ctx.strokeStyle = theme.accent + '70'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(76, 556, 928, 505, 10); ctx.stroke();
      ctx.globalAlpha = .65; ctx.fillStyle = theme.accent; ctx.beginPath(); ctx.arc(545, 803, 114, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = theme.bg; ctx.font = `700 105px "${font}"`; ctx.textAlign = 'center'; ctx.fillText('✦', 545, 840); ctx.textAlign = 'left';
      ctx.fillStyle = theme.secondary; ctx.font = `500 17px "${font}"`; ctx.textAlign = 'center'; ctx.fillText('A BRIGHT IDEA DESERVES A LITTLE SPACE', 540, 994); ctx.textAlign = 'left';
      paintFlyerBottom(theme, body, font);
    }
  };
  const paintFlyerBottom = (theme, body, font) => {
    ctx.fillStyle = theme.text; ctx.font = `500 27px "${font}"`; drawWrapped(body, 76, 1132, 830, 39, 2);
    ctx.fillStyle = theme.secondary; ctx.font = `700 16px "${font}"`; ctx.fillText('SHARE SOMETHING GOOD  ·  SHINY THINGS COMMUNITY', 76, 1271);
    ctx.fillStyle = theme.accent; ctx.font = `700 38px "${font}"`; ctx.textAlign = 'right'; ctx.fillText('✳', 1002, 1274); ctx.textAlign = 'left';
  };
  const flyerDataURL = (title, body) => {
    // Used for link cards. Keep a small canvas image independent of external assets.
    const c = document.createElement('canvas'); c.width = 400; c.height = 300; const x = c.getContext('2d');
    x.fillStyle = '#173b27'; x.fillRect(0, 0, 400, 300); x.fillStyle = '#c2ec70'; x.font = '700 18px sans-serif'; x.fillText('✦ SHINY THINGS', 24, 40);
    x.fillStyle = '#f6f8ed'; x.font = '700 28px sans-serif'; const words = title.split(/\s+/); let line = '', y = 111;
    for (const w of words) { const next = line ? `${line} ${w}` : w; if (x.measureText(next).width > 340) { x.fillText(line, 24, y); y += 34; line = w; } else line = next; if (y > 210) break; } if (line && y <= 210) x.fillText(line, 24, y);
    x.fillStyle = '#b9c9b5'; x.font = '14px sans-serif'; x.fillText(body.slice(0, 39), 24, 260); return c.toDataURL('image/png');
  };
  const updatePostPreview = () => {};
  ['input', 'change'].forEach(event => {
    $('#flyer-title').addEventListener(event, renderFlyer); $('#flyer-body').addEventListener(event, renderFlyer); $('#flyer-theme').addEventListener(event, renderFlyer); $('#flyer-font').addEventListener(event, renderFlyer);
  });
  $('#flyer-image').addEventListener('change', e => readImage(e.target.files[0], data => { flyerImage = data; $('#flyer-image-name').textContent = e.target.files[0].name; renderFlyer(); }));
  $('#download-flyer').addEventListener('click', () => {
    const title = $('#flyer-title').value.trim() || 'shiny-things-flyer';
    canvas.toBlob(blob => { if (!blob) { notify('Your flyer could not be downloaded. Please try again.'); return; } const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'shiny-things-flyer'}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); state.flyers = (state.flyers || 0) + 1; persist(); notify('Your shiny flyer is ready to share.'); }, 'image/png');
  });
  renderFeed(); updateStats(); renderFlyer();
})();
