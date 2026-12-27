#!/usr/bin/env python3
"""Checks the databases and every image FILE on disk.  Run:  python3 tools/verify.py
A file counts as working only if it really is a complete PNG/JPEG/WebP/SVG picture, not just a path."""
import hashlib, json, os, struct, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXTS = ("jpg", "png", "webp", "svg")

def image_type(data):
    if data[:8] == b"\x89PNG\r\n\x1a\n" and b"IEND" in data[-16:]:
        w, h = struct.unpack(">II", data[16:24])
        return "png" if w > 1 and h > 1 else None
    if data[:3] == b"\xff\xd8\xff" and b"\xff\xd9" in data[-64:] and len(data) > 500:
        return "jpg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP" and len(data) >= struct.unpack("<I", data[4:8])[0] + 8:
        return "webp"
    if b"<svg" in data[:2000] and b"</svg>" in data[-200:]:
        return "svg"
    return None

def load(name):
    with open(os.path.join(ROOT, "data", name), encoding="utf-8") as f:
        return json.load(f)

def check(folder, items):
    """returns (working ids, missing ids, broken paths)"""
    good, missing, broken = [], [], []
    for item in items:
        found = False
        for ext in EXTS:
            rel = f"assets/{folder}/{item['id']}.{ext}"
            path = os.path.join(ROOT, rel)
            if os.path.isfile(path):
                with open(path, "rb") as f:
                    if image_type(f.read()):
                        found = True
                    else:
                        broken.append(rel)
        (good if found else missing).append(item["id"])
    return good, missing, broken

def repeated(folder, ids):
    """groups of ids whose picture files are byte-for-byte the same"""
    seen = collections.defaultdict(list)
    for i in ids:
        for ext in EXTS:
            path = os.path.join(ROOT, "assets", folder, f"{i}.{ext}")
            if os.path.isfile(path):
                with open(path, "rb") as f:
                    seen[hashlib.sha256(f.read()).hexdigest()].append(i)
                break
    return [group for group in seen.values() if len(group) > 1]

def run():
    players, teams = load("players.json"), load("teams.json")
    ids = {t["id"] for t in teams}
    dup = [k for field in ("id", "name") for k, n in collections.Counter(p[field].lower() for p in players).items() if n > 1]
    wrong = []
    for p in players:
        signed = p["status"] != "provisional"
        if p.get("recentFranchise") not in ids | {None}: wrong.append(p["name"] + ": unknown recent franchise")
        if p.get("signedBy") not in ids | {None}: wrong.append(p["name"] + ": unknown signing franchise")
        if signed != bool(p.get("signedBy")): wrong.append(p["name"] + ": status and signing disagree")
        if signed and not p.get("source"): wrong.append(p["name"] + ": signing has no source")
    name = {p["id"]: p["name"] for p in players}
    name.update({t["id"]: t["name"] for t in teams})
    photos, logos = check("players", players), check("logos", teams)
    owners = check("owners", teams)
    lines = [f"Players in database: {len(players)} (target 180)",
             f"Duplicates: {len(dup)} {', '.join(dup)}".rstrip(),
             f"Incorrect franchise assignments: {len(wrong)}"] + ["  " + w for w in wrong]
    lines += [f"Working player photo files: {len(photos[0])}/{len(players)}",
              f"Working owner photo files: {len(owners[0])}/{len(teams)}",
              f"Working logo files: {len(logos[0])}/{len(teams)}"]
    broken = photos[2] + owners[2] + logos[2]
    lines += [f"Broken image files: {len(broken)}"] + ["  " + b for b in broken]
    same = repeated("owners", owners[0])
    lines += [f"Owner photos used more than once: {len(same)}"] + ["  " + ", ".join(name[i] for i in g) for g in same]
    for title, res in (("Missing player photos", photos), ("Missing owner photos", owners), ("Missing logos", logos)):
        lines += [f"{title} ({len(res[1])}):"] + ["  " + name[i] for i in res[1]]
    with open(os.path.join(ROOT, "assets", "REPORT.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    return lines, len(players) == 180 and not dup and not wrong and not broken and not same

if __name__ == "__main__":
    lines, ok = run()
    print("\n".join(x for x in lines[:lines.index(next(l for l in lines if l.startswith("Missing player")))]))
    print("Full list: assets/REPORT.txt")
    raise SystemExit(0 if ok else 1)
