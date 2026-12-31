# OTT 消費爭議分析資料庫

蒐集、分析我國網際網路視聽服務（OTT）近三年消費爭議，並提供案例挑選、處理流程整理與申訴機制強化建議。

網站：https://ozzie1228-rgb.github.io/ott-dispute-tracker/

## 網站內容

| 頁面 | 用途 |
|---|---|
| 熱度儀表板 | 平台×月份熱度帶、平台與議題升降溫、事件預防行事曆、預防檢核 |
| 爭議資料庫 | 全文搜尋、多條件篩選、排序、挑選、登錄事件、匯出；查詢條件可存成連結分享 |
| 案例流程 | 已整理案例的處理經過、待改進之處與建議 |
| 交叉分析 | 任選兩個項目交叉統計，可匯入機關案件一併分析 |
| 平台檔案 | 單一平台的趨勢、類型、案例與待注意事件 |
| 報告產出 | 依範圍與章節產生分析稿，可複製或下載為 Word |
| 類別管理 | 新增、編輯自訂爭議類別 |
| 官方統計、流程與建議、資料說明 | 背景統計、制度建議、來源與限制 |

## 可自行維護的設定

- `docs/data/categories.json`：自訂類別。在網站「類別管理」編輯後，按「複製並前往 GitHub」貼上並提交，即對所有人生效。
- `docs/data/events.json`：事件預防行事曆。
- 挑選紀錄、自行登錄的事件與未發布的類別只存在使用者的瀏覽器，可在「資料說明」匯出備份。

熱度判定：觀察期間達 4 件以上且為常態值 1.5 倍以上為「升溫」；3 件以上且 1.15 倍以上為「留意」。常態值為前 12 個月換算成同天數的平均件數。App Store 僅提供近期評論，不列入熱度計算。

## 自動更新

`.github/workflows/update_data.yml` 每日 06:23（台灣時間）執行，也可在 Actions 頁面手動執行。

| 腳本 | 來源 | 輸出 |
|---|---|---|
| `scripts/fetch_and_classify.py` | Google Play、App Store（17 個平台） | `disputes.json`、`disputes.csv` |
| `scripts/fetch_candidates.py` | PTT 17 個看板、Google 新聞 | `candidates.json` |
| `scripts/fetch_official.py` | 行政院消保會 | `official_stats.json` |

- 首次執行回溯至前年 1 月 1 日，之後只抓新資料。
- 任一來源失敗時沿用既有資料，並在「資料說明」揭露。
- `cases.json` 為人工查證內容，自動更新不會改動。

選用設定：在 Settings → Secrets and variables → Actions 新增 `GEMINI_API_KEY`，即改用 AI 判別新評論；未設定時使用 `scripts/classify_rules.py` 的規則。

## 上線

Settings → Pages → Source 選 `Deploy from a branch`，Branch 選 `main`、資料夾選 `/docs`。

## 新增已整理案例

1. 在「爭議資料庫」挑選並匯出，查證後填寫。
2. 依既有格式加入 `docs/data/cases.json`。A、B 級至少需 3 個處理步驟及明確結果。
3. 執行 `python -m unittest discover -s tests` 檢核。

## 本機預覽

```bash
python -m http.server 8000 -d docs
```

## 使用限制

評論與論壇內容為當事人自發陳述，未經雙方查證，不代表對業者違法之認定。爭議類型與流程線索為自動判別，正式引用前應抽樣複核。
