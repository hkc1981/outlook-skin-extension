(() => {
  'use strict';

  if (!location.hostname.includes('youtube.com')) return;
  if (window !== window.top) return;

  const PROCESSED_ATTR = 'data-ol-yt-wrapped';
  const AVATAR_COLORS = ['#0f6cbd', '#038387', '#498205', '#8764b8', '#c239b3', '#ca5010', '#004e8c'];
  const SUBJECT_PREFIXES = ['', 'RE: ', 'FW: ', '[簡報錄影] ', '[會議記錄] ', '[教育訓練] '];

  let selectedItemEl = null;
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
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeYoutubeHref(rawHref) {
    if (!rawHref) return '';
    try {
      const parsed = new URL(rawHref, location.origin);
      if (parsed.protocol !== 'https:') return '';
      const host = parsed.hostname.toLowerCase();
      if (host !== 'youtube.com' && !host.endsWith('.youtube.com')) return '';
      return parsed.pathname + parsed.search + parsed.hash;
    } catch (_) {
      return '';
    }
  }

  function makeCorpEmail(name) {
    const ascii = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '');
    if (ascii && ascii.length >= 2) {
      return `${ascii.slice(0, 22)}@contoso.com`;
    }
    const id = (hashString(name) % 900) + 100;
    return `channel.${id}@contoso.com`;
  }

  function extractVideoId(href) {
    if (!href) return '';
    try {
      const url = new URL(href, location.origin);
      let candidate = '';
      if (url.pathname === '/watch') {
        candidate = url.searchParams.get('v') || '';
      } else {
        const shortsMatch = url.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]+)/);
        if (shortsMatch) candidate = shortsMatch[1];
      }
      return /^[a-zA-Z0-9_-]{6,20}$/.test(candidate) ? candidate : '';
    } catch (_) {}
    return '';
  }

  function extractVideoMeta(item) {
    const titleEl =
      item.querySelector('#video-title') ||
      item.querySelector('a.yt-lockup-metadata-view-model__title') ||
      item.querySelector('h3 a') ||
      item.querySelector('h3');

    const title = (titleEl?.textContent || '').trim();
    const linkEl =
      item.querySelector('a#video-title-link') ||
      item.querySelector('a#video-title') ||
      item.querySelector('a.yt-lockup-metadata-view-model__title') ||
      item.querySelector('a#thumbnail') ||
      item.querySelector('a[href*="/watch"], a[href*="/shorts/"]');

    const href = safeYoutubeHref(linkEl?.getAttribute('href') || '');
    const videoId = extractVideoId(href);

    const channelEl =
      item.querySelector('ytd-channel-name a') ||
      item.querySelector('ytd-channel-name #text') ||
      item.querySelector('.yt-content-metadata-view-model__metadata-row a') ||
      item.querySelector('.yt-content-metadata-view-model__metadata-row span');

    const sender = (channelEl?.textContent || '').trim() || '專案頻道';

    const metaSpans = Array.from(
      item.querySelectorAll('#metadata-line span, .yt-content-metadata-view-model__metadata-row span')
    )
      .map((s) => (s.textContent || '').trim())
      .filter((t) => t && t !== sender && t !== '•');

    const durationEl =
      item.querySelector('ytd-thumbnail-overlay-time-status-renderer #text') ||
      item.querySelector('badge-shape .badge-shape-wiz__text') ||
      item.querySelector('.yt-badge-shape__text');
    const duration = (durationEl?.textContent || '').trim();

    const thumbImg =
      item.querySelector('ytd-thumbnail img') ||
      item.querySelector('yt-thumbnail-view-model img') ||
      item.querySelector('img[src*="ytimg.com"]');
    const thumbSrc =
      thumbImg?.getAttribute('src') ||
      (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : '');

    const timeText = metaSpans[metaSpans.length - 1] || '今天';
    const snippetText = metaSpans.join(' • ') || '點擊在右側閱讀窗格檢視郵件與附件';

    const h = hashString(sender + title);
    const prefix = SUBJECT_PREFIXES[h % SUBJECT_PREFIXES.length];
    const avatarColor = AVATAR_COLORS[h % AVATAR_COLORS.length];
    const initial = sender.replace(/^[^\p{L}\p{N}]+/u, '').slice(0, 1).toUpperCase() || 'Y';
    const isUnread = h % 3 !== 0;

    return {
      title,
      subject: title ? `${prefix}${title}` : '',
      href,
      videoId,
      thumbSrc,
      sender,
      email: makeCorpEmail(sender),
      duration,
      timeText,
      snippetText,
      avatarColor,
      initial,
      isUnread
    };
  }

  function ensureReadingPane() {
    if (!document.body) return null;
    if (readingPaneEl && document.body.contains(readingPaneEl)) return readingPaneEl;

    readingPaneEl = document.createElement('section');
    readingPaneEl.id = 'ol-yt-reading-pane';
    readingPaneEl.className = 'ol-reading-pane';
    readingPaneEl.innerHTML = renderEmptyReadingPane();
    document.body.appendChild(readingPaneEl);
    return readingPaneEl;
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
        <div class="ol-rp-empty-sub">點擊左側收件匣中的任一封信件，即可在此預覽內容並選擇是否播放影片附件。</div>
      </div>
    `;
  }

  function openInReadingPane(meta) {
    const pane = ensureReadingPane();
    if (!pane) return;

    const fileName = meta.duration
      ? `簡報錄影_${meta.duration.replace(/:/g, '-')}.mp4`
      : '專案錄影附件.mp4';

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
            ${meta.href ? `<a class="ol-rp-link-btn" href="${escapeHtml(meta.href)}" title="切換至完整 YouTube 播放頁">↗ 原頁面開啟</a>` : ''}
          </div>
        </div>

        <div class="ol-rp-body">
          <p class="ol-rp-note">您好，已附上本次會議／簡報的錄影檔案供檢閱（${escapeHtml(meta.snippetText)}）。請點擊下方附件決定是否於閱讀窗格內直接播放。</p>

          <div class="ol-rp-attachment-box">
            <div class="ol-rp-attach-info">
              <span class="ol-rp-attach-icon">📎</span>
              <div class="ol-rp-attach-text">
                <div class="ol-rp-attach-name">${escapeHtml(fileName)}</div>
                <div class="ol-rp-attach-sub">${escapeHtml(meta.title)}</div>
              </div>
            </div>
            <div class="ol-rp-attach-actions">
              ${
                meta.videoId
                  ? `<button type="button" id="ol-rp-play-btn" class="ol-rp-btn-primary" style="display:none;">▶ 展開影片</button>
                     <button type="button" id="ol-rp-stop-btn" class="ol-rp-btn-secondary">⏹ 收合影片</button>`
                  : ''
              }
            </div>
          </div>

          <div id="ol-rp-player-wrap" class="ol-rp-player-wrap" style="${meta.videoId ? 'display:block;' : 'display:none;'}">
            ${
              meta.videoId
                ? `<iframe
                    class="ol-rp-iframe"
                    src="https://www.youtube.com/watch?v=${encodeURIComponent(meta.videoId)}&ol_player=1"
                    title="${escapeHtml(meta.title)}"
                    frameborder="0"
                    allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowfullscreen
                  ></iframe>`
                : ''
            }
          </div>
        </div>
      </div>
    `;

    const playBtn = pane.querySelector('#ol-rp-play-btn');
    const stopBtn = pane.querySelector('#ol-rp-stop-btn');
    const playerWrap = pane.querySelector('#ol-rp-player-wrap');

    if (playBtn && stopBtn && playerWrap && meta.videoId) {
      playBtn.addEventListener('click', () => {
        playerWrap.style.display = 'block';
        playerWrap.innerHTML = `
          <iframe
            class="ol-rp-iframe"
            src="https://www.youtube.com/watch?v=${encodeURIComponent(meta.videoId)}&ol_player=1"
            title="${escapeHtml(meta.title)}"
            frameborder="0"
            allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowfullscreen
          ></iframe>
        `;
        playBtn.style.display = 'none';
        stopBtn.style.display = 'inline-flex';
      });

      stopBtn.addEventListener('click', () => {
        playerWrap.innerHTML = '';
        playerWrap.style.display = 'none';
        stopBtn.style.display = 'none';
        playBtn.style.display = 'inline-flex';
      });
    }
  }

  function wrapYouTubeItem(item) {
    if (item.hasAttribute(PROCESSED_ATTR)) return;

    const meta = extractVideoMeta(item);
    if (!meta.title) return;

    item.setAttribute(PROCESSED_ATTR, '1');
    item.classList.add('ol-yt-email-card');
    if (meta.isUnread) {
      item.classList.add('ol-is-unread');
    }

    const header = document.createElement('div');
    header.className = 'ol-yt-mail-chrome';
    header.innerHTML = `
      <div class="ol-mail-row-bar">
        <span class="ol-mail-checkbox" aria-hidden="true"></span>
        <span class="ol-mail-avatar" style="background:${meta.avatarColor}">${escapeHtml(meta.initial)}</span>
        <div class="ol-mail-summary">
          <div class="ol-mail-line1">
            <span class="ol-mail-sender">${escapeHtml(meta.sender)}</span>
            <span class="ol-mail-right-meta">
              <span class="ol-mail-attach-badge">📎</span>
              <span class="ol-mail-time">${escapeHtml(meta.timeText)}</span>
            </span>
          </div>
          <div class="ol-mail-subject">${escapeHtml(meta.subject)}</div>
          <div class="ol-mail-preview">${escapeHtml(meta.snippetText)}</div>
        </div>
      </div>
    `;

    header.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();

      if (selectedItemEl) {
        selectedItemEl.classList.remove('ol-is-selected');
      }
      selectedItemEl = item;
      item.classList.remove('ol-is-unread');
      item.classList.add('ol-is-selected');

      openInReadingPane(meta);
    });

    item.prepend(header);
  }

  function updatePageModeAttribute() {
    const isWatchPage = location.pathname.startsWith('/watch');
    document.documentElement.dataset.outlookifyYtPage = isWatchPage ? 'watch' : 'list';
    if (!isWatchPage && document.documentElement.dataset.outlookify === 'on') {
      ensureReadingPane();
    }
  }

  function scanYouTube() {
    if (document.documentElement.dataset.outlookify !== 'on') return;
    updatePageModeAttribute();
    if (location.pathname.startsWith('/watch')) return;

    const items = document.querySelectorAll(
      `ytd-rich-item-renderer:not([${PROCESSED_ATTR}]), ytd-video-renderer:not([${PROCESSED_ATTR}]), ytd-grid-video-renderer:not([${PROCESSED_ATTR}])`
    );
    items.forEach(wrapYouTubeItem);
  }

  let scanTimer = null;
  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      scanYouTube();
    }, 220);
  }

  const observer = new MutationObserver(scheduleScan);

  function init() {
    scanYouTube();
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.addEventListener('yt-navigate-finish', scheduleScan);
  window.addEventListener('popstate', scheduleScan);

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
