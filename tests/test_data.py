import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from classify_rules import CATEGORIES, classify  # noqa: E402

DATA = ROOT / "docs" / "data"
load = lambda n: json.loads((DATA / n).read_text(encoding="utf-8"))  # noqa: E731


class Rules(unittest.TestCase):
    def test_disputes(self):
        for text, cat in [
            ("免費試用結束沒通知就直接扣款，很誇張", "自動續訂"),
            ("完全找不到取消訂閱的按鈕，每個月還在扣錢", "取消訂閱障礙"),
            ("買錯方案要求退款，客服說不能退費", "退費機制不明確"),
            ("又漲價了，會員費越來越貴", "價格調整"),
            ("付費會員想看的劇突然下架", "內容變更下架"),
            ("已經付費了卻不能看，會員沒有生效", "其他消費爭議"),
        ]:
            r = classify(text)
            self.assertTrue(r["is_dispute"], text)
            self.assertEqual(r["category"], cat, text)

    def test_not_disputes(self):
        for text in ["字幕無法取消，看得很不舒服", "一直閃退，畫質很差", "劇情好看，推薦大家", "投影到電視會卡住", "怎麼暫停播放跟快轉？會員看不懂", "付年費後睇唔到，要求退款"]:
            self.assertFalse(classify(text)["is_dispute"], text)

    def test_stage(self):
        self.assertEqual(classify("亂扣款，已向消保官申訴")["stage_reached"], "申訴消保單位")


class Official(unittest.TestCase):
    def test_unclosed_rows(self):
        from fetch_official import Page, parse
        p = Page()
        p.feed("<table><tr><th>受理<br>機關</th><th>115年<br>01月</th><th>縣市<br>總數</th></tr><tr>"
               "<tr><td><a>臺北市</a></td><td>8</td><td>8</td><tr><td>新北市</td><td>2</td><td>2</td>"
               "<tr><td>總件數</td><td>10</td><td>10</td></tr></table>")
        self.assertEqual(parse(p.rows), (["2026-01"], {"臺北市": [8], "新北市": [2]}))


class Counting(unittest.TestCase):
    def test_rerun_is_idempotent(self):
        from fetch_and_classify import count_new
        for src in ("Google Play", "App Store"):
            rows = [{"id": "a", "date": "2026-10-04"}, {"id": "b", "date": "2026-09-01"}]
            sc, ct = {}, {}
            count_new(src, "k", rows, {}, sc, ct)
            for _ in range(3):
                count_new(src, "k", rows, {"latest": "2026-10-04"}, sc, ct)
            self.assertEqual(sum(sc["k"].values()), 2, src)
            count_new(src, "k", [{"id": "c", "date": "2026-10-04"}, *rows], {"latest": "2026-10-04"}, sc, ct)
            self.assertEqual(sum(sc["k"].values()), 3, src)


class Data(unittest.TestCase):
    def test_cases(self):
        d, recs = load("cases.json"), {r["id"] for r in load("recommendations.json")}
        cs = d["cases"]
        self.assertEqual(len({c["id"] for c in cs}), len(cs))
        self.assertGreaterEqual(sum(c["grade"] in "AB" for c in cs), 33)
        for c in cs:
            self.assertIn(c["category"], CATEGORIES, c["id"])
            self.assertTrue(d["window"][0] <= c["date"] <= d["window"][1], c["id"])
            self.assertTrue(set(c["recs"]) <= recs, c["id"])
            self.assertTrue(c["sources"] and all(s["u"].startswith("https://") for s in c["sources"]), c["id"])
            if c["grade"] in "AB":
                self.assertGreaterEqual(len(c["steps"]), 3, c["id"])
                self.assertNotEqual(c["outcome"], "處理中或未揭露", c["id"])

    def test_categories_and_events(self):
        recs = {r["id"] for r in load("recommendations.json")}
        cats = load("categories.json")
        self.assertEqual(len({c["id"] for c in cats}), len(cats))
        self.assertEqual(len({c["name"] for c in cats}), len(cats))
        for c in cats:
            self.assertTrue(c["name"] and c["keywords"] and c["name"] not in CATEGORIES)
            self.assertTrue(set(c.get("recs", [])) <= recs)
        for e in load("events.json"):
            self.assertRegex(e["date"], r"^\d{4}-\d\d-\d\d$")
            self.assertIn(e["category"], CATEGORIES)

    def test_official(self):
        o = load("official_stats.json")
        for s in o["series"].values():
            for city, v in s.items():
                self.assertEqual(len(v), len(o["months"]), city)

    def test_reviews(self):
        if not (DATA / "disputes.json").exists():
            self.skipTest("尚未抓取")
        d = load("disputes.json")
        self.assertEqual(d["total_count"], len(d["records"]))
        self.assertEqual(len({r["id"] for r in d["records"]}), len(d["records"]))
        for r in d["records"]:
            self.assertIn(r["category"], CATEGORIES)
            self.assertNotRegex(r["content"], re.compile(r"[\w.+-]+@[\w-]+\.\w+"))


if __name__ == "__main__":
    unittest.main()
