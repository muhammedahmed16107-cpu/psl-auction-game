# PSL Auction Room, Checkpoint 7

## Added
- Single Player and Local Multiplayer (2–8 humans, one device); other franchises are computer teams.
- Retentions and optional direct signing in turn, with a hand-over screen (name, logo, owner).
- Turn-based auction: BID / PASS, no clock. A pass lasts for that player. Computer teams answer each human bid.
  The starting human rotates by lot. BID and PASS are pinned to the bottom on phones; repeat taps are ignored for 0.6 s.
- Each human picks a Playing XI; all eight squads, budgets and purchase types are compared.
- Full save and resume, including the current lot, passes and turn.

New: js/multi.js, tools/test-multi.js. Small changes: main.js, ui.js, screens.js, rules.js, styles.css, index.html, psl-auction-game.html.

## Tests performed (Chromium, automated)
- tools/test-multi.js: 2, 4 and 8 humans at iPhone 13 size, all passed: manual retentions, signings made and skipped,
  human v human and human v computer bidding, refresh mid-lot, sold and unsold, no duplicates, budget arithmetic,
  XI per human, no sideways scrolling, no script errors. Four lots were played by taps, the rest by Auto-finish.
- tools/test-browser.js (Single Player, phone and desktop): 97 passed, 0 failed. tools/test.js: all rule checks passed.
  These two ran before the final phone-only button styling.
- Sub-folder hosting (as on GitHub Pages): no errors or missing files. Triple tap placed one bid.
  An owner picture from a test photo pack loaded (dummy picture, not a real photo).

## Limitations
- **The supplied photopack.js was empty and no photo files were in the ZIP.** It is included unchanged.
- Not tested on a real iPhone, Android phone, tablet or Safari; multiplayer was not separately tested at desktop size.
- Not deployed to GitHub Pages. Voice was not heard on a real speaker.
- A full multiplayer auction by taps was not played; with 8 humans it needs a great many taps. Auto-finish hands all teams to the computer.
- One save slot: a new game in either mode replaces it.
- The game still fills squads below the minimum at the end, for humans too, as before.
- tools/build.py was not run: it regenerates data/*.js from data/*.json, and your .js files are newer. Do not run it without checking that.
- Earlier open items in PROGRESS.md still apply.
