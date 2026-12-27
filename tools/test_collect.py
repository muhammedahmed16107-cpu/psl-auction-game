#!/usr/bin/env python3
"""Offline test of collect_photos.py with made-up Wikimedia answers and plain test cards. Run: python3 tools/test_collect.py
It works in a temporary copy and never touches your assets folder or the internet."""
import base64, contextlib, io, json, pathlib, shutil, struct, sys, tempfile, urllib.parse, zlib

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import collect_photos as C
import verify


def card(n):                       # a small valid PNG, different for each n
    def chunk(t, d): return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    raw = b"".join(b"\x00" + bytes([n % 256, 90, 160]) * 8 for _ in range(8))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 8, 8, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")


def item(name, born=None, cricketer=True, portrait=None, nation=None, desc="cricketer"):
    snak = lambda v: {"rank": "normal", "mainsnak": {"datavalue": {"value": v}}}
    claims = {"P31": [snak({"id": "Q5"})]}
    if cricketer: claims["P106"] = [snak({"id": C.CRICKETER})]
    if born: claims["P569"] = [snak({"time": f"+{born}-01-01T00:00:00Z", "precision": 11})]
    if portrait: claims["P18"] = [snak(portrait)]
    if nation: claims["P27"] = [snak({"id": nation})]
    return {"labels": {"en": {"value": name}}, "descriptions": {"en": {"value": desc}}, "claims": claims}


ENTITIES, FILES, DEPICTS = {}, {}, {}


def add(qid, ent, filename=None, licence="CC BY-SA 4.0", picture=None):
    ENTITIES[qid] = ent
    if filename:
        FILES[filename] = (licence, picture if picture is not None else card(len(FILES) + 1))


OPEN = {}


def fake(url):
    u = urllib.parse.urlsplit(url)
    if u.netloc == "api.openverse.org":
        return json.dumps({"results": OPEN.get(dict(urllib.parse.parse_qsl(u.query))["q"].strip('"'), [])}).encode()
    if u.netloc == "example.org":
        return FILES[u.path[1:]][1]
    if u.netloc == "upload.wikimedia.org":
        return FILES[urllib.parse.unquote(u.path[1:])][1]
    q = dict(urllib.parse.parse_qsl(u.query))
    out = {}
    if q["action"] == "wbsearchentities":
        out = {"search": [{"id": i} for i, e in ENTITIES.items() if e["labels"]["en"]["value"] == q["search"]]}
    elif q["action"] == "wbgetentities":
        out = {"entities": {i: ENTITIES[i] for i in q["ids"].split("|")}}
    elif q.get("generator") == "search" and u.netloc == "commons.wikimedia.org":
        hit = DEPICTS.get(q["gsrsearch"].split("=")[1])
        out = {"query": {"pages": {"1": {"title": "File:" + hit}}}} if hit else {}
    elif u.netloc == "commons.wikimedia.org":
        name = q["titles"][5:]
        if name in FILES:
            info = {"thumburl": "https://upload.wikimedia.org/" + urllib.parse.quote(name), "url": "x", "descriptionurl": "https://commons.wikimedia.org/wiki/File:x",
                    "extmetadata": {"LicenseShortName": {"value": FILES[name][0]}, "Artist": {"value": "<b>A. Tester</b>"}}}
            out = {"query": {"pages": {"1": {"imageinfo": [info]}}}}
    return json.dumps(out).encode()


failed = []


def check(name, ok, info=""):
    print("PASS" if ok else "FAIL", name, "" if ok else info)
    if not ok: failed.append(name)


with tempfile.TemporaryDirectory() as tmp:
    root = pathlib.Path(tmp)
    shutil.copytree(HERE.parent / "data", root / "data")
    for d in ("players", "owners", "logos"): (root / "assets" / d).mkdir(parents=True)
    players = json.loads((root / "data/players.json").read_text())[:10]
    for p in players: p.update(born=1995, country="PAK", aka=[]); p.pop("wiki", None)
    (root / "data/players.json").write_text(json.dumps(players))
    C.ROOT, verify.ROOT, C.http_get, C.ALIASES = root, str(root), fake, {}
    N = [p["name"] for p in players]; I = [p["id"] for p in players]

    add("Q1", item(N[0], 1995, portrait="good.jpg"), "good.jpg")
    add("Q2", item(N[1], 1960, portrait="namesake.jpg"), "namesake.jpg")                      # wrong birth year
    add("Q3", item(N[2], 1995, portrait="a.jpg"), "a.jpg"); add("Q33", item(N[2], 1996, portrait="b.jpg"), "b.jpg")
    add("Q4", item(N[3], 1995, portrait="nc.jpg"), "nc.jpg", licence="CC BY-NC 2.0")
    add("Q5x", item(N[4], 1995, portrait="good.jpg"))                                          # same picture as N[0]
    add("Q6", item(N[5], 1995)); DEPICTS["Q6"] = "action.jpg"; FILES["action.jpg"] = ("CC BY 2.0", card(60))
    add("Q7", item(N[6], None, portrait="unsure.jpg"), "unsure.jpg")                          # nothing to confirm which
    add("Q8", item(N[7], 1995, portrait="broken.jpg"), "broken.jpg", picture=b"<html>error</html>")
    add("Q9", item(N[8], 2012, portrait="child.jpg"), "child.jpg")
    owners = {t["id"]: t for t in json.loads((root / "data/teams.json").read_text())}
    add("Q10", item(owners["ms"]["owner"]["name"], cricketer=False, portrait="ms.jpg", desc="owner of Multan Sultans"), "ms.jpg")
    add("Q11", item(owners["iu"]["owner"]["name"], cricketer=False, portrait="iu.jpg", desc="Pakistani poet"), "iu.jpg")

    def run(*args):
        with contextlib.redirect_stdout(io.StringIO()):
            C.main(list(args))
        return C.load_manifest()

    m = run("--contact", "test@example.com")
    st = lambda i: m["player:" + I[i]]["status"]
    check("correct person is installed", st(0) == "saved" and (root / f"assets/players/{I[0]}.png").is_file(), m["player:" + I[0]])
    check("namesake with another birth year is refused", st(1) == "missing")
    check("two matching people are refused", st(2) == "missing" and "more than one" in m["player:" + I[2]]["why"])
    check("non-commercial licence is refused", st(3) == "missing")
    check("one picture is never installed for two people", st(4) == "review" and not (root / f"assets/players/{I[4]}.png").exists(), m["player:" + I[4]])
    check("a 'depicts' picture waits for review", st(5) == "review")
    check("unconfirmed identity waits for review", st(6) == "review")
    check("a broken download is not saved", st(7) == "missing")
    check("a possible minor is refused", st(8) == "missing")
    check("person not found stays missing", st(9) == "missing")
    check("owner tied to the franchise is installed", m["owner:ms"]["status"] == "saved", m["owner:ms"])
    check("same-named stranger is not used as an owner", m["owner:iu"]["status"] == "missing")

    m = run("--approve", "player:" + I[5])
    check("approve installs the picture", m["player:" + I[5]]["status"] == "saved" and (root / f"assets/players/{I[5]}.png").is_file())
    m = run("--approve", "player:" + I[4])
    check("approve refuses a duplicate", not (root / f"assets/players/{I[4]}.png").exists())
    m = run("--reject", "player:" + I[0]); m = run("--contact", "t@example.com", "--only", I[0])
    check("a rejected picture is not fetched again", not (root / f"assets/players/{I[0]}.png").exists(), m["player:" + I[0]])

    (root / "assets/owners/kk.png").write_bytes(card(200))
    m = run("--contact", "t@example.com", "--only", "owner:kk")
    check("your own file is kept and marked as yours", m["owner:kk"]["status"] == "yours" and (root / "assets/owners/kk.png").read_bytes() == card(200))
    text = (root / "assets/PHOTO_REPORT.txt").read_text()
    check("report counts what is on disk", "Players with a photo file installed: 1 of 10" in text and "Owners with a photo file installed: 2 of 8" in text, text[:300])
    check("reports and credits are written", all((root / "assets" / f).stat().st_size for f in ("PHOTO_REPORT.html", "PHOTO_REPORT.csv", "CREDITS.html")))
    hit = lambda title, f: [{"title": title, "tags": [], "license": "by", "license_version": "2.0", "creator": "F",
                             "url": "https://example.org/" + f, "foreign_landing_url": "https://example.org/page"}]
    FILES["ov.png"] = ("", card(90)); FILES["other.png"] = ("", card(91))
    OPEN[N[9]] = hit(N[9] + " cricket", "ov.png"); OPEN[N[1]] = hit("Some stranger at cricket", "other.png")
    C.OPENVERSE_PAUSE = 0
    m = run("--contact", "t@example.com", "--openverse", "--only", I[9], I[1])
    check("Openverse match waits for review, never auto-installed", m["player:" + I[9]]["status"] == "review" and not (root / f"assets/players/{I[9]}.png").exists())
    check("Openverse result without the name is ignored", m["player:" + I[1]]["status"] == "missing")
    (root / "mine.png").write_bytes(card(120))
    rows = ["kind,id,name,image,source_page,permission,credit",
            f"player,{I[2]},x,mine.png,https://example.org/p,written permission,Club",
            f"player,{I[3]},x,mine.png,https://example.org/p,written permission,Club",
            f"player,{I[1]},x,mine.png,https://example.org/p,,Club"]
    (root / "sheet.csv").write_text("\n".join(rows))
    m = run("--import", str(root / "sheet.csv"))
    check("permitted picture is imported and recorded", m["player:" + I[2]]["status"] == "imported" and (root / f"assets/players/{I[2]}.png").is_file())
    check("import refuses a repeated picture", not (root / f"assets/players/{I[3]}.png").exists())
    check("import needs a permission note", not (root / f"assets/players/{I[1]}.png").exists())
    check("worksheet lists who is still needed", I[1] in (root / "assets/needed-photos.csv").read_text(encoding="utf-8-sig"))
    def down(url): raise C.NetworkError("offline")
    C.http_get = down
    m = run("--contact", "t@example.com")
    check("network failure is reported as an error, not 'no photo'", sum(v["status"] == "error" for v in m.values()) >= 4, m)
    if "--keep" in sys.argv:
        C.http_get = fake
        shutil.copytree(root, sys.argv[sys.argv.index("--keep") + 1])

print(f"{'ALL PASSED' if not failed else str(len(failed)) + ' FAILED'}")
sys.exit(1 if failed else 0)
