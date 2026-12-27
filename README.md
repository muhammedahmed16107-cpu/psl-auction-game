# PSL Auction Room

A single-player Pakistan Super League auction game. Plain HTML, CSS and JavaScript. No server, no accounts, no paid services.

## Checkpoint 7
The home screen offers Single Player and Local Multiplayer (2–8 people on one device). See reports/CHECKPOINT_7.md.

## Run it on a computer
1. Unzip the download.
2. Open the `psl-auction` folder and double-click `index.html`.

## Play on iPhone (free, with GitHub Pages)
An iPhone cannot easily run the unzipped folder, so put it online:
1. Create a free account at github.com.
2. Tap **+**, then **New repository**. Name it `psl-auction`, choose **Public**, and create it.
3. Click **uploading an existing file**. Drag in the *contents* of the `psl-auction` folder (`index.html`, `css`, `js`, `data`, `assets`, `tools`). Click **Commit changes**. Use a computer for this step so folders upload correctly.
4. Open **Settings > Pages**. Under **Build and deployment** choose **Deploy from a branch**, branch `main`, folder `/ (root)`, then **Save**.
5. After a few minutes open `https://YOUR-USERNAME.github.io/psl-auction/` in Safari.
6. Optional: tap **Share > Add to Home Screen**.

A public repository is public: see "Before you publish".

## New in Checkpoint 6 (PSL 12)
Flow: franchise, owner introduction, retentions, direct signing, overview, auction, final squads, playing XI, comparison. Progress is saved at every step; after a refresh tap **Resume auction**.

- **Official PSL 12 mode:** announced signings and retentions are pre-filled. You can release yours.
- **Custom simulation:** nothing is pre-filled for anyone. You may sign one marquee player, or skip.

## Photos (read this first)
**No photographs are included.** The workspace that built this could not reach any image source. Frames show labelled placeholders until you add pictures. Open **Photos and logos** on the home screen:
1. **Save web photos** (needs internet once): keeps free Wikimedia photos on that device. Many people have none, and this was only tested against a stand-in.
2. **Add many photos:** select files named after the person, for example `Javed Afridi.jpg`, `lq.jpg`, `babar-azam.jpg`. Check every face.
3. **Export photo pack:** downloads `photopack.js`. Replace `assets/photopack.js` with it and upload to GitHub. The photos then work on every device and offline.

Only publish pictures you have permission to publish.

## Rules used
Edit `data/psl12.js` when the PCB publishes updates.

Reported as PSL 12 rules: purse PKR 45 crore; 50.5 crore with a new or kept direct signing; minimum spend 36.5 crore; up to 7 retentions including direct signings; keeping 7 means releasing a top-tier player. These come from news and fan sites, not a PCB document I could read.

**Not published, so these are game defaults:**
- Retention price = last season's salary.
- Squad 16 to 20, at most 7 overseas (PSL 11 figures). 4 overseas in the XI.
- "Highest price tier" = 4.2 crore or more last season. The release rule is read as: with all 7 places used, at least one of last season's top-price players must be left out.
- Fees marked "estimate" in the game are not real figures.
- Custom mode allows one direct signing. In real life the PCB reopened the window and several teams have announced two or three, which Official mode includes.
- Custom mode eligibility does not check PSL 10 appearances.

## The computer teams
Their styles are invented. In simulations where your seat retains sensibly, then bids up to 1.1 times every player's hidden guide value, it still finished first 38% (Hard) and 42% (Expert) of the time (a fair share is 12.5%). The screen hides guide values on those levels, but disciplined bidding can beat them.

## Logos and owners
**Photos and logos** shows which pictures really loaded on your device. **Add image** lets you pick a saved picture from your phone or computer (kept in that browser only).
Order used: your file in `assets/logos/<id>.png` or `assets/owners/<id>.jpg`, then an added image, then Wikipedia, then a text badge marked NO LOGO or NO PHOTO.
Owner details are in `data/teams.js` with a source for each (checked 26 December 2026; see reports/OWNER_PHOTO_AUDIT.md). AI styles are invented and say nothing about the real people.
Logos from Wikipedia are usually non-free trademarks: private testing only unless you have permission.

## One-file version
`psl-auction-game.html` is the whole game in one file. Rebuild it after edits with `python3 tools/build.py`. To use it with GitHub Pages, upload the folder as described above.

## Before you publish
- Official franchise logos, the PSL name and branding, and most press photos need permission from their owners. Do not upload them to a public repository without it. Team names are used here only to identify the teams; ask for permission before any public or commercial release.
- Commons photos need the on-screen credit kept.
- This is an unofficial fan game.

## Accuracy
- Ratings, base prices and guide values are game estimates. Birth years and playing styles have not been checked against an official source.
- Squad-only extras (in `data/psl12.js`) have rough ratings and no batting or bowling styles.
- PSL 11 squads and salaries come from Wikipedia, which may have errors.

## Tests
    node tools/test.js            full games, rule checks, difficulty figures
    node tools/test-browser.js    screens, phone and desktop (needs Playwright)
    python3 tools/test-voice.py   auctioneer (needs Chrome)
Results are in `reports/`.
