(() => {
  'use strict';

  if (window !== window.top) return;

  const HOST = location.hostname;
  const SITE = HOST.includes('instagram.com')
    ? 'instagram'
    : HOST === 'x.com' || HOST.endsWith('.x.com') || HOST.includes('twitter.com')
      ? 'x'
      : HOST.includes('threads.net') || HOST.includes('threads.com')
        ? 'threads'
        : null;

  if (!SITE) return;

  const AVATAR_COLORS = ['#0f6cbd', '#038387', '#498205', '#8764b8', '#c239b3', '#ca5010', '#004e8c'];
  const SUBJECT_PREFIXES = ['', 'RE: ', 'FW: ', '[團隊動態] ', '[專案備忘] ', '[內部討論] '];

  const postsById = new Map();
  let selectedId = null;
  let workspaceEl = null;
  let listRowsEl = null;
  let countBadgeEl = null;
  let readingPaneEl = null;

  function hashString(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) {
      h = (h * 31 + str.charCodeAt(i)) | 0;
    }
    return Math.abs(h);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function makeCorpEmail(name) {
    const ascii = name
      .toLowerCase()
      .replace(/^@/, '')
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '');
    if (ascii && ascii.length >= 2) {
      return `${ascii.slice(0, 22)}@contoso.com`;
    }
    const id = (hashString(name) % 900) + 100;
    return `contact.${id}@contoso.com`;
  }

  function isOwnUi(el) {
    return Boolean(
      !el ||
      el.closest('#outlookify-shell') ||
      el.closest('#outlookify-boss-screen') ||
      el.closest('#ol-social-workspace')
    );
  }

  // ---------- Workspace UI (Pure, Zero-Conflict 2-Pane Outlook Layout) ----------

  function ensureWorkspace() {
    if (!document.body) return false;
    if (workspaceEl && document.body.contains(workspaceEl)) return true;

    workspaceEl = document.createElement('div');
    workspaceEl.id = 'ol-social-workspace';
    workspaceEl.innerHTML = `
      <section class="ol-social-inbox-pane">
        <div class="ol-social-inbox-header">
          <div class="ol-social-inbox-tabs">
            <span class="ol-social-tab is-active">焦點</span>
            <span class="ol-social-tab">其他</span>
          </div>
          <span id="ol-social-count" class="ol-social-count">同步中...</span>
        </div>
        <div id="ol-social-list-rows" class="ol-social-list-rows"></div>
        <div class="ol-social-load-more-wrap">
          <button id="ol-social-load-more-btn" class="ol-social-load-more-btn" type="button">↻ 同步更多新郵件</button>
        </div>
      </section>
      <section id="ol-social-reading-pane" class="ol-reading-pane ol-social-reading-pane">
        ${renderEmptyReadingPane()}
      </section>
    `;

    document.body.appendChild(workspaceEl);
    listRowsEl = workspaceEl.querySelector('#ol-social-list-rows');
    countBadgeEl = workspaceEl.querySelector('#ol-social-count');
    readingPaneEl = workspaceEl.querySelector('#ol-social-reading-pane');

    const loadMoreBtn = workspaceEl.querySelector('#ol-social-load-more-btn');
    loadMoreBtn.addEventListener('click', () => {
      window.scrollBy({ top: 1500, behavior: 'smooth' });
      loadMoreBtn.textContent = '同步中...';
      setTimeout(() => {
        scanFeed();
        loadMoreBtn.textContent = '↻ 同步更多新郵件';
      }, 900);
    });

    // Auto-scroll underlying native page when scrolling near bottom of our Inbox List
    let scrollThrottle = 0;
    listRowsEl.addEventListener('scroll', () => {
      const now = Date.now();
      if (now - scrollThrottle < 450) return;
      if (listRowsEl.scrollTop + listRowsEl.clientHeight >= listRowsEl.scrollHeight - 160) {
        scrollThrottle = now;
        window.scrollBy(0, 1100);
      }
    });

    return true;
  }

  function renderEmptyReadingPane() {
    return `
      <div class="ol-rp-empty">
        <div class="ol-rp-empty-icon">
          <svg viewBox="0 0 48 48" width="56" height="56" fill="none" stroke="#8a8886" stroke-width="1.8">
            <rect x="6" y="12" width="36" height="24" rx="3" />
            <path d="M8 14l16 12 16-12" />
          </svg>
        </div>
        <div class="ol-rp-empty-title">選取郵件以進行閱讀</div>
        <div class="ol-rp-empty-sub">點擊左側收件匣中的任一封信件，即可在此閱讀完整內容與圖片附件。</div>
      </div>
    `;
  }

  // ---------- Site-Specific Post Finders & Extractors ----------

  function findPosts() {
    if (SITE === 'x') {
      const tweets = document.querySelectorAll('article[data-testid="tweet"], article[role="article"]');
      return Array.from(tweets).filter((el) => !isOwnUi(el));
    }

    if (SITE === 'instagram') {
      const set = new Set();
      document.querySelectorAll('article').forEach((el) => {
        if (!isOwnUi(el)) set.add(el);
      });
      // Fallback: find post containers from /p/ or /reel/ links inside <main>
      if (set.size === 0) {
        const main = document.querySelector('main[role="main"], main') || document.body;
        main.querySelectorAll('a[href*="/p/"], a[href*="/reel/"]').forEach((link) => {
          if (isOwnUi(link)) return;
          let cur = link.parentElement;
          for (let i = 0; i < 10 && cur && cur !== main && cur !== document.body; i++) {
            const rect = cur.getBoundingClientRect();
            if (rect.width >= 300 && rect.height >= 200 && cur.querySelector('img, video')) {
              set.add(cur);
              break;
            }
            cur = cur.parentElement;
          }
        });
      }
      return Array.from(set);
    }

    if (SITE === 'threads') {
      const set = new Set();
      // Strategy 1: data-pressable-container with post link or author link
      document.querySelectorAll('[data-pressable-container="true"]').forEach((el) => {
        if (isOwnUi(el)) return;
        if (el.querySelector('a[href*="/post/"], a[href^="/@"]') && (el.innerText || '').trim().length > 10) {
          set.add(el);
        }
      });
      // Strategy 2: walk up from every a[href*="/post/"] link
      if (set.size === 0) {
        document.querySelectorAll('a[href*="/post/"]').forEach((link) => {
          if (isOwnUi(link)) return;
          let cur = link.parentElement;
          for (let i = 0; i < 8 && cur && cur !== document.body; i++) {
            if ((cur.innerText || '').trim().length > 20 && cur.querySelector('a[href^="/@"]')) {
              set.add(cur);
              break;
            }
            cur = cur.parentElement;
          }
        });
      }
      const arr = Array.from(set);
      // Avoid nested containers
      return arr.filter((el) => {
        for (const other of arr) {
          if (other !== el && other.contains(el)) return false;
        }
        return true;
      });
    }

    return [];
  }

  function isPromotedPost(el) {
    if (document.documentElement.dataset.outlookifyFbAds === 'show') return false;
    if (SITE === 'x') {
      for (const s of el.querySelectorAll('span')) {
        const t = (s.textContent || '').trim();
        if (/^(Ad|Promoted|廣告|已推廣)$/i.test(t)) return true;
      }
    }
    if (SITE === 'instagram') {
      for (const s of el.querySelectorAll('span')) {
        const t = (s.textContent || '').trim();
        if (/^(Sponsored|贊助)$/i.test(t)) return true;
      }
    }
    return false;
  }

  function extractPostData(el) {
    let sender = '';
    let fullText = '';
    let timeText = '';
    let permalink = '';
    const images = [];
    const imgSet = new Set();

    if (SITE === 'x') {
      const userBlock = el.querySelector('[data-testid="User-Name"]');
      if (userBlock) {
        const nameSpan = userBlock.querySelector('span');
        sender = (nameSpan?.textContent || userBlock.textContent || '').split('@')[0].trim();
      }
      const textEls = el.querySelectorAll('[data-testid="tweetText"]');
      fullText = Array.from(textEls)
        .map((n) => (n.innerText || n.textContent || '').trim())
        .filter(Boolean)
        .join('\n\n');

      const timeEl = el.querySelector('time');
      timeText = (timeEl?.textContent || '').trim();
      const statusLink = el.querySelector('a[href*="/status/"]');
      permalink = statusLink ? statusLink.href : '';

      el.querySelectorAll('img[src*="pbs.twimg.com/media"], img[src*="pbs.twimg.com/ext_tw_video_thumb"]').forEach((img) => {
        const src = img.getAttribute('src') || '';
        if (src && !imgSet.has(src)) {
          imgSet.add(src);
          images.push(src);
        }
      });
    } else if (SITE === 'instagram') {
      const headerLink = el.querySelector('header a[href^="/"], a[role="link"][href^="/"]');
      sender = (headerLink?.textContent || '').trim();

      const timeEl = el.querySelector('time');
      timeText = (timeEl?.textContent || '').trim();
      const postLink = el.querySelector('a[href*="/p/"], a[href*="/reel/"]');
      permalink = postLink ? postLink.href : '';

      const uiNoise = /^(讚|留言|分享|追蹤|追蹤中|更多|顯示翻譯|新增留言|Like|Comment|Share|Follow|Following|More|Sponsored|贊助|•|·)$/i;
      const lines = [];
      const seen = new Set();
      el.querySelectorAll('h1, span[dir="auto"], div[dir="auto"]').forEach((node) => {
        if (node.closest('header')) return;
        const t = (node.innerText || node.textContent || '').trim();
        if (!t || t.length < 2 || t === sender || t === timeText || uiNoise.test(t) || seen.has(t)) return;
        seen.add(t);
        lines.push(t);
      });
      fullText = lines.join('\n\n');

      el.querySelectorAll('img').forEach((img) => {
        if (img.closest('header')) return;
        const src = img.getAttribute('src') || '';
        if (!src || src.startsWith('data:')) return;
        const rect = img.getBoundingClientRect();
        const w = img.naturalWidth || img.width || rect.width || 0;
        if (w >= 120 || w === 0) {
          if (!imgSet.has(src)) {
            imgSet.add(src);
            images.push(src);
          }
        }
      });
    } else if (SITE === 'threads') {
      const authorLink = el.querySelector('a[href^="/@"]');
      sender = (authorLink?.textContent || '').trim();

      const timeEl = el.querySelector('time');
      timeText = (timeEl?.textContent || '').trim();
      const postLink = el.querySelector('a[href*="/post/"]');
      permalink = postLink ? postLink.href : '';

      const uiNoise = /^(讚|回覆|轉發|分享|翻譯|追蹤|追蹤中|Like|Reply|Repost|Share|Translate|Follow|Following|•|·)$/i;
      const lines = [];
      const seen = new Set();
      el.querySelectorAll('span[dir="auto"], div[dir="auto"]').forEach((node) => {
        const t = (node.innerText || node.textContent || '').trim();
        if (!t || t.length < 2 || t === sender || t === timeText || uiNoise.test(t) || seen.has(t)) return;
        for (const existing of seen) {
          if (existing.includes(t) && existing.length > t.length) return;
        }
        seen.add(t);
        lines.push(t);
      });
      fullText = lines.join('\n\n');

      el.querySelectorAll('img').forEach((img) => {
        const src = img.getAttribute('src') || '';
        if (!src || src.startsWith('data:') || src.includes('emoji')) return;
        const rect = img.getBoundingClientRect();
        const w = img.naturalWidth || img.width || rect.width || 0;
        if (w >= 100 || (w === 0 && src.includes('cdninstagram'))) {
          if (!imgSet.has(src)) {
            imgSet.add(src);
            images.push(src);
          }
        }
      });
    }

    const hasVideo = Boolean(el.querySelector('video, [data-testid="videoPlayer"]'));
    if (!sender) sender = '團隊成員';

    const firstLine = fullText.split('\n')[0]?.replace(/\s+/g, ' ').trim() || '';
    if (!firstLine && images.length === 0 && !hasVideo) return null;

    const dedupeKey = permalink || `${SITE}|${sender}|${firstLine.slice(0, 60)}|${images[0] || ''}`;
    const h = hashString(dedupeKey);
    if (!timeText) {
      const hour = 8 + (h % 10);
      const min = String(h % 60).padStart(2, '0');
      timeText = `${hour < 12 ? '上午' : '下午'} ${hour > 12 ? hour - 12 : hour}:${min}`;
    }

    const prefix = SUBJECT_PREFIXES[h % SUBJECT_PREFIXES.length];
    const subjectCore = firstLine
      ? firstLine.length > 48
        ? `${firstLine.slice(0, 48)}…`
        : firstLine
      : hasVideo
        ? '影片附件：專案動態更新'
        : `圖片附件 (${images.length} 張)`;

    const subject = `${prefix}${subjectCore}`;
    const preview = firstLine
      ? firstLine.length > 80
        ? `${firstLine.slice(0, 80)}…`
        : firstLine
      : hasVideo
        ? '包含影片附件，點擊於右側閱讀窗格檢視。'
        : `包含 ${images.length} 張圖片附件，點擊於右側閱讀窗格檢視。`;

    const avatarColor = AVATAR_COLORS[h % AVATAR_COLORS.length];
    const initial = sender.replace(/^[^\p{L}\p{N}]+/u, '').slice(0, 1).toUpperCase() || 'M';

    return {
      id: `${SITE}-${h}`,
      sender,
      email: makeCorpEmail(sender),
      subject,
      preview,
      fullText: fullText || '（此貼文主要為圖片／影片內容，請展開下方附件或開啟原貼文檢視）',
      images,
      hasVideo,
      permalink,
      timeText,
      avatarColor,
      initial,
      unread: h % 3 !== 0
    };
  }

  function openInReadingPane(post) {
    if (!readingPaneEl) return;

    const attachCount = post.images.length + (post.hasVideo ? 1 : 0);
    const bodyHtml = post.fullText
      .split(/\n{2,}/)
      .map((p) => `<p class="ol-rp-paragraph">${escapeHtml(p).replace(/\n/g, '<br/>')}</p>`)
      .join('');

    const imagesHtml = post.images
      .map((src) => `<div class="ol-rp-img-item"><img class="ol-rp-thumb-img" src="${escapeHtml(src)}" alt="附件圖片" /></div>`)
      .join('');

    readingPaneEl.innerHTML = `
      <div class="ol-rp-subject">${escapeHtml(post.subject)}</div>
      <div class="ol-rp-card">
        <div class="ol-rp-header">
          <span class="ol-mail-avatar" style="background:${post.avatarColor}">${escapeHtml(post.initial)}</span>
          <div class="ol-rp-meta">
            <div class="ol-rp-sender">
              <strong>${escapeHtml(post.sender)}</strong>
              <span class="ol-rp-email">&lt;${escapeHtml(post.email)}&gt;</span>
            </div>
            <div class="ol-rp-to">收件者：專案團隊 &lt;team@contoso.com&gt; &nbsp;•&nbsp; ${escapeHtml(post.timeText)}</div>
          </div>
          <div class="ol-rp-header-actions">
            ${
              post.permalink
                ? `<a class="ol-rp-link-btn" href="${escapeHtml(post.permalink)}" target="_blank" rel="noopener noreferrer">↗ 開啟原貼文</a>`
                : ''
            }
          </div>
        </div>

        <div class="ol-rp-body">
          <div class="ol-rp-text-content">${bodyHtml}</div>

          ${
            attachCount > 0
              ? `
            <div class="ol-rp-attachment-box">
              <div class="ol-rp-attach-info">
                <span class="ol-rp-attach-icon">📎</span>
                <div class="ol-rp-attach-text">
                  <div class="ol-rp-attach-name">
                    ${post.hasVideo ? '影片附件' : ''}${post.hasVideo && post.images.length ? ' 與 ' : ''}${post.images.length ? `${post.images.length} 個圖片附件` : ''}
                  </div>
                  <div class="ol-rp-attach-sub">點擊右側按鈕切換附件圖片顯示</div>
                </div>
              </div>
              <div class="ol-rp-attach-actions">
                ${
                  post.images.length > 0
                    ? `<button type="button" id="ol-social-toggle-imgs" class="ol-rp-btn-primary">🙈 隱藏圖片 (${post.images.length})</button>`
                    : ''
                }
                ${
                  post.hasVideo && post.permalink
                    ? `<a class="ol-rp-btn-secondary" href="${escapeHtml(post.permalink)}" target="_blank" rel="noopener noreferrer">▶ 前往看影片</a>`
                    : ''
                }
              </div>
            </div>
            <div id="ol-social-imgs-wrap" class="ol-rp-imgs-wrap" style="display:${post.images.length > 0 ? 'flex' : 'none'};">
              ${imagesHtml}
            </div>
          `
              : ''
          }
        </div>
      </div>
    `;

    const toggleImgsBtn = readingPaneEl.querySelector('#ol-social-toggle-imgs');
    const imgsWrap = readingPaneEl.querySelector('#ol-social-imgs-wrap');
    if (toggleImgsBtn && imgsWrap) {
      toggleImgsBtn.addEventListener('click', () => {
        const isHidden = imgsWrap.style.display === 'none';
        imgsWrap.style.display = isHidden ? 'flex' : 'none';
        toggleImgsBtn.textContent = isHidden
          ? `🙈 隱藏圖片 (${post.images.length})`
          : `🖼 顯示圖片 (${post.images.length})`;
      });
    }
  }

  function appendEmailRow(post) {
    if (!listRowsEl) return;

    const row = document.createElement('div');
    row.className = `ol-social-row ${post.unread ? 'ol-is-unread' : ''} ${post.id === selectedId ? 'ol-is-selected' : ''}`;
    row.dataset.postId = post.id;
    const hasAttach = post.images.length > 0 || post.hasVideo;

    row.innerHTML = `
      <div class="ol-mail-row-bar">
        <span class="ol-mail-checkbox" aria-hidden="true"></span>
        <span class="ol-mail-avatar" style="background:${post.avatarColor}">${escapeHtml(post.initial)}</span>
        <div class="ol-mail-summary">
          <div class="ol-mail-line1">
            <span class="ol-mail-sender">${escapeHtml(post.sender)}</span>
            <span class="ol-mail-right-meta">
              ${hasAttach ? '<span class="ol-mail-attach-badge">📎</span>' : ''}
              <span class="ol-mail-time">${escapeHtml(post.timeText)}</span>
            </span>
          </div>
          <div class="ol-mail-subject">${escapeHtml(post.subject)}</div>
          <div class="ol-mail-preview">${escapeHtml(post.preview)}</div>
        </div>
      </div>
    `;

    row.addEventListener('click', () => {
      selectedId = post.id;
      post.unread = false;
      listRowsEl.querySelectorAll('.ol-social-row.ol-is-selected').forEach((r) => r.classList.remove('ol-is-selected'));
      row.classList.remove('ol-is-unread');
      row.classList.add('ol-is-selected');
      openInReadingPane(post);
    });

    listRowsEl.appendChild(row);
  }

  function scanFeed() {
    if (document.documentElement.dataset.outlookify !== 'on') return;
    if (!ensureWorkspace()) return;

    const elements = findPosts();
    let added = 0;

    for (const el of elements) {
      if (isPromotedPost(el)) continue;
      const data = extractPostData(el);
      if (!data) continue;

      if (!postsById.has(data.id)) {
        postsById.set(data.id, data);
        appendEmailRow(data);
        added++;
      }
    }

    if (countBadgeEl) {
      countBadgeEl.textContent =
        postsById.size > 0
          ? `${postsById.size} 封郵件`
          : '等待貼文載入...（未登入請先切回原版）';
    }

    if (added > 0 && !selectedId && postsById.size > 0) {
      const firstPost = postsById.values().next().value;
      const firstRow = listRowsEl?.querySelector(`.ol-social-row[data-post-id="${firstPost.id}"]`);
      if (firstRow) firstRow.click();
    }
  }

  let scanTimer = null;
  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      scanFeed();
    }, 280);
  }

  const observer = new MutationObserver(scheduleScan);

  function init() {
    scanFeed();
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }
    setInterval(() => {
      if (document.documentElement.dataset.outlookify === 'on') {
        scanFeed();
      }
    }, 1500);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  const attrObserver = new MutationObserver(() => {
    if (document.documentElement.dataset.outlookify === 'on') {
      scheduleScan();
    }
  });
  attrObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-outlookify']
  });
})();
