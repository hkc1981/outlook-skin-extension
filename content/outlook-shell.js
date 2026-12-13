(() => {
  'use strict';

  const DEFAULT_SETTINGS = {
    enabled: true,
    enableYoutube: true,
    enableFacebook: true,
    enableInstagram: true,
    enableX: true,
    enableThreads: true,
    filterFbAds: true,
    mediaMode: 'blur', // 'blur' | 'hide' | 'grayscale' | 'normal'
    density: 'expanded', // 'expanded' | 'compact'
    theme: 'light', // 'light' | 'dark'
    listWidth: 390,
    tabDisguise: true,
    bossMode: false
  };

  const HOST = location.hostname;
  const SITE = HOST.includes('youtube.com')
    ? 'youtube'
    : HOST.includes('facebook.com')
      ? 'facebook'
      : HOST.includes('instagram.com')
        ? 'instagram'
        : HOST === 'x.com' || HOST.endsWith('.x.com') || HOST.includes('twitter.com')
          ? 'x'
          : HOST.includes('threads.net') || HOST.includes('threads.com')
            ? 'threads'
            : 'other';

  if (SITE === 'other') return;

  // If this is our embedded YouTube Reading Pane player iframe, keep it minimal (player-only)
  // and block autoplay until the user explicitly clicks or presses a key inside the player.
  if (window !== window.top && SITE === 'youtube' && location.search.includes('ol_player=1')) {
    document.documentElement.dataset.outlookifyPlayerFrame = 'on';

    let userInteracted = false;
    const markInteracted = () => {
      userInteracted = true;
    };
    window.addEventListener('pointerdown', markInteracted, true);
    window.addEventListener('keydown', markInteracted, true);

    const guardVideo = (video) => {
      if (!video || video.dataset.olNoAutoplay) return;
      video.dataset.olNoAutoplay = '1';
      video.autoplay = false;
      if (!userInteracted && !video.paused) {
        try { video.pause(); } catch (_) {}
      }
      video.addEventListener('play', () => {
        if (!userInteracted) {
          try { video.pause(); } catch (_) {}
        }
      });
    };

    const scanVideos = () => {
      document.querySelectorAll('video').forEach(guardVideo);
    };

    const vidObserver = new MutationObserver(scanVideos);
    vidObserver.observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener('DOMContentLoaded', scanVideos);
    return;
  }
  if (window !== window.top) return;

  const OUTLOOK_FAVICON =
    'data:image/svg+xml,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">' +
        '<rect width="32" height="32" rx="6" fill="#0F6CBD"/>' +
        '<rect x="5" y="9" width="22" height="15" rx="2" fill="#FFFFFF"/>' +
        '<path d="M6 10.5L16 18L26 10.5" fill="none" stroke="#0F6CBD" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg>'
    );

  const OUTLOOK_TITLE = '收件匣 - Outlook';

  let currentSettings = { ...DEFAULT_SETTINGS };
  let originalTitle = document.title;
  let originalFaviconHref = '';
  let titleObserver = null;
  let shellInjected = false;

  function isActiveForSite(settings) {
    if (!settings.enabled) return false;
    if (SITE === 'youtube') return settings.enableYoutube !== false;
    if (SITE === 'facebook') return settings.enableFacebook !== false;
    if (SITE === 'instagram') return settings.enableInstagram !== false;
    if (SITE === 'x') return settings.enableX !== false;
    if (SITE === 'threads') return settings.enableThreads !== false;
    return false;
  }

  function applyRootAttributes() {
    const root = document.documentElement;
    const active = isActiveForSite(currentSettings);
    root.dataset.outlookify = active ? 'on' : 'off';
    root.dataset.outlookifySite = SITE;
    root.dataset.outlookifyMedia = currentSettings.mediaMode || 'blur';
    root.dataset.outlookifyDensity = currentSettings.density || 'expanded';
    root.dataset.outlookifyTheme = currentSettings.theme || 'light';
    root.dataset.outlookifyFbAds = currentSettings.filterFbAds === false ? 'show' : 'hide';
    root.dataset.outlookifyBoss = active && currentSettings.bossMode ? 'on' : 'off';

    const w = Math.max(260, Math.min(720, Number(currentSettings.listWidth) || 390));
    root.style.setProperty('--ol-list-w', `${w}px`);

    if (active && currentSettings.bossMode) {
      pauseAllMedia();
    }
    updateTabDisguise(active && currentSettings.tabDisguise);
    syncToolbarState();
  }

  function pauseAllMedia() {
    document.querySelectorAll('video, audio').forEach((el) => {
      try {
        if (!el.paused) el.pause();
      } catch (_) {}
    });
  }

  function updateTabDisguise(shouldDisguise) {
    if (shouldDisguise) {
      if (document.title && document.title !== OUTLOOK_TITLE) {
        originalTitle = document.title;
      }
      if (document.title !== OUTLOOK_TITLE) {
        document.title = OUTLOOK_TITLE;
      }
      setFavicon(OUTLOOK_FAVICON);
      startTitleObserver();
    } else {
      stopTitleObserver();
      if (document.title === OUTLOOK_TITLE && originalTitle && originalTitle !== OUTLOOK_TITLE) {
        document.title = originalTitle;
      }
      if (originalFaviconHref) {
        setFavicon(originalFaviconHref);
      }
    }
  }

  function setFavicon(href) {
    if (!document.head) return;
    let link = document.querySelector('link[rel~="icon"]');
    if (link && !originalFaviconHref && link.href !== OUTLOOK_FAVICON) {
      originalFaviconHref = link.href;
    }
    document.querySelectorAll('link[rel~="icon"]').forEach((el) => {
      if (el.href !== href) el.href = href;
    });
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      link.href = href;
      document.head.appendChild(link);
    }
  }

  function startTitleObserver() {
    if (titleObserver || !document.head) return;
    titleObserver = new MutationObserver(() => {
      const active = isActiveForSite(currentSettings) && currentSettings.tabDisguise;
      if (!active) return;
      if (document.title !== OUTLOOK_TITLE) {
        originalTitle = document.title;
        document.title = OUTLOOK_TITLE;
      }
    });
    titleObserver.observe(document.head, {
      subtree: true,
      childList: true,
      characterData: true
    });
  }

  function stopTitleObserver() {
    if (titleObserver) {
      titleObserver.disconnect();
      titleObserver = null;
    }
  }

  const FAKE_EMAILS = [
    {
      id: 'm1',
      sender: '陳志豪 (David Chen)',
      email: 'david.chen@contoso.com',
      subject: 'RE: Q4 產品藍圖檢討與時程確認',
      time: '上午 11:42',
      unread: true,
      preview: '各位好，附件為本週更新的里程碑甘特圖，請於週五前確認各模組負責人與交付日期...',
      body: `各位同仁好：\n\n感謝大家昨天參與 Q4 產品藍圖檢討會議。已將會議中討論的優先順序調整整理至最新版本：\n\n1. 核心效能優化與快取層重構 — 預計 12/20 完成內部測試\n2. 權限控管與稽核日誌模組 — 預計 12/27 進入 UAT 階段\n3. 跨平台介面一致性調整 — 設計稿已定案，下週一開始開發\n\n若各組對時程或資源配置有任何疑慮，請於本週五下午 17:00 前直接回覆此信件，我們會在下週一例會同步定案。\n\nBest regards,\nDavid Chen\nProduct Management`
    },
    {
      id: 'm2',
      sender: '林佳穎 (Emily Lin)',
      email: 'emily.lin@contoso.com',
      subject: '每週專案同步會議記錄 - 12/13',
      time: '上午 10:18',
      unread: true,
      preview: '今日會議重點摘要與待辦事項已更新，請參閱下方 Action Items 清單...',
      body: `Hi Team,\n\n附上今日上午專案同步會議的紀錄與待辦事項：\n\n【決議事項】\n• 本次版本發布維持原定排程，於週四晚間進行預備環境部署。\n• 第三方 API 逾時重試機制改為指數退避（上限 3 次）。\n\n【Action Items】\n- [後端] 補齊錯誤碼對應文件（負責人：Kevin，期限：週三）\n- [QA] 完成回歸測試腳本驗證（負責人：Grace，期限：週四）\n- [設計] 提供新版報表匯出圖示（負責人：Emily，期限：週二）\n\n謝謝大家！\nEmily`
    },
    {
      id: 'm3',
      sender: 'IT 資訊安全公告',
      email: 'security-notice@contoso.com',
      subject: '【重要】年度系統憑證更新與 MFA 驗證提醒',
      time: '上午 09:05',
      unread: false,
      preview: '為確保企業帳號安全，IT 部門將於本週末進行內部 SSO 憑證例行輪替...',
      body: `各位同仁您好：\n\nIT 資訊安全團隊將於本週六 02:00 - 04:00 進行內部單一登入（SSO）系統憑證更新作業。\n\n作業期間可能會有短暫（約 3-5 分鐘）需要重新登入的情況，屬正常現象。請確認您已啟用 Microsoft Authenticator 多重要素驗證（MFA），以免影響下週一正常存取內部系統。\n\n如有任何疑問，請聯繫 IT Helpdesk（分機 #4100）。\n\n資訊安全部 敬上`
    },
    {
      id: 'm4',
      sender: '財務與行政部',
      email: 'finance@contoso.com',
      subject: '12 月份差旅與專案費用核銷截止通知',
      time: '昨天',
      unread: false,
      preview: '提醒各位同仁，本年度最後一次費用核銷申請將於 12/26 下午 18:00 截止...',
      body: `各位同仁好：\n\n因應年度結帳作業，12 月份差旅費與專案採購核銷系統收件截止日調整為 12/26（週六）18:00。\n\n請尚未提交單據之同仁儘速至內部報帳系統填寫並送出主管簽核，逾期單據將併入明年度第一季處理。\n\n感謝您的配合！\n財務與行政部`
    },
    {
      id: 'm5',
      sender: '張家銘 (Kevin Chang)',
      email: 'kevin.chang@contoso.com',
      subject: 'FW: 客戶端效能監控報表（12 月第 2 週）',
      time: '昨天',
      unread: false,
      preview: '轉寄本週 APM 監控摘要，P95 回應時間較上週改善 18%，詳細數據如下...',
      body: `Hi All,\n\n轉寄本週系統效能監控報表重點：\n\n• 平均回應時間：142ms（較上週 -12%）\n• P95 回應時間：318ms（較上週 -18%）\n• 錯誤率：0.04%（符合 SLA 目標 < 0.1%）\n\n整體表現相當穩定，資料庫索引優化已見成效。詳細圖表可於內部儀表板檢視。\n\nKevin`
    }
  ];

  function getFoldersForSite() {
    if (SITE === 'youtube') {
      return [
        { label: '收件匣', count: 14, href: '/', active: location.pathname === '/' },
        { label: '訂閱專案', count: 6, href: '/feed/subscriptions', active: location.pathname.startsWith('/feed/subscriptions') },
        { label: '簡短摘要', count: '', href: '/shorts', active: location.pathname.startsWith('/shorts') },
        { label: '已讀取項目', count: '', href: '/feed/history', active: location.pathname.startsWith('/feed/history') },
        { label: '稍後處理', count: 3, href: '/playlist?list=WL', active: location.search.includes('list=WL') },
        { label: '草稿', count: 2, href: null, active: false },
        { label: '寄件備份', count: '', href: null, active: false },
        { label: '已刪除的郵件', count: '', href: null, active: false }
      ];
    }
    if (SITE === 'instagram') {
      return [
        { label: '收件匣', count: 11, href: '/', active: location.pathname === '/' },
        { label: '探索專案', count: '', href: '/explore/', active: location.pathname.startsWith('/explore') },
        { label: '短片簡報', count: '', href: '/reels/', active: location.pathname.startsWith('/reels') },
        { label: '內部訊息', count: 2, href: '/direct/inbox/', active: location.pathname.startsWith('/direct') },
        { label: '草稿', count: '', href: null, active: false },
        { label: '已刪除的郵件', count: '', href: null, active: false }
      ];
    }
    if (SITE === 'x') {
      return [
        { label: '收件匣', count: 18, href: '/home', active: location.pathname === '/home' || location.pathname === '/' },
        { label: '產業趨勢', count: '', href: '/explore', active: location.pathname.startsWith('/explore') },
        { label: '系統通知', count: 3, href: '/notifications', active: location.pathname.startsWith('/notifications') },
        { label: '已標記書籤', count: '', href: '/i/bookmarks', active: location.pathname.startsWith('/i/bookmarks') },
        { label: '草稿', count: '', href: null, active: false },
        { label: '已刪除的郵件', count: '', href: null, active: false }
      ];
    }
    if (SITE === 'threads') {
      return [
        { label: '收件匣', count: 8, href: '/', active: location.pathname === '/' },
        { label: '搜尋串文', count: '', href: '/search', active: location.pathname.startsWith('/search') },
        { label: '活動通知', count: 2, href: '/activity', active: location.pathname.startsWith('/activity') },
        { label: '草稿', count: '', href: null, active: false },
        { label: '封存', count: '', href: null, active: false }
      ];
    }
    return [
      { label: '收件匣', count: 9, href: '/', active: location.pathname === '/' },
      { label: '專案簡報', count: 4, href: '/watch', active: location.pathname.startsWith('/watch') },
      { label: '團隊成員', count: '', href: '/friends', active: location.pathname.startsWith('/friends') },
      { label: '工作群組', count: 5, href: '/groups/feed/', active: location.pathname.startsWith('/groups') },
      { label: '已封存', count: '', href: '/saved', active: location.pathname.startsWith('/saved') },
      { label: '草稿', count: 1, href: null, active: false },
      { label: '寄件備份', count: '', href: null, active: false },
      { label: '已刪除的郵件', count: '', href: null, active: false }
    ];
  }

  function mediaModeLabel(mode) {
    switch (mode) {
      case 'blur':
        return '媒體：模糊預覽';
      case 'hide':
        return '媒體：已隱藏';
      case 'grayscale':
        return '媒體：灰階低調';
      default:
        return '媒體：正常顯示';
    }
  }

  function nextMediaMode(mode) {
    const order = ['blur', 'hide', 'grayscale', 'normal'];
    const idx = order.indexOf(mode);
    return order[(idx + 1) % order.length];
  }

  function injectShell() {
    if (shellInjected || !document.body) return;
    shellInjected = true;

    const shell = document.createElement('div');
    shell.id = 'outlookify-shell';
    shell.setAttribute('aria-label', 'Outlook Workspace Shell');

    const foldersHtml = getFoldersForSite()
      .map(
        (f) => `
        <button class="ol-folder-item ${f.active ? 'is-active' : ''}" data-href="${f.href || ''}" type="button">
          <span class="ol-folder-icon">
            <svg viewBox="0 0 16 16" width="15" height="15" fill="currentColor">
              <path d="M2 3.5A1.5 1.5 0 0 1 3.5 2h9A1.5 1.5 0 0 1 14 3.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 12.5v-9Zm1.5-.5a.5.5 0 0 0-.5.5v.44l5 3.12 5-3.12V3.5a.5.5 0 0 0-.5-.5h-9Zm9.5 2.12-4.74 2.96a.5.5 0 0 1-.52 0L3 5.12V12.5a.5.5 0 0 0 .5.5h9a.5.5 0 0 0 .5-.5V5.12Z"/>
            </svg>
          </span>
          <span class="ol-folder-label">${f.label}</span>
          ${f.count ? `<span class="ol-folder-count">${f.count}</span>` : ''}
        </button>`
      )
      .join('');

    shell.innerHTML = `
      <header class="ol-topbar">
        <div class="ol-topbar-left">
          <button class="ol-icon-btn ol-waffle-btn" title="Microsoft 365 應用程式" type="button">
            <svg viewBox="0 0 16 16" width="18" height="18" fill="currentColor">
              <circle cx="3" cy="3" r="1.4"/><circle cx="8" cy="3" r="1.4"/><circle cx="13" cy="3" r="1.4"/>
              <circle cx="3" cy="8" r="1.4"/><circle cx="8" cy="8" r="1.4"/><circle cx="13" cy="8" r="1.4"/>
              <circle cx="3" cy="13" r="1.4"/><circle cx="8" cy="13" r="1.4"/><circle cx="13" cy="13" r="1.4"/>
            </svg>
          </button>
          <span class="ol-brand">Outlook</span>
        </div>
        <form class="ol-search-form" id="ol-search-form">
          <svg class="ol-search-icon" viewBox="0 0 16 16" width="15" height="15" fill="currentColor">
            <path d="M11.742 10.344a6.5 6.5 0 1 0-1.397 1.398l3.85 3.85a1 1 0 0 0 1.415-1.414l-3.868-3.834Zm-5.242.656a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9Z"/>
          </svg>
          <input id="ol-search-input" class="ol-search-input" type="text" placeholder="搜尋郵件與人員" autocomplete="off" />
        </form>
        <div class="ol-topbar-right">
          <button class="ol-icon-btn" title="Teams 會議" type="button">
            <svg viewBox="0 0 20 20" width="18" height="18" fill="currentColor"><path d="M3 5.5A2.5 2.5 0 0 1 5.5 3h6A2.5 2.5 0 0 1 14 5.5v9a2.5 2.5 0 0 1-2.5 2.5h-6A2.5 2.5 0 0 1 3 14.5v-9ZM15 7.75l2.72-1.81A.85.85 0 0 1 19 6.65v6.7a.85.85 0 0 1-1.28.71L15 12.25v-4.5Z"/></svg>
          </button>
          <button class="ol-icon-btn" title="通知" type="button">
            <svg viewBox="0 0 20 20" width="18" height="18" fill="currentColor"><path d="M10 2a5 5 0 0 0-5 5v3.17l-1.3 2.6A.85.85 0 0 0 4.46 14h11.08a.85.85 0 0 0 .76-1.23L15 10.17V7a5 5 0 0 0-5-5Zm-2 13a2 2 0 1 0 4 0H8Z"/></svg>
          </button>
          <button class="ol-icon-btn" id="ol-quick-disable" title="切換回原始介面 (Alt+Shift+O)" type="button">
            <svg viewBox="0 0 20 20" width="18" height="18" fill="currentColor"><path d="M10 6.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm8.4 2.56-1.45-.45a6.9 6.9 0 0 0-.55-1.32l.72-1.35a.8.8 0 0 0-.14-.94l-1-1a.8.8 0 0 0-.94-.14l-1.35.72a6.9 6.9 0 0 0-1.32-.55l-.45-1.45a.8.8 0 0 0-.76-.58H9.84a.8.8 0 0 0-.76.58l-.45 1.45c-.46.14-.9.33-1.32.55l-1.35-.72a.8.8 0 0 0-.94.14l-1 1a.8.8 0 0 0-.14.94l.72 1.35c-.22.42-.41.86-.55 1.32l-1.45.45a.8.8 0 0 0-.58.76v1.42c0 .35.23.66.58.76l1.45.45c.14.46.33.9.55 1.32l-.72 1.35a.8.8 0 0 0 .14.94l1 1a.8.8 0 0 0 .94.14l1.35-.72c.42.22.86.41 1.32.55l.45 1.45c.1.35.41.58.76.58h1.42c.35 0 .66-.23.76-.58l.45-1.45c.46-.14.9-.33 1.32-.55l1.35.72a.8.8 0 0 0 .94-.14l1-1a.8.8 0 0 0 .14-.94l-.72-1.35c.22-.42.41-.86.55-1.32l1.45-.45a.8.8 0 0 0 .58-.76V9.82a.8.8 0 0 0-.58-.76Z"/></svg>
          </button>
          <div class="ol-avatar" title="Microsoft 365 帳戶">ME</div>
        </div>
      </header>

      <div class="ol-ribbon">
        <div class="ol-ribbon-left">
          <button class="ol-btn-primary" id="ol-new-mail-btn" type="button">
            <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor"><path d="M2 3.5A1.5 1.5 0 0 1 3.5 2h9A1.5 1.5 0 0 1 14 3.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 12.5v-9Zm1.5-.5a.5.5 0 0 0-.5.5v.44l5 3.12 5-3.12V3.5a.5.5 0 0 0-.5-.5h-9Z"/></svg>
            <span>新郵件</span>
          </button>
          <span class="ol-divider"></span>
          <button class="ol-ribbon-btn" type="button" id="ol-refresh-btn">同步收件匣</button>
          <button class="ol-ribbon-btn" type="button">刪除</button>
          <button class="ol-ribbon-btn" type="button">封存</button>
          <button class="ol-ribbon-btn" type="button">全部標示為已讀</button>
        </div>
        <div class="ol-ribbon-right">
          <button class="ol-ribbon-btn ol-subtle-pill" id="ol-theme-btn" type="button" title="切換黑暗模式 / 一般模式">🌙 黑暗模式</button>
          <button class="ol-ribbon-btn ol-subtle-pill" id="ol-density-btn" type="button" title="切換郵件展開或精簡收件匣列表">檢視：展開郵件</button>
          <button class="ol-ribbon-btn ol-subtle-pill" id="ol-media-cycle-btn" type="button" title="切換圖片與影片縮圖隱私模式">媒體：模糊預覽</button>
          <button class="ol-ribbon-btn ol-subtle-pill" id="ol-boss-btn" type="button" title="老闆鍵：瞬間顯示假郵件並暫停影片 (Alt+Shift+B)">專注收件匣</button>
          <button class="ol-ribbon-btn ol-switch-orig-btn" id="ol-toggle-layout-btn" type="button" title="一鍵切換回原本版面 (Alt+Shift+O)">⇄ 切回原版</button>
        </div>
      </div>

      <aside class="ol-rail" aria-label="應用程式切換">
        <a class="ol-rail-item ${SITE === 'facebook' ? 'is-active' : ''}" href="https://www.facebook.com/" title="Facebook (郵件)" data-tooltip="Facebook">
          <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor"><path d="M2 5.5A2.5 2.5 0 0 1 4.5 3h11A2.5 2.5 0 0 1 18 5.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 2 14.5v-9Zm1.5.25v8.75c0 .55.45 1 1 1h11c.55 0 1-.45 1-1V5.75L10 10.1 3.5 5.75Z"/></svg>
        </a>
        <a class="ol-rail-item ${SITE === 'youtube' ? 'is-active' : ''}" href="https://www.youtube.com/" title="YouTube (行事曆)" data-tooltip="YouTube">
          <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor"><path d="M6 2a1 1 0 0 1 1 1v1h6V3a1 1 0 1 1 2 0v1h.5A2.5 2.5 0 0 1 18 6.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 2 15.5v-9A2.5 2.5 0 0 1 4.5 4H5V3a1 1 0 0 1 1-1Zm-1.5 6v7.5c0 .55.45 1 1 1h9c.55 0 1-.45 1-1V8h-11Z"/></svg>
        </a>
        <a class="ol-rail-item ${SITE === 'instagram' ? 'is-active' : ''}" href="https://www.instagram.com/" title="Instagram (連絡人)" data-tooltip="Instagram">
          <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor"><path d="M10 3a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm-5.5 12.5C4.5 12.9 7 11.5 10 11.5s5.5 1.4 5.5 4v.5a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-.5Z"/></svg>
        </a>
        <a class="ol-rail-item ${SITE === 'x' ? 'is-active' : ''}" href="https://x.com/home" title="X / Twitter (待辦事項)" data-tooltip="X / Twitter">
          <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor"><path d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0l-3.5-3.5a1 1 0 1 1 1.4-1.4l2.8 2.79 6.8-6.79a1 1 0 0 1 1.4 0Z"/></svg>
        </a>
        <a class="ol-rail-item ${SITE === 'threads' ? 'is-active' : ''}" href="https://www.threads.com/" title="Threads (檔案)" data-tooltip="Threads">
          <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor"><path d="M4.5 3A2.5 2.5 0 0 0 2 5.5v9A2.5 2.5 0 0 0 4.5 17h11a2.5 2.5 0 0 0 2.5-2.5v-7A2.5 2.5 0 0 0 15.5 5h-4.79l-1.42-1.41A2 2 0 0 0 7.88 3H4.5Z"/></svg>
        </a>
      </aside>

      <nav class="ol-sidebar">
        <div class="ol-sidebar-section">我的最愛</div>
        <div class="ol-folder-list">${foldersHtml}</div>
        <div class="ol-sidebar-section">資料夾</div>
        <div class="ol-folder-list">
          <button class="ol-folder-item" type="button"><span class="ol-folder-label">專案進度 (Q4)</span></button>
          <button class="ol-folder-item" type="button"><span class="ol-folder-label">每週會議記錄</span></button>
          <button class="ol-folder-item" type="button"><span class="ol-folder-label">IT 安全公告</span></button>
          <button class="ol-folder-item" type="button"><span class="ol-folder-label">封存</span></button>
        </div>
      </nav>
    `;

    const bossOverlay = document.createElement('div');
    bossOverlay.id = 'outlookify-boss-screen';
    bossOverlay.innerHTML = buildBossScreenHtml(FAKE_EMAILS[0]);

    const restoreFab = document.createElement('button');
    restoreFab.id = 'outlookify-restore-fab';
    restoreFab.type = 'button';
    restoreFab.title = '一鍵切換為 Outlook 偽裝介面 (Alt+Shift+O)';
    restoreFab.innerHTML = '<span>✉</span><span>Outlook 模式</span>';
    restoreFab.addEventListener('click', () => {
      const patch = { enabled: true, bossMode: false };
      if (SITE === 'youtube') patch.enableYoutube = true;
      if (SITE === 'facebook') patch.enableFacebook = true;
      if (SITE === 'instagram') patch.enableInstagram = true;
      if (SITE === 'x') patch.enableX = true;
      if (SITE === 'threads') patch.enableThreads = true;
      chrome.storage.sync.set(patch);
    });

    const resizer = document.createElement('div');
    resizer.id = 'outlookify-list-resizer';
    resizer.title = '拖曳調整信件列表寬度（雙擊重設）';

    let isDragging = false;
    let currentWidth = Math.max(260, Math.min(720, Number(currentSettings.listWidth) || 390));

    resizer.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      isDragging = true;
      resizer.classList.add('is-dragging');
      document.body.classList.add('ol-is-resizing');
      resizer.setPointerCapture(e.pointerId);
    });

    resizer.addEventListener('pointermove', (e) => {
      if (!isDragging) return;
      const offsetLeft = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ol-offset-left')) || 248;
      const maxAllowed = Math.min(720, Math.max(300, window.innerWidth - offsetLeft - 280));
      currentWidth = Math.round(Math.max(260, Math.min(maxAllowed, e.clientX - offsetLeft)));
      document.documentElement.style.setProperty('--ol-list-w', `${currentWidth}px`);
    });

    const endDrag = (e) => {
      if (!isDragging) return;
      isDragging = false;
      resizer.classList.remove('is-dragging');
      document.body.classList.remove('ol-is-resizing');
      try { resizer.releasePointerCapture(e.pointerId); } catch (_) {}
      chrome.storage.sync.set({ listWidth: currentWidth });
    };

    resizer.addEventListener('pointerup', endDrag);
    resizer.addEventListener('pointercancel', endDrag);
    resizer.addEventListener('dblclick', () => {
      currentWidth = 390;
      document.documentElement.style.setProperty('--ol-list-w', '390px');
      chrome.storage.sync.set({ listWidth: 390 });
    });

    document.body.appendChild(shell);
    document.body.appendChild(bossOverlay);
    document.body.appendChild(restoreFab);
    document.body.appendChild(resizer);

    bindShellEvents(shell, bossOverlay);
    syncToolbarState();
  }

  function buildBossScreenHtml(activeMail) {
    const listHtml = FAKE_EMAILS.map(
      (m) => `
      <div class="ol-boss-row ${m.id === activeMail.id ? 'is-selected' : ''} ${m.unread ? 'is-unread' : ''}" data-mail-id="${m.id}">
        <div class="ol-boss-row-top">
          <span class="ol-boss-sender">${m.sender}</span>
          <span class="ol-boss-time">${m.time}</span>
        </div>
        <div class="ol-boss-subject">${m.subject}</div>
        <div class="ol-boss-preview">${m.preview}</div>
      </div>`
    ).join('');

    return `
      <div class="ol-boss-list">
        <div class="ol-boss-list-header">
          <span class="ol-boss-tab is-active">焦點</span>
          <span class="ol-boss-tab">其他</span>
        </div>
        <div class="ol-boss-rows">${listHtml}</div>
      </div>
      <div class="ol-boss-reader" id="ol-boss-reader">
        ${renderBossReader(activeMail)}
      </div>
    `;
  }

  function renderBossReader(mail) {
    return `
      <div class="ol-boss-reader-subject">${mail.subject}</div>
      <div class="ol-boss-reader-card">
        <div class="ol-boss-reader-meta">
          <div class="ol-boss-avatar">${mail.sender.slice(0, 1)}</div>
          <div class="ol-boss-meta-text">
            <div class="ol-boss-meta-sender">${mail.sender} &lt;${mail.email}&gt;</div>
            <div class="ol-boss-meta-to">收件者：專案團隊 &lt;team@contoso.com&gt; &nbsp;•&nbsp; ${mail.time}</div>
          </div>
        </div>
        <pre class="ol-boss-reader-body">${mail.body}</pre>
      </div>
    `;
  }

  function bindShellEvents(shell, bossOverlay) {
    const searchForm = shell.querySelector('#ol-search-form');
    const searchInput = shell.querySelector('#ol-search-input');
    searchForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = searchInput.value.trim();
      if (!q) return;
      if (SITE === 'youtube') {
        location.href = `/results?search_query=${encodeURIComponent(q)}`;
      } else if (SITE === 'facebook') {
        location.href = `/search/top/?q=${encodeURIComponent(q)}`;
      } else if (SITE === 'x') {
        location.href = `/search?q=${encodeURIComponent(q)}`;
      } else if (SITE === 'instagram') {
        location.href = `/explore/tags/${encodeURIComponent(q.replace(/^#/, ''))}/`;
      } else if (SITE === 'threads') {
        location.href = `/search?q=${encodeURIComponent(q)}`;
      }
    });

    shell.querySelectorAll('.ol-folder-item[data-href]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const href = btn.getAttribute('data-href');
        if (currentSettings.bossMode) {
          chrome.storage.sync.set({ bossMode: false });
        }
        if (href) {
          location.href = href;
        }
      });
    });

    shell.querySelector('#ol-refresh-btn').addEventListener('click', () => {
      location.reload();
    });

    shell.querySelector('#ol-theme-btn').addEventListener('click', () => {
      const next = currentSettings.theme === 'dark' ? 'light' : 'dark';
      chrome.storage.sync.set({ theme: next });
    });

    shell.querySelector('#ol-density-btn').addEventListener('click', () => {
      const next = currentSettings.density === 'compact' ? 'expanded' : 'compact';
      chrome.storage.sync.set({ density: next });
    });

    shell.querySelector('#ol-media-cycle-btn').addEventListener('click', () => {
      const next = nextMediaMode(currentSettings.mediaMode);
      chrome.storage.sync.set({ mediaMode: next });
    });

    shell.querySelector('#ol-boss-btn').addEventListener('click', () => {
      chrome.storage.sync.set({ bossMode: !currentSettings.bossMode });
    });

    shell.querySelector('#ol-quick-disable').addEventListener('click', () => {
      chrome.storage.sync.set({ enabled: !currentSettings.enabled, bossMode: false });
    });

    shell.querySelector('#ol-toggle-layout-btn').addEventListener('click', () => {
      chrome.storage.sync.set({ enabled: false, bossMode: false });
    });

    shell.querySelector('#ol-new-mail-btn').addEventListener('click', () => {
      chrome.storage.sync.set({ bossMode: !currentSettings.bossMode });
    });

    bossOverlay.addEventListener('click', (e) => {
      const row = e.target.closest('.ol-boss-row');
      if (!row) return;
      const mailId = row.getAttribute('data-mail-id');
      const mail = FAKE_EMAILS.find((m) => m.id === mailId);
      if (!mail) return;
      bossOverlay.querySelectorAll('.ol-boss-row').forEach((r) => r.classList.remove('is-selected'));
      row.classList.add('is-selected');
      row.classList.remove('is-unread');
      const reader = bossOverlay.querySelector('#ol-boss-reader');
      if (reader) reader.innerHTML = renderBossReader(mail);
    });
  }

  function syncToolbarState() {
    const themeBtn = document.getElementById('ol-theme-btn');
    if (themeBtn) {
      const isDark = currentSettings.theme === 'dark';
      themeBtn.textContent = isDark ? '☀️ 一般模式' : '🌙 黑暗模式';
      themeBtn.classList.toggle('is-active', isDark);
    }
    const densityBtn = document.getElementById('ol-density-btn');
    if (densityBtn) {
      const isCompact = currentSettings.density === 'compact';
      densityBtn.textContent = isCompact ? '檢視：精簡清單' : '檢視：展開郵件';
      densityBtn.classList.toggle('is-active', isCompact);
    }
    const mediaBtn = document.getElementById('ol-media-cycle-btn');
    if (mediaBtn) {
      mediaBtn.textContent = mediaModeLabel(currentSettings.mediaMode);
    }
    const bossBtn = document.getElementById('ol-boss-btn');
    if (bossBtn) {
      bossBtn.textContent = currentSettings.bossMode ? '返回原內容' : '專注收件匣';
      bossBtn.classList.toggle('is-active', Boolean(currentSettings.bossMode));
    }
  }

  // Load initial settings
  chrome.storage.sync.get(DEFAULT_SETTINGS, (res) => {
    currentSettings = { ...DEFAULT_SETTINGS, ...res };
    applyRootAttributes();
  });

  // React to popup or shortcut changes immediately
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    for (const [k, v] of Object.entries(changes)) {
      currentSettings[k] = v.newValue;
    }
    applyRootAttributes();
  });

  // Inject shell as soon as body is ready
  if (document.body) {
    injectShell();
  } else {
    const bodyObserver = new MutationObserver(() => {
      if (document.body) {
        bodyObserver.disconnect();
        injectShell();
        applyRootAttributes();
      }
    });
    bodyObserver.observe(document.documentElement, { childList: true });
  }
})();
