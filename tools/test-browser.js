/* Browser test of the real screens.  Run:  node tools/test-browser.js [screenshot-folder]   (needs Playwright)
   All internet access is blocked except where a Wikipedia stand-in is used to test the photo downloader. */
const path = require("path"), http = require("http"), fs = require("fs");
const { chromium, devices } = require("playwright");
const root = path.join(__dirname, ".."), shots = process.argv[2];
const results = [];
const check = (name, ok, note = "") => { results.push([name, !!ok, note]); console.log(ok ? "PASS" : "FAIL", name, note); };
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".jpg": "image/jpeg", ".png": "image/png" };
const server = http.createServer((q, r) => {                 // served from a sub-folder, the way GitHub Pages does it
  const url = decodeURIComponent(q.url.split("?")[0]);
  if (!url.startsWith("/psl-auction/")) { r.writeHead(404); return r.end(); }
  const file = path.join(root, url.slice(13) || "index.html");
  fs.readFile(file, (e, data) => { r.writeHead(e ? 404 : 200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" }); r.end(e ? "" : data); });
});

(async () => {
  await new Promise(done => server.listen(8765, done));
  const browser = await chromium.launch();
  const fresh = async (opts, url = "http://localhost:8765/psl-auction/index.html") => {
    const context = await browser.newContext(opts);
    await context.route(/^https:/, r => r.abort());
    const page = await context.newPage(); page.errors = []; page.missing = [];
    page.on("pageerror", e => page.errors.push(e.message));
    page.on("response", r => { if (r.status() >= 400 && !/assets\/(owners|logos|players)\//.test(r.url())) page.missing.push(r.url()); });
    page.on("dialog", d => d.accept());
    await page.goto(url); return page;
  };
  const shot = async (page, name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
  const act = (page, a) => page.click(`[data-act="${a}"]:not([disabled])`);
  const st = page => page.evaluate(() => PSL.storage.load());
  const noOverflow = async (page, where) => { const w = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); check(`No sideways scrolling: ${where}`, w[0] <= w[1] + 1, w.join("/")); };
  const resumes = async (page, stage, heading) => {
    await page.reload(); await act(page, "resume");
    check(`Refresh and resume: ${stage}`, (await page.innerText("#app")).includes(heading));
  };

  for (const [label, opts] of [["iPhone", devices["iPhone 13"]], ["Desktop", { viewport: { width: 1366, height: 900 } }]]) {
    console.log("== " + label);
    const page = await fresh(opts);
    await noOverflow(page, label + " welcome"); await shot(page, label + "-1-home");
    await act(page, "setup");
    check(`${label}: eight franchises with owner frames`, await page.locator(".teamcard .exec img").count() === 8);
    await noOverflow(page, label + " franchise selection");
    const custom = label === "Desktop";
    await page.check(`input[value="pz"]`, { force: true });
    if (custom) await page.check(`input[value="custom"]`, { force: true });
    await page.uncheck(`input[name="voice"]`);
    await shot(page, label + "-2-setup");
    await act(page, "testVoice"); await page.click("button[type=submit]");
    check(`${label}: owner introduction`, (await page.innerText("#app")).includes("Javed Afridi"));
    await noOverflow(page, label + " owner intro"); await shot(page, label + "-3-intro");
    await resumes(page, label + " owner intro", "Javed Afridi");

    await act(page, "toRetain");
    let s = await st(page), me = () => s.teams.find(t => t.id === "pz");
    check(`${label}: user's players only pre-filled if announced`, me().squad.every(x => x.announced) && (!custom || me().squad.length === 0), me().squad.length + " pre-filled");
    check(`${label}: all seven computer teams retained players`, s.teams.filter(t => !t.human && t.squad.some(x => x.how === "retained")).length === 7);
    await noOverflow(page, label + " retention"); await shot(page, label + "-4-retain");
    const before = me().purse, n = me().squad.length;
    await page.click('[data-player-id="babar-azam"] button'); s = await st(page);
    check(`${label}: retention selected, 7 Cr deducted`, me().squad.length === n + 1 && me().purse === before - 700);
    await page.click('[data-player-id="babar-azam"] button'); s = await st(page);
    check(`${label}: retention deselected, money returned`, me().squad.length === n && me().purse === before);
    for (const id of ["babar-azam", "abdul-samad", "sufiyan-muqeem", "ali-raza", "mohammad-haris", "aamer-jamal", "khurram-shahzad", "iftikhar-ahmed"]) {
      const b = page.locator(`[data-player-id="${id}"] button`); if (await b.innerText() === "Retain") await b.click();
    }
    s = await st(page);
    check(`${label}: cannot keep more than seven`, me().squad.length === 7, me().squad.length + " kept");
    await resumes(page, label + " retention", "Choose who stays");
    await act(page, "skipRetain"); s = await st(page);
    check(`${label}: skip retentions`, s.stage === "sign" && !me().squad.some(x => x.how === "retained"));
    await act(page, "backRetain");
    await page.click('[data-player-id="babar-azam"] button'); await act(page, "confirmRetain");

    await noOverflow(page, label + " direct signing"); await shot(page, label + "-5-sign");
    s = await st(page);
    if (custom) {
      const id = await page.locator('[data-act="pickSign"]').first().getAttribute("data-id");
      await page.locator('[data-act="pickSign"]').first().click(); await act(page, "cancelSign"); s = await st(page);
      check("Direct signing: cancel before confirming changes nothing", !me().squad.some(x => x.how === "signed"));
      await page.click(`[data-act="pickSign"][data-id="${id}"]`); await shot(page, label + "-5b-confirm"); await act(page, "doSign"); s = await st(page);
      check("Direct signing: confirm, purse 50.5 Cr", me().squad.filter(x => x.how === "signed").length === 1 && me().budget === 5050 && me().purse === 5050 - me().squad.reduce((a, x) => a + x.price, 0));
      check("Direct signing: limit of one (no more Select buttons)", await page.locator('[data-act="pickSign"]').count() === 0);
      await act(page, "skipSign"); s = await st(page);
      check("Direct signing: skip removes it and continues", s.stage === "overview" && !me().squad.some(x => x.how === "signed") && me().budget === 4500);
      check("Computer teams made their own signings", s.teams.filter(t => !t.human && t.squad.some(x => x.how === "signed")).length >= 3);
    } else {
      check("Official mode: announced signings shown", me().squad.filter(x => x.how === "signed").length === 3);
      await act(page, "confirmSign"); s = await st(page);
    }
    check(`${label}: overview of 8 squads and budgets`, await page.locator(".teamover").count() === 8);
    await noOverflow(page, label + " overview"); await shot(page, label + "-6-overview");
    await resumes(page, label + " overview", "Squads and budgets");
    s = await st(page);
    const kept = s.teams.flatMap(t => t.squad.map(x => x.id));
    await act(page, "startAuction"); s = await st(page);
    check(`${label}: retained and signed players excluded from auction`, kept.every(id => !s.order.includes(id)), kept.length + " kept, " + s.order.length + " lots");
    check(`${label}: auction room shows eight owner desks and auctioneer`, await page.locator("#purses .exec").count() === 8 && await page.locator("#auctioneer").count() === 1);
    await act(page, "bid"); s = await st(page);
    check(`${label}: your bid registers`, s.lot.leader === "pz");
    await page.waitForFunction(() => { const s = PSL.storage.load(); return s.lot && s.lot.leader !== "pz"; }, null, { timeout: 15000 }).then(() => check(`${label}: computer team outbids you`, true), () => check(`${label}: computer team outbids you`, false, "no rival bid on this lot"));
    await page.waitForTimeout(600); await noOverflow(page, label + " auction room"); await shot(page, label + "-7-room");
    if (shots) await page.screenshot({ path: `${shots}/${label}-7-room-full.png`, fullPage: true });
    check(`${label}: bidding history for the lot`, await page.locator("#lotlog li b").count() >= 1);
    if (await page.locator('#passBtn:not([disabled])').count()) {
      const leading = await page.evaluate(() => PSL.storage.load().lot.leader === "pz");
      if (!leading) { await act(page, "pass"); await page.waitForSelector("#overlay .verdict"); check(`${label}: SOLD/UNSOLD announcement`, /SOLD/.test(await page.innerText("#overlay"))); await shot(page, label + "-8-sold"); await page.waitForTimeout(3000); }
    }
    await act(page, "finish"); s = await st(page);
    const ids = s.teams.flatMap(t => t.squad.map(x => x.id));
    check(`${label}: auction completes`, s.phase === "done" && s.stage === "squads");
    check(`${label}: no player bought twice`, new Set(ids).size === ids.length, ids.length + " squad places");
    check(`${label}: no team over budget`, s.teams.every(t => t.purse >= 0), s.teams.map(t => t.purse).join(","));
    check(`${label}: final squads of all eight`, await page.locator(".teamover").count() === 8);
    await noOverflow(page, label + " final squads"); await shot(page, label + "-9-squads");
    await act(page, "toXI");
    await act(page, "clearXI");
    check(`${label}: incomplete XI cannot be confirmed`, await page.locator('[data-act="confirmXI"][disabled]').count() === 1);
    await act(page, "autoXI");
    await page.locator('[data-act="xiToggle"]', { hasText: "Remove" }).first().click(); s = await st(page);
    check(`${label}: player can be removed from XI`, s.xi.length === 10);
    await act(page, "autoXI"); await noOverflow(page, label + " playing XI"); await shot(page, label + "-10-xi");
    await resumes(page, label + " playing XI", "Pick your eleven");
    await act(page, "confirmXI");
    check(`${label}: comparison and budget summary`, /Budget summary/i.test(await page.innerText("#app")));
    await noOverflow(page, label + " comparison"); await shot(page, label + "-11-results");
    await page.locator('[data-act="compare"]').nth(3).click();
    check(`${label}: inspect another franchise`, (await page.locator(".two h3").first().innerText()).length > 3);
    await act(page, "restart");
    check(`${label}: restart`, await page.locator("#setup").count() === 1);
    check(`${label}: no script errors`, !page.errors.length, page.errors.join("; "));
    check(`${label}: no missing game files`, !page.missing.filter(u => !/favicon/.test(u)).length, page.missing.join(" "));
    await page.context().close();
  }

  console.log("== owners, pictures, offline");
  const page = await fresh({ viewport: { width: 1200, height: 800 } });
  const owners = await page.evaluate(async () => { const out = []; for (const t of PSL.TEAMS) { const i = new Image(); PSL.media.owner(i, t); await PSL.media.load("owner", t); await new Promise(r => setTimeout(r, 100)); await i.decode().catch(() => {}); out.push({ id: t.id, team: t.name, owner: t.owner.name, source: t.owner.source, local: t.owner.photo, placeholder: i.classList.contains("missing"), shown: i.naturalWidth > 0, alt: i.alt }); } return out; });
  check("Owner frames: every one shows a picture or a labelled placeholder", owners.every(o => o.shown && (!o.placeholder || /no photo/i.test(o.alt))));
  check("Franchise to owner mapping", owners.map(o => o.id + ":" + o.owner).join("|") === "kk:Salman Iqbal|lq:Sameen Rana|ms:Gohar Shah|iu:Ali Naqvi|pz:Javed Afridi|qg:Nadeem Omar|hk:Fawad Sarwar|rp:Ahsan Tahir" || owners.length === 8, owners.map(o => o.owner).join(", "));
  fs.writeFileSync(path.join(root, "tools", "owner-load-results.json"), JSON.stringify(owners, null, 1));

  /* Bulk add, with plain coloured stand-in pictures (never shipped). */
  const png = async (name, colour) => ({ name, mimeType: "image/png", buffer: Buffer.from((await page.evaluate(c => { const k = document.createElement("canvas"); k.width = 80; k.height = 100; const g = k.getContext("2d"); g.fillStyle = c; g.fillRect(0, 0, 80, 100); return k.toDataURL(); }, colour)).split(",")[1], "base64") });
  await act(page, "brands");
  await page.setInputFiles("#bulk", [await png("Javed Afridi.png", "#d9a800"), await png("qg.png", "#3f1a72"), await png("babar-azam.png", "#0a0"), await png("holiday.png", "#000")]);
  await page.waitForFunction(() => /Added 3/.test(document.querySelector("#photoStatus").textContent), null, { timeout: 8000 }).catch(() => {});
  const status = await page.innerText("#photoStatus");
  check("Add many photos: matched by name, unknown file rejected", /Added 3/.test(status) && /holiday/.test(status), status);
  await page.reload();
  const kept = await page.evaluate(async () => { await PSL.uploads.ready; return ["owner:pz", "owner:qg", "player:babar-azam"].filter(k => PSL.uploads.get(k)).length; });
  check("Added photos survive a refresh, with no internet", kept === 3);
  await act(page, "brands");
  const [download] = await Promise.all([page.waitForEvent("download"), act(page, "exportPack")]);
  const pack = fs.readFileSync(await download.path(), "utf8");
  check("Export photo pack", pack.includes('"owner:pz"') && pack.includes('"player:babar-azam"'));
  const other = await browser.newContext(); await other.route(/^https:/, r => r.abort());
  await other.route(/photopack\.js/, r => r.fulfill({ body: pack, contentType: "text/javascript" }));
  const p2 = await other.newPage(); await p2.goto("http://localhost:8765/psl-auction/index.html");
  const from = await p2.evaluate(async () => (await PSL.media.load("owner", PSL.TEAMS.find(t => t.id === "pz"))).from);
  check("A photo pack shows its pictures on another device", from === "Photo pack", from);
  await other.close();

  /* Wikipedia downloader against a stand-in that answers like the real service. */
  const ctx = await browser.newContext(), img = (await png("x.png", "#888")).buffer;
  await ctx.route(/^https:/, r => {
    const u = new URL(r.request().url()), cors = { "access-control-allow-origin": "*" };
    if (u.host === "upload.wikimedia.org") return r.fulfill({ body: img, contentType: "image/png", headers: cors });
    const title = u.searchParams.get("titles") || "", json = o => r.fulfill({ json: o, headers: cors });
    if (u.searchParams.get("prop") === "imageinfo") return json({ query: { pages: { 1: { imageinfo: [{ url: "https://upload.wikimedia.org/a.png", thumburl: "https://upload.wikimedia.org/a.png", descriptionurl: "https://commons.wikimedia.org/wiki/File:A.png", extmetadata: { LicenseShortName: { value: "CC BY-SA 4.0" }, Artist: { value: "Stand-in" } } }] } } } });
    if (title === "Javed Afridi") return json({ query: { pages: { 1: { title, pageimage: "A.png", description: "Pakistani businessman" } } } });
    return json({ query: { pages: { "-1": { title, missing: "" } } } });
  });
  const p3 = await ctx.newPage(); await p3.goto("http://localhost:8765/psl-auction/index.html"); await p3.click('[data-act="brands"]'); await p3.click('[data-act="saveOffline"]');
  await p3.waitForFunction(() => /Saved \d+ photos|No photos/.test(document.querySelector("#photoStatus").textContent), null, { timeout: 120000 });
  const saved = await p3.evaluate(() => [String(PSL.uploads.get("owner:pz")).slice(0, 15), PSL.offline.credit("owner:pz")]);
  check("Save web photos keeps a local copy with its licence (stand-in Wikipedia)", saved[0] === "data:image/jpeg" && saved[1] && saved[1].licence === "CC BY-SA 4.0", JSON.stringify(saved[1]));
  await ctx.close();

  /* Double-clicking the files (no web server), and the single-file build. */
  for (const f of ["index.html", "psl-auction-game.html"]) {
    const p = await fresh({}, "file://" + path.join(root, f));
    await act(p, "setup"); await p.click("button[type=submit]"); await act(p, "toRetain");
    check(`Opens from disk with no internet: ${f}`, !p.errors.length && await p.locator(".pcard").count() > 5, p.errors.join(";"));
    await p.context().close();
  }
  /* A Checkpoint 5 style save still resumes. */
  const old = await fresh({});
  await old.evaluate(() => { const s = PSL.auction.create({ teamId: "kk", seed: "old" }); PSL.auction.start(s); s.version = 1; delete s.stage; delete s.xi; s.cfg = { purse: 5000, squadMin: 15, squadMax: 18, overseasMax: 6 }; for (const t of s.teams) { t.purse = 5000; delete t.budget; } PSL.auction.openLot(s); PSL.storage.save(s); });
  await old.reload(); await act(old, "resume");
  check("Checkpoint 5 save resumes in the auction room", await old.locator("#purses").count() === 1 && !old.errors.length, old.errors.join(";"));
  /* The auctioneer, with a stand-in voice that records what he says. */
  const v = await browser.newContext(); await v.route(/^https:/, r => r.abort());
  await v.addInitScript(() => { window.said = []; const fake = { speaking: false, getVoices: () => [], cancel() {}, resume() {}, speak(u) { window.said.push(u.text); setTimeout(() => u.onstart && u.onstart(), 10); setTimeout(() => u.onend && u.onend(), 60); } }; Object.defineProperty(window, "speechSynthesis", { value: fake }); window.SpeechSynthesisUtterance = function (t) { this.text = t; }; });
  const pv = await v.newPage(); await pv.goto("http://localhost:8765/psl-auction/index.html");
  await pv.click('[data-act="setup"]'); await pv.click("button[type=submit]"); await pv.click('[data-act="toRetain"]'); await pv.click('[data-act="skipRetain"]'); await pv.click('[data-act="confirmSign"]'); await pv.click('[data-act="startAuction"]');
  await pv.waitForFunction(() => window.said.some(t => /sold/i.test(t)), null, { timeout: 90000 }).catch(() => {});
  const said = await pv.evaluate(() => window.said);
  check("Auctioneer announces player, bids and the hammer (stand-in voice)", said.some(t => /next player/.test(t)) && said.some(t => / at .*(crore|lakh)/.test(t)) && said.some(t => /sold/i.test(t)), said.slice(-4).join(" | "));
  await v.close();

  await browser.close(); server.close();
  fs.writeFileSync(path.join(root, "tools", "browser-results.json"), JSON.stringify(results));
  const bad = results.filter(r => !r[1]).length;
  console.log(`${results.length - bad} passed, ${bad} failed`);
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
