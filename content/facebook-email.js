(() => {
  'use strict';

  if (!location.hostname.includes('facebook.com')) return;
  if (window !== window.top) return;

  const PROCESSED_ATTR = 'data-ol-fb-wrapped';
  const AVATAR_COLORS = ['#0f6cbd', '#038387', '#498205', '#8764b8', '#c239b3', '#ca5010', '#004e8c'];
  const SUBJECT_PREFIXES = ['', 'RE: ', 'FW: ', '[專案更新] ', '[團隊同步] ', '[內部通知] '];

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
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '');
    if (ascii && ascii.length >= 2) {
      return `${ascii.slice(0, 22)}@contoso.com`;
    }
    const id = (hashString(name) % 900) + 100;
    return `member.${id}@contoso.com`;
  }

  function isOwnUi(el) {
    return Boolean(
      !el ||
      el.closest('#outlookify-shell') ||
      el.closest('#outlookify-boss-screen') ||
      el.closest('#ol-fb-reading-pane') ||
      el.closest('.ol-fb-mail-chrome')
    );
  }

  // Ensure Facebook's flex wrapper around [role="main"] aligns to the left (not centered)
  function alignMainContainer() {
    const main = document.querySelector('div[role="main"]');
    if (!main) return;
    let p = main.parentElement;
    for (let i = 0; i < 4 && p && p !== document.body; i++) {
      const style = window.getComputedStyle(p);
      if (style.display.includes('flex') && style.justifyContent !== 'flex-start') {
        p.classList.add('ol-fb-flex-left');
      }
      p = p.parentElement;
    }
  }

  function ensureReadingPane() {
    if (!document.body) return null;
    if (readingPaneEl && document.body.contains(readingPaneEl)) return readingPaneEl;

    readingPaneEl = document.createElement('section');
    readingPaneEl.id = 'ol-fb-reading-pane';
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
        <div class="ol-rp-empty-sub">點擊左側收件匣中的任一則貼文，即可在此以 Outlook 郵件格式閱讀完整內容與附件。</div>
      </div>
    `;
    document.body.appendChild(readingPaneEl);
    return readingPaneEl;
  }

  function isCommentArticle(el) {
    if (!el || !el.matches('div[role="article"]')) return false;
    const al = el.getAttribute('aria-label') || '';
    return /留言|Comment by|回覆|Reply by/i.test(al);
  }

  function findPostCardAncestor(anchorEl, mainEl) {
    let cur = anchorEl;
    let best = null;
    for (let depth = 0; depth < 24 && cur && cur !== mainEl && cur !== document.body; depth++) {
      if (isOwnUi(cur)) return null;
      if (cur.getAttribute('role') === 'feed') break;
      if (cur.matches('div[aria-posinset], div[data-pagelet^="FeedUnit"]')) {
        return cur;
      }
      if (cur.matches('div[role="article"]') && !isCommentArticle(cur)) {
        const parentArticle = cur.parentElement?.closest('div[role="article"]');
        if (!parentArticle || isCommentArticle(parentArticle)) return cur;
      }
      const rect = cur.getBoundingClientRect();
      if (
        rect.width >= 260 &&
        rect.height >= 90 &&
        cur.parentElement &&
        cur.parentElement !== mainEl &&
        cur.parentElement.children.length >= 2 &&
        cur.parentElement.children.length <= 200
      ) {
        best = cur;
      }
      cur = cur.parentElement;
    }
    return best;
  }

  function findFeedPostElements() {
    const mainEl = document.querySelector('div[role="main"]') || document.body;
    const candidates = new Set();
    const trustedTopLevel = new Set();

    // 1. aria-posinset (most accurate post-level wrapper)
    mainEl.querySelectorAll('div[aria-posinset]').forEach((el) => {
      if (!isOwnUi(el)) {
        candidates.add(el);
        trustedTopLevel.add(el);
      }
    });

    // 2. top-level role="article" (skip inline comments)
    mainEl.querySelectorAll('div[role="article"]').forEach((el) => {
      if (isOwnUi(el) || isCommentArticle(el)) return;
      if (el.parentElement && el.parentElement.closest('div[role="article"]')) return;
      candidates.add(el);
    });

    // 3. data-pagelet^="FeedUnit"
    mainEl.querySelectorAll('div[data-pagelet^="FeedUnit"]').forEach((el) => {
      if (!isOwnUi(el)) {
        candidates.add(el);
        trustedTopLevel.add(el);
      }
    });

    // 4. Direct children of div[role="feed"] (works on Home Feed, Groups, and Fan Pages!)
    mainEl.querySelectorAll('div[role="feed"] > div').forEach((el) => {
      if (!isOwnUi(el) && !el.querySelector('div[aria-posinset]') && (el.innerText || '').trim().length > 15) {
        candidates.add(el);
        trustedTopLevel.add(el);
      }
    });

    // 5. Modern Facebook hidden heading ("動態消息貼文" / "News Feed posts") sibling container
    mainEl.querySelectorAll('h3').forEach((h3) => {
      if (isOwnUi(h3)) return;
      const txt = (h3.textContent || '').trim();
      if (/^(動態消息貼文|動態消息|News Feed posts|Feed posts)$/i.test(txt)) {
        let listContainer = h3.nextElementSibling || h3.parentElement?.nextElementSibling;
        // Unwrap single-child wrapper divs if needed
        for (let d = 0; d < 3 && listContainer && listContainer.children.length === 1; d++) {
          listContainer = listContainer.firstElementChild;
        }
        if (listContainer) {
          Array.from(listContainer.children).forEach((child) => {
            if (!isOwnUi(child) && (child.innerText || '').trim().length > 15) {
              candidates.add(child);
              trustedTopLevel.add(child);
            }
          });
        }
      }
    });

    // 6. Action buttons & group/page post headers upward anchor (skip buttons inside inline comments!)
    mainEl.querySelectorAll('div[role="button"], [data-ad-comet-preview="message"], [data-ad-preview="message"], h2 a[href*="/groups/"], h3 a[href*="/groups/"], h4 a[href*="/groups/"]').forEach((el) => {
      if (isOwnUi(el)) return;
      const closestArt = el.closest('div[role="article"]');
      if (closestArt && isCommentArticle(closestArt)) return;

      const label = (el.getAttribute('aria-label') || '').trim();
      const txt = (el.textContent || '').trim();
      const isAction =
        el.tagName === 'A' ||
        el.hasAttribute('data-ad-comet-preview') ||
        el.hasAttribute('data-ad-preview') ||
        /^(讚|已讚|Like|留言|留下留言|Comment|Leave a comment|撰寫留言|分享|Share)$/i.test(label) ||
        label.includes('傳送這個給朋友') ||
        /^(讚|Like|留言|Comment|分享|Share)$/i.test(txt);
      if (isAction) {
        const card = findPostCardAncestor(el, mainEl);
        if (card) candidates.add(card);
      }
    });

    // Deduplicate:
    // - Never treat role="feed" or role="main" as a single post
    // - Always keep trustedTopLevel feed units (aria-posinset, FeedUnit, role="feed" > div, News Feed list children)
    const arr = Array.from(candidates).filter(
      (el) => el !== mainEl && el.getAttribute('role') !== 'feed'
    );
    const filtered = arr.filter((el) => {
      if (trustedTopLevel.has(el)) return true;
      let containedCount = 0;
      for (const other of arr) {
        if (other !== el && el.contains(other)) containedCount++;
      }
      if (containedCount >= 3) return false;
      return true;
    });

    // Drop any inner candidate that is already inside an outer post card
    return filtered.filter((el) => {
      for (const other of filtered) {
        if (other !== el && other.contains(el)) return false;
      }
      return true;
    });
  }

  function extractPostData(el) {
    const uiNoise = /^(讚|留言|分享|傳送|追蹤|顯示更多|查看更多|查看翻譯|贊助|Sponsored|所有心情：|撰寫留言|最相關|最新|全部留言|Like|Comment|Share|Send|Follow|See more|Top comments|All comments|Facebook|·|•)$/i;

    let sender = '';
    const senderSelectors = [
      'h2 a strong',
      'h3 a strong',
      'h4 a strong',
      'h2 strong',
      'h3 strong',
      'h4 strong',
      'h2 a',
      'h3 a',
      'h4 a',
      'a[role="link"] strong span',
      'a[role="link"] strong',
      'strong'
    ];
    for (const sel of senderSelectors) {
      const node = el.querySelector(sel);
      if (node && !isOwnUi(node)) {
        const t = (node.textContent || '').trim();
        if (t && t.length >= 2 && t.length <= 60 && !uiNoise.test(t)) {
          sender = t;
          break;
        }
      }
    }

    const seenTexts = new Set();
    const paragraphs = [];
    el.querySelectorAll('[data-ad-comet-preview="message"], [data-ad-preview="message"], div[dir="auto"], span[dir="auto"]').forEach((node) => {
      if (isOwnUi(node) || node.closest('h2, h3, h4')) return;
      const t = (node.innerText || node.textContent || '').trim();
      if (!t || t.length < 2 || t === sender || uiNoise.test(t)) return;
      if (seenTexts.has(t)) return;
      for (const existing of seenTexts) {
        if (existing.includes(t) && existing.length > t.length) return;
      }
      seenTexts.add(t);
      paragraphs.push(t);
    });

    if (paragraphs.length === 0) {
      const rawLines = (el.innerText || '')
        .split('\n')
        .map((s) => s.trim())
        .filter((s) => s.length >= 2 && s !== sender && !uiNoise.test(s));
      if (!sender && rawLines.length > 0 && rawLines[0].length <= 40) {
        sender = rawLines.shift();
      }
      for (const line of rawLines.slice(0, 12)) {
        if (!seenTexts.has(line)) {
          seenTexts.add(line);
          paragraphs.push(line);
        }
      }
    }

    if (!sender) sender = '團隊成員';

    const fullText = paragraphs.join('\n\n').trim();
    const firstLine = (paragraphs[0] || '').replace(/\s+/g, ' ').trim();

    const images = [];
    const imgSet = new Set();
    el.querySelectorAll('img').forEach((img) => {
      if (isOwnUi(img)) return;
      const src = img.getAttribute('src') || '';
      if (!src || src.startsWith('data:') || src.includes('emoji.php') || src.includes('rsrc.php')) return;
      const rect = img.getBoundingClientRect();
      const w = img.naturalWidth || img.width || rect.width || 0;
      const h = img.naturalHeight || img.height || rect.height || 0;
      if (w >= 90 || h >= 90 || (w === 0 && src.includes('scontent'))) {
        if (!imgSet.has(src)) {
          imgSet.add(src);
          images.push(src);
        }
      }
    });

    const hasVideo = Boolean(el.querySelector('video'));
    if (!firstLine && images.length === 0 && !hasVideo) return null;

    let permalink = '';
    const linkEl = el.querySelector(
      'a[href*="/posts/"], a[href*="/videos/"], a[href*="/permalink/"], a[href*="story_fbid"], a[href*="/reel/"], a[href*="/photo"]'
    );
    if (linkEl) permalink = linkEl.href || '';

    let timeText = '';
    for (const node of el.querySelectorAll('a[role="link"] span, abbr')) {
      if (isOwnUi(node)) continue;
      const t = (node.textContent || '').trim();
      if (
        t &&
        t.length <= 18 &&
        /^(\d+\s*(分鐘|小時|天|週|秒|m|h|d|w)|剛剛|昨天|上午|下午|\d+月\d+日)/i.test(t)
      ) {
        timeText = t;
        break;
      }
    }

    const h = hashString(`${sender}|${firstLine.slice(0, 60)}|${images[0] || ''}`);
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
        ? '影片附件：專案進度分享'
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
    const initial = sender.replace(/^[^\p{L}\p{N}]+/u, '').slice(0, 1).toUpperCase() || 'F';

    return {
      sender,
      email: makeCorpEmail(sender),
      subject,
      preview,
      fullText: fullText || '（此貼文主要為圖片／影片內容，可展開下方附件或展開原貼文檢視）',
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

    const isNativeOpen = cardEl.classList.contains('ol-fb-show-native');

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
            <button type="button" id="ol-fb-native-toggle" class="ol-rp-link-btn">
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
                    ? `<button type="button" id="ol-fb-toggle-imgs" class="ol-rp-btn-primary">🙈 隱藏圖片 (${meta.images.length})</button>`
                    : ''
                }
                ${
                  meta.hasVideo && meta.permalink
                    ? `<a class="ol-rp-btn-secondary" href="${escapeHtml(meta.permalink)}" target="_blank" rel="noopener noreferrer">▶ 前往看影片</a>`
                    : ''
                }
              </div>
            </div>
            <div id="ol-fb-imgs-wrap" class="ol-rp-imgs-wrap" style="display:${meta.images.length > 0 ? 'flex' : 'none'};">
              ${imagesHtml}
            </div>
          `
              : ''
          }
        </div>
      </div>
    `;

    const nativeToggleBtn = pane.querySelector('#ol-fb-native-toggle');
    if (nativeToggleBtn) {
      nativeToggleBtn.addEventListener('click', () => {
        const nowOpen = cardEl.classList.toggle('ol-fb-show-native');
        nativeToggleBtn.textContent = nowOpen ? '收合左側原貼文' : '💬 展開原貼文互動';
      });
    }

    const toggleImgsBtn = pane.querySelector('#ol-fb-toggle-imgs');
    const imgsWrap = pane.querySelector('#ol-fb-imgs-wrap');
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

  function getVisibleText(node) {
    if (!node) return '';
    // Walk leaf text nodes and skip hidden decoy spans Facebook uses for "Sponsored" / "贊助"
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    let result = '';
    let textNode;
    while ((textNode = walker.nextNode())) {
      const val = textNode.nodeValue;
      if (!val || !val.trim()) continue;
      const parent = textNode.parentElement;
      if (!parent) continue;
      const style = window.getComputedStyle(parent);
      if (
        style.display === 'none' ||
        style.visibility === 'hidden' ||
        style.opacity === '0' ||
        parseFloat(style.fontSize) === 0
      ) {
        continue;
      }
      const rect = parent.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      result += val;
    }
    return result.replace(/\s+/g, '').trim();
  }

  function isSponsoredPost(el) {
    // 1. Direct ad links, Reels links, or explicit aria-labels
    if (
      el.querySelector(
        'a[href*="/ads/about"], a[href*="ads/preferences"], a[href*="ad_id="], a[href*="/reel/"], a[href*="/reels/"], [aria-label="贊助"], [aria-label="Sponsored"], [aria-label*="Reels"], [aria-label*="連續短片"]'
      )
    ) {
      return true;
    }

    // 2. Check header links / subtitle spans for Sponsored ads, Reels, AND Suggested pages/groups
    const adOrSuggestedRegex =
      /^(贊助|贊助內容|Sponsored|Paid partnership|為你推薦|為您推薦|向你推薦|推薦貼文|建議貼文|推薦社團|你可能認識的朋友|Reels|連續短片|短片|Reels 與短片|Reels 與短影片|Suggested for you|Suggested post|Suggested groups|Suggested pages|People you may know|Reels and short videos|为你推荐|推荐小组|你可能认识的人)$/i;

    const headerCandidates = el.querySelectorAll('a[role="link"], span, div[dir="auto"]');
    let checked = 0;
    for (const node of headerCandidates) {
      if (isOwnUi(node)) continue;
      if (++checked > 60) break;

      const raw = (node.textContent || '').trim();
      if (!raw || raw.length > 80) continue;

      if (adOrSuggestedRegex.test(raw)) {
        return true;
      }

      // Only run expensive computed-style reconstruction if node contains obfuscated letters
      if (
        node.children.length >= 2 &&
        (/[贊助]/.test(raw) || (/[S]/i.test(raw) && /[p]/i.test(raw) && /[d]/i.test(raw)))
      ) {
        const vis = getVisibleText(node);
        if (/^(贊助|贊助內容|Sponsored)$/i.test(vis)) {
          return true;
        }
      }
    }

    // 3. Suggested Page / Suggested Group button directly inside post title heading (h2/h3/h4)
    for (const btn of el.querySelectorAll('h2 [role="button"], h3 [role="button"], h4 [role="button"]')) {
      if (isOwnUi(btn)) continue;
      const txt = (btn.textContent || '').trim();
      if (/^(追蹤|Follow|加入|Join)$/i.test(txt)) {
        return true;
      }
    }

    // 3. Check SVG/Canvas "Sponsored" / "贊助" label
    const ariaSponsored = el.querySelector(
      'svg[aria-label="贊助"], svg[aria-label="Sponsored"], canvas[aria-label="贊助"], canvas[aria-label="Sponsored"]'
    );
    if (ariaSponsored) return true;

    return false;
  }

  function wrapPostCard(el) {
    if (el.hasAttribute(PROCESSED_ATTR)) return;

    if (isSponsoredPost(el)) {
      el.setAttribute(PROCESSED_ATTR, 'ad');
      el.classList.add('ol-fb-ad-hidden');
      return;
    }

    const meta = extractPostData(el);
    if (!meta) return;

    el.setAttribute(PROCESSED_ATTR, '1');
    el.classList.add('ol-fb-email-card');
    if (meta.unread) el.classList.add('ol-is-unread');

    const hasAttach = meta.images.length > 0 || meta.hasVideo;
    const chrome = document.createElement('div');
    chrome.className = 'ol-fb-mail-chrome';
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

      // Auto-click Facebook's native "See more" / "顯示更多" button so the Reading Pane shows full text
      let clickedSeeMore = false;
      el.querySelectorAll('div[role="button"], span[role="button"]').forEach((btn) => {
        if (isOwnUi(btn)) return;
        const t = (btn.textContent || '').trim();
        if (/^(See more|顯示更多|查看更多|展開更多)$/i.test(t)) {
          try {
            btn.click();
            clickedSeeMore = true;
          } catch (_) {}
        }
      });

      const freshMeta = extractPostData(el) || meta;
      openInReadingPane(freshMeta, el);

      // Re-read expanded text after Facebook renders/fetches the full post body
      if (clickedSeeMore) {
        [180, 600].forEach((delay) => {
          setTimeout(() => {
            if (selectedCardEl !== el) return;
            const expandedMeta = extractPostData(el);
            if (expandedMeta && expandedMeta.fullText.length > freshMeta.fullText.length) {
              openInReadingPane(expandedMeta, el);
            }
          }, delay);
        });
      }
    });

    el.prepend(chrome);
  }

  function scanFacebookFeed() {
    if (document.documentElement.dataset.outlookify !== 'on') return;
    alignMainContainer();
    ensureReadingPane();

    const posts = findFeedPostElements();
    posts.forEach(wrapPostCard);
  }

  let scanTimer = null;
  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      scanFacebookFeed();
    }, 250);
  }

  const observer = new MutationObserver(scheduleScan);

  function init() {
    scanFacebookFeed();
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }
    setInterval(() => {
      if (document.documentElement.dataset.outlookify === 'on') {
        scanFacebookFeed();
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
