"""更新行政院消保會「各縣市受理件數統計」（有線電視、電信、服務類合計）。

官網無 OTT 類別，本資料僅作背景對照。抓取失敗或加總不符時保留舊檔。
"""
import json
import re
import sys
import urllib.request
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path

PATH = Path(__file__).resolve().parent.parent / "docs" / "data" / "official_stats.json"
BASE = "https://cpc.ey.gov.tw/Page/92DDEF4A61382B97?lk=LinkSer&ca={}&sd={}"
CATS = {"有線電視": "有線電視", "電信": "電信", "服務類合計": "所有類別"}


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows, self.row, self.cell, self.opts, self.opt = [], None, None, {}, None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "tr":
            self.flush()                                # 官網部分列缺少 </tr>
            self.row = []
        elif tag in ("td", "th") and self.row is not None:
            self.end_cell()
            self.cell = ""
        elif tag == "option":
            self.opt = [a.get("value", ""), ""]

    def end_cell(self):
        if self.cell is not None and self.row is not None:
            self.row.append(re.sub(r"\s+", "", self.cell))
        self.cell = None

    def flush(self):
        self.end_cell()
        if self.row:
            self.rows.append(self.row)
        self.row = None

    def handle_endtag(self, tag):
        if tag in ("td", "th"):
            self.end_cell()
        elif tag in ("tr", "table"):
            self.flush()
        elif tag == "option" and self.opt:
            self.opts.setdefault(self.opt[1].strip(), self.opt[0])
            self.opt = None

    def handle_data(self, d):
        if self.cell is not None:
            self.cell += d
        if self.opt:
            self.opt[1] += d


def fetch(ca, sd):
    req = urllib.request.Request(BASE.format(ca, sd), headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=40) as r:
        p = Page()
        p.feed(r.read().decode("utf-8", "replace"))
        return p


def parse(rows):
    hi = next(i for i, r in enumerate(rows) if r and r[0] == "受理機關")
    months = [f"{int(m[1]) + 1911}-{int(m[2]):02d}" for c in rows[hi] if (m := re.match(r"(\d+)年(\d+)月", c))]
    data, total = {}, None
    for r in rows[hi + 1:]:
        if len(r) < len(months) + 1:
            continue
        v = [int(x) if x.isdigit() else 0 for x in r[1:len(months) + 1]]
        if r[0].startswith("總"):
            total = v
        elif r[0].endswith(("市", "縣")):
            data[r[0]] = [a + b for a, b in zip(data.get(r[0], [0] * len(months)), v)]
    if total != [sum(c) for c in zip(*data.values())]:
        raise ValueError(f"縣市加總與官方總件數不符：{total} / {[sum(c) for c in zip(*data.values())]} / {list(data)[:4]}")
    return months, data


def main():
    doc = json.loads(PATH.read_text(encoding="utf-8"))
    now = datetime.now(timezone(timedelta(hours=8)))
    halves = [(now.year, 1 if now.month <= 6 else 7)]
    y, m = halves[0]
    halves.insert(0, (y, 1) if m == 7 else (y - 1, 7))        # 重抓最近兩個半年，納入機關補登
    opts = fetch("5455", f"{y}{m:02d}").opts
    for name, label in CATS.items():
        for hy, hm in halves:
            months, data = parse(fetch(opts.get(label, ""), f"{hy}{hm:02d}").rows)
            for mo in months:
                if mo not in doc["months"] and mo <= now.strftime("%Y-%m"):
                    doc["months"].append(mo)
                    for s in doc["series"].values():
                        for arr in s.values():
                            arr.append(0)
            for city, vals in data.items():
                arr = doc["series"][name].setdefault(city, [0] * len(doc["months"]))
                for mo, v in zip(months, vals):
                    if mo in doc["months"]:
                        arr[doc["months"].index(mo)] = v
    doc["retrieved_at"] = now.strftime("%Y-%m-%d")
    PATH.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("官方統計更新完成", doc["months"][-1])


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # noqa: BLE001
        print(f"::warning::官方統計更新失敗，沿用既有資料：{type(e).__name__}: {e}")
        sys.exit(0)
