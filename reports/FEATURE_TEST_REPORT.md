# Game feature test report
Run 26 December 2026 on the final code. Browser checks: 97 passed, 0 failed. Rule checks: see tools/test-results.txt.

| Feature | Result | Notes |
|---|---|---|
| All eight owner identities | PASS with one caveat | Lahore ownership is disputed: see owner audit |
| All eight owner photograph paths | PASS | assets/owners/<id>.jpg read by the game; no files present |
| Owner photographs load | FAIL | 0 of 8 photos included; labelled placeholders load instead |
| Franchise-to-owner mapping | PASS |  |
| Owner photos on selection, introduction, retention, signing, bidding, sold, squads | PASS (placeholders) | Frames and reactions work; real faces not included |
| Owner reactions (interested, thinking, competitive, confident, happy, disappointed) | PASS | Seen in browser; frame animations only, photo never altered. No automated assertion |
| Retention selection and deselection | PASS |  |
| Maximum retention limit | PASS | Also in rule tests |
| Top-price release rule | PASS | Rule tests; my reading of the rule, see README |
| Direct signing limit | PASS | Custom mode; Official mode shows up to 3 real signings |
| Cancel before confirming a signing | PASS |  |
| Budget deductions and 45 / 50.5 crore purse | PASS | Also checked in every simulated game |
| Minimum spend 36.5 crore | PASS for computer teams | Shown to you but not forced on you |
| Skip retentions | PASS |  |
| Skip direct signing | PASS |  |
| AI retentions and signings | PASS |  |
| Retained players excluded from auction | PASS |  |
| Directly signed players excluded from auction | PASS |  |
| No duplicate purchases | PASS |  |
| No bid above available budget | PASS |  |
| AI bidding | PASS | Difficulty figures in README |
| Sold / unsold | PASS | Unsold round covered by the voice test |
| Auctioneer voice | PASS (stand-in voice) | 22/22 in tools/test-voice.py. Never heard on a real speaker |
| Final squad display | PASS |  |
| Playing XI selection | PASS |  |
| Final comparison and budget summary | PASS |  |
| Save and resume after refresh | PASS |  |
| Restart | PASS |  |
| Old Checkpoint 5 save resumes | PASS |  |
| Mobile responsiveness | PASS | iPhone 13 size in Chromium. NOT tested in real Safari |
| Local assets work offline | PASS | All internet blocked in the test |
| GitHub Pages compatibility | PASS (simulated) | Served from a sub-folder; not actually deployed |
| Save web photos for offline | PASS | Tested against a stand-in, never real Wikimedia |
| Real player photographs | FAIL | 0 included |
| Real owner photographs | FAIL | 0 included |

## Every browser check
| Check | Result |
|---|---|
| No sideways scrolling: iPhone welcome | PASS |
| iPhone: eight franchises with owner frames | PASS |
| No sideways scrolling: iPhone franchise selection | PASS |
| iPhone: owner introduction | PASS |
| No sideways scrolling: iPhone owner intro | PASS |
| Refresh and resume: iPhone owner intro | PASS |
| iPhone: user's players only pre-filled if announced | PASS |
| iPhone: all seven computer teams retained players | PASS |
| No sideways scrolling: iPhone retention | PASS |
| iPhone: retention selected, 7 Cr deducted | PASS |
| iPhone: retention deselected, money returned | PASS |
| iPhone: cannot keep more than seven | PASS |
| Refresh and resume: iPhone retention | PASS |
| iPhone: skip retentions | PASS |
| No sideways scrolling: iPhone direct signing | PASS |
| Official mode: announced signings shown | PASS |
| iPhone: overview of 8 squads and budgets | PASS |
| No sideways scrolling: iPhone overview | PASS |
| Refresh and resume: iPhone overview | PASS |
| iPhone: retained and signed players excluded from auction | PASS |
| iPhone: auction room shows eight owner desks and auctioneer | PASS |
| iPhone: your bid registers | PASS |
| iPhone: computer team outbids you | PASS |
| No sideways scrolling: iPhone auction room | PASS |
| iPhone: bidding history for the lot | PASS |
| iPhone: SOLD/UNSOLD announcement | PASS |
| iPhone: auction completes | PASS |
| iPhone: no player bought twice | PASS |
| iPhone: no team over budget | PASS |
| iPhone: final squads of all eight | PASS |
| No sideways scrolling: iPhone final squads | PASS |
| iPhone: incomplete XI cannot be confirmed | PASS |
| iPhone: player can be removed from XI | PASS |
| No sideways scrolling: iPhone playing XI | PASS |
| Refresh and resume: iPhone playing XI | PASS |
| iPhone: comparison and budget summary | PASS |
| No sideways scrolling: iPhone comparison | PASS |
| iPhone: inspect another franchise | PASS |
| iPhone: restart | PASS |
| iPhone: no script errors | PASS |
| iPhone: no missing game files | PASS |
| No sideways scrolling: Desktop welcome | PASS |
| Desktop: eight franchises with owner frames | PASS |
| No sideways scrolling: Desktop franchise selection | PASS |
| Desktop: owner introduction | PASS |
| No sideways scrolling: Desktop owner intro | PASS |
| Refresh and resume: Desktop owner intro | PASS |
| Desktop: user's players only pre-filled if announced | PASS |
| Desktop: all seven computer teams retained players | PASS |
| No sideways scrolling: Desktop retention | PASS |
| Desktop: retention selected, 7 Cr deducted | PASS |
| Desktop: retention deselected, money returned | PASS |
| Desktop: cannot keep more than seven | PASS |
| Refresh and resume: Desktop retention | PASS |
| Desktop: skip retentions | PASS |
| No sideways scrolling: Desktop direct signing | PASS |
| Direct signing: cancel before confirming changes nothing | PASS |
| Direct signing: confirm, purse 50.5 Cr | PASS |
| Direct signing: limit of one (no more Select buttons) | PASS |
| Direct signing: skip removes it and continues | PASS |
| Computer teams made their own signings | PASS |
| Desktop: overview of 8 squads and budgets | PASS |
| No sideways scrolling: Desktop overview | PASS |
| Refresh and resume: Desktop overview | PASS |
| Desktop: retained and signed players excluded from auction | PASS |
| Desktop: auction room shows eight owner desks and auctioneer | PASS |
| Desktop: your bid registers | PASS |
| Desktop: computer team outbids you | PASS |
| No sideways scrolling: Desktop auction room | PASS |
| Desktop: bidding history for the lot | PASS |
| Desktop: SOLD/UNSOLD announcement | PASS |
| Desktop: auction completes | PASS |
| Desktop: no player bought twice | PASS |
| Desktop: no team over budget | PASS |
| Desktop: final squads of all eight | PASS |
| No sideways scrolling: Desktop final squads | PASS |
| Desktop: incomplete XI cannot be confirmed | PASS |
| Desktop: player can be removed from XI | PASS |
| No sideways scrolling: Desktop playing XI | PASS |
| Refresh and resume: Desktop playing XI | PASS |
| Desktop: comparison and budget summary | PASS |
| No sideways scrolling: Desktop comparison | PASS |
| Desktop: inspect another franchise | PASS |
| Desktop: restart | PASS |
| Desktop: no script errors | PASS |
| Desktop: no missing game files | PASS |
| Owner frames: every one shows a picture or a labelled placeholder | PASS |
| Franchise to owner mapping | PASS |
| Add many photos: matched by name, unknown file rejected | PASS |
| Added photos survive a refresh, with no internet | PASS |
| Export photo pack | PASS |
| A photo pack shows its pictures on another device | PASS |
| Save web photos keeps a local copy with its licence (stand-in Wikipedia) | PASS |
| Opens from disk with no internet: index.html | PASS |
| Opens from disk with no internet: psl-auction-game.html | PASS |
| Checkpoint 5 save resumes in the auction room | PASS |
| Auctioneer announces player, bids and the hammer (stand-in voice) | PASS |
