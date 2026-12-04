# PromptKeep

私人、跨裝置的長篇指令庫。React / TypeScript / Vite / Tailwind CSS / Firebase Authentication / Cloud Firestore / Firebase Hosting / PWA。

## 帳號與專案

- Firebase 專案：`promptkeep-f16cc`。
- Firestore Standard `(default)`，位置 `asia-east1`（台灣）。
- 維持 Spark；禁止連結帳單、升級 Blaze 或開啟付費備份。
- 已註冊 Web App，正式公開 Web config 在 `.env.production`，不是服務帳號金鑰。
- 已部署正式網域為 `https://promptkeep-f16cc.firebaseapp.com`。部署紀錄與待測項目請以 `ACCEPTANCE.md` 的實際狀態為準。

## 本機環境

Node.js 22.18+（建議 24）、npm；規則測試另需 Java 21。首次 `npm install` 後保留產生的 `package-lock.json`，其後使用 `npm ci`。

```sh
npm install
npm test
npm run typecheck
npm run test:rules
npm run build
npm run dev
```

開發時將 `.env.example` 複製為 `.env.local` 並填入專案 Web config；不要提交 token、服務帳號憑證、私密金鑰。建置會自動讀取 `.env.production`。可使用 `VITE_USE_EMULATORS=true` 連接本機 Auth 9099、Firestore 8080，這個開關只有 Vite DEV 時生效，正式建置不會連模擬器。

核心純函式測試使用 Node 內建測試工具，可在無 npm 依賴下執行。規則整合測試使用 Vitest 與真正 Firestore Emulator，不以 mock 取代安全驗證。

## Firebase Console 必要設定

1. Authentication 僅開啟 Google provider，公開名稱 PromptKeep、支援信箱使用專案擁有者。
2. Authorized domains 確認 `promptkeep-f16cc.firebaseapp.com`、`promptkeep-f16cc.web.app`；本機測試才另外加入 `localhost`。
3. Firestore 為 Standard / 正式模式 / `(default)` / `asia-east1`，不開啟備份。
4. Hosting 使用傳統 Firebase Hosting，部署 `dist`，不要使用 App Hosting。

```sh
npx firebase login
npx firebase use promptkeep-f16cc
npm run test:rules
npm run build
npm run deploy
```

Google 授權應由專案擁有者在官方頁面完成，不提供密碼或驗證碼給開發者。`firebase.json` 使用 Hosting 保留路徑的預設優先規則，SPA rewrite 不會覆蓋 `/__/auth/`。正式分享同源 firebaseapp.com，避免 redirect 第三方儲存問題。桌面 popup，手機與 standalone PWA redirect；必須實測各裝置，不能將 Chrome 模擬當作 iOS 真機通過。

## 操作

Google 登入後首次為空列表。按「新增指令」，填寫管理標題與完整內文。需要變數時在內文加入 `{{影片網址}}` 等標記，複製時會要求填寫，相同名稱只填一次。標題不會額外加入複製內容，內文原有 Markdown 標題保留。

卡片按鈕可編輯、讀取剪貼簿覆蓋或永久刪除。覆蓋須預覽確認；讀取權限被拒時可手動貼上。複製失敗有完整文字備援，但無法確認手動複製，因此不增加計數。成功複製而統計失敗會分開提示，不自動重試。

右上方安裝按鈕提供 Android / iOS 指引；iOS Safari 使用分享 → 加入主畫面。

## 資料與安全

路徑 `users/{uid}/prompts/{id}`，Firestore Rules 驗證擁有者、欄位、時間與計數。無匹配路徑預設拒絕。新增、編輯、覆蓋、統計使用獨立欄位更新；統計為 `increment(1)` 和 server timestamp。多裝置同時修改模板採最後成功寫入者為準，沒有版本還原。

標題 trim、最多 120 Unicode 字元；內文保存原字串，最多 800 KiB UTF-8。禁止永久 Firestore 離線快取。只有排序偏好會持續寫入 localStorage；跨分頁登出主要使用 BroadcastChannel，備援僅短暫寫入並立即刪除非私人事件時間；參數與產出只在記憶體。Auth 依 SDK 使用本機登入持續狀態。登出與帳號切換解除訂閱並清空資料與表單。

Service worker 僅 precache 建置的靜態 shell，沒有 API runtime cache，排除 `/__/` auth 保留路徑。不保證離線資料讀寫。內容索引排除於 `firestore.indexes.json`，減少長文不必要索引。免費額度用盡可能停止服務，禁止自動升級。

## 已知限制與驗收

沒有版本還原、搜尋、分類、共享、AI API 或離線操作。連線中斷時 SDK 可能等待重新連線才完成既有寫入；必須以實際寫入確認顯示成功。實際測試記錄與未完成事項在 `ACCEPTANCE.md`。

官方維護參考：

- https://firebase.google.com/docs/auth/web/google-signin
- https://firebase.google.com/docs/auth/web/redirect-best-practices
- https://firebase.google.com/docs/projects/billing/firebase-pricing-plans
- https://firebase.google.com/docs/hosting/usage-quotas-pricing
- https://vite-pwa-org.netlify.app/guide/

跨分頁登出通知已實作。完整實際驗收與未測範圍請見 ACCEPTANCE.md；所有驗收用資料已清除。
