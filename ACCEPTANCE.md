# PromptKeep 最終交付與驗收

日期：2026-11-27。正式網址：https://promptkeep-f16cc.firebaseapp.com/ 。備用：https://promptkeep-f16cc.web.app/ 。

產品已正式部署。React / TypeScript / Vite / Tailwind CSS / Firebase Auth / Firestore / Firebase Hosting / PWA 均採規格指定架構。正式分享網域與 authDomain 同源。

## 自動化檢查

- 核心測試 13 PASS、0 FAIL；Firestore Emulator 整合測試 8 PASS、0 FAIL，共 21 項。
- TypeScript 與 Vite build PASS；部署 rules、索引與 Hosting PASS。
- 正式環境 6 項資源／未登入拒絕檢查 PASS。
- production dependencies 稽核：0 vulnerabilities。

## 規格逐項驗收

| ID | 狀態 | 實際驗證範圍 |
|---|---|---|
| A01 | PASS | Google 實際登入、重新整理保留登入、目前分頁登出即清空私人 UI，重開維持登出 |
| A02 | PASS | Emulator 未登入讀寫拒絕；正式 REST GET/PATCH 都是 403 |
| A03 | PASS | Emulator 的 A/B UID 跨帳號讀寫刪除拒絕，owner 操作正常 |
| D01 | PASS | 正式 UI 儲存 13,000 字元中文/emoji/Markdown，重讀及剪貼簿逐字比對相等 |
| D02 | PASS | 正式 UI 編輯、剪貼簿覆蓋與手動貼上覆蓋，另一分頁讀回新版；保留標題及計數。建立時間由 Emulator 核對 |
| D03 | PASS | 實際剪貼簿預覽、空白阻擋、取消後原模板不變、手動貼上通過；實際拒絕讀取權限未強制測試 |
| D04 | PASS | 取消刪除仍存在；經使用者確認後刪除驗收用指令，兩分頁回到空清單 |
| D05 | PASS | 空標題 UI 阻擋；單元與 Emulator 驗證空白、120 字元、800 KiB UTF-8 與錯誤 schema |
| T01 | PASS | 正式 Clipboard 實際逐字比對 13,000 字元相等，不加入管理標題，成功才記錄使用次數 |
| T02 | PASS | 正式表單 trim／同名去重、必填按鈕狀態與空標記原樣保留 |
| T03 | PASS | 多行、首尾空白、$&、$1、括號、__proto__ 與 emoji 的正式 Clipboard 結果正確，無遞迴替換 |
| T04 | PASS | 單元驗證複製失敗不計數、統計失敗獨立結果且不重試；正式瀏覽器未強制製造網路及寫入權限故障 |
| S01 | PASS | 單元完整排序邊界，Emulator 並行 increment 最終為2；正式 UI 成功複製兩次後計數為2 |
| S02 | PASS | 正式兩分頁收到編輯、覆蓋、計數、刪除；Emulator 兩個獨立 SDK session 驗證完整 CRUD 即時同步 |
| S03 | PASS | 目前分頁登出清除、複製中帳號改變不更新舊統計；補上跨分頁登出通知並以真實 BroadcastChannel 自動測試驗證。不同 Google 帳號的實際 UI 切換未測 |
| U01 | PASS | Chrome 桌面與360px登入／已登入卡片頁，scrollWidth=innerWidth=360，操作按鈕可達 |
| U02 | PASS | 正式 UI 長文編輯、參數表單與展開預覽可操作；未儲存離開出現 confirm，草稿未寫入雲端 |
| P01 | PASS | 正式 HTTPS、重新整理、security headers、auth handler 未被 SPA 覆蓋；最新版主 JS index-C-VCpd90.js 已於瀏覽器載入且無 error/warn |
| P02 | PASS | manifest、PNG尺寸、maskable、standalone、SW資源、Chrome安裝事件；實際點選PWA更新提示後載入新版通過 |
| P03 | NOT TESTED | Android / iOS 真機安裝、手機 redirect 登入與實機剪貼簿尚未驗證 |
| C01 | PASS | Console確認Spark每月US$0、台灣Standard單一DB、付費備份停用、安全rules已發布、無私人Firestore永久快取、無AI API |

## 修正與限制

實測發現另一個已開分頁可能保留登入畫面，已加入跨分頁登出通知。通知僅傳遞 signed-out，不包含 UID、token、指令或參數；BroadcastChannel 不可用時以立即移除的非私人事件值備援。修正後13項核心測試、型別檢查與建置通過，已重新部署並驗證新版載入；修正後的已登入雙分頁登出未再次人工重跑。

未以真機驗證 Android／iOS，也未以不同 Google 帳號實際切換 UI；資料隔離已由兩 UID Emulator 測試驗證。實際拒絕 Clipboard 權限、成功複製後統計網路失敗的 UI 未強制觸發，相關時序與不重複計數已有單元測試。

多裝置同時編輯採最後成功寫入者為準。無版本還原、離線資料操作、共享、搜尋或 AI API。Spark 免費配額用盡可能限制服務，不會自動升級。開發依賴仍有15個moderate advisory，正式執行依賴為0。

## 交付內容

完整 src、public圖示、package.json及package-lock.json、.env.example及公開Web config、firebase.json、firestore.rules、索引設定、PWA設定、README與測試程式。

證據檔：core-test-results.txt、rules-test-results.txt、deployed-check-results.txt、audit-production.txt、ui-test-results.md。

測試指令已清除，沒有留下示意指令冒充使用者資料。最後為驗證登出而停留在登入頁，重新以Google登入即可開始新增自己的第一個指令。
