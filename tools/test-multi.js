/* Local multiplayer browser test.  Run: node tools/test-multi.js  (needs Playwright) */
const path = require("path"), { chromium, devices } = require("playwright");
const url = "file://" + path.join(__dirname, "..", "index.html");
let fails = 0; const check = (n, ok, note = "") => { if (!ok) fails++; console.log(ok ? "PASS" : "FAIL", n, note); };
(async () => {
  const browser = await chromium.launch();
  for (const [n, mode] of [[2, "official"], [4, "custom"], [8, "custom"]]) {
    const ctx = await browser.newContext(devices["iPhone 13"]); await ctx.route(/^https:/, r => r.abort());
    const p = await ctx.newPage(), errors = []; p.on("pageerror", e => errors.push(e.message)); p.on("dialog", d => d.accept());
    await p.addInitScript(() => { window.PSL = { delays: { ai: 20, lock: 0 } }; });
    await p.goto(url); const L = `${n} humans:`, act = a => p.click(`[data-act="${a}"]:not([disabled])`);
    const st = () => p.evaluate(() => PSL.storage.load());
    const fits = async w => check(`${L} no sideways scroll, ${w}`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await act("setupMulti");
    const ids = (await p.evaluate(() => PSL.TEAMS.map(t => t.id))).slice(0, n);
    await p.evaluate(ids => document.querySelectorAll("input[name=team]").forEach(i => { i.checked = ids.includes(i.value); }), ids);
    await p.evaluate(m => { document.querySelector(`input[name=mode][value=${m}]`).checked = true; document.querySelector("input[name=voice]").checked = false; }, mode);
    await p.click("#setup button[type=submit]");
    let kept = 0, signs = 0;
    for (let i = 0; i < n; i++) {
      if (!i) { check(`${L} hand-over shows owner and logo`, await p.$(".handoff img[data-owner]") && await p.$(".handoff img[data-logo]")); await fits("hand-over"); }
      await act("ready");
      const before = (await st()).teams.find(t => t.id === ids[i]).squad.length;
      await p.click('[data-act=keep].gold:not([disabled]) >> nth=0');
      kept += (await st()).teams.find(t => t.id === ids[i]).squad.length - before;
      await act("confirmRetain");
      if (mode === "custom" && i % 2 === 0 && await p.$("[data-act=pickSign]")) { await p.click("[data-act=pickSign] >> nth=0"); await act("doSign"); signs++; await act("confirmSign"); }
      else await act("skipSign");
    }
    check(`${L} each human retained manually`, kept === n, kept);
    if (mode === "custom") check(`${L} optional signings made and skipped`, signs > 0 && signs < n, signs);
    await act("startAuction"); await fits("auction");
    let lots = 0, hh = false, hai = false, resumed = false;
    for (let k = 0; k < 600 && lots < 4; k++) {
      await p.waitForFunction(() => document.querySelector("#overlay:not([hidden])") || document.querySelector("#bidBtn:not([disabled])"), null, { timeout: 15000 });
      const s = await st();
      if (!s.lot) { lots++; await p.waitForFunction(() => document.querySelector("#overlay").hidden, null, { timeout: 15000 }); continue; }
      const who = (s.lot.log || []).map(b => b.teamId), h = who.filter(x => ids.includes(x));
      if (new Set(h).size > 1) hh = true; if (h.length && h.length < who.length) hai = true;
      if (!resumed && who.length) {
        await p.reload(); await act("resume"); const r = (await st()).lot; resumed = true;
        check(`${L} refresh restores lot, price, leader, passes and turn`, r.playerId === s.lot.playerId && r.bid === s.lot.bid && r.leader === s.lot.leader && r.turn === s.lot.turn && JSON.stringify(r.passed) === JSON.stringify(s.lot.passed));
      }
      /* Lot 3: everyone passes. Otherwise humans bid for a while, then pass. */
      await p.click(lots !== 2 && who.length < 6 ? "#bidBtn:not([disabled])" : "#passBtn:not([disabled])", { timeout: 3000 }).catch(() => {});
    }
    check(`${L} human-v-human bidding war`, hh); if (n < 8) check(`${L} human-v-AI bidding war`, hai);
    await p.evaluate(() => { PSL.delays.lock = 5000; });
    await p.waitForSelector("#bidBtn:not([disabled])");
    await act("finish"); await p.waitForSelector("[data-act=toXI]", { timeout: 60000 });
    let s = await st();
    const all = s.teams.flatMap(t => t.squad.map(x => x.id));
    check(`${L} no duplicate players`, all.length === new Set(all).size);
    check(`${L} budgets equal budget minus purchases, never negative`, s.teams.every(t => t.purse >= 0 && t.budget - t.squad.reduce((a, x) => a + x.price, 0) === t.purse));
    check(`${L} sold and unsold both recorded`, s.history.some(h => h.teamId) && s.history.some(h => !h.teamId));
    await act("toXI");
    for (let i = 0; i < n; i++) { await act("ready"); await act("confirmXI"); }
    s = await st(); check(`${L} every human saved an XI, results shown`, Object.keys(s.xis).length === n && s.stage === "results"); await fits("results");
    check(`${L} no script errors`, !errors.length, errors.join("; "));
    await ctx.close();
  }
  await browser.close(); console.log(fails ? fails + " FAILED" : "ALL PASSED"); process.exit(fails ? 1 : 0);
})();
