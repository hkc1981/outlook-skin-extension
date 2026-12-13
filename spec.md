# Outlookify — 完整技術與產品規格書 (`spec.md`)

> 本文件為 **Outlookify (v1.3.0)** 瀏覽器擴充功能的完整實作規格書，涵蓋架構、Manifest V3 設定、狀態機、DOM 選擇器、演算法、視覺樣式數值（像素、色票、z-index）、交互行為與安全不變量。任何開發者或 AI Agent 皆可僅依據本規格書重現完全一致的成品。

---

## 1. 專案總覽與設計目標

- **產品名稱**：`Outlookify - Work Mode for Facebook & YouTube`
- **目標平台**：Chromium 核心瀏覽器（Chrome / Edge / Brave / Arc），採用 **Manifest V3**。
- **適用網站**：
  - `https://*.youtube.com/*`
  - `https://*.facebook.com/*`
- **核心設計原則**：
  1. **零外部依賴、純 Vanilla JS + CSS**：不需打包工具（Webpack/Vite）、不載入外部 CDN 字型或套件，資料夾可直接透過「載入未封裝項目 (Load unpacked)」執行。
  2. **100% 本地前端執行**：零外部網路請求、零分析追蹤、不存取 Cookie 或 `localStorage`，僅申請最小權限 `"storage"`。
  3. **道地 Microsoft Outlook Web 三欄式介面**：
     - 頂部藍色 Suite Bar (`48px`) + 功能區 Ribbon (`44px`)
     - 最左側 App Rail (`48px`) + 資料夾側邊欄 (`200px`)
     - 中間收件匣清單（預設 `390px`，支援拖曳調寬 `260px`–`720px`）
     - 右側閱讀窗格（填滿剩餘寬度）
  4. **非破壞性 DOM 強化（Direct-Feed Wrapping）**：不銷毀原網站 React / Polymer 節點，而是將原網站主河道定位於中間欄位，在每則貼文／影片頂端 `prepend()` Outlook 郵件列並透過 CSS 隱藏原生視覺卡片，點擊後於右側閱讀窗格呈現完整內容。

---

## 2. 目錄結構與檔案職責

```text
outlook-skin-extension/
├── manifest.json              # Manifest V3 設定、權限、快捷鍵與 Content Script 注入規則
├── background.js              # Service Worker：初始化預設設定、處理全域快捷鍵指令
├── README.md                  # 使用說明與本地載入教學
├── spec.md                    # 本技術規格書
├── LICENSE                    # MIT License
├── .gitignore                 # 忽略 .DS_Store, *.log, *.zip, *.crx, *.pem
├── icons/
│   ├── icon16.png             # 16x16 Outlook 藍色信封 PNG 圖示
│   ├── icon48.png             # 48x48 Outlook 藍色信封 PNG 圖示
│   └── icon128.png            # 128x128 Outlook 藍色信封 PNG 圖示
├── content/
│   ├── outlook-base.css       # Outlook 外殼、閱讀窗格、老闆鍵、拖曳分隔線、深淺色主題共用樣式
│   ├── outlook-shell.js       # 注入外殼 DOM、同步 storage 與 html[data-*]、分頁偽裝、拖曳調寬、老闆鍵、YT 同源防自動播放
│   ├── youtube.css            # YouTube 收件匣清單、閱讀窗格、同源播放器框架 (?ol_player=1)、深色模式樣式
│   ├── youtube-email.js       # YouTube 影片卡片偵測、轉 Outlook 郵件列、右側閱讀窗格內嵌同源播放器
│   ├── facebook.css           # Facebook 主河道對齊、原生欄隱藏、廣告/推薦/Reels 隱藏、深色模式樣式
│   └── facebook-email.js      # Facebook 河道清單偵測、廣告/推薦/Reels 過濾、社團/一般貼文轉信件、See more 自動展開
└── popup/
    ├── popup.html             # Fluent UI 風格彈出設定視窗結構
    ├── popup.css              # 彈出視窗淺色與深色樣式
    └── popup.js               # 雙向綁定 chrome.storage.sync 設定
```

---

## 3. Manifest V3 規格 (`manifest.json`)

```json
{
  "manifest_version": 3,
  "name": "Outlookify - Work Mode for Facebook & YouTube",
  "version": "1.3.0",
  "description": "將 Facebook 與 YouTube 的版面即時轉換為 Microsoft Outlook Web 三欄式介面，支援深淺色主題、廣告/Reels過濾、拖曳調寬與一鍵切換。",
  "permissions": ["storage"],
  "icons": {
    "16": "icons/icon16.png",
    "48": "icons/icon48.png",
    "128": "icons/icon128.png"
  },
  "action": {
    "default_popup": "popup/popup.html",
    "default_title": "Outlookify 設定",
    "default_icon": {
      "16": "icons/icon16.png",
      "48": "icons/icon48.png",
      "128": "icons/icon128.png"
    }
  },
  "background": {
    "service_worker": "background.js"
  },
  "commands": {
    "toggle-outlook-mode": {
      "suggested_key": { "default": "Alt+Shift+O", "mac": "Alt+Shift+O" },
      "description": "快速切換 Outlook 偽裝模式"
    },
    "boss-screen": {
      "suggested_key": { "default": "Alt+Shift+B", "mac": "Alt+Shift+B" },
      "description": "老闆鍵：瞬間顯示假收件匣畫面並暫停影片"
    }
  },
  "content_scripts": [
    {
      "matches": ["https://*.youtube.com/*"],
      "css": ["content/outlook-base.css", "content/youtube.css"],
      "js": ["content/outlook-shell.js", "content/youtube-email.js"],
      "all_frames": true,
      "run_at": "document_start"
    },
    {
      "matches": ["https://*.facebook.com/*"],
      "css": ["content/outlook-base.css", "content/facebook.css"],
      "js": ["content/outlook-shell.js", "content/facebook-email.js"],
      "run_at": "document_start"
    }
  ]
}
```

### 圖示規格 (`icons/icon{16,48,128}.png`)
- 圓角正方形（圓角半徑比例 `0.18`），背景為垂直漸層 Outlook 藍（上 `#0F7EC8` → 下 `#006CBD`）。
- 中央繪製白色信封主體（`x: 0.18..0.82`, `y: 0.28..0.74`），信封蓋 V 字折線以 `#0F6CBD` 繪製（`flap_y = 0.28 + |nx - 0.5| * 0.72`）。

---

## 4. 狀態管理與 `html[data-*]` 屬性契約

### 4.1 `chrome.storage.sync` 資料結構 (`DEFAULT_SETTINGS`)

| Key | 類型 | 預設值 | 說明 |
| :--- | :--- | :--- | :--- |
| `enabled` | `boolean` | `true` | 主開關：是否啟用 Outlook 偽裝介面 |
| `enableYoutube` | `boolean` | `true` | 是否於 YouTube 啟用 |
| `enableFacebook` | `boolean` | `true` | 是否於 Facebook 啟用 |
| `filterFbAds` | `boolean` | `true` | 是否過濾 Facebook 贊助廣告、推薦頁與 Reels |
| `mediaMode` | `'blur' \| 'hide' \| 'grayscale' \| 'normal'` | `'blur'` | 圖片與影片媒體隱私模式 |
| `density` | `'expanded' \| 'compact'` | `'expanded'` | 郵件清單檢視密度 |
| `theme` | `'light' \| 'dark'` | `'light'` | 外觀主題（一般淺色 / 黑暗深色） |
| `listWidth` | `number` | `390` | 中間信件列表欄寬（像素，範圍 `260`–`720`） |
| `tabDisguise` | `boolean` | `true` | 是否偽裝分頁標題與 Favicon 為 Outlook |
| `bossMode` | `boolean` | `false` | 老闆鍵開關（覆蓋假企業收件匣並暫停影音） |

### 4.2 `document.documentElement` 屬性映射
`outlook-shell.js` 在 `document_start` 讀取 `chrome.storage.sync` 並監聽 `chrome.storage.onChanged`，即時同步以下屬性到 `<html>`：

| HTML 屬性 / CSS 變數 | 可能值 | 作用 |
| :--- | :--- | :--- |
| `data-outlookify` | `'on' \| 'off'` | `enabled && siteEnabled` 為真時設為 `'on'`，控制所有 CSS 規則是否生效 |
| `data-outlookify-site` | `'youtube' \| 'facebook'` | 識別當前網站 |
| `data-outlookify-media` | `'blur' \| 'hide' \| 'grayscale' \| 'normal'` | 控制縮圖／圖片濾鏡或隱藏 |
| `data-outlookify-density` | `'expanded' \| 'compact'` | 控制檢視密度 |
| `data-outlookify-theme` | `'light' \| 'dark'` | 切換淺色／深色主題 |
| `data-outlookify-fb-ads` | `'hide' \| 'show'` | `filterFbAds === false ? 'show' : 'hide'` |
| `data-outlookify-boss` | `'on' \| 'off'` | `active && bossMode` 為真時設為 `'on'`，顯示 `#outlookify-boss-screen` |
| `data-outlookify-yt-page` | `'list' \| 'watch'` | 由 `youtube-email.js` 維護，判斷是否位於原生 `/watch` 頁 |
| `data-outlookify-player-frame` | `'on'` | 僅在同源 YouTube `?ol_player=1` iframe 內設定 |
| `--ol-list-w` (inline style) | `${clamp(listWidth, 260, 720)}px` | 同步中間欄寬、拖曳分隔線位置與右側閱讀窗格左緣 |

---

## 5. 共用 Outlook Web 外殼規格 (`outlook-shell.js` & `outlook-base.css`)

### 5.1 幾何尺寸與 CSS Custom Properties

```css
:root {
  --ol-topbar-h: 48px;
  --ol-ribbon-h: 44px;
  --ol-rail-w: 48px;
  --ol-sidebar-w: 200px;
  --ol-list-w: 390px;
  --ol-offset-top: 92px;      /* topbar 48 + ribbon 44 */
  --ol-offset-left: 248px;    /* rail 48 + sidebar 200 */
  --ol-font: "Segoe UI", "Segoe UI Web (West European)", "Microsoft JhengHei UI", -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
}
```
- **響應式規則 (`@media (max-width: 960px)`)**：自動隱藏 `.ol-sidebar`，並設 `--ol-sidebar-w: 0px; --ol-offset-left: 48px;`。

### 5.2 Z-Index 分層表

| 層級 (`z-index`) | 元素 | 說明 |
| :--- | :--- | :--- |
| `2147483010` | `.ol-rail-item[data-tooltip]:hover::after` | 左側圖示懸停氣泡提示 |
| `2147483000` | `.ol-topbar` / `#outlookify-restore-fab` | 頂部藍色列 / 原版模式右下角浮動切回按鈕 |
| `2147482995` | `.ol-rail` | 最左側 48px 應用程式列 |
| `2147482990` | `.ol-ribbon` | 功能區工具列 |
| `2147482980` | `.ol-sidebar` | 左側資料夾側邊欄 |
| `2147482970` | `#outlookify-boss-screen` | 老闆鍵假企業收件匣覆蓋層 |
| `2147482960` | `#outlookify-list-resizer` | 中間欄與閱讀窗格間的可拖曳分隔線 |
| `2147482920` | `.ol-reading-pane` | 右側閱讀窗格 |

### 5.3 淺色與深色色票對照

| 視覺元素 | 淺色模式 (`light`) | 深色模式 (`dark`) |
| :--- | :--- | :--- |
| 頂部列背景 (`.ol-topbar`) | `#0f6cbd` | `#0a0a0a`（底線 `#2b2b2b`） |
| 工具列與卡片背景 (`--ol-surface`) | `#ffffff` | `#1f1f1f` |
| 主背景 / 閱讀窗格背景 (`--ol-bg`) | `#f5f5f5` | `#141414` |
| 左側 App Rail 背景 (`.ol-rail`) | `#f0f0f0` | `#141414` |
| 資料夾欄背景 (`.ol-sidebar`) | `#f5f5f5` | `#1a1a1a` |
| 邊框 (`--ol-border` / 行分隔線) | `#e1dfdd` / `#edebe9` | `#333333` / `#2e2e2e` |
| 主強調藍 (`--ol-blue`) | `#0f6cbd` | `#479ef5`（主旨 `#62abf5`） |
| 選取反藍底色 (`.ol-is-selected`) | `#ebf3fc` / `#cfe4fa` | `#0f3a60` |
| 主要文字 (`--ol-text`) | `#242424` | `#f3f2f1` |
| 次要文字 (`--ol-text-muted`) | `#616161` | `#adadad` |
| Hover 背景 | `#f5f5f5` / `#eaeaea` | `#292929` |

### 5.4 外殼子元件細節 (`#outlookify-shell`)
1. **Top Suite Bar (`.ol-topbar`)**：
   - 左側：9 點 Microsoft 365 App Launcher 圖示 + `Outlook` 品牌文字（`16px` semibold）。
   - 中間：搜尋表單 `#ol-search-form`（`max-width: 520px`, `height: 32px`, placeholder `搜尋郵件與人員`）。送出時依當前網站導向：
     - YouTube → `/results?search_query=${encodeURIComponent(q)}`
     - Facebook → `/search/top/?q=${encodeURIComponent(q)}`
   - 右側：裝飾性 Teams 會議與通知鈴鐺圖示、設定齒輪 `#ol-quick-disable`（切換 `enabled`）、圓形頭像 `ME`（`#004e8c`）。
2. **Command Ribbon (`.ol-ribbon`)**：
   - 左側：藍色主按鈕 `新郵件`（`#ol-new-mail-btn`，點擊切換 `bossMode`）、分隔線、`同步收件匣`（`location.reload()`）、裝飾性按鈕（`刪除`、`封存`、`全部標示為已讀`）。
   - 右側控制膠囊群：
     - `#ol-theme-btn`：切換 `light` / `dark`（顯示 `🌙 黑暗模式` / `☀️ 一般模式`）
     - `#ol-density-btn`：切換 `expanded` / `compact`（顯示 `檢視：展開郵件` / `檢視：精簡清單`）
     - `#ol-media-cycle-btn`：循環切換 `blur` → `hide` → `grayscale` → `normal`
     - `#ol-boss-btn`：切換 `bossMode`（顯示 `專注收件匣` / `返回原內容`）
     - `#ol-toggle-layout-btn`（`.ol-switch-orig-btn`）：顯示 `⇄ 切回原版`，點擊設 `{ enabled: false, bossMode: false }`。
3. **Far-Left App Rail (`.ol-rail`)**：
   - 共 4 個圖示（40x40px，當前平台套用 `.is-active` 並於左側顯示 3px 藍色指示條）：
     - ✉ `a[href="https://www.facebook.com/"]`，`data-tooltip="Facebook"`（`SITE === 'facebook'` 亮起）
     - 🗓 `a[href="https://www.youtube.com/"]`，`data-tooltip="YouTube"`（`SITE === 'youtube'` 亮起）
     - 👥 連絡人（純裝飾 `div`）
     - ☑ 待辦事項（純裝飾 `div`）
   - 懸停於帶 `data-tooltip` 之圖示時，透過 `::after` 於 `left: 48px` 即時顯示深色氣泡提示。
4. **Folder Sidebar (`.ol-sidebar`)**：
   - 分「我的最愛」與「資料夾」兩區。
   - **YouTube 資料夾映射**：`收件匣 (14)` → `/`、`訂閱專案 (6)` → `/feed/subscriptions`、`簡短摘要` → `/shorts`、`已讀取項目` → `/feed/history`、`稍後處理 (3)` → `/playlist?list=WL` + 裝飾資料夾（草稿、寄件備份、已刪除的郵件）。
   - **Facebook 資料夾映射**：`收件匣 (9)` → `/`、`專案簡報 (4)` → `/watch`、`團隊成員` → `/friends`、`工作群組 (5)` → `/groups/feed/`、`已封存` → `/saved` + 裝飾資料夾。
   - 點擊含 `data-href` 的資料夾時，僅允許 `href.startsWith('/')` 的站內相對路徑跳轉，並關閉 `bossMode`。
5. **可拖曳欄寬分隔線 (`#outlookify-list-resizer`)**：
   - 固定於 `left: calc(var(--ol-offset-left) + var(--ol-list-w) - 3px)`，寬 `7px`，`cursor: col-resize`，Hover 或拖曳時中央 2px 亮起 `--ol-blue`。
   - `pointerdown` 呼叫 `setPointerCapture` 並於 `document.body` 加上 `.ol-is-resizing`（強制所有 `iframe { pointer-events: none !important; }` 防止拖過 YouTube iframe 時遺失滑鼠事件）。
   - `pointermove` 即時計算 `clamp(260, min(720, window.innerWidth - offsetLeft - 280), e.clientX - offsetLeft)` 並更新 `--ol-list-w`。
   - `pointerup` / `pointercancel` 寫入 `chrome.storage.sync.set({ listWidth })`；`dblclick` 重設為 `390px`。
6. **原版模式浮動切回按鈕 (`#outlookify-restore-fab`)**：
   - 僅於 `html:not([data-outlookify="on"])` 時顯示於右下角（`right: 18px; bottom: 18px; opacity: 0.72`，hover 時 `opacity: 1`），顯示 `✉ Outlook 模式`，點擊後設 `{ enabled: true, bossMode: false }` 並開啟當前網站開關。
7. **分頁偽裝 (Tab Disguise)**：
   - 啟用時將 `document.title` 改為 `收件匣 - Outlook`，並以 `MutationObserver` 監聽 `document.head` 防止 SPA 改回原標題；將所有 `link[rel~="icon"]` 替換為 Outlook 藍色信封 SVG Data URI。
   - 停用時停止監聽並還原 `originalTitle` 與 `originalFaviconHref`。
8. **老闆鍵覆蓋層 (`#outlookify-boss-screen`)**：
   - 啟用時自動執行 `document.querySelectorAll('video, audio').forEach(el => el.pause())`。
   - 顯示雙欄可互動假企業收件匣（左側 `340px` 清單 + 右側閱讀窗格），內建 5 封繁體中文商務信件（Q4 產品藍圖檢討、每週專案同步會議記錄、IT 資訊安全公告、12 月份差旅費用核銷、客戶端效能監控報表），點擊任意一封皆可切換閱讀內容並標示已讀。

---

## 6. YouTube 模組規格 (`youtube-email.js` & `youtube.css`)

### 6.1 頁面模式判斷
- 透過 `location.pathname.startsWith('/watch')` 維護 `html[data-outlookify-yt-page="watch" | "list"]`。
- 監聽 `MutationObserver`、`yt-navigate-finish` 與 `popstate` 事件（debounce `220ms`）。

### 6.2 列表頁 (`list` 模式：首頁、訂閱、搜尋)
- **隱藏原生介面**：`#masthead-container`, `ytd-mini-guide-renderer`, `#guide`, `tp-yt-app-drawer`, `ytd-feed-filter-chip-bar-renderer`, `ytd-rich-section-renderer`。
- **中間欄定位**：`ytd-page-manager#page-manager` 固定於 `margin-top: var(--ol-offset-top); margin-left: var(--ol-offset-left); width: var(--ol-list-w);`，強制 `--ytd-rich-grid-items-per-row: 1`。
- **偵測目標**：`ytd-rich-item-renderer`, `ytd-video-renderer`, `ytd-grid-video-renderer`（以 `data-ol-yt-wrapped="1"` 去重）。
- **資料擷取（同時相容新版 `yt-lockup-view-model` 與舊版 `ytd-rich-grid-media`）**：
  - 標題：`#video-title`, `a.yt-lockup-metadata-view-model__title`, `h3 a`, `h3`
  - 連結：`a#video-title-link`, `a#video-title`, `a.yt-lockup-metadata-view-model__title`, `a#thumbnail`, `a[href*="/watch"], a[href*="/shorts/"]`（經 `safeYoutubeHref()` 驗證）
  - `videoId`：由 `/watch?v=` 或 `/shorts/<id>` 解析，並強制符合 `/^[a-zA-Z0-9_-]{6,20}$/`
  - 頻道名：`ytd-channel-name a`, `ytd-channel-name #text`, `.yt-content-metadata-view-model__metadata-row a`
  - 片長：`ytd-thumbnail-overlay-time-status-renderer #text`, `badge-shape .badge-shape-wiz__text`, `.yt-badge-shape__text`
- **郵件列封裝**：
  - 於卡片頂端 `prepend()` `.ol-yt-mail-chrome`，並以 CSS `.ol-yt-email-card > :not(.ol-yt-mail-chrome) { display: none !important; }` 隱藏 YouTube 原生視覺卡片。
  - 使用確定性雜湊 `hashString(sender + title)` 決定頭像色（7 色企業盤）、主旨前綴（`''`, `'RE: '`, `'FW: '`, `'[簡報錄影] '`, `'[會議記錄] '`, `'[教育訓練] '`）與未讀狀態（`h % 3 !== 0`）。
  - 寄件者信箱格式：`makeCorpEmail(sender)`（ASCII 轉小寫點分隔 `@contoso.com`，非 ASCII 轉 `channel.<100-999>@contoso.com`）。

### 6.3 右側閱讀窗格 (`#ol-yt-reading-pane`) 與同源防自動播放機制
- 點擊左側任一影片信件時**不跳離頁面**，改為標記 `.ol-is-selected` 並渲染右側閱讀窗格：
  - 顯示主旨、頻道寄件者 + 企業信箱、收件者、時間、`↗ 原頁面開啟` 連結。
  - 顯示附件框（`📎 簡報錄影_<片長>.mp4`）與 **`⏹ 收合影片` / `▶ 展開影片`** 切換按鈕。
  - **預設直接顯示影片播放器**，採用**同源原生播放頁 iframe** 以徹底避開 YouTube `/embed/` 錯誤碼 `152-4` 與禁止外部嵌入限制：
    ```html
    <iframe
      class="ol-rp-iframe"
      src="https://www.youtube.com/watch?v=${encodeURIComponent(meta.videoId)}&ol_player=1"
      allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      allowfullscreen
    ></iframe>
    ```
    （注意：`allow` 刻意**不包含 `autoplay`**）。
- **同源 iframe 內專屬處理 (`outlook-shell.js` + `youtube.css`)**：
  - 因 `manifest.json` 設定 `all_frames: true`，`outlook-shell.js` 在子框架內驗證：
    1. `window !== window.top && SITE === 'youtube'`
    2. `try { window.top.location.origin === location.origin } catch { false }`（確保僅允許同源父層觸發）
    3. `new URLSearchParams(location.search).get('ol_player') === '1'`
  - 通過後設定 `html[data-outlookify-player-frame="on"]`（CSS 隱藏 YouTube 所有外殼，將 `#movie_player` 設為 `position: fixed; inset: 0; width: 100vw; height: 100vh;`），並且**攔截自動播放**：
    - 追蹤 `userInteracted = false`，僅在捕獲 `pointerdown` 或 `keydown` 後設為 `true`。
    - 透過 `MutationObserver` 對所有 `<video>` 設 `video.autoplay = false`，並在 `play` 事件觸發時若 `!userInteracted` 立即執行 `video.pause()`。

---

## 7. Facebook 模組規格 (`facebook-email.js` & `facebook.css`)

### 7.1 實測確認之現代 Facebook DOM 特性（2026）
- 首頁河道**不存在** `div[role="feed"]`、`aria-posinset` 或 `data-pagelet="FeedUnit*"`。
- 頂層貼文**不具 `role="article"`**（僅內嵌留言 `aria-label="Comment by ..."` / `"留言..."` 與 Loading 骨架具 `role="article"`）。
- 真正的河道清單容器位於 `div[role="main"]` 內一個**空文字 `<h3>`** 的兄弟節點（`h3.parentElement` 內含 `children.length >= 3` 且包含 `h4` 或 `[data-virtualized]` 的 `<div>`）。
- 捲動時 Facebook 會將畫面外貼文內部換成 `<div data-virtualized="true" style="min-height: ...">`，捲回時重新渲染，因此必須支援虛擬化重建後自動補包。

### 7.2 河道定位與主欄對齊
- **隱藏原生介面**：`div[role="banner"]`, `div[role="complementary"]`, `div[data-pagelet="LeftRail"]`, `div[data-pagelet="RightRail"]`, `div[aria-label="限時動態"]`, `div[aria-label="Stories"]`, `div[role="navigation"]:not([role="main"] *)`。
- **`alignMainContainer()`**：從 `div[role="main"]` 往上查 4 層父容器，將 `display: flex` 且非 `flex-start` 者加上 `.ol-fb-flex-left`（強制 `justify-content: flex-start !important; align-items: stretch !important;`），使 `div[role="main"]` 精準貼齊 `margin-left: var(--ol-offset-left); width: var(--ol-list-w);`。
- **`findFeedListContainer(mainEl)` 三層策略**：
  1. 優先找 `div[role="feed"]`（適用於社團頁／粉專頁）。
  2. 首頁河道：掃描 `mainEl` 內不在 `div[role="region"]` 的 `<h3>`，取其同層兄弟中 `children.length >= 3` 且內含 `h4, [data-virtualized], [data-ad-comet-preview="message"], div[role="region"][aria-label*="Suggested"], div[role="grid"][aria-label*="Reels"]` 的 `<div>`。
  3. 通用結構備援：收集所有非 Create 區域的 `<h4>`，找出直屬子節點包含 `>= 2` 個獨立 `<h4>` 的最深層容器。

### 7.3 空白／虛擬化／骨架過濾 (`isSkeletonOrEmptyUnit`)
對 `feedList` 的每個直屬子節點 `unit`，符合以下任一條件即跳過（不隱藏、不封裝，等待下次掃描）：
- `unit.children.length === 0`
- 含有 `[data-virtualized="true"]` 且不含 `h4, img, video, [role="region"], [role="grid"]`
- 含有 `[role="status"]`（Loading 骨架）且不含 `h4, [data-ad-comet-preview="message"]`
- 可見文字 `< 4` 字且無 `img, video, [role="region"], [role="grid"]`

### 7.4 廣告、推薦頁與 Reels 四層過濾 (`isAdOrSuggestedOrReel`)
符合以下任一條件即加上 `.ol-fb-ad-hidden`（於 `data-outlookify-fb-ads="hide"` 時 `display: none !important`），同時 `facebook.css` 亦以 CSS 雙重隱藏：
1. **直接結構選擇器**：
   - `a[href*="/ads/about"]`, `a[href*="ads/preferences"]`, `a[href*="ad_id="]`
   - `a[href*="/reel/"]`, `a[href*="/reels/"]`
   - `div[role="region"][aria-label*="Suggested"]`, `div[role="region"][aria-label*="推薦"]`（覆蓋 `Suggested Pages for you` 輪播）
   - `div[role="grid"][aria-label*="Reels"]`, `div[role="grid"][aria-label*="連續短片"]`, `[aria-label*="Reels"]`, `[aria-label*="連續短片"]`
   - `[aria-label="贊助"]`, `[aria-label="Sponsored"]`
2. **未追蹤粉專／推薦社團標題按鈕**：`h2/h3/h4 [role="button"]` 文字匹配 `/^(追蹤|Follow|加入|Join|加入社團|Join group)$/i`。
3. **文字標記與拆字混淆破解**：
   - 掃描前 80 個 `span, a[role="link"], div[dir="auto"]` 精確比對：
     `贊助 | 贊助內容 | Sponsored | Paid partnership | 為你推薦 | 為您推薦 | 向你推薦 | 推薦貼文 | 建議貼文 | 推薦社團 | 推薦給你的粉絲專頁 | 你可能認識的朋友 | Reels | 連續短片 | 短片 | Reels 與短片 | Reels 與短影片 | Suggested for you | Suggested post | Suggested groups | Suggested pages | Suggested Pages for you | People you may know | Reels and short videos | Are you interested in this post? | 你對這則貼文感興趣嗎？ | 为你推荐 | 推荐小组 | 你可能认识的人`
   - 若節點含 `>= 2` 子元素且字元疑似拆分 `贊助` 或 `Sponsored`，執行 `getVisibleText(node)`：以 `TreeWalker(SHOW_TEXT)` 濾除 `display:none`、`visibility:hidden`、`opacity:0`、`fontSize===0` 與 `rect.width<=0 || rect.height<=0` 的假字元後重組比對。
4. **SVG / Canvas 標籤**：`svg[aria-label="贊助|Sponsored"], canvas[aria-label="贊助|Sponsored"]`。

### 7.5 貼文資料擷取、虛擬化防洗掉與 `See more` 自動展開
- **防洗掉檢查**：`if (unit.querySelector(':scope > .ol-fb-mail-chrome')) return;`（不依賴單次旗標，虛擬化重建後自動補包）。
- **社團貼文寄件者格式**：若 `h4` 內含 `a[href*="/groups/"]`，同時抓取社團名稱與底下發文者連結 `a[href*="/groups/"][href*="/user/"]`，組合成 `${groupName} · ${authorName}`。
- **排除內嵌留言干擾**：擷取內文與圖片時，凡位於 `div[role="article"]` 且 `aria-label` 含 `留言|Comment by|回覆|Reply by` 者一律跳過。
- **自動展開長文 (`See more` / `顯示更多`)**：
  - 點選左側郵件列時，搜尋 `unit` 內文字匹配 `/^(See more|顯示更多|查看更多|展開更多)$/i` 的 `[role="button"]` 並執行 `btn.click()`。
  - 先以當前資料渲染右側閱讀窗格 `#ol-fb-reading-pane`，再於 `180ms` 與 `600ms` 後重新 `extractPostData(unit)`；若 `fullText.length` 變長且仍選取同一則貼文，即自動刷新閱讀窗格為完整全文。
- **右側閱讀窗格互動**：
  - 提供 **`💬 展開原貼文互動`**（切換 `.ol-fb-show-native` 展開左側原生卡片以按讚／留言）、**`↗ 原連結`**、以及 **`🙈 隱藏圖片` / `🖼 顯示圖片`** 切換。

---

## 8. 彈出視窗 (`popup/*`) 與背景腳本 (`background.js`)

### 8.1 `background.js`
- `chrome.runtime.onInstalled`：將 `DEFAULT_SETTINGS` 與現有 `chrome.storage.sync` 合併寫入，避免升級覆蓋使用者設定。
- `chrome.commands.onCommand`：
  - `toggle-outlook-mode` (`Alt+Shift+O`)：反轉 `enabled` 並將 `bossMode` 設為 `false`。
  - `boss-screen` (`Alt+Shift+B`)：設 `enabled: true` 並反轉 `bossMode`。

### 8.2 `popup/popup.html` / `popup.css` / `popup.js`
- 寬度 `310px`，Fluent UI 卡片式設計，隨 `state.theme` 同步設定 `document.body.dataset.theme = 'light' | 'dark'`。
- 控制項清單：
  1. 主開關：`啟用 Outlook 偽裝介面` (`#enabled`)
  2. 套用網站與過濾：`✉ Facebook（郵件圖示）` (`#enableFacebook`)、`🗓 YouTube（行事曆圖示）` (`#enableYoutube`)、`過濾廣告、推薦與 Reels` (`#filterFbAds`)
  3. 外觀與隱私：`介面外觀主題` (`#theme`)、`郵件清單檢視模式` (`#density`)、`媒體顯示模式` (`#mediaMode`)、`分頁偽裝` (`#tabDisguise`)
  4. 動作按鈕：`開啟／關閉老闆鍵（假收件匣畫面）` (`#bossModeBtn`)
  5. 底部快捷鍵提示：`Alt + Shift + O` 與 `Alt + Shift + B`。

---

## 9. 安全性與隱私不變量 (Security Invariants)

任何修改或重建實作皆須嚴格維持以下安全規範：
1. **最小權限原則**：`manifest.json` 僅允許 `"permissions": ["storage"]`，嚴禁申請 `tabs`、`cookies`、`webRequest` 或 `<all_urls>`。
2. **HTML 跳脫**：所有插入 `innerHTML` 的動態文字皆須經過 `escapeHtml()`，跳脫 `& < > " '` 五字元。
3. **URL 協定與網域白名單**：
   - Facebook 圖片須通過 `safeHttpsUrl(src)`（僅允許 `https:`）。
   - Facebook 原文連結須通過 `safeHttpsUrl(href, 'facebook.com')`（僅允許 `https://*.facebook.com`）。
   - YouTube 連結須通過 `safeYoutubeHref(href)`（僅允許 `https://*.youtube.com` 並轉為相對路徑）；`videoId` 嚴格符合 `/^[a-zA-Z0-9_-]{6,20}$/`。
   - 側邊欄資料夾導覽僅允許 `href.startsWith('/')`。
4. **同源框架保護**：`ol_player=1` 精簡播放器模式僅在 `window.top.location.origin === location.origin` 成立時啟用。
5. **外部連結隔離**：所有 `target="_blank"` 皆須附帶 `rel="noopener noreferrer"`。
6. **零危險 API 與零外連**：禁止使用 `eval`、`new Function`、內嵌 `onclick`、`fetch`、`XMLHttpRequest`、`WebSocket` 與任何第三方資源。

---

## 10. 驗證與驗收清單 (Verification Checklist)

1. **語法與格式驗證**：
   - `python3 -m json.tool manifest.json` 通過。
   - `node --check` 對 `background.js`、`content/outlook-shell.js`、`content/youtube-email.js`、`content/facebook-email.js`、`popup/popup.js` 全部退出碼 `0`。
2. **YouTube 功能驗收**：
   - 首頁／訂閱／搜尋皆呈三欄 Outlook 介面；點選左側信件不跳頁，右側直接顯示原生影片播放器且**預設暫停不自動播放**，點擊播放器才開始播放，無錯誤碼 `152-4`。
   - 可按 `⏹ 收合影片` 隱藏畫面，拖曳分隔線可即時縮放欄寬且不卡滑鼠。
3. **Facebook 功能驗收**：
   - 主河道精準貼齊中間欄；一般貼文、粉專文與**社團貼文（顯示 `社團名稱 · 發文者`）**皆正常包成信件列。
   - 贊助廣告、`Suggested for you`、`Suggested Pages for you`、`Follow` 未追蹤粉專與 `Reels` 自動隱藏。
   - 點選長文信件時自動展開 `See more` / `顯示更多` 並顯示完整內容；捲動後虛擬化重建的貼文仍維持信件格式。
4. **共用與安全驗收**：
   - 淺色／深色模式即時切換於頁面、閱讀窗格、老闆鍵與彈出視窗皆一致。
   - 工具列 `⇄ 切回原版` 與右下角 `✉ Outlook 模式` 雙向一鍵切換正常，且分頁標題與 Favicon 正確偽裝與還原。
   - 最左側 ✉ / 🗓 圖示懸停即時顯示 `Facebook` / `YouTube` 並可互切。
   - `Alt+Shift+B` 瞬間暫停影音並顯示可點擊閱讀的假收件匣。
