# CLAUDE.md — 玖荷家節慶禮盒訂購系統（festivalOrder）

> 這份文件是本專案的技術規範，也是 AI 助理（Claude）協作時必須遵守的規則。
> 標示 **【現況】** 的是目前程式碼的狀態，**【目標】** 是尚未完成、新程式碼必須符合的規範。
> 規範與程式碼衝突時，以規範為準，並在「待辦事項」記錄差異。

---

## 1. 專案概述

- **用途**：節慶禮盒線上預購。客人填表下單，管理員在後台對帳、標記付款、匯出出貨資料。
- **檔期**：每年輪流開放 **中秋、春節、端午** 三個節慶檔期，另保留 **一般**（非節慶）訂單類型。同一時間只開放一個檔期。
- **使用者**：
  - 客人：匿名，只能下單，看不到任何訂單。
  - 管理員：店主本人（`jiuhohouse@gmail.com`），可讀取與更新訂單、切換商品上下架與暫停接單。
- **規模**：單一檔期數百筆訂單等級，Firebase 免費方案（Spark）即可。
- **金流**：不串金流。客人以轉帳／LINE Pay／現金付款，管理員在後台人工標記已付款。
  - **收款帳號公開顯示**：訂購頁的付款資訊區（`index.html` 與 `img/qrcode.jpg`）直接顯示店家的收款帳號與 LINE Pay QR，方便客人付款；這是刻意的營運決定，不視為祕密。
  - 收款帳號**只能**出現在上述兩處，不得複製到其他檔案、註解或文件；更換帳號時兩處同步修改。

## 2. 架構

```
GitHub（私人 repo，存放原始碼）
   │  GitHub Actions 自動部署
   ▼
Firebase Hosting ── 靜態檔案：index.html / admin.html / tempStop.html / catalog.js / img/
Firestore ───────── 資料庫；所有權限與資料驗證只靠 firestore.rules
Authentication ──── 管理員 Email/密碼登入
   ▲
瀏覽器（Vue 3 CDN，不打包）
```

- **原始碼放 GitHub，網站仍由 Firebase Hosting 提供。** 不改用 GitHub Pages：Firebase Hosting 和 Firestore、Auth 同一個專案，網域、安全標頭、preview channel 都比較好管理。
- **不打包（不使用 Vite / Webpack 建置）。** 目前三頁共約 1,400 行，換檔期主要是換商品與日期，用 `catalog.js` 抽出檔期設定就能解決，不需要建置流程。改用打包的時機見第 4 節。
- **沒有自建後端伺服器。** `firestore.rules` 就是後端，任何「不能讓客人做到的事」都必須在規則裡擋，不能只靠前端。
- 若未來需要伺服器端邏輯（例如重算金額、寄通知信），使用 Cloud Functions，並另立章節規範（需升級 Blaze 方案，先評估費用）。

### 檔案說明

| 檔案 | 用途 |
|------|------|
| `index.html` | 客人訂購表單（首頁） |
| `admin.html` | 管理員後台（需登入） |
| `tempStop.html` | 暫停接單公告頁，`settings/config.paused == true` 時首頁自動導向 |
| `catalog.js` | **目前檔期**的設定：節慶代碼、名稱、圖示、商品、價格、早鳥期間、運費、出貨梯次、店取日期與公休日、注意事項、同意條款 |
| `firebase-config.js` | Firebase 前端公開設定 |
| `firestore.rules` | 資料庫安全規則（＝後端邏輯） |
| `firebase.json` | Hosting / Firestore 部署設定 |
| `DEPLOY.md` | 部署與日常操作教學 |
| `img/<節慶代碼>/` | 【目標】各檔期商品圖片，例如 `img/spring/`、`img/moon/` |
| `tests/` | 【目標】規則測試，不部署 |

## 3. AI 協作規則（Claude 必須遵守）

1. **改之前先讀**：修改任何檔案前，先讀完相關段落；涉及訂單欄位時，同時檢查 `index.html` 的 `buildOrder()`、`admin.html` 的顯示／篩選／匯出、`firestore.rules` 的驗證，三處必須一致。
2. **最小修改**：以能達成需求的最小改動為原則，不順手重構、不改無關的樣式或命名；需要較大改動時先說明理由並取得同意。
3. **不直接動正式環境**：不得執行 `firebase deploy`（含 `--only`）到正式專案，除非 Peter 在當次對話中明確要求。預設只部署到測試專案或 Emulator。
4. **不讀寫正式資料**：不得透過 MCP、CLI 或腳本讀取、修改、刪除正式 Firestore 的訂單資料。測試一律用 Emulator 或測試專案。
5. **改資料前先備份**：任何會批次修改既有訂單的作業（例如補欄位、清除個資），執行前必須先備份到本機並核對筆數（見第 6 節）；腳本必須先跑「只顯示、不寫入」模式，Peter 確認後才實際寫入。
6. **改規則必附測試**：修改 `firestore.rules` 時，必須同時新增或更新規則測試，並說明測了哪些情境。
7. **小步修改**：一次只改一件事，改完說明改了什麼、為什麼、如何驗證。
8. **不留祕密**：不得把密碼、服務帳號金鑰、CI token、客人個資寫進程式碼、註解、commit 或文件。店家收款帳號是公開資訊，但只放在第 1 節指定的位置。
9. **用繁體中文**撰寫說明、註解與 commit 訊息。
10. **更新待辦**：完成一件事後，同步更新第 14 節待辦事項的狀態。
11. **完成就 commit**：每完成一件事就 `git commit`，訊息格式見第 10 節。

## 4. 前端規範

### 技術選擇
- Vue 3（global build）與 Firebase SDK 以 CDN 載入，**必須鎖定版本號**（目前 Vue `3.4.21`、Firebase `10.12.0`），升級時所有頁面同步升級並實測。
- 【目標】CDN `<script>` 加上 `integrity`（SRI）與 `crossorigin="anonymous"`。
- **何時改用打包（Vite）**：出現以下任一情況再評估，不以行數為唯一標準：
  - 需要在多個頁面共用同一個 Vue 元件（例如訂購頁與後台共用商品卡片）
  - 需要引入 npm 套件，而該套件沒有 CDN 版本
  - 單一 HTML 檔大到難以找到要改的地方（參考值：超過約 1,000 行）
  - 改用打包後，`dist/` 由 CI 產生後部署，**不 commit 進 repo**

### 檔期設定（單一資料來源）
- 【現況】已完成（2026-11-22，分支 `spring-2027`）：三頁都讀 `catalog.js`，HTML 不再寫死節慶名稱、圖示、日期、價格與商品 id。實際欄位以 `catalog.js` 內的註解為準，下方範例只示意結構。
  - `<title>` 的靜態文字為通用的「玖荷家節慶禮盒」，載入後由 JS 依 `CATALOG` 更新；LINE／FB 連結預覽抓的是靜態文字。
  - 文案中要加粗的片段寫成 `{ b:'…' }`，由模板以 `{{ }}` 渲染，不使用 `v-html`。
  - 除了文案與商品，下列**規則參數**也在 `catalog.js`，換檔期只改設定：`payDeadlineHours`（付款期限）、`leadDays`（下單後幾天起才能取貨／出貨）、`maxQty`（每款上限盒數）、`products[].pieces`（每盒顆數）、`shippings[].fee`／`boxes`／`freeOver`（每箱運費、箱數公式、免運門檻）、`slots[].date`（梯次首日）、`pickupRange`（店取日期與公休日）。
  - 每週出貨上限 `weeklyCap` 例外，放在 Firestore `settings/config`（規則要讀得到）。
- 【目標】全部移到 `catalog.js`，`index.html`、`admin.html`、`tempStop.html` 都引用它：
  ```js
  window.CATALOG = {
    festival: 'spring',            // 節慶代碼，見第 5 節
    festivalName: '春節',
    year: 2027,
    products: [ { id:'spring-A', name:'…', price:…, early:…, img:'img/spring/A.jpg' }, … ],
    addons:   [ … ],
    earlyBird: { start:'2027-01-05T00:00:00+08:00', end:'2027-01-20T00:00:00+08:00' },
    shippings: [ … ],
    slots: [ … ],
    pickupRange: { start:'2027-01-25', end:'2027-02-05', closedWeekdays:[2,3] },
    agreements: [ … ],
  };
  ```
- **換檔期只改 `catalog.js` 與 `img/<節慶代碼>/`**，HTML 不需要改。舊檔期的 `catalog.js` 保留在 git 歷史，不另存副本。
- **商品 id 必須跨檔期唯一**，加上節慶前綴（例如 `spring-A`、`dragonboat-A`）。原因：`settings/config.enabled` 以商品 id 記錄上下架，id 重複會讓新檔期繼承舊檔期的上下架狀態。既有中秋訂單裡的商品 id `A`–`D` 維持不變。
- 日期時間一律寫明時區：`'2027-01-20T00:00:00+08:00'`；不得在程式中寫死年份（例如 `2026-`），一律從 `CATALOG.year` 或訂單的 `createdAt` 取得。

### 程式撰寫
- **禁止 `v-html`** 與直接設定 `innerHTML` 顯示任何使用者輸入；一律用 `{{ }}` 插值（Vue 會自動跳脫）。
- 本機測試模式（`IS_LOCAL`）不得寫入正式資料庫，此行為必須保留。

### 表單驗證
- 前端驗證是為了使用者體驗；**資料正確性以 `firestore.rules` 為準**，前端有的檢查，規則也要有。
- 電話、姓名、地址、門市代號等欄位要有長度上限，並與規則一致。

### UI
- 行動裝置優先（多數客人從 LINE / IG 點進來），在 375px 寬度下必須可完整操作。
- 錯誤訊息要告訴客人下一步怎麼做（例如「請私訊官方 LINE 訂購」）。

## 5. 資料模型（Firestore）

### 節慶代碼

| 代碼 | 名稱 |
|------|------|
| `general` | 一般 |
| `moon` | 中秋 |
| `spring` | 春節 |
| `dragonboat` | 端午 |

- 新增節慶時，同步更新：本表、`firestore.rules` 的允許清單、`admin.html` 的節慶名稱對照。

### `orders/{orderId}` — 訂單

| 欄位 | 型別 | 寫入者 | 說明 |
|------|------|--------|------|
| `festival` | string（節慶代碼） | 客人（取自 `CATALOG.festival`） | **【新增】必填**。既有的中秋訂單以腳本補上 `moon`（見第 6 節） |
| `name` | string（1–50） | 客人 | 訂購人姓名 |
| `phone` | string（1–30） | 客人 | 訂購人電話 |
| `line` | string | 客人 | LINE ID（選填） |
| `earlyBird` | bool | 客人 | 是否早鳥價 |
| `items` | list<{id,name,price,qty,pieces}> | 客人 | 禮盒品項，1–8 項；每項 `qty` 1–50（規則安全上限，訂購頁實際上限為 `catalog.js` 的 `maxQty`，目前 25）；`pieces` 為每盒顆數（中秋舊訂單沒有） |
| `pieces` | int | 客人 | 可麗露總顆數 = Σ 盒數 × 每盒顆數（不分口味），規則會驗算（中秋舊訂單沒有） |
| `capWeek` | string（`YYYY-MM-DD`） | 客人 | 佔用哪一週的出貨名額，值為該週週四的日期；到店看取貨日、超商／宅配看出貨梯次首日（中秋舊訂單沒有） |
| `capReleased` | bool | 管理員（後台自動） | 逾期未付款、名額已釋放；逾期後才付款時改回 `false` 並補回名額 |
| `addons` | list<{id,name,price,qty}> | 客人 | 加購品項 |
| `shipMethod` / `shipMethodId` | string | 客人 | 取貨方式（`store` / `711` / `cat`） |
| `shipBoxes` | int（0–100） | 客人 | 寄送箱數，依 `catalog.js` 取貨方式的 `boxes` 公式計算；到店取貨為 0（中秋舊訂單沒有） |
| `recipientName` / `recipientPhone` / `recipientAddress` | string | 客人 | 收件資訊 |
| `recipientStore(2)` / `recipientStoreCode(2)` | string | 客人 | 超商主要／備用門市 |
| `pickupDate` / `shipSlot` | string | 客人 | 到店取貨日／出貨區間 |
| `itemTotal` / `shipFee` / `total` | number | 客人 | 金額（**不可信任，見下方**） |
| `status` | `'pending'` \| `'paid'` | 客人建立時固定 `pending`；管理員更新 | 付款狀態 |
| `payMethod` | string | 管理員 | 付款方式 |
| `adminNote` | string | 管理員 | 後台備註 |
| `createdAt` | timestamp | 伺服器 | 必須等於 `request.time` |

### 加入 `festival` 欄位的最小修改範圍

既有訂單以腳本就地補上 `festival: 'moon'`（見第 6 節），補完後**每筆訂單都有 `festival`**，程式不需要處理缺欄位的情況。程式碼只改以下地方：

| 位置 | 修改內容 |
|------|----------|
| `index.html` `buildOrder()` | ~~加入 `festival: CATALOG.festival`~~（已完成） |
| `firestore.rules` `isValidOrder()` | ~~檢查 `d.festival in ['general','moon','spring','dragonboat']`~~（已完成） |
| `admin.html` 列表 | ~~新增節慶篩選（預設為 `CATALOG.festival`，可選「全部」），每筆顯示節慶標籤~~（已完成） |
| `admin.html` 統計 | ~~待付款數、已付款數、營收依目前篩選的節慶計算，避免春節營收混入中秋~~（已完成） |
| `admin.html` CSV 匯出 | ~~第一欄加「節慶」；檔名改為 `玖荷家訂單_<節慶名稱>_<日期>.csv`~~（已完成） |
| `admin.html` 出貨日分組（約第 470 行） | ~~移除寫死的 `2026-`，年份改由訂單 `createdAt` 推算（春節出貨可能跨年，需處理 12 月下單、1 月出貨）~~（已完成） |
| `tempStop.html` | ~~標題與內文的「中秋」改讀 `CATALOG.festivalName`~~（已完成，含圖示） |
| `index.html` | ~~7 處「中秋」字樣改讀 `CATALOG.festivalName`~~（已完成，所有檔期內容皆移到 `catalog.js`） |
| `admin.html` 備貨日曆 | ~~日曆與當日備貨數量寫死 A–D 四款（約第 262–284、470–492 行），春節商品 id 不同會全部顯示 0；改為依訂單實際品項動態產生~~（已完成） |
| 商品 id | 春節商品使用 `spring-` 前綴，避免與中秋 `A`–`D` 的上下架設定互相干擾 |

不需要改的：`settings/config` 結構（`paused` 全域共用、`enabled` 因商品 id 唯一而不衝突）。

### 其他規則
- **新增欄位時**，必須同時更新：本表、`buildOrder()`、規則驗證、後台顯示、CSV 匯出。
- **金額不可信任**：`total` 等金額由瀏覽器送出，可被竄改。
  - 【目標】後台在標記「已付款」前，依品項重新計算金額，與 `total` 不符時醒目警示。
  - 【目標】規則檢查 `items[].price` 為正數且有上限；不在規則中寫死各檔期價格（換檔期就要改規則，容易漏改）。
- 訂單**不可刪除**，作廢以狀態表示（如需要，新增 `status: 'cancelled'`）。

### `settings/config` — 營運設定

| 欄位 | 型別 | 說明 |
|------|------|------|
| `paused` | bool | 暫停接單（全域，所有檔期共用） |
| `enabled` | map<商品id, bool> | 各款上下架（商品 id 跨檔期唯一） |

| `weeklyCap` | int | 每週出貨上限（顆），未設定時為 1000（規則與前端的預設值必須一致） |

- 公開可讀（訂購頁需要），只有管理員可寫。

### `capacity/{week}` — 每週出貨量計數器

| 欄位 | 型別 | 說明 |
|------|------|------|
| `count` | int | 該週已計入的顆數（送出即計入，含未付款） |
| `lastOrder` | string | 最近一次由客人增加計數的訂單 id（規則用來確認是哪筆新訂單） |

- 文件 id 為該週週四的日期（例如 `2027-01-07`），一週＝週四到週一；週二、週三公休不屬於任何一週。
- 公開可讀（只有數字，不含個資），訂購頁用來把名額不足的日期／梯次反灰。
- 客人只能在「建立新訂單的同一筆交易」中把 `count` 加上該訂單的 `pieces`，且不能超過 `weeklyCap`；其他寫入只有管理員可以。
- **名額釋放**：後台開啟時自動把「超過 `payDeadlineHours` 仍未付款、尚未釋放」的訂單扣回計數器並標記 `capReleased`（不需 Blaze 方案；名額要等管理員開後台才釋放）。逾期後才標記已付款會補回，可能超過上限，後台以紅字提示。
- 已知限制：`capWeek` 由前端計算，規則只檢查格式，不驗證它與取貨日／梯次是否相符（與金額相同，屬於不可信任的欄位，管理員對帳時注意）。

## 6. 既有資料補欄位（就地修改）

維持使用原專案 `festivalorder`（網址與 QR code 不變），先把現有資料備份到本機，再直接幫既有訂單補上新欄位。

【現況】已於 2026-11-21 完成（58 筆，已付款 56 筆／115,229 元，核對一致）。

### 步驟
1. **備份**：用 Node.js 腳本（Firebase Admin SDK）把 `orders` 與 `settings` 全部匯出成 JSON，存到本機。
   - 用 JSON 而不是後台的 CSV：JSON 保留原始型別（數字、清單、時間戳記），需要時可以完整還原；CSV 不行。
   - 記錄匯出筆數、已付款筆數、已付款金額合計，作為核對基準。
2. **試跑**：補欄位腳本先以「只顯示、不寫入」模式執行，列出將被修改的訂單數與內容。
3. **補欄位**：只對**沒有 `festival` 的訂單**加上 `festival: 'moon'`，不動其他任何欄位。腳本可重複執行，已有欄位的訂單會跳過。
4. **核對**：
   - [ ] 訂單筆數與備份相同
   - [ ] 已付款筆數、已付款金額合計與備份相同
   - [ ] 每筆都有 `festival`
   - [ ] 隨機抽 5 筆，除了 `festival` 之外與備份逐欄一致
5. **部署新版**：核對完成後，才部署新版規則（`festival` 必填）與新版前後台。

### 順序為什麼重要
- 先補資料、後部署：新版後台依 `festival` 篩選，若先部署，舊訂單會在篩選「中秋」時看不到。
- 補欄位時暫停接單（`paused: true`），避免補到一半有新訂單進來。

### 腳本與備份檔的安全
- Admin SDK 不受安全規則限制，需要服務帳號金鑰：**金鑰只放在本機、用完即從 Firebase Console 撤銷並刪除檔案，不得 commit、不得放進專案資料夾**。
- 腳本放在 `scripts/`（`backup.js`、`backfill-festival.js`），已列入 `firebase.json` 的 `ignore`，不會被部署。
- **備份檔含客人個資**：存在專案資料夾以外的位置（例如加密的外接硬碟或加密資料夾），不放雲端同步資料夾、不傳給別人；檔名註明日期，例如 `festivalorder-backup-2026-11-22.json`。
- 備份檔一樣受第 9 節的保存期限約束：到期時刪除，或改存遮罩後的版本。

## 7. Firestore 安全規則規範

- **預設拒絕**：未列出的集合一律 `allow read, write: if false`（【現況】已做到）。
- **管理員判斷一律用 `isAdmin()`**，不得使用 `request.auth != null`：
  ```
  function isAdmin() {
    return request.auth != null
        && request.auth.token.email == 'jiuhohouse@gmail.com';
  }
  ```
  - 【現況】規則已改用 `isAdmin()`，並已部署正式站（2026-11-21）。
  - 不檢查 `email_verified`：在 Console 手動建立的帳號預設是「未驗證」，加了會把管理員自己鎖在外面。安全性改由「關閉自行註冊」補足，且同一個 email 不能重複註冊。
  - 必須在 Firebase Console → Authentication → 設定 → 使用者動作，取消勾選「啟用建立（註冊）」。【現況】已關閉（2026-11-21）。
- **`festival` 必填**：建立訂單時 `festival` 必須存在且在允許清單內。【現況】已加入規則與測試，2026-12-07 部署正式站。
- **欄位白名單**：建立訂單時用 `request.resource.data.keys().hasOnly([...])` 限制欄位（含 `festival`）；管理員更新時用 `diff().affectedKeys().hasOnly(['status','payMethod','adminNote'])` 限制可改欄位。
- **暫停接單必須在規則擋**：【目標】`allow create` 加上 `!isPaused()`（讀取 `settings/config.paused`）。
- **每個字串欄位都要有型別與長度上限**，每個 list 都要有數量上限（例如 `items.size() <= 10`）。
- **每週出貨上限**：建立訂單必須同時更新 `capacity/{capWeek}`，`pieces` 必須等於品項盒數 × 每盒顆數，計數器加總不得超過 `weeklyCap`（見第 5 節）。
- 規則修改流程：改規則 → Emulator 測試通過 → 部署到測試專案 → 部署正式 → 用非管理員身分實測讀不到訂單。

## 8. 資安規範

### 帳號與金鑰
- `firebase-config.js` 的 apiKey 屬於公開設定，可以放在前端；但【目標】到 Google Cloud Console → API 與服務 → 憑證，把它限制為只能從本專案的網域使用。
- 管理員帳號使用強密碼；【目標】評估改用 Google 登入，搭配兩步驟驗證。
- 服務帳號金鑰、CI 用的 token 只能放在 GitHub Secrets，不得進 repo。

### 防濫用
- 【目標】啟用 Firebase App Check（reCAPTCHA Enterprise），擋機器人灌單。
- 前端送出按鈕要有防重複點擊（【現況】已有 `saving` 旗標）。

### 輸出安全
- **CSV 匯出防公式注入**：【目標】值的開頭是 `=`、`+`、`-`、`@`、Tab、CR 時，前面加 `'`，避免 Excel 執行客人輸入的公式。
- 後台不得用 `v-html` 顯示訂單內容。

### 標頭
- 【目標】在 `firebase.json` 設定安全標頭：`Content-Security-Policy`（限制 script 來源為自身、cdnjs、gstatic、Firebase 網域）、`X-Content-Type-Options: nosniff`、`Referrer-Policy: strict-origin-when-cross-origin`、`X-Frame-Options: DENY`。

### 公開檔案
- `firebase.json` 的 `hosting.public` 是 `.`（整個資料夾），新增檔案前確認是否該公開；不公開的檔案要加到 `ignore`（`CLAUDE.md`、`img/README.txt`、`tests/`、`scripts/`、`.github/`、`package*.json`、`node_modules/`）。

## 9. 個資保護

- 本系統蒐集姓名、電話、LINE ID、地址、超商門市，屬於個人資料保護法規範的個資。
- 只蒐集出貨必要的欄位；新增蒐集欄位前，先確認有必要。
- 匯出的 CSV 只存在管理員自己的裝置，不上傳到公開雲端或群組；出貨完成後刪除本機副本。
- 【目標】訂購頁加上個資蒐集告知（蒐集目的、利用期間、聯絡方式）。
- **保存期限**：訂單資料分成兩類處理。
  - **交易紀錄**（訂單編號、節慶、日期、品項、金額、付款狀態）：屬帳務資料，依稅務／會計規定的年限保存（年限請向記帳士確認）。
  - **個人聯絡資料**（姓名、電話、LINE、收件人、地址、門市）：出貨與售後處理完成後就沒有繼續使用的必要。【目標】**檔期結束後 6 個月**遮罩這些欄位，交易紀錄保留。遮罩後資料庫裡只剩遮罩值，之後後台顯示與 CSV 匯出也都是遮罩後的內容。
    - 姓名：保留第一個與最後一個字，中間改 `○`（`王小明` → `王○明`；兩個字 `王明` → `王○`）
    - 電話：保留前 4 碼與後 3 碼（`0912345678` → `0912***678`）
    - 地址：只保留到縣市區（`台北市大安區○○○`）
    - LINE ID、超商門市名稱與店號：清空
    - 遮罩後加上 `piiMasked: true` 與 `piiMaskedAt`，避免重複處理
    - 遮罩用 `scripts/mask-pii.js` 執行，同樣先備份、先試跑；遮罩前的備份檔也要在遮罩完成並核對後刪除
  - 若想保留客人資料做回購通知（例如下次檔期開賣時通知），必須在訂購頁另外加一個**可選的同意勾選框**，只保留有勾選的客人資料，並提供退出方式。
- 客人要求刪除自己的資料時，清除其個人聯絡資料，交易紀錄依帳務規定保留。

## 10. 版本控制（Git）

本專案為一人開發，採簡化流程：

- 原始碼放 GitHub **私人** repo，`main` 分支 ＝ 正式站內容。
- **小修改**（改文案、換圖片、修小 bug）可以直接 commit 到 `main`。
- **會影響下單或資料的修改**（改 `firestore.rules`、改訂單欄位、換檔期）開分支並發 PR，讓 CI 先跑測試、部署到測試專案，手機確認後再合併。
- `.gitignore` 至少包含：`.firebase/`、`node_modules/`、`*.log`、`.env*`、`*.csv`（避免把匯出的訂單 commit 進去）。
- Commit 訊息用繁體中文，一句話說明改了什麼，可加前綴方便查找：`規則:`、`訂購頁:`、`後台:`、`檔期:`、`文件:`。
  - 例：`檔期: 切換為 2027 春節商品`、`規則: 管理員改用 email 白名單`
- 每個檔期開單前打 tag，例如 `2027-spring`，方便日後查當時的商品與價格。

## 11. 環境與 CI/CD

### 環境（同一份程式碼，不分資料夾）

| 環境 | 用途 | Firebase 專案 |
|------|------|---------------|
| 本機 Emulator | 寫規則測試、本機開發 | 不連線雲端 |
| 測試 | 手機實測、給別人預覽 | `festivalorder-staging`（2026-11-23 建立，網址 `festivalorder-staging.web.app`） |
| 正式 | 客人下單 | `festivalorder` |

- **測試和正式不分資料夾**，而是同一份程式碼部署到不同 Firebase 專案。用 `.firebaserc` 設定別名（`staging` / `prod`），`firebase-config.js` 依網址自動選用對應專案的設定。
- **不要用正式專案的 preview channel 做下單測試**：preview channel 連的是正式 Firestore，測試單會混進正式訂單。

### CI/CD（GitHub Actions）

| 觸發 | 動作 |
|------|------|
| 開 PR | 1. 啟動 Firestore Emulator 跑規則測試<br>2. 部署到測試專案，在 PR 留言預覽網址 |
| 合併到 `main` | 1. 再跑一次規則測試<br>2. 部署 Hosting + Firestore rules 到正式專案 |

- 部署憑證存在 GitHub Secrets（測試、正式各一組），權限只給 Hosting 與 Rules 部署所需角色。
- 春節裝箱運費測試放在 `tests/shipping.test.js`：以手算範例與規格公式比對 `catalog.js` 的 7-11／黑貓箱數公式、每箱運費與免運門檻（catalog 不是春節時自動略過；修改運費公式或換檔期時一併更新）。
- 規則測試放在 `tests/rules.test.js`，使用 `@firebase/rules-unit-testing`，至少涵蓋：
  - 匿名使用者可建立合法訂單（含 `festival`）
  - `festival` 缺漏或不在允許清單 → 建立失敗
  - 匿名使用者不能讀取、更新、刪除訂單
  - 非管理員的登入帳號不能讀取訂單
  - 欄位缺漏、型別錯誤、超長、`status` 不是 `pending`、`createdAt` 偽造 → 建立失敗
  - 暫停接單時無法建立訂單
  - 管理員只能更新 `status` / `payMethod` / `adminNote`
- 導入 CI 後，**禁止從本機直接部署正式站**；緊急狀況例外，事後補 commit。

## 12. 部署

- 詳細步驟見 `DEPLOY.md`。
- 只改網頁：`firebase deploy --only hosting -P prod`
- 只改規則：`firebase deploy --only firestore:rules -P prod`
- 測試專案：把 `-P prod` 換成 `-P staging`
- 部署後檢查：手機開首頁下一筆測試單（在測試專案）→ 後台看得到且節慶標籤正確 → 標記付款 → 匯出 CSV 含節慶欄位。

## 13. 檔期營運檢查清單

### 開單前
- [ ] 更新 `catalog.js`：節慶代碼、名稱、年份、商品（id 加節慶前綴、每盒顆數 `pieces`）、出貨梯次（含首日 `date`）、價格、早鳥期間、出貨區間、取貨日期範圍、注意事項
- [ ] 商品圖片放到 `img/<節慶代碼>/`（正方形 1:1 或直式 3:4，縮圖會裁成正方形；小於 500KB）
- [ ] 部署到測試專案，手機完整走一次下單流程，後台確認節慶篩選與 CSV 正常
- [ ] 打 tag（例如 `2027-spring`），部署正式站，`settings/config.paused` 設為 `false`

### 檔期中
- [ ] 每日對帳、標記付款（開啟後台時會自動釋放逾期未付款的名額，所以每天至少開一次）
- [ ] 某款售完時，在後台下架該款

### 結單
- [ ] 後台切換暫停接單（首頁導向 `tempStop.html`）
- [ ] 匯出 CSV 出貨
- [ ] 排定結單後 6 個月執行個資遮罩，並記在行事曆

## 14. 待辦事項（依優先順序）

1. ✅ ~~規則改用 `isAdmin()`~~（已部署正式站 2026-11-21）；~~關閉 Authentication 自行註冊~~（已完成 2026-11-21）
2. ✅ ~~`git init` 與 `.gitignore`~~（已完成）；~~建立私人 GitHub repo~~（已完成 2026-11-21，`SatoPeter/festivalOrder`）
3. ✅ ~~**備份並補欄位**~~（已完成 2026-11-21：58 筆中秋訂單補上 `festival: 'moon'`，核對全部通過；腳本見 `scripts/`）。⚠ 在待辦 #4 部署前維持暫停接單，否則新訂單會缺 `festival`（萬一發生，重跑 `backfill-festival.js --write` 即可）
4. ✅ **春節檔期準備**（2026-12-07 合併到 `main`、打 tag `2027-spring` 並部署正式站；12/09 開放接單）：~~步驟 1 抽出 `catalog.js`~~（已完成 2026-11-22）→ 步驟 2：2a 程式加入 `festival` 欄位（依第 5 節最小修改範圍）、2b 付款期限 48 小時倒數、2c 每週出貨上限（見下方新需求）→ ~~步驟 3 填入春節內容~~（已完成 2026-11-23；商品名稱、內容、注意事項、同意條款、加購沿用中秋；圖示改為 🧧／🏮；商品圖片已放在 `img/spring/2026/A.jpg`～`D.jpg`（2026-12-03）；四款內容的「鹹蛋黃肉鬆露露」改為「草莓露露」）→ ~~步驟 4 測試與部署~~（已完成 2026-12-07）
   - **春節新需求（2026-11-22 確認）**
     - ~~2b 付款期限~~（已完成）：送出訂單後的確認視窗顯示 48 小時倒數，倒數＝付款期限；「填單日期 +1 日內」的文字改為「48 小時內」。時數設定在 `catalog.js` 的 `payDeadlineHours`；後台待付款訂單超過此時數即反灰（原本是 7 天）。
     - ~~2c 每週出貨上限~~（已完成）：每週（週四至週一）出貨合計 ≤ 1000 顆，不分口味；訂單與 `capacity/{week}` 計數器同一筆交易寫入，規則檢查加總與上限；名額不足的日期／梯次在訂購頁反灰並註明「本週已達出貨上限，無法選取」；逾期未付款由後台開啟時自動釋放（方案 A），逾期後付款補回。資料結構見第 5 節。
     - 送出流程改為「先預覽，再建立」兩段式（已完成），避免建立後按「返回修改」重複下單。
     - 春節價格：9 入 A、B 早鳥 $990／原價 $1060；4 入 C、D 早鳥 $590／原價 $650；早鳥期間 2026/12/09–12/21（2026-12-04 由 12/01 改為 12/09）。
     - 春節日期（2026-11-23 確認）：到店取貨 2027/1/2–2/10（週二、三不取貨；2026-12-07 調整：2/2、2/3 加開，2/4、2/5 不開放，設定在 `pickupRange.openDates`／`closedDates`）；7-11／黑貓出貨梯次 1/4–1/5、1/11–1/12、1/18–1/19、1/25–1/26、2/1（最後出貨日）。
     - ~~下單 +7 天規則~~（已完成 3a）：取貨日、出貨梯次首日必須 ≥ 下單日 + 7 天（`leadDays`），之前的反灰；7-11／黑貓改為下拉選單；名額不足照樣反灰。
     - ~~文案調整（2026-11-30）~~（已完成）：頂部第一格依日期切換「預購優惠期間 即日起–2026/12/21」／「預購期間 2026/12/22–售完為止」（`catalog.js` 的 `orderPeriod`）；紙提袋改為（牛皮）；7-11 加註依箱數計運費；應付金額下方顯示「商品 ＋ 運費 N 箱 × 每箱 ＝ 小計」；倒數下方加「往下滑截圖『付款資訊』」並在付款圖片上方加標題。
     - ~~依箱數計運費~~（已完成 3a）：運費 = 箱數 × 每箱運費（假設 7-11 $120、黑貓 $180，黑貓商品滿 $5000 仍免運，待 Peter 確認）。
       - 7-11 箱數 = ⌈(⌈9 入盒數 ÷ 2⌉ + ⌈4 入盒數 ÷ 4⌉) ÷ 2⌉
       - 黑貓箱數 = max(⌈9 入盒數 ÷ 6⌉, ⌈(4 入盒數 + 4 × ⌈9 入盒數 ÷ 3⌉) ÷ 16⌉)
5. 🟠 規則加入暫停接單檢查、欄位白名單、list 數量上限
6. 🟠 CSV 匯出防公式注入
7. 🟠 後台標記付款前核對金額
8. 🟡 ~~建立測試專案 `festivalorder-staging`~~（已完成 2026-11-23）、~~規則測試~~（已完成）、GitHub Actions
9. 🟡 限制 apiKey 網域、啟用 App Check、設定安全標頭
10. 🟡 個資告知與保存期限
