# Outlookify — Outlook-Style Work Mode for Facebook & YouTube

將 **Facebook** 與 **YouTube** 的網頁版面即時轉換為 **Microsoft Outlook Web** 三欄式介面的開源瀏覽器擴充功能（Manifest V3，支援 Chrome / Edge / Brave / Arc）。

> 100% 純本地前端運作，**不連線任何外部伺服器、不收集任何帳號或 Cookie 資料**。

---

## 主要特色

### 1. 道地 Outlook Web 三欄式版面
- **左側資料夾欄** ｜ **中間收件匣清單（可拖曳調整寬度）** ｜ **右側閱讀窗格**
- 每一則貼文與影片都會動態包成一封 Outlook Email（含勾選框、未讀藍條、寄件者頭像、企業信箱格式、主旨、預覽摘要與 `📎` 附件標記）。

### 2. 最左側 Outlook 圖示快速切換
| 左側圖示 | 懸停提示 | 實際平台 |
| :---: | :--- | :--- |
| ✉ | Facebook | **Facebook** (`facebook.com`) |
| 🗓 | YouTube | **YouTube** (`youtube.com`) |

### 3. YouTube 閱讀窗格專屬最佳化
- 點選收件匣信件後，直接在右側閱讀窗格顯示原生影片播放器（採用同源播放機制，避免嵌入式播放常見的錯誤碼 `152-4`）。
- **預設不自動播放**：影片會先保持暫停，直到你親自點擊播放器才開始播放；並附 **`⏹ 收合影片`** 按鈕隨時隱藏畫面。

### 4. Facebook 廣告、推薦與 Reels 過濾
- 內建過濾器，支援隱藏贊助廣告（含拆字混淆標籤）、為你推薦 (Suggested) 與 Reels 連續短片。

### 5. 深淺色主題、媒體隱私與一鍵切換
- **黑暗模式 / 一般模式**：完整支援 Outlook Dark Mode 與 Light Mode。
- **拖曳調整欄寬**：拖曳收件匣與閱讀窗格邊界即可自訂寬度（雙擊重設）。
- **媒體隱私模式**：`模糊預覽（滑鼠移入顯示）`、`完全隱藏`、`低調灰階`、`正常顯示`。
- **一鍵切回原版**：工具列右側 **`⇄ 切回原版`** 與原版頁面右下角 **`✉ Outlook 模式`** 浮動按鈕雙向切換。
- **分頁偽裝**：自動將分頁標題與 Favicon 偽裝為 **`收件匣 - Outlook`**。
- **快捷鍵與老闆鍵**：
  - `Alt + Shift + O`：快速切換 Outlook 模式 / 原本版面
  - `Alt + Shift + B`：**老闆鍵**，瞬間暫停頁面影音並覆蓋成可點擊閱讀的假企業收件匣

---

## 安裝方式（本地載入 Local Extension）

本擴充功能採用純本地載入，無需透過 Chrome 線上應用程式商店，支援 **Chrome / Edge / Brave / Arc** 等所有 Chromium 核心瀏覽器。

### 步驟 1：取得程式碼
任選以下其中一種方式：
- **方式 A（最簡單，不需 Git）**：點選本頁面右上角綠色 **`<> Code`** 按鈕 → **`Download ZIP`** → 解壓縮到電腦任一資料夾（例如 `Documents/outlook-skin-extension`，**請勿刪除該資料夾**）。
- **方式 B（使用 Git）**：
  ```bash
  git clone https://github.com/hkc1981/outlook-skin-extension.git
  ```

### 步驟 2：在瀏覽器載入本地擴充功能
1. 在瀏覽器網址列輸入對應的擴充功能管理頁並按下 Enter：
   - **Chrome**：`chrome://extensions/`
   - **Edge**：`edge://extensions/`
   - **Brave**：`brave://extensions/`
   - **Arc**：`arc://extensions/`
2. 開啟右上角（Edge 在左側）的 **「開發人員模式 (Developer mode)」** 開關。
3. 點擊左上角的 **「載入未封裝項目 (Load unpacked)」**。
4. 選擇剛剛解壓縮／clone 下來的 **`outlook-skin-extension`** 資料夾（確認該資料夾內直接包含 `manifest.json`）。
5. 載入完成後，建議點擊瀏覽器右上角拼圖圖示 🧩，將 **Outlookify** 釘選（Pin）到工具列方便隨時切換設定。
6. 開啟或重新整理 **Facebook** / **YouTube** 分頁即可立即生效！

### 日後如何更新擴充功能
1. 若使用 Git，在資料夾內執行 `git pull`（或重新下載 ZIP 覆蓋原資料夾）。
2. 回到 `chrome://extensions/`，在 **Outlookify** 卡片右下角點擊 **重新載入圖示（↻）**。
3. 重新整理已開啟的 Facebook / YouTube 分頁即可套用最新版。

### 權限與安全性說明
- 本擴充功能僅申請最小必要權限 **`storage`**（用於在本機記住你的深淺色主題、欄寬與開關設定）。
- 零外部伺服器連線、零追蹤、不讀取任何 Cookie 或帳密資料。

---

## 免責聲明

本專案為純前端 UI 風格化開源工具，僅供個人介面客製化與學習交流用途，與 Microsoft、Meta 或 Google 無任何關聯。

## License

[MIT](./LICENSE)
