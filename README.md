# Outlookify — Outlook-Style Work Mode Extension

將 **Facebook、YouTube、Instagram、X (Twitter)、Threads** 的網頁版面即時轉換為 **Microsoft Outlook Web** 三欄式介面的開源瀏覽器擴充功能（Manifest V3，支援 Chrome / Edge / Brave / Arc）。

> 100% 純本地前端運作，**不連線任何外部伺服器、不收集任何帳號或 Cookie 資料**。

---

## 主要特色

### 1. 道地 Outlook Web 三欄式版面
- **左側資料夾欄** ｜ **中間收件匣清單** ｜ **右側閱讀窗格**
- 每一則貼文／推文／串文／影片都會動態包成一封 Outlook Email（含勾選框、未讀藍條、寄件者頭像、企業信箱格式、主旨、預覽摘要與 `📎` 附件標記）。

### 2. 最左側 5 個 Outlook 圖示 = 隱藏平台切換開關
最左側應用程式列外觀與 Microsoft 365 完全一致，點擊即可在 5 個社群平台間無縫切換：

| 左側圖示 | 顯示名稱 | 實際平台 |
| :---: | :--- | :--- |
| ✉ | 郵件 | **Facebook** (`facebook.com`) |
| 🗓 | 行事曆 | **YouTube** (`youtube.com`) |
| 👥 | 連絡人 | **Instagram** (`instagram.com`) |
| ☑ | 待辦事項 | **X / Twitter** (`x.com`) |
| 📁 | 檔案 | **Threads** (`threads.com`) |

### 3. YouTube 閱讀窗格專屬最佳化
- 點選收件匣信件後，直接在右側閱讀窗格顯示原生影片播放器（採用同源播放機制，避免嵌入式播放常見的錯誤碼 `152-4`）。
- **預設不自動播放**：影片會先保持暫停，直到你親自點擊播放器才開始播放；並附 **`⏹ 收合影片`** 按鈕隨時隱藏畫面。

### 4. Facebook / X / IG 廣告過濾
- 內建贊助廣告過濾器（支援破解 Facebook 拆字混淆的「贊助 / Sponsored」標籤），自動隱藏河道上的廣告貼文。

### 5. 深淺色主題、媒體隱私與一鍵切換
- **黑暗模式 / 一般模式**：完整支援 Outlook Dark Mode 與 Light Mode，工具列與彈出視窗皆可一鍵切換。
- **媒體隱私模式**：`模糊預覽（滑鼠移入顯示）`、`完全隱藏`、`低調灰階`、`正常顯示`。
- **一鍵切回原版**：工具列右側 **`⇄ 切回原版`** 與原版頁面右下角 **`✉ Outlook 模式`** 浮動按鈕雙向切換。
- **分頁偽裝**：自動將分頁標題與 Favicon 偽裝為 **`收件匣 - Outlook`**。
- **快捷鍵與老闆鍵**：
  - `Alt + Shift + O`：快速切換 Outlook 模式 / 原本版面
  - `Alt + Shift + B`：**老闆鍵**，瞬間暫停頁面影音並覆蓋成可點擊閱讀的假企業收件匣

---

## 安裝方式（開發人員模式載入）

1. 下載或 `git clone` 本專案：
   ```bash
   git clone https://github.com/hkc1981/outlook-skin-extension.git
   ```
2. 在 Chrome 開啟 `chrome://extensions/`（Edge 請開啟 `edge://extensions/`）。
3. 開啟右上角的 **「開發人員模式 (Developer mode)」**。
4. 點擊 **「載入未封裝項目 (Load unpacked)」**，選擇本專案資料夾 `outlook-skin-extension`。
5. 開啟 Facebook、YouTube、Instagram、X 或 Threads 即可生效！

---

## 免責聲明

本專案為純前端 UI 風格化開源工具，僅供個人介面客製化與學習交流用途，與 Microsoft、Meta、Google 或 X Corp. 無任何關聯。

## License

[MIT](./LICENSE)
