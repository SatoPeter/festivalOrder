# 玖荷家中秋禮盒訂購系統 — 部署教學

專案：`festivalorder`（Firebase）

## 檔案說明

| 檔案 | 用途 |
|------|------|
| `index.html` | 客人填的訂購表單（首頁） |
| `admin.html` | 管理員訂單後台（需登入） |
| `firebase-config.js` | Firebase 連線設定（**要填**） |
| `firestore.rules` | 資料庫安全規則 |
| `firebase.json` | Firebase 部署設定 |

---

## 一次性設定（約 10 分鐘）

### 1. 安裝工具
先安裝 [Node.js](https://nodejs.org)，然後開終端機（PowerShell）執行：
```
npm install -g firebase-tools
firebase login
```

### 2. 建立 Firestore 資料庫
Firebase Console → 左側「Firestore Database」→ 建立資料庫 → 選 **正式版模式(production)** → 位置選 `asia-east1`（台灣）。

### 3. 開啟管理員登入
Console → 「Authentication」→ 開始使用 → 登入方式選 **電子郵件/密碼** 啟用。
再到「Users」分頁 → 新增使用者 → 輸入你的 Email 和密碼（這就是後台登入帳號）。

### 4. 填入 firebase-config.js
Console → 專案設定(齒輪) → 一般 → 捲到「你的應用程式」。
若還沒有網頁應用程式，點 `</>` 圖示新增一個（名稱隨意，**不用**勾 Hosting）。
複製它給你的 `firebaseConfig`，把 `apiKey`、`messagingSenderId`、`appId` 貼進 `firebase-config.js`
（`projectId`、`authDomain` 已幫你填好）。

---

## 部署上線

在本資料夾內開終端機，執行：
```
firebase use festivalorder
firebase deploy
```

完成後會顯示網址：
- 訂購表單：`https://festivalorder.web.app`
- 訂單後台：`https://festivalorder.web.app/admin`

> 只改網頁不改規則時，可用 `firebase deploy --only hosting`
> 只更新安全規則時，用 `firebase deploy --only firestore:rules`

---

## 日常使用

- **收單**：把 `https://festivalorder.web.app` 做成 QR code 或連結，貼 LINE / IG / 包裝上。
- **看單**：開 `https://festivalorder.web.app/admin`，用步驟 3 建的帳號登入。
- **對帳**：收到轉帳後，在後台點「標記已付款」。
- **匯出**：後台右上「匯出 Excel(CSV)」，用 Excel 開啟。

---

## 安全機制（已內建）

- 客人只能**新增**訂單，看不到也改不了別人的訂單。
- 後台的讀取 / 標記付款，只有**登入的管理員**能做。
- 訂單一律不可刪除，時間戳記由伺服器產生、無法偽造。
- 收款帳號與 LINE Pay QR 直接顯示在訂購頁的付款資訊區（`index.html`、`img/qrcode.jpg`）；更換帳號時兩處要一起改。

---

## 費用

- Firebase Hosting + Firestore 免費方案（Spark）足以應付預購檔期，$0。
- 免費額度：每日 5 萬次讀取、2 萬次寫入，中秋預購量遠低於此。
