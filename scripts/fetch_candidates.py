"""建立「候選案例池」：自動搜尋 PTT 與新聞，找出可能具處理流程的 OTT 消費爭議。

只保存標題、短摘錄、判別結果與原始連結，不保存全文與帳號。
候選池供人工挑選，經查證後才寫入 cases.json。
"""
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from html import unescape
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from classify_rules import VERSION, classify  # noqa: E402
from fetch_and_classify import mask  # noqa: E402

TPE = timezone(timedelta(hours=8))
PATH = Path(__file__).resolve().parent.parent / "docs" / "data" / "candidates.json"
MAX_FETCH = 3200
UA = {"User-Agent": "Mozilla/5.0 (OTT dispute research; +https://github.com/ozzie1228-rgb/ott-dispute-tracker)", "Cookie": "over18=1"}

PLATFORMS = [
    ("Netflix", r"netflix|網飛|奈飛"), ("Disney+", r"disney ?\+|disney plus|迪士尼\+|迪士尼＋|\bd\+"), ("HBO Max", r"hbo|\bmax\b"),
    ("Prime Video", r"prime video|amazon prime"), ("愛奇藝 iQIYI", r"愛奇藝|iqiyi"), ("WeTV", r"wetv|騰訊視頻"), ("LINE TV", r"line ?tv"),
    ("KKTV", r"kktv"), ("friDay影音", r"friday ?影音|friday"), ("Hami Video", r"hami"), ("MyVideo", r"my ?video"), ("LiTV", r"litv"),
    ("CATCHPLAY+", r"catch ?play"), ("巴哈姆特動畫瘋", r"動畫瘋"), ("愛爾達 ELTA.tv", r"愛爾達|elta"), ("Magic Hour／GP+", r"magic ?hour|車庫"),
    ("四季線上", r"四季線上|4gtv"), ("YouTube Premium", r"youtube premium|youtube ?家庭|yt ?(premium|家庭)"), ("CPBLTV", r"cpbl ?tv"), ("DAZN", r"dazn"),
    ("Apple TV", r"apple ?tv ?\+"), ("短劇平台", r"短劇"),
]
PLATFORMS = [(n, re.compile(p, re.I)) for n, p in PLATFORMS]
MONEY_KW = ["退費", "退款", "扣款", "退訂", "取消", "續訂", "續約", "客服", "補償", "漲價", "下架", "盜", "申訴", "爭議", "消保", "強迫", "自動"]
BRAND_KW = ["Netflix", "Disney", "Hami", "friday", "KKTV", "LINE TV", "愛奇藝", "myvideo", "LiTV", "HBO", "Prime", "愛爾達", "車庫", "catchplay", "WeTV", "YouTube", "動畫瘋"]
SEARCH = [("OTT", MONEY_KW + BRAND_KW + ["問題", "帳號", "方案", "訂閱"]),
          ("Lifeismoney", ["KKBOX", "Netflix", "Disney", "Hami", "KKTV", "friday影音", "OTT", "退訂"]),
          ("movie", ["車庫", "訂閱", "Disney", "Netflix", "退費"]), ("MobileComm", ["影音", "friday", "Netflix", "Disney", "myvideo", "hami"]),
          ("Baseball", ["Hami", "CPBLTV", "愛爾達", "DAZN"]), ("NBA", ["Hami", "愛爾達"]), ("MOD", ["Hami", "退", "Netflix", "Disney", "下架"]),
          ("KoreaDrama", ["friday", "KKTV", "訂閱", "退"]), ("Japandrama", ["KKTV", "friday", "LINE TV", "訂閱"]), ("China-Drama", ["愛奇藝", "WeTV", "會員"]),
          ("EAseries", ["Netflix", "HBO", "Disney", "訂閱"]), ("C_Chat", ["動畫瘋 會員", "動畫瘋 退", "愛奇藝"]), ("Olympics_ISG", ["Hami", "愛爾達"]),
          ("FORMULA1", ["愛爾達", "Hami"]), ("Badminton", ["愛爾達", "Hami"]), ("creditcard", ["Netflix", "Disney", "爭議款"]), ("ask", ["Netflix", "訂閱"])]
NEWS_Q = ["OTT 消費爭議", "串流 自動續約 消保官", "影音平台 退費 爭議", "Netflix 扣款 民眾", "Disney+ 退費", "Hami Video 退費", "friDay影音 扣款",
          "車庫娛樂 消保", "愛奇藝 退費 消費者", "串流平台 下架 退費", "串流 漲價 消費者 台灣", "影音訂閱 取消 消保處", "愛爾達 退費", "CATCHPLAY 補償", "短劇 扣款 消保"]
SKIP_TITLE = re.compile(r"\[新聞\]|雷\)|雷）|\bEP\d|片單|影評|收視|首播|獨播|預告|卡司|公告|徵求|交易|合購|徵|\[Live\]|\[LIVE\]|贈送|抽獎|\[情報\].*(優惠|特價|方案)")
TW_HINT = re.compile(r"台灣|臺灣|消保|民眾|元|新台幣|NCC|數發部|中華電|遠傳|台灣大|法務局|台北|臺北|高雄|台中|臺中")
FOREIGN = re.compile(r"美加|歐美|華納|併購|華爾街|美股|巨頭|羅馬|外國|法院裁定|法院認證|星馬|香港|美國|義大利|韓國|南韓|日本|歐盟|大陸|中國網友|德國|澳洲|FTC|印度")

ANS = re.compile(r"(客服|業者|官方|平台|專員|小編|公司|銀行|法務).{0,14}(說|回|表示|告知|答|稱|建議|同意|拒絕|願意|幫|處理)|罐頭")
DONE = re.compile(r"(退費|退款|退訂|取消|解決|補償|處理|刷退|退還|恢復).{0,5}(成功|完成|完畢|了)|(成功|終於|已經|已).{0,6}(退費|退款|退還|刷退|取消|解決|恢復|補)|(不能|不給|不予|拒絕|無法|不會|堅決不).{0,3}(退費|退款|退)|調解不成立|放棄|自認倒楣|只能認了")
AMT = re.compile(r"\d[\d,]*\s*(元|塊|圓|NT)|NT\$?\s*\d|\$\s*\d{2,}")
TIME = re.compile(r"\d{1,2}/\d{1,2}|\d{1,2}月\d{1,2}|隔天|隔日|當天|昨天|今天|上週|上禮拜|天後|個月後|隔月|下個月")


def http(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=25) as r:
                return r.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            if e.code == 404 or i == tries - 1:
                raise
        except OSError:
            if i == tries - 1:
                raise
        time.sleep(2 * (i + 1))


def strip(h):
    return re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", " ", h))).strip()


def find_platforms(text):
    return [n for n, rx in PLATFORMS if rx.search(text)]


def signals(text, stage):
    s = {"起因": True, "接洽": stage != "僅反映問題", "業者回應": bool(ANS.search(text)), "結果": bool(DONE.search(text)),
         "金額": bool(AMT.search(text)), "時序": bool(TIME.search(text)), "公部門": stage == "申訴消保單位"}
    score = 2 * s["接洽"] + 2 * s["業者回應"] + 3 * s["結果"] + s["金額"] + s["時序"] + s["公部門"]
    return [k for k, v in s.items() if v], score


def ptt_search(board, kw, floor):
    out = {}
    for page in range(1, 30):
        try:
            h = http(f"https://www.ptt.cc/bbs/{board}/search?page={page}&q={urllib.parse.quote(kw)}")
        except urllib.error.HTTPError as e:
            if e.code == 404:
                break
            raise
        items = re.findall(r'<div class="title">\s*<a href="(/bbs/[^"]+/M\.(\d+)\.[^"]+\.html)">(.*?)</a>', h, re.S)
        if not items:
            break
        for href, ts, title in items:
            if int(ts) >= floor:
                out[href] = (int(ts), unescape(title).strip())
        if min(int(t) for _, t, _ in items) < floor:
            break
        time.sleep(0.25)
    return out


def ptt_article(href):
    h = http("https://www.ptt.cc" + href)
    m = re.search(r'<div id="main-content"[^>]*>(.*)', h, re.S)
    if not m:
        return ""
    b = re.split(r'<div class="push">|<span class="f2">※ (?:發信站|文章網址)', m[1])[0]
    b = re.sub(r'<div class="article-metaline.*?</div>', " ", b, flags=re.S)
    b = re.sub(r'<span class="f[26]">.*?</span>', " ", b, flags=re.S)       # 引言
    return re.sub(r"[\s-]+$", "", strip(b).split("Sent from")[0])


def excerpt(text, n=110):
    m = re.search(r"扣款|退費|退款|客服|取消|下架|漲價", text)
    i = max(0, (m.start() if m else 0) - 30)
    return ("…" if i else "") + mask(text[i:i + n]) + ("…" if len(text) > i + n else "")


def main():
    now = datetime.now(TPE)
    floor = int(datetime(now.year - 2, 1, 1, tzinfo=TPE).timestamp())
    db = json.loads(PATH.read_text(encoding="utf-8")) if PATH.exists() else {"records": [], "checked": {}}
    if db.get("rules_version") != VERSION:
        db = {"records": [], "checked": {}}
    rec, checked, status, added = {r["id"]: r for r in db["records"]}, db.get("checked", {}), {}, 0

    # ---- PTT ----
    found, err = {}, ""
    for board, kws in SEARCH:
        for kw in kws:
            try:
                for href, (ts, title) in ptt_search(board, kw, floor).items():
                    found[href] = (ts, title, board)
            except Exception as e:  # noqa: BLE001
                err = f"{board}/{kw}: {type(e).__name__} {e}"[:150]
            time.sleep(0.25)
    todo = sorted(((h, v) for h, v in found.items() if h not in checked and not SKIP_TITLE.search(v[1])), key=lambda x: -x[1][0])
    done = 0
    for href, (ts, title, board) in todo[:MAX_FETCH]:
        try:
            body = ptt_article(href)
        except Exception as e:  # noqa: BLE001
            err = f"{type(e).__name__} {e}"[:150]
            continue
        done += 1
        day = datetime.fromtimestamp(ts, TPE).strftime("%Y-%m-%d")
        checked[href] = day
        time.sleep(0.25)
        text = f"{title} {body}"
        plats = find_platforms(title) or find_platforms(body)
        c = classify(text[:3000])
        if not plats or not c["is_dispute"] or len(body) < 30 or (c["category"] == "其他消費爭議" and c["stage_reached"] == "僅反映問題"):
            continue
        sig, score = signals(text, c["stage_reached"])
        rec["ptt" + href] = {"id": "ptt" + href, "date": day, "source": "新聞" if title.startswith("[新聞]") else "PTT", "place": board, "platform": plats[0],
                             "title": title, "excerpt": excerpt(body), "category": c["category"], "stage": c["stage_reached"], "outcome": c["outcome"],
                             "signals": sig, "score": score, "url": "https://www.ptt.cc" + href}
        added += 1
    status["PTT"] = {"ok": bool(found), "found": len(found), "fetched": done, "pending": max(0, len(todo) - MAX_FETCH), "error": err}

    # ---- 新聞（Google 新聞 RSS：標題與連結） ----
    n_ok, err = 0, ""
    for q in NEWS_Q:
        try:
            root = ET.fromstring(http("https://news.google.com/rss/search?hl=zh-TW&gl=TW&ceid=TW:zh-Hant&q=" + urllib.parse.quote(f"{q} after:{now.year - 2}-01-01")))
            n_ok += 1
        except Exception as e:  # noqa: BLE001
            err = f"{type(e).__name__} {e}"[:150]
            continue
        for it in root.iter("item"):
            full, link, src = it.findtext("title", ""), it.findtext("link", ""), it.findtext("source", "")
            title = full.removesuffix(" - " + src).strip()
            d = parsedate_to_datetime(it.findtext("pubDate")).astimezone(TPE)
            key = "news:" + re.sub(r"\W+", "", title)[:40]
            c = classify(title)
            plats = find_platforms(title)
            if key in rec or d.timestamp() < floor or not c["is_dispute"] or not (plats or re.search(r"串流|OTT|影音平台|影音訂閱|影音服務|追劇", title)):
                continue
            if FOREIGN.search(title) and not TW_HINT.search(title):
                continue
            sig, score = signals(title, c["stage_reached"])
            rec[key] = {"id": key, "date": d.strftime("%Y-%m-%d"), "source": "新聞", "place": src, "platform": plats[0] if plats else "未指明", "title": title,
                        "excerpt": "", "category": c["category"], "stage": c["stage_reached"], "outcome": c["outcome"], "signals": sig, "score": score, "url": link}
            added += 1
        time.sleep(0.5)
    status["新聞"] = {"ok": n_ok > 0, "queries_ok": n_ok, "error": err}

    if not any(s["ok"] for s in status.values()):
        print("::warning::PTT 與新聞皆無法連線，保留既有候選池", status)
        return
    fl = datetime.fromtimestamp(floor, TPE).strftime("%Y-%m-%d")
    rows = sorted((r for r in rec.values() if r["date"] >= fl), key=lambda r: (-r["score"], r["date"]), reverse=False)
    PATH.write_text(json.dumps({"rules_version": VERSION, "updated_at": now.strftime("%Y-%m-%d %H:%M"), "added_last_run": added, "status": status,
                                "checked": {k: v for k, v in checked.items() if v >= fl}, "records": rows}, ensure_ascii=False, indent=0), encoding="utf-8")
    print(f"候選池 {len(rows)} 件，本次新增 {added}", status)


if __name__ == "__main__":
    main()
