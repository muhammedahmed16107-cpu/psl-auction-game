#!/usr/bin/env python3
"""Photo collector and checker for the PSL auction game. Standard library only, Python 3.8+.

    python3 tools/collect_photos.py --contact you@example.com

It reads data/players.json and data/teams.json, looks each person up on Wikidata, Wikipedia and
Wikimedia Commons (and, with --openverse, on Openverse), and saves freely licensed photos as assets/players/<id>.jpg|png and
assets/owners/<id>.jpg|png, which the game already loads. It changes no game code.

--import takes pictures you have permission to use (for example from the PSL, PCB or a franchise), listed
in a copy of assets/needed-photos.csv. The tool does not scrape those sites.

A photo is installed only when the identity is established from written records (name, cricketer or
franchise link, birth year). Faces are never compared. Anything doubtful goes to assets/_review/ for you
to accept or reject, and anything not found stays missing."""
import argparse, csv, hashlib, html, json, os, pathlib, re, sys, time, unicodedata
import urllib.error, urllib.parse, urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import verify

ROOT = pathlib.Path(verify.ROOT)
FOLDER = {"player": "players", "owner": "owners"}
GAME_EXTS = ("jpg", "png")                  # the formats the game looks for in both folders
THIS_YEAR = time.localtime().tm_year
CRICKETER, HUMAN, PAKISTAN = "Q12299841", "Q5", "Q843"
OPENVERSE_PAUSE = 3.5                       # Openverse allows about 20 requests a minute and 200 a day without a key
PAUSE = 0.5                                 # seconds between requests: about 120 a minute, under Wikimedia's limit
ALIASES = {"agha-salman": ["Salman Ali Agha"], "jimmy-neesham": ["James Neesham"], "mujeeb-ur-rahman": ["Mujeeb Zadran"],
           "irfan-khan-niazi": ["Irfan Khan"], "mohammad-wasim-jr": ["Mohammad Wasim"], "rilee-rossouw": ["Rilee Russouw"],
           "haseeb-ullah": ["Haseebullah"], "haseebullah-khan": ["Haseebullah"], "omair-yousuf": ["Omair Bin Yousuf"],
           "phil-salt": ["Philip Salt"]}


class NetworkError(Exception):
    pass


# ---------------------------------------------------------------- network

AGENT = "PSLPhotoCollector/1.0 (personal fan game)"
_last = [0.0]


def http_get(url):
    """One polite request with retries. The only function that touches the network."""
    for attempt in range(4):
        time.sleep(max(0.0, _last[0] + PAUSE - time.time()))
        _last[0] = time.time()
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": AGENT}), timeout=30) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504) or attempt == 3:
                raise NetworkError(f"HTTP {e.code} from {urllib.parse.urlsplit(url).netloc}")
            retry = e.headers.get("Retry-After", "")
            time.sleep(min(120, int(retry) if retry.isdigit() else 10 * (attempt + 1)))
        except Exception as e:
            if attempt == 3:
                raise NetworkError(f"cannot reach {urllib.parse.urlsplit(url).netloc}: {getattr(e, 'reason', e)}")
            time.sleep(3 * (attempt + 1))


def api(host, **params):
    params.update(format="json", maxlag=5)
    for attempt in range(4):
        j = json.loads(http_get(f"https://{host}/w/api.php?{urllib.parse.urlencode(params)}"))
        code = j.get("error", {}).get("code")
        if not code:
            return j
        if code not in ("maxlag", "ratelimited") or attempt == 3:
            raise NetworkError(f"{host} answered: {code}")
        time.sleep(10)


def wiki_pages(host, **params):
    params.setdefault("action", "query")
    return list(api(host, **params).get("query", {}).get("pages", {}).values())


# ---------------------------------------------------------------- the people

def people():
    """Everyone the game shows, taken from the game's own data."""
    out = []
    for p in verify.load("players.json"):
        out.append({"kind": "player", "id": p["id"], "name": p["name"], "born": p.get("born"), "country": p.get("country"),
                    "wiki": p.get("wiki"), "aliases": ALIASES.get(p["id"], []) + p.get("aka", [])})
    for t in verify.load("teams.json"):
        o = t["owner"]
        out.append({"kind": "owner", "id": t["id"], "name": o["name"], "born": None, "country": None, "wiki": o.get("wiki"),
                    "aliases": [], "links": [x for x in (t["name"], o.get("company")) if x]})
    return out


def norm(s):
    s = unicodedata.normalize("NFD", re.sub(r"\s*\(.*?\)\s*$", "", s))
    s = "".join(c for c in s if not unicodedata.combining(c)).lower().replace("muhammad", "mohammad")
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


# ---------------------------------------------------------------- finding the right person

def candidates(person):
    """Wikidata items that might be this person, each with its Wikipedia article if it has one."""
    name = person["wiki"] or person["name"]
    titles = [name] if person["wiki"] else [name] + ([name + " (cricketer)"] if person["kind"] == "player" else []) + person["aliases"]
    props = dict(prop="pageprops|pageimages|extracts", piprop="name", pilicense="free", exintro=1, explaintext=1, exlimit="max", redirects=1)
    pages = wiki_pages("en.wikipedia.org", titles="|".join(titles), **props)
    if not person["wiki"]:
        hint = "cricketer" if person["kind"] == "player" else person["links"][0]
        pages += wiki_pages("en.wikipedia.org", generator="search", gsrsearch=f'"{person["name"]}" {hint}', gsrlimit=6, **props)
    found = {}
    for page in pages:
        qid = page.get("pageprops", {}).get("wikibase_item")
        if qid and "disambiguation" not in page.get("pageprops", {}):
            found.setdefault(qid, page)
    if not person["wiki"]:                       # people without an English article
        for term in [person["name"]] + person["aliases"]:
            for hit in api("www.wikidata.org", action="wbsearchentities", search=term, language="en", type="item", limit=10).get("search", []):
                found.setdefault(hit["id"], {})
    if not found:
        return []
    ids = list(found)[:50]
    ents = api("www.wikidata.org", action="wbgetentities", ids="|".join(ids), props="claims|labels|aliases|descriptions", languages="en").get("entities", {})
    return [(q, ents[q], found[q]) for q in ids if q in ents]


def values(entity, prop):
    """Claim values, preferred rank first, deprecated ones ignored."""
    claims = [c for c in entity.get("claims", {}).get(prop, []) if c.get("rank") != "deprecated" and "datavalue" in c.get("mainsnak", {})]
    claims.sort(key=lambda c: c.get("rank") != "preferred")
    return [c["mainsnak"]["datavalue"]["value"] for c in claims]


def item_ids(entity, prop):
    return [v.get("id") for v in values(entity, prop) if isinstance(v, dict)]


def judge(person, entity, page):
    """('yes' | 'maybe' | 'no', reason) for one candidate."""
    if HUMAN not in item_ids(entity, "P31"):
        return "no", "not a person"
    names = [entity.get("labels", {}).get("en", {}).get("value", ""), page.get("title", "")]
    names += [a["value"] for a in entity.get("aliases", {}).get("en", [])]
    wanted = {norm(n) for n in [person["name"]] + person["aliases"]}
    if not person["wiki"] and not wanted & {norm(n) for n in names if n}:
        return "no", "different name"
    years = [int(v["time"][1:5]) for v in values(entity, "P569") if v.get("precision", 9) >= 9]
    year = years[0] if years else None
    if year and year > THIS_YEAR - 18:
        return "no", "may be under 18"
    if person["kind"] == "owner":
        text = entity.get("descriptions", {}).get("en", {}).get("value", "") + " " + page.get("extract", "")
        for link in person["links"]:
            if re.search(r"\b" + re.escape(link) + r"\b", text, re.I):
                return "yes", f"record mentions {link}"
        return "no", "nothing links this person to " + " or ".join(person["links"])
    about = entity.get("descriptions", {}).get("en", {}).get("value", "")
    if CRICKETER not in item_ids(entity, "P106") and "cricketer" not in about.lower():
        return "no", "not recorded as a cricketer"
    if year and person["born"]:
        if abs(year - person["born"]) > 2:
            return "no", f"born {year}, game data says {person['born']}"
        return "yes", f"cricketer, born {year}"
    if person["country"] == "PAK" and PAKISTAN in item_ids(entity, "P27"):
        return "yes", "Pakistani cricketer (no birth year to compare)"
    return "maybe", "cricketer with this name, but no birth year or nationality to confirm which one"


def identify(person):
    """Returns (status, reason, qid, entity, page). status is 'yes', 'maybe' or 'no'."""
    judged = [(judge(person, e, pg), q, e, pg) for q, e, pg in candidates(person)]
    sure = [x for x in judged if x[0][0] == "yes"]
    doubtful = [x for x in judged if x[0][0] == "maybe"]
    if len(sure) == 1:
        (status, why), q, e, pg = sure[0]
        return status, why, q, e, pg
    if len(sure) > 1:
        return "no", "more than one person matches: " + ", ".join(x[1] for x in sure) + ' (add "wiki" for this entry in the data)', None, None, None
    if len(doubtful) == 1:
        (status, why), q, e, pg = doubtful[0]
        return status, why, q, e, pg
    reasons = sorted({x[0][1] for x in judged if x[0][1] not in ("not a person", "different name")})
    return "no", "; ".join(reasons) or "no matching person found", None, None, None


# ---------------------------------------------------------------- pictures

FREE = re.compile(r"^(cc0|public domain|pd\b|cc[ -]by(-sa)?([ -][\d.]+)?|gfdl|attribution|ogl|gpl)", re.I)


def file_info(filename):
    """Licence, credit and a 500px copy of a Commons file, or a string saying why it cannot be used."""
    pages = wiki_pages("commons.wikimedia.org", titles="File:" + filename, prop="imageinfo", iiprop="url|extmetadata|mime", iiurlwidth=500)
    info = (pages[0].get("imageinfo") or [None])[0] if pages else None
    if not info:
        return "file is not on Wikimedia Commons"
    meta = info.get("extmetadata", {})
    text = lambda k: html.unescape(re.sub(r"<[^>]*>", "", str(meta.get(k, {}).get("value", "")))).strip()
    licence = text("LicenseShortName")
    if not FREE.match(licence) or re.search(r"\b(nc|nd)\b", licence, re.I):
        return f"licence does not allow reuse ({licence or 'none stated'})"
    return {"file": filename, "url": info.get("thumburl") or info["url"], "page": info.get("descriptionurl", ""),
            "licence": licence, "licence_url": text("LicenseUrl"), "credit": text("Artist") or "Wikimedia Commons"}


def find_picture(qid, entity, page):
    """Returns (info, trusted, reason). trusted=False means a person must look before it is used."""
    named = [v for v in values(entity, "P18") if isinstance(v, str)]
    if page.get("pageimage"):
        named.append(page["pageimage"].replace("_", " "))
    why = "no freely licensed portrait is linked to this person"
    for filename in dict.fromkeys(named):
        info = file_info(filename)
        if isinstance(info, dict):
            group = re.search(r"( and | with |&|\bteam\b|\bsquad\b|\bgroup\b)", filename, re.I)
            return info, not group, "file name suggests more than one person is in it" if group else ""
        why = info
    # Pictures that only say they "depict" this person are often group or action shots.
    for hit in wiki_pages("commons.wikimedia.org", generator="search", gsrsearch=f"haswbstatement:P180={qid}", gsrnamespace=6, gsrlimit=3):
        info = file_info(hit["title"].split(":", 1)[1])
        if isinstance(info, dict):
            return info, False, "tagged as showing this person, but it is not their chosen portrait"
    return None, False, why


# ---------------------------------------------------------------- files and records

def manifest_path():
    return ROOT / "assets" / "photo-manifest.json"


def load_manifest():
    try:
        return json.loads(manifest_path().read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {}


def save_manifest(m):
    manifest_path().write_text(json.dumps(m, indent=1, ensure_ascii=False), encoding="utf-8")


def installed(person):
    """The photo file the game would load for this person, or None."""
    for ext in GAME_EXTS:
        path = ROOT / "assets" / FOLDER[person["kind"]] / f"{person['id']}.{ext}"
        if path.is_file() and verify.image_type(path.read_bytes()) in GAME_EXTS:
            return path
    return None


def review_file(person):
    hits = list((ROOT / "assets" / "_review").glob(f"{person['kind']}-{person['id']}.*"))
    return hits[0] if hits else None


def rel(path):
    return path.relative_to(ROOT).as_posix()


def key_of(person):
    return person["kind"] + ":" + person["id"]


def holders(digest, but):
    """Who else already has exactly this picture."""
    out = []
    for person in people():
        if key_of(person) != but:
            path = installed(person)
            if path and hashlib.sha256(path.read_bytes()).hexdigest() == digest:
                out.append(person)
    return out


def collect(person, manifest):
    key = key_of(person)
    old = manifest.get(key, {})
    have = installed(person)
    if have:
        if old.get("status") != "saved" or old.get("path") != rel(have):
            manifest[key] = {"status": "yours", "path": rel(have), "why": "file you added; the tool has not checked who is in it"}
        return
    status, why, qid, entity, page = identify(person)
    if status == "no":
        manifest[key] = {"status": "missing", "why": why}
        return
    info, trusted, doubt = find_picture(qid, entity, page)
    if not info:
        manifest[key] = {"status": "missing", "why": doubt, "wikidata": qid}
        return
    if info["url"] in old.get("rejected", []):
        manifest[key] = {"status": "missing", "why": "you rejected the only picture found", "rejected": old["rejected"]}
        return
    data = http_get(info["url"])
    kind = verify.image_type(data)
    if kind not in GAME_EXTS:
        manifest[key] = {"status": "missing", "why": "downloaded file was not a complete JPEG or PNG", "wikidata": qid}
        return
    record = dict(info, wikidata=qid, identity=why, rejected=old.get("rejected", []))
    same = holders(hashlib.sha256(data).hexdigest(), key)
    if same:
        trusted, doubt = False, "same picture as " + ", ".join(p["name"] for p in same)
    if status == "maybe":
        trusted, doubt = False, why
    folder = ROOT / "assets" / (FOLDER[person["kind"]] if trusted else "_review")
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / (f"{person['id']}.{kind}" if trusted else f"{person['kind']}-{person['id']}.{kind}")
    path.write_bytes(data)
    manifest[key] = dict(record, status="saved" if trusted else "review", path=rel(path), why="" if trusted else doubt)


def approve(person, manifest):
    key, path = key_of(person), review_file(person)
    if not path:
        return f"{key}: nothing is waiting for review"
    same = holders(hashlib.sha256(path.read_bytes()).hexdigest(), key)
    if same:
        return f"{key}: not approved, the same picture is already used for " + ", ".join(p["name"] for p in same)
    target = ROOT / "assets" / FOLDER[person["kind"]] / (person["id"] + path.suffix)
    target.parent.mkdir(parents=True, exist_ok=True)
    path.replace(target)
    manifest.setdefault(key, {}).update(status="saved", path=rel(target), why="", identity="approved by you")
    return f"{key}: approved"


def reject(person, manifest):
    key = key_of(person)
    path = review_file(person) or installed(person)
    if not path:
        return f"{key}: there is no picture to reject"
    old = manifest.get(key, {})
    path.unlink()
    manifest[key] = {"status": "missing", "why": "you rejected the picture", "rejected": old.get("rejected", []) + ([old["url"]] if old.get("url") else [])}
    return f"{key}: rejected and removed"


# ---------------------------------------------------------------- second source: Openverse (review only)

def openverse(person, manifest):
    """Openly licensed pictures from Flickr and others. Their titles and tags are typed by uploaders, so a
    person must approve every one; nothing from here is installed automatically."""
    key = key_of(person)
    if installed(person) or review_file(person):
        return
    old = manifest.get(key, {})
    time.sleep(OPENVERSE_PAUSE)
    query = urllib.parse.urlencode({"q": f'"{person["name"]}"', "license": "cc0,pdm,by,by-sa", "page_size": 20})
    for hit in json.loads(http_get("https://api.openverse.org/v1/images/?" + query)).get("results", []):
        words = [hit.get("title") or ""] + [t.get("name", "") for t in hit.get("tags") or []]
        text = " " + " ".join(norm(w) for w in words) + " "
        context = ["cricket", "cricketer"] if person["kind"] == "player" else person["links"]
        if not any(f" {norm(n)} " in text for n in [person["name"]] + person["aliases"]) or not any(f" {norm(c)} " in text for c in context):
            continue
        if hit.get("license") not in ("cc0", "pdm", "by", "by-sa") or hit.get("url") in old.get("rejected", []):
            continue
        try:
            data = http_get(hit["url"])
        except NetworkError:
            continue
        kind = verify.image_type(data)
        if kind not in GAME_EXTS or len(data) > 8_000_000:
            continue
        folder = ROOT / "assets" / "_review"
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / f"{person['kind']}-{person['id']}.{kind}"
        path.write_bytes(data)
        licence = hit["license"] if hit["license"] in ("cc0", "pdm") else f"CC {hit['license'].upper()} {hit.get('license_version') or ''}".strip()
        manifest[key] = {"status": "review", "path": rel(path), "url": hit["url"], "page": hit.get("foreign_landing_url", ""), "licence": licence,
                         "licence_url": hit.get("license_url", ""), "credit": hit.get("creator") or "unknown",
                         "why": "found through Openverse by its title or tags; check the face and that only one person is shown",
                         "rejected": old.get("rejected", [])}
        return


# ---------------------------------------------------------------- pictures you have permission to use

def import_sheet(sheet, manifest, by_key):
    """Each row needs: image (https address or file beside the sheet), source_page and permission."""
    sheet = pathlib.Path(sheet)
    done = []
    with open(sheet, newline="", encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            row = {k: (v or "").strip() for k, v in row.items() if k}
            image, key = row.get("image", ""), f"{row.get('kind')}:{row.get('id')}"
            if not image:
                continue
            person = by_key.get(key)
            if not person:
                done.append(f"{key}: unknown person")
                continue
            if not row.get("source_page") or not row.get("permission"):
                done.append(f"{key}: skipped, fill in both source_page and permission")
                continue
            if installed(person):
                done.append(f"{key}: already has a photo (use --reject {key} first)")
                continue
            try:
                data = http_get(image) if image.startswith("https://") else (sheet.parent / image).read_bytes()
            except (NetworkError, OSError) as err:
                done.append(f"{key}: could not read the picture ({err})")
                continue
            kind = verify.image_type(data)
            if kind not in GAME_EXTS:
                done.append(f"{key}: not a complete JPEG or PNG picture")
                continue
            same = holders(hashlib.sha256(data).hexdigest(), key)
            if same:
                done.append(f"{key}: same picture as " + ", ".join(p["name"] for p in same))
                continue
            path = ROOT / "assets" / FOLDER[person["kind"]] / f"{person['id']}.{kind}"
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            manifest[key] = {"status": "imported", "path": rel(path), "page": row["source_page"], "credit": row.get("credit", ""),
                             "licence": row["permission"], "identity": "identity and permission confirmed by you", "why": ""}
            done.append(f"{key}: imported")
    return done


# ---------------------------------------------------------------- reports

def report(manifest):
    """Writes the text, CSV, HTML and credits files from what is actually on disk."""
    everyone, rows = people(), []
    for person in everyone:
        rec = manifest.get(key_of(person), {})
        path = installed(person)
        if path:
            state = rec["status"] if rec.get("status") in ("saved", "imported") else "yours"
        elif review_file(person):
            state, path = "review", review_file(person)
        else:
            state = "error" if rec.get("status") == "error" else "missing"
        why = rec.get("why") or ("" if path else "not collected yet")
        rows.append((person, state, rel(path) if path else "", why, rec))

    lines, totals = [], {}
    for kind, title in (("player", "Players"), ("owner", "Owners")):
        group = [r for r in rows if r[0]["kind"] == kind]
        count = lambda *s: sum(r[1] in s for r in group)
        totals[kind] = (count("saved", "imported", "yours"), len(group))
        lines += [f"{title} with a photo file installed: {count('saved', 'imported', 'yours')} of {len(group)}"
                  f" (matched by the tool {count('saved')}, added by you {count('imported', 'yours')})",
                  f"  waiting for your review: {count('review')}   missing: {count('missing')}   network errors: {count('error')}"]
    for title, states in (("WAITING FOR REVIEW", ("review",)), ("MISSING", ("missing", "error"))):
        lines += ["", title] + [f"  {r[0]['kind']}:{r[0]['id']}  {r[0]['name']}  -  {r[3]}" for r in rows if r[1] in states]
    assets = ROOT / "assets"
    with open(assets / "needed-photos.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["kind", "id", "name", "image", "source_page", "permission", "credit", "search_link"])
        for person, state, *_ in rows:
            if state in ("missing", "error"):
                terms = person["name"] + (" cricketer PSL" if person["kind"] == "player" else " " + person["links"][0])
                w.writerow([person["kind"], person["id"], person["name"], "", "", "", "", "https://www.google.com/search?" + urllib.parse.urlencode({"q": terms})])
    (assets / "PHOTO_REPORT.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")

    with open(assets / "PHOTO_REPORT.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["kind", "id", "name", "result", "file", "reason or evidence", "licence", "credit", "source page", "wikidata"])
        for person, state, path, why, rec in rows:
            w.writerow([person["kind"], person["id"], person["name"], state, path, why or rec.get("identity", ""),
                        rec.get("licence", ""), rec.get("credit", ""), rec.get("page", ""), rec.get("wikidata", "")])

    e = lambda s: html.escape(str(s), quote=True)
    link = lambda url, label: f'<a href="{e(url)}">{e(label)}</a>' if str(url).startswith("https://") else ""
    cards = []
    for person, state, path, why, rec in sorted(rows, key=lambda r: ["review", "saved", "imported", "yours", "error", "missing"].index(r[1])):
        img = f'<img src="{e(urllib.parse.quote(os.path.relpath(ROOT / path, assets).replace(os.sep, "/")))}" data-state="{state}" alt="">' if path else "<i>no photo</i>"
        how = ""
        if state == "review":
            how = f"<code>--approve {e(key_of(person))}</code><br><code>--reject {e(key_of(person))}</code>"
        cards.append(f'<div class="{state}">{img}<b>{e(person["name"])}</b><small>{e(person["kind"])} · {state}</small>'
                     f'<small>{e(why or rec.get("identity", ""))}</small><small>{link(rec.get("page", ""), "source")} {e(rec.get("licence", ""))}</small>{how}</div>')
    (assets / "PHOTO_REPORT.html").write_text(
        '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Photo report</title>'
        '<style>body{font:14px system-ui;margin:16px}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}'
        'div{border:1px solid #ccc;border-radius:8px;padding:8px;overflow-wrap:anywhere}img,i{display:block;width:100%;height:200px;object-fit:contain;background:#eee}'
        'small,b{display:block}.review{border-color:#c80;background:#fff8e6}#load{font-weight:700;font-size:16px}</style>'
        f'<h1>Photo report</h1><pre>{e(chr(10).join(lines[:4]))}</pre><p id="load">Testing images…</p>'
        '<p>Look through every face before you publish. The tool matches written records, not faces.</p>'
        f'<main>{"".join(cards)}</main>'
        '<script>addEventListener("load",()=>{const a=[...document.images],bad=a.filter(i=>!i.naturalWidth);'
        'bad.forEach(i=>i.style.outline="4px solid red");document.getElementById("load").textContent='
        '"Load test in this browser: "+(a.length-bad.length)+" of "+a.length+" image files loaded"+(bad.length?" (failures outlined in red)":"")})</script>',
        encoding="utf-8")

    credits = [r for r in rows if r[1] in ("saved", "imported") and r[4].get("page")]
    (assets / "CREDITS.html").write_text(
        '<!doctype html><meta charset="utf-8"><title>Photo credits</title><h1>Photo credits</h1>'
        '<p>Photographs used in this game.</p><ul>'
        + "".join(f'<li>{e(r[0]["name"])}: {e(r[4].get("credit", ""))}, {link(r[4].get("licence_url"), r[4].get("licence")) or e(r[4].get("licence", ""))}, '
                  f'{link(r[4]["page"], "source")}</li>' for r in credits) + "</ul>", encoding="utf-8")
    return lines, totals


# ---------------------------------------------------------------- command line

def main(argv=None):
    global AGENT
    ap = argparse.ArgumentParser(description="Collect and check photos for the PSL auction game.")
    ap.add_argument("--contact", help="your email or web address; Wikimedia asks automated tools to include one")
    ap.add_argument("--only", nargs="+", metavar="ID", help="only these, e.g. babar-azam or owner:kk")
    ap.add_argument("--owners-only", action="store_true")
    ap.add_argument("--openverse", action="store_true", help="also search Openverse for people still missing (results need your approval)")
    ap.add_argument("--import", dest="sheet", metavar="CSV", help="install pictures you have permission to use")
    ap.add_argument("--limit", type=int, help="stop after this many lookups (for a trial run)")
    ap.add_argument("--approve", nargs="+", metavar="KIND:ID", help="install pictures you checked in assets/_review")
    ap.add_argument("--reject", nargs="+", metavar="KIND:ID", help="remove a wrong picture and do not fetch it again")
    ap.add_argument("--report-only", action="store_true", help="rebuild the reports without using the internet")
    a = ap.parse_args(argv)

    everyone = people()
    by_key = {key_of(p): p for p in everyone}
    manifest = load_manifest()
    if a.contact:
        AGENT = f"PSLPhotoCollector/1.0 (personal fan game; {a.contact}) Python-urllib"
    if a.sheet:
        print("\n".join(import_sheet(a.sheet, manifest, by_key)) or "No rows had an image filled in.")
    elif a.approve or a.reject:
        for keys, action in ((a.approve or [], approve), (a.reject or [], reject)):
            for k in keys:
                print(action(by_key[k], manifest) if k in by_key else f"{k}: unknown, use player:<id> or owner:<team id>")
    elif not a.report_only:
        if not a.contact:
            ap.error("--contact is required, for example --contact you@example.com (sent only to Wikimedia)")
        todo = [p for p in everyone if (not a.owners_only or p["kind"] == "owner") and (not a.only or p["id"] in a.only or key_of(p) in a.only)]
        todo.sort(key=lambda p: p["kind"] != "owner")
        looked = failures = 0
        for n, person in enumerate(todo, 1):
            if installed(person):
                collect(person, manifest)
                print(f"[{n}/{len(todo)}] {person['name']}: already have a file", flush=True)
                continue
            if a.limit is not None and looked >= a.limit:
                break
            looked += 1
            try:
                collect(person, manifest)
                if a.openverse:
                    openverse(person, manifest)
                failures = 0
            except (NetworkError, ValueError, KeyError) as err:
                manifest[key_of(person)] = dict(manifest.get(key_of(person), {}), status="error", why=str(err))
                failures += 1
            rec = manifest[key_of(person)]
            print(f"[{n}/{len(todo)}] {person['name']}: {rec['status']} {rec.get('why', '')}".rstrip(), flush=True)
            save_manifest(manifest)
            if failures >= 5:
                print("\nFive failures in a row, so stopping. Check your connection, then run the same command again.")
                break
    save_manifest(manifest)
    lines, _ = report(manifest)
    print("\n" + "\n".join(lines[:4]))
    print("Open assets/PHOTO_REPORT.html in your browser to check every picture and run the load test.")


if __name__ == "__main__":
    main()
