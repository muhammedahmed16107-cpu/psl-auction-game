#!/usr/bin/env python3
"""Run once on your own computer:  python3 tools/fetch_assets.py
Downloads player and owner photos (freely licensed, from Wikimedia Commons) and franchise logos
(from Wikipedia; trademarks, keep for private use) into assets/. No key or account needed.
Anything without a confident match is left out, never guessed. Safe to run again."""
import json, os, re, sys, time, unicodedata, urllib.parse, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import verify
ROOT = verify.ROOT
AGENT = {"User-Agent": "PSLAuctionGame/1.0 (personal, non-commercial)"}
ALIASES = {"agha-salman": ["Salman Ali Agha"], "jimmy-neesham": ["James Neesham"], "mujeeb-ur-rahman": ["Mujeeb Zadran"],
           "irfan-khan-niazi": ["Irfan Khan"], "mohammad-wasim-jr": ["Mohammad Wasim"], "rilee-rossouw": ["Rilee Russouw"],
           "haseeb-ullah": ["Haseebullah"], "haseebullah-khan": ["Haseebullah"], "omair-yousuf": ["Omair Bin Yousuf"], "phil-salt": ["Philip Salt"]}
PAUSE = 0.4

def get(url):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=20) as r:
                return r.read()
        except Exception:
            if attempt == 2: raise
            time.sleep(3 * (attempt + 1))

def api(host, **params):
    params.update(format="json", action="query")
    j = json.loads(get(f"https://{host}/w/api.php?{urllib.parse.urlencode(params)}"))
    if "error" in j: raise RuntimeError(j["error"].get("code"))
    time.sleep(PAUSE)
    return list(j.get("query", {}).get("pages", {}).values())

def norm(s):
    s = unicodedata.normalize("NFD", re.sub(r"\s*\(.*?\)\s*$", "", s))
    s = "".join(c for c in s if not unicodedata.combining(c)).lower().replace("muhammad", "mohammad")
    return re.sub(r"[^a-z0-9]+", " ", s).strip()

def born_year(page):
    m = re.search(r"born (?:\D{0,12})?((?:19|20)\d\d)", page.get("description", "") + " " + page.get("title", ""), re.I)
    return int(m.group(1)) if m else None

def file_info(host, title, width):
    pages = api(host, titles=title, prop="imageinfo", iiprop="url|extmetadata", iiurlwidth=width)
    info = (pages[0].get("imageinfo") or [None])[0] if pages else None
    if not info: return None
    meta = info.get("extmetadata", {})
    text = lambda k: re.sub(r"<[^>]*>", "", str(meta.get(k, {}).get("value", ""))).strip()
    return {"url": info.get("thumburl") or info["url"], "page": info.get("descriptionurl", ""),
            "credit": text("Artist"), "licence": text("LicenseShortName")}

def find_player(p):
    names = [p["wiki"]] if p.get("wiki") else [p["name"], p["name"] + " (cricketer)"] + ALIASES.get(p["id"], [])
    wanted = [norm(n) for n in [p["name"]] + ALIASES.get(p["id"], [])]
    def accept(page):
        if "cricket" not in (page.get("description", "") + page.get("title", "")).lower(): return False
        year = born_year(page)
        if year and p.get("born") and abs(year - p["born"]) > 2: return False
        return bool(p.get("wiki")) or norm(page["title"]) in wanted
    props = dict(prop="pageimages|description", piprop="name", pilicense="free", redirects=1)
    hits = [h for h in api("en.wikipedia.org", titles="|".join(names), **props) if accept(h)]
    if not hits and not p.get("wiki"):
        hits = [h for h in api("en.wikipedia.org", generator="search", gsrsearch=f'"{p["name"]}" cricketer', gsrlimit=6, **props) if accept(h)]
    if not hits: return "no matching cricketer article"
    if len(hits) > 1: return "more than one cricketer with this name"
    if (born_year(hits[0]) or 0) >= 2009: return "player may be under 18"
    if not hits[0].get("pageimage"): return "article has no free-licensed photo"
    return file_info("commons.wikimedia.org", "File:" + hits[0]["pageimage"], 500) or "file details unavailable"

def find_owner(t):
    o = t["owner"]
    if not o.get("wiki"): return "no verified source for a photo"
    pages = api("en.wikipedia.org", titles=o["wiki"], prop="pageimages|description", piprop="name", pilicense="free", redirects=1)
    page = pages[0] if pages else {}
    if not page.get("pageimage") or not re.search(o["match"], page.get("description", ""), re.I): return "no confirmed free photo"
    return file_info("commons.wikimedia.org", "File:" + page["pageimage"], 400) or "file details unavailable"

def find_logo(t):
    pages = api("en.wikipedia.org", titles=t["logoPage"], redirects=1, prop="pageimages|images", piprop="name", pilicense="any", imlimit=100)
    page = pages[0] if pages else {}
    lead = "File:" + page["pageimage"].replace("_", " ") if page.get("pageimage") else None
    for name in [lead] + [i["title"] for i in page.get("images", [])]:
        if (name and re.search(t["logoMatch"], name, re.I) and not re.search(r"kit|jersey|season|squad|stadium|map|flag", name, re.I)
                and (re.search(r"logo|crest|emblem", name, re.I) or (name == lead and re.search(r"\.(svg|png)$", name, re.I)))):
            return file_info("en.wikipedia.org", name, 330) or "file details unavailable"
    return "no logo found on the franchise article"

def fetch(folder, item, finder, credits):
    stem = os.path.join(ROOT, "assets", folder, item["id"])
    for ext in verify.EXTS:
        if os.path.isfile(f"{stem}.{ext}"):
            with open(f"{stem}.{ext}", "rb") as f:
                if verify.image_type(f.read()): return "have"
    try:
        hit = finder(item)
        if isinstance(hit, str): return hit
        data = get(hit["url"])
    except Exception as e:
        return f"download failed ({e.__class__.__name__})"
    kind = verify.image_type(data)
    if not kind: return "downloaded file was not a valid picture"
    os.makedirs(os.path.dirname(stem), exist_ok=True)
    with open(f"{stem}.{kind}", "wb") as f: f.write(data)
    credits[f"assets/{folder}/{item['id']}.{kind}"] = f"{hit['credit']} | {hit['licence']} | {hit['page']}"
    return "saved"

def main():
    credits, record = {}, os.path.join(ROOT, "assets", "credits.json")
    if os.path.isfile(record):
        with open(record, encoding="utf-8") as f: credits = json.load(f)
    players, teams = verify.load("players.json"), verify.load("teams.json")
    jobs = [("logos", t, find_logo) for t in teams] + [("owners", t, find_owner) for t in teams] + [("players", p, find_player) for p in players]
    for n, (folder, item, finder) in enumerate(jobs, 1):
        result = fetch(folder, item, finder, credits)
        print(f"[{n}/{len(jobs)}] {folder[:-1]} {item['name']}: {result}", flush=True)
        with open(record, "w", encoding="utf-8") as f: json.dump(credits, f, indent=1, ensure_ascii=False)
    lines, _ = verify.run()
    print("\n" + "\n".join(x for x in lines if x.startswith("Working")) + "\nMissing names: assets/REPORT.txt")

if __name__ == "__main__":
    main()
