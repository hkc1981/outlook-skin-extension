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

  const PROCESSED_ATTR = 'data-ol-social-wrapped';
  const AVATAR_COLORS = ['#0f6cbd', '#038387', '#498205', '#8764b8', '#c239b3', '#ca5010', '#004e8c'];
  const SUBJECT_PREFIXES = ['', 'RE: ', 'FW: ', '[團隊動態] ', '[專案備忘] ', '[內部討論] '];

  let selectedCardEl = null;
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
      el.closest('#ol-social-reading-pane') ||
      el.closest('.ol-social-mail-chrome')
    );
  }

  function ensureReadingPane() {
    if (!document.body) return null;
    if (readingPaneEl && document.body.contains(readingPaneEl)) return readingPaneEl;

    readingPaneEl = document.createElement('section');
    readingPaneEl.id = 'ol-social-reading-pane';
    readingPaneEl.className = 'ol-reading-pane';
    readingPaneEl.innerHTML = `
      <div class="ol-rp-empty">
        <div class="ol-rp-empty-icon">
          <svg viewBox="0 0 48 48" width="56" height="56" fill="none" stroke="#8a8886" stroke-width="1.8">
            <rect x="6" y="12" width="36" height="24" rx="3" />
            <path d="M8 14l16 12 16-12" />
          </svg>
        </div>
        <div class="ol-rp-empty-title">選取郵件以進行閱讀</div>
        <div class="ol-rp-empty-sub">點擊左側收件匣中的任一則貼文，即可在此閱讀完整內容與附件圖片。</div>
      </div>
    `;
    document.body.appendChild(readingPaneEl);
    return readingPaneEl;
  }

  // ---------- Site-Specific Post Finders & Extractors ----------

  function findPosts() {
    if (SITE === 'x') {
      return Array.from(document.querySelectorAll(`article[data-testid="tweet"]:not([${PROCESSED_ATTR}])`)).filter(
        (el) => !isOwnUi(el)
      );
    }

    if (SITE === 'instagram') {
      const main = document.querySelector('main[role="main"], main') || document.body;
      return Array.from(main.querySelectorAll(`article:not([${PROCESSED_ATTR}])`)).filter(
        (el) => !isOwnUi(el)
      );
    }

    if (SITE === 'threads') {
      const root = document.querySelector('main, div[role="main"]') || document.body;
      const candidates = Array.from(
        root.querySelectorAll(`[data-pressable-container="true"]:not([${PROCESSED_ATTR}])`)
      ).filter((el) => {
        if (isOwnUi(el)) return false;
        // Skip small buttons/nav items — real Threads posts have an author link or post link
        return Boolean(el.querySelector('a[href*="/post/"], a[href^="/@"]')) && (el.innerText || '').trim().length > 15;
      });

      // Avoid nested pressable containers inside an already-matched post
      return candidates.filter((el) => {
        for (const other of candidates) {
          if (other !== el && other.contains(el)) return false;
        }
        return true;
      });
    }

    return [];
  }

  function isPromotedPost(el) {
    if (SITE === 'x') {
      const spans = el.querySelectorAll('span');
      for (const s of spans) {
        const t = (s.textContent || '').trim();
        if (/^(Ad|Promoted|廣告|已推廣)$/i.test(t)) return true;
      }
    }
    if (SITE === 'instagram') {
      const spans = el.querySelectorAll('span');
      for (const s of spans) {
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
      const headerLink = el.querySelector('header a[href^="/"]');
      sender = (headerLink?.textContent || '').trim();

      const timeEl = el.querySelector('time');
      timeText = (timeEl?.textContent || '').trim();
      const postLink = el.querySelector('a[href*="/p/"], a[href*="/reel/"]');
      permalink = postLink ? postLink.href : '';

      const uiNoise = /^(讚|留言|分享|追蹤|追蹤中|更多|顯示翻譯|Like|Comment|Share|Follow|Following|More|Sponsored|贊助)$/i;
      const lines = [];
      const seen = new Set();
      el.querySelectorAll('h1, span[dir="auto"], div[dir="auto"]').forEach((node) => {
        if (isOwnUi(node) || node.closest('header')) return;
        const t = (node.innerText || node.textContent || '').trim();
        if (!t || t.length < 3 || t === sender || uiNoise.test(t) || seen.has(t)) return;
        seen.add(t);
        lines.push(t);
      });
      fullText = lines.join('\n\n');

      el.querySelectorAll('img').forEach((img) => {
        if (isOwnUi(img) || img.closest('header')) return;
        const src = img.getAttribute('src') || '';
        if (!src || src.startsWith('data:')) return;
        const rect = img.getBoundingClientRect();
        const w = img.naturalWidth || img.width || rect.width || 0;
        if (w >= 140 || w === 0) {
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

      const uiNoise = /^(讚|回覆|轉發|分享|翻譯|追蹤|Like|Reply|Repost|Share|Translate|Follow)$/i;
      const lines = [];
      const seen = new Set();
      el.querySelectorAll('span[dir="auto"], div[dir="auto"]').forEach((node) => {
        if (isOwnUi(node)) return;
        const t = (node.innerText || node.textContent || '').trim();
        if (!t || t.length < 3 || t === sender || t === timeText || uiNoise.test(t) || seen.has(t)) return;
        for (const existing of seen) {
          if (existing.includes(t) && existing.length > t.length) return;
        }
        seen.add(t);
        lines.push(t);
      });
      fullText = lines.join('\n\n');

      el.querySelectorAll('img').forEach((img) => {
        if (isOwnUi(img)) return;
        const src = img.getAttribute('src') || '';
        if (!src || src.startsWith('data:') || src.includes('emoji')) return;
        const rect = img.getBoundingClientRect();
        const w = img.naturalWidth || img.width || rect.width || 0;
        if (w >= 120) {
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

    const h = hashString(`${SITE}|${sender}|${firstLine.slice(0, 60)}|${images[0] || ''}`);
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
      sender,
      email: makeCorpEmail(sender),
      subject,
      preview,
      fullText: fullText || '（此貼文主要為圖片／影片內容，請展開下方附件或展開原貼文檢視）',
      images,
      hasVideo,
      permalink,
      timeText,
      avatarColor,
      initial,
      unread: h % 3 !== 0
    };
  }

  function openInReadingPane(meta, cardEl) {
    const pane = ensureReadingPane();
    if (!pane) return;

    const attachCount = meta.images.length + (meta.hasVideo ? 1 : 0);
    const bodyHtml = meta.fullText
      .split(/\n{2,}/)
      .map((p) => `<p class="ol-rp-paragraph">${escapeHtml(p).replace(/\n/g, '<br/>')}</p>`)
      .join('');

    const imagesHtml = meta.images
      .map((src) => `<div class="ol-rp-img-item"><img class="ol-rp-thumb-img" src="${escapeHtml(src)}" alt="附件圖片" /></div>`)
      .join('');

    const isNativeOpen = cardEl.classList.contains('ol-social-show-native');

    pane.innerHTML = `
      <div class="ol-rp-subject">${escapeHtml(meta.subject)}</div>
      <div class="ol-rp-card">
        <div class="ol-rp-header">
          <span class="ol-mail-avatar" style="background:${meta.avatarColor}">${escapeHtml(meta.initial)}</span>
          <div class="ol-rp-meta">
            <div class="ol-rp-sender">
              <strong>${escapeHtml(meta.sender)}</strong>
              <span class="ol-rp-email">&lt;${escapeHtml(meta.email)}&gt;</span>
            </div>
            <div class="ol-rp-to">收件者：專案團隊 &lt;team@contoso.com&gt; &nbsp;•&nbsp; ${escapeHtml(meta.timeText)}</div>
          </div>
          <div class="ol-rp-header-actions">
            <button type="button" id="ol-social-native-toggle" class="ol-rp-link-btn">
              ${isNativeOpen ? '收合左側原貼文' : '💬 展開原貼文互動'}
            </button>
            ${
              meta.permalink
                ? `<a class="ol-rp-link-btn" href="${escapeHtml(meta.permalink)}" target="_blank" rel="noopener noreferrer">↗ 原連結</a>`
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
                    ${meta.hasVideo ? '影片附件' : ''}${meta.hasVideo && meta.images.length ? ' 與 ' : ''}${meta.images.length ? `${meta.images.length} 個圖片附件` : ''}
                  </div>
                  <div class="ol-rp-attach-sub">點擊右側按鈕切換附件圖片顯示</div>
                </div>
              </div>
              <div class="ol-rp-attach-actions">
                ${
                  meta.images.length > 0
                    ? `<button type="button" id="ol-social-toggle-imgs" class="ol-rp-btn-primary">🙈 隱藏圖片 (${meta.images.length})</button>`
                    : ''
                }
                ${
                  meta.hasVideo && meta.permalink
                    ? `<a class="ol-rp-btn-secondary" href="${escapeHtml(meta.permalink)}" target="_blank" rel="noopener noreferrer">▶ 前往看影片</a>`
                    : ''
                }
              </div>
            </div>
            <div id="ol-social-imgs-wrap" class="ol-rp-imgs-wrap" style="display:${meta.images.length > 0 ? 'flex' : 'none'};">
              ${imagesHtml}
            </div>
          `
              : ''
          }
        </div>
      </div>
    `;

    const nativeToggleBtn = pane.querySelector('#ol-social-native-toggle');
    if (nativeToggleBtn) {
      nativeToggleBtn.addEventListener('click', () => {
        const nowOpen = cardEl.classList.toggle('ol-social-show-native');
        nativeToggleBtn.textContent = nowOpen ? '收合左側原貼文' : '💬 展開原貼文互動';
      });
    }

    const toggleImgsBtn = pane.querySelector('#ol-social-toggle-imgs');
    const imgsWrap = pane.querySelector('#ol-social-imgs-wrap');
    if (toggleImgsBtn && imgsWrap) {
      toggleImgsBtn.addEventListener('click', () => {
        const isHidden = imgsWrap.style.display === 'none';
        imgsWrap.style.display = isHidden ? 'flex' : 'none';
        toggleImgsBtn.textContent = isHidden
          ? `🙈 隱藏圖片 (${meta.images.length})`
          : `🖼 顯示圖片 (${meta.images.length})`;
      });
    }
  }

  function wrapPostCard(el) {
    if (el.hasAttribute(PROCESSED_ATTR)) return;

    if (isPromotedPost(el)) {
      el.setAttribute(PROCESSED_ATTR, 'ad');
      el.classList.add('ol-social-ad-hidden');
      return;
    }

    const meta = extractPostData(el);
    if (!meta) return;

    el.setAttribute(PROCESSED_ATTR, '1');
    el.classList.add('ol-social-email-card');
    if (meta.unread) el.classList.add('ol-is-unread');

    const hasAttach = meta.images.length > 0 || meta.hasVideo;
    const chrome = document.createElement('div');
    chrome.className = 'ol-social-mail-chrome';
    chrome.innerHTML = `
      <div class="ol-mail-row-bar">
        <span class="ol-mail-checkbox" aria-hidden="true"></span>
        <span class="ol-mail-avatar" style="background:${meta.avatarColor}">${escapeHtml(meta.initial)}</span>
        <div class="ol-mail-summary">
          <div class="ol-mail-line1">
            <span class="ol-mail-sender">${escapeHtml(meta.sender)}</span>
            <span class="ol-mail-right-meta">
              ${hasAttach ? '<span class="ol-mail-attach-badge">📎</span>' : ''}
              <span class="ol-mail-time">${escapeHtml(meta.timeText)}</span>
            </span>
          </div>
          <div class="ol-mail-subject">${escapeHtml(meta.subject)}</div>
          <div class="ol-mail-preview">${escapeHtml(meta.preview)}</div>
        </div>
      </div>
    `;

    chrome.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();

      if (selectedCardEl) selectedCardEl.classList.remove('ol-is-selected');
      selectedCardEl = el;
      el.classList.remove('ol-is-unread');
      el.classList.add('ol-is-selected');

      const freshMeta = extractPostData(el) || meta;
      openInReadingPane(freshMeta, el);
    });

    el.prepend(chrome);
  }

  // Instagram-specific layout cleanup: hide IG's left nav rail, right suggestions column,
  // and Stories tray so <main> sits flush in the middle Outlook Inbox column.
  function fixInstagramLayout() {
    if (SITE !== 'instagram') return;
    const main = document.querySelector('main[role="main"], main');
    if (!main) return;

    // 1. Reset ancestor flex/padding wrappers & hide left navigation rail siblings
    let cur = main;
    for (let i = 0; i < 6 && cur && cur !== document.body; i++) {
      const parent = cur.parentElement;
      if (!parent || parent === document.body) break;
      parent.classList.add('ol-ig-reset-parent');

      // Hide sibling columns of cur (e.g., IG's fixed left sidebar) that don't contain our UI
      Array.from(parent.children).forEach((sib) => {
        if (sib === cur || isOwnUi(sib)) return;
        if (sib.tagName === 'DIV' || sib.tagName === 'ASIDE' || sib.tagName === 'NAV') {
          // Only hide navigation/sidebar shells, not modals/dialogs
          if (sib.getAttribute('role') === 'dialog') return;
          sib.classList.add('ol-ig-hide-chrome');
        }
      });
      cur = parent;
    }

    // 2. Inside <main>, hide the right "Suggested for you" column and top Stories bar
    const firstArticle = main.querySelector('article');
    if (firstArticle) {
      let feedCol = firstArticle.parentElement;
      while (feedCol && feedCol.parentElement && feedCol.parentElement !== main) {
        // Hide any sibling of feedCol that looks like the right "Suggested for you" rail or Stories bar
        Array.from(feedCol.parentElement.children).forEach((sib) => {
          if (sib === feedCol || isOwnUi(sib)) return;
          if (!sib.contains(firstArticle) && !sib.querySelector('article')) {
            sib.classList.add('ol-ig-hide-chrome');
          }
        });
        feedCol.classList.add('ol-ig-feed-col');
        feedCol = feedCol.parentElement;
      }
      if (feedCol && feedCol !== main) {
        feedCol.classList.add('ol-ig-feed-col');
        Array.from(main.children).forEach((sib) => {
          if (sib !== feedCol && !isOwnUi(sib) && !sib.querySelector('article')) {
            sib.classList.add('ol-ig-hide-chrome');
          }
        });
      }
    }
  }

  // X (Twitter)-specific layout cleanup: force <main> parent flex container to align left
  function fixXLayout() {
    if (SITE !== 'x') return;
    const main = document.querySelector('main[role="main"]');
    if (!main) return;
    let p = main.parentElement;
    for (let i = 0; i < 5 && p && p !== document.body; i++) {
      p.classList.add('ol-x-reset-parent');
      p = p.parentElement;
    }
  }

  // Threads-specific layout cleanup: Threads doesn't always use <main>, so we locate
  // the actual feed column from the first post and pin it to the middle Outlook column.
  function fixThreadsLayout() {
    if (SITE !== 'threads') return;
    const samplePost = document.querySelector(
      '[data-pressable-container="true"] a[href*="/post/"], [data-pressable-container="true"] a[href^="/@"]'
    )?.closest('[data-pressable-container="true"]');
    if (!samplePost || isOwnUi(samplePost)) return;

    // Walk up to find the feed column holding the list of posts (typically 480-720px wide)
    let feedCol = null;
    let cur = samplePost.parentElement;
    for (let i = 0; i < 10 && cur && cur !== document.body; i++) {
      const rect = cur.getBoundingClientRect();
      if (rect.width >= 340 && rect.width <= 760 && cur.children.length >= 2) {
        feedCol = cur;
      }
      cur = cur.parentElement;
    }
    if (!feedCol) return;

    feedCol.classList.add('ol-threads-feed-col');

    // Reset ancestors so nothing centers or shifts the feed column
    let p = feedCol.parentElement;
    for (let i = 0; i < 8 && p && p !== document.body; i++) {
      p.classList.add('ol-threads-reset-parent');
      // Hide Threads' native top/left nav siblings (logo, home/search/activity bar)
      Array.from(p.children).forEach((sib) => {
        if (sib === feedCol || sib.contains(feedCol) || isOwnUi(sib)) return;
        if (sib.getAttribute('role') === 'dialog') return;
        if (
          sib.tagName === 'NAV' ||
          sib.tagName === 'HEADER' ||
          sib.querySelector('svg[aria-label="Threads"], a[href="/search"], a[href="/activity"]')
        ) {
          sib.classList.add('ol-threads-hide-chrome');
        }
      });
      p = p.parentElement;
    }
  }

  function scanFeed() {
    if (document.documentElement.dataset.outlookify !== 'on') return;
    ensureReadingPane();
    fixInstagramLayout();
    fixXLayout();
    fixThreadsLayout();
    findPosts().forEach(wrapPostCard);
  }

  let scanTimer = null;
  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      scanFeed();
    }, 250);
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
    }, 1800);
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
