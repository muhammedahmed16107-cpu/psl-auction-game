# Makes psl-auction-game.html, the whole game in one file.  Run:  python3 tools/build.py
import pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
# data/*.json are the files you edit. The .js copies are generated so the game also works by double-clicking.
import json
players = json.loads((root / "data/players.json").read_text())
assert len({p["id"] for p in players}) == len(players), "duplicate player id in players.json"
for p in players: p["base"] = round(p["basePriceCrore"] * 100)
head = "/* GENERATED from the .json file by tools/build.py. Edit the .json. */\n(globalThis.PSL = globalThis.PSL || {})."
(root / "data/players.js").write_text(head + "PLAYERS = " + json.dumps(players) + ";\n")
(root / "data/teams.js").write_text(head + "TEAMS = " + (root / "data/teams.json").read_text().strip() + ";\n")
html = (root / "index.html").read_text()
html = html.replace('<link rel="stylesheet" href="css/styles.css">', "<style>\n" + (root / "css/styles.css").read_text() + "</style>")
html = re.sub(r'<script src="([^"]+)"></script>', lambda m: "<script>\n" + (root / m.group(1)).read_text() + "</script>", html)
(root / "psl-auction-game.html").write_text(html)
