# OTT 消費爭議分析資料庫

蒐集、分析我國網際網路視聽服務（OTT）近三年消費爭議，並提供案例挑選、處理流程整理與申訴機制強化建議。

## 網站內容

| 頁面 | 用途 |
|---|---|
| 總覽 | 主要數字、趨勢與發現 |
| 統計分析 | 分年、分月、類型、平台、處理階段；可匯入機關資料產生縣市與年齡統計 |
| 案例流程 | 已整理案例的時間軸與缺口；自動爬取的候選池；挑選並匯出調查表 |
| 官方統計 | 行政院消保會逐月、逐縣市申訴件數（官方無 OTT 類別，僅供背景對照） |
| 流程與建議 | 現行與建議流程、12 項強化建議及案例佐證 |
| 資料說明 | 來源、定義、限制與抓取涵蓋範圍 |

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

1. 在「候選池」挑選並匯出調查表，查證後填寫。
2. 依既有格式加入 `docs/data/cases.json`。A、B 級至少需 3 個處理步驟及明確結果。
3. 執行 `python -m unittest discover -s tests` 檢核。

## 本機預覽

```bash
python -m http.server 8000 -d docs
```

## 使用限制

評論與論壇內容為當事人自發陳述，未經雙方查證，不代表對業者違法之認定。爭議類型與流程線索為自動判別，正式引用前應抽樣複核。
