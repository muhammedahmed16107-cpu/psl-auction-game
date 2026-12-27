/* The controller: clock, button presses, computer bidding and saving. */
(function (PSL) {
  "use strict";
  const R = PSL.rules, H = PSL.phases, A = PSL.auction, U = PSL.ui, M = PSL.media, V = PSL.voice, S = PSL.storage, $ = U.$;
  const CLOCK = { relaxed: 15000, standard: 10000, fast: 6000 };
  let state = null, prefs = S.prefs(), shownTeam = null, pick = null;
  /* Screen-only values. `limit` (your auto-bid) lives here and is never given to the computer teams. */
  const live = { screen: "home", paused: false, deadline: 0, left: 0, ai: null, aiAt: 0, proxyAt: 0, limit: 0, between: false, next: null, lastSec: 0, calls: 0 };

  let setupMulti = false;
  const MP = PSL.multi({ state: () => state, live, go: s => go(s), save: () => save(), hammer: r => hammer(r) });
  const total = () => CLOCK[prefs.pace] * (state.phase === "accelerated" ? 0.75 : 1);
  const save = () => { if (state && !S.save(state)) U.toast("This browser is blocking saves (private mode?)"); };

  function nav() {
    const el = $("#nav");
    el.innerHTML = live.screen === "room" ? '<button data-act="squads">Squads</button><button data-act="pool">Players</button><button data-act="voice">' + (prefs.voice ? "Voice on" : "Voice off") + '</button><button data-act="mute">' + (prefs.sound ? "Sound on" : "Sound off") + '</button><button data-act="finish">Auto-finish</button><button data-act="quit">Exit</button>'
      : state && live.screen !== "home" && live.screen !== "setup" && live.screen !== "brands" ? '<button data-act="squads">Squads</button><button data-act="quit">Save and exit</button>' : "";
  }
  /* Draws the screen for a stage. Every stage is saved, so a refresh can come back to it. */
  const PAGES = { intro: () => U.intro(state), retain: () => U.retain(state), sign: () => U.sign(state, pick), overview: () => U.overview(state), squads: () => U.finalSquads(state), xi: () => U.xi(state), results: () => U.results(state, shownTeam) };
  function show(screen) {
    live.screen = screen; V.hush(); U.hideOverlay(); clearTimeout(live.next); live.between = false; nav();
    if (screen === "home") { const s = S.load(); U.home(!!s); }
    if (screen === "setup") U.setup({ team: (state && state.myTeam) || "kk", difficulty: (state && state.difficulty) || "hard" }, prefs);
    if (screen === "brands") U.brands();
    if (screen === "setup" && setupMulti) {
      $("#setup h2").textContent = "Local multiplayer: choose 2 to 8 franchises (the rest are computer teams)";
      document.querySelectorAll("#setup input[name=team]").forEach(i => { i.type = "checkbox"; i.checked = i.value === "kk" || i.value === "lq"; });
    }
    if (PAGES[screen]) MP.is() && state.handoff && /^(retain|sign|xi)$/.test(screen) ? MP.handoff() : PAGES[screen]();
    window.scrollTo(0, 0);
  }
  /* Move to a new stage, or redraw the current one without jumping to the top. */
  function go(stage) { state.stage = stage; save(); pick = null; show(stage); }
  function refresh() { save(); const y = window.scrollY; PAGES[live.screen](); window.scrollTo(0, y); }
  function resumeStage() {
    if (state.stage !== "auction") return show(state.stage);
    if (state.phase === "done") return go("squads");
    state.lot ? enterRoom() : nextLot();
  }
  const act = why => { if (why) U.toast(why); refresh(); return why; };

  /* Decide the next computer bid and when it lands, always before the hammer. */
  function planAI() {
    live.ai = PSL.ai.nextBid(state);
    if (!live.ai) return;
    const speed = CLOCK[prefs.pace] / 10000;
    live.aiAt = Date.now() + Math.min(live.ai.delay * speed, Math.max(300, live.deadline - Date.now() - 500));
  }
  function restartClock() { live.said = 0; live.deadline = Date.now() + total(); live.left = total(); live.lastSec = 0; planAI(); }

  /* Stopping the clock also stops the auctioneer; "going once" is called again after resuming. */
  function pause() { live.paused = true; live.said = 0; live.calls++; V.hush(); }

  function enterRoom() {
    live.screen = "room"; nav();
    U.hideOverlay(); U.room(state, prefs);
    if (MP.is()) MP.step();
    else { restartClock(); U.update(state, live); U.clock(live.left, total()); }
    const p = state.byId[state.lot.playerId];
    V.say("player", V.lines.player(p, state.lot.base, state.phase === "accelerated" && state.lotIndex === 0), "player:" + lotKey());
    M.preload(state.byId[state.order[state.lotIndex + 1]]);
  }
  const lotKey = () => `${state.seed}:${state.phase}:${state.lotIndex}`;
  const teamName = id => PSL.TEAMS.find(t => t.id === id).name;

  function nextLot() {
    live.between = false; live.limit = 0; U.hideOverlay();
    const lot = A.openLot(state);
    save();
    if (!lot) { shownTeam = null; go("squads"); V.say("closing", V.lines.closing(), "closing:" + state.seed); return; }
    enterRoom();
    window.scrollTo(0, 0);
  }

  function place(teamId, amount) {
    const jumped = amount > 0 && state.lot && amount > A.nextPrice(state);
    const why = A.bid(state, teamId, amount);
    if (why) return why;
    teamId === state.myTeam ? M.sfx.mine() : M.sfx.bid();
    restartClock(); if (live.paused) live.paused = false;
    V.say("bid", V.lines[jumped ? "jump" : "bid"](teamName(teamId), state.lot.bid), `bid:${lotKey()}:${state.lot.bid}`);
    save(); U.update(state, live);
    return "";
  }

  function hammer(result) {
    live.between = true; save();
    U.hammer(state, result);
    const p = state.byId[result.playerId];
    const shown = Date.now(), least = prefs.pace === "fast" ? 1600 : 2600;
    const advance = () => { clearTimeout(live.next); live.next = setTimeout(nextLot, Math.max(400, least - (Date.now() - shown))); };
    const key = "end:" + state.seed + ":" + state.history.length;
    if (result.teamId) { M.sfx.sold(); V.say("sold", V.lines.sold(p, teamName(result.teamId), result.price), key, advance); }
    else { M.sfx.unsold(); V.say("unsold", V.lines.unsold(p), key, advance); }
  }

  setInterval(() => {
    const now = Date.now(), elapsed = Math.min(1000, now - (live.tick || now)); live.tick = now;
    if (MP.is()) return;
    if (live.screen !== "room" || live.between || live.paused || !state.lot || $("#dialog").open) {
      if (live.screen === "room" && !live.between) { live.deadline = Date.now() + live.left; if (live.ai) live.aiAt = Math.max(live.aiAt, Date.now() + 800); }
      return;
    }
    const podium = $("#auctioneer"); if (podium) podium.classList.toggle("speaking", V.supported() && M.enabled.voice && V.busy());
    /* The clock and the rival paddles wait while the auctioneer is speaking. */
    if (M.enabled.voice && V.supported() && V.busy()) { live.deadline += elapsed; live.aiAt += elapsed; live.proxyAt = 0; return; }
    live.left = live.deadline - now;
    const next = A.nextPrice(state);
    if (live.limit && state.lot.leader !== state.myTeam && next <= live.limit) {
      if (!live.proxyAt) live.proxyAt = now + 600;
      else if (now >= live.proxyAt) { live.proxyAt = 0; const why = place(state.myTeam); if (why) { live.limit = 0; U.toast(why); U.update(state, live); } return; }
    }
    if (live.ai && now >= live.aiAt) { const b = live.ai; live.ai = null; if (place(b.teamId, b.amount)) planAI(); return; }
    U.clock(live.left, total());
    const sec = Math.ceil(live.left / 1000);
    if (sec <= 3 && sec > 0 && sec !== live.lastSec) { live.lastSec = sec; M.sfx.tick(); }
    if (state.lot.leader && live.left > 0) {
      const id = `${live.calls}:${lotKey()}:${state.lot.bid}`;
      /* Later in shorter clocks, so the calls never follow straight on from a bid. */
      if (!live.said && live.left <= Math.min(4500, total() * 0.45)) { live.said = 1; V.say("once", V.lines.once(), "once:" + id); return; }
      if (live.said === 1 && live.left <= Math.min(2500, total() * 0.25)) { live.said = 2; V.say("twice", V.lines.twice(), "twice:" + id); return; }
    }
    if (live.left <= 0 && !V.busy()) hammer(A.close(state));
  }, 100);

  function autoFinish() {
    if (!confirm("Let the computer bid for every human franchise until the auction ends?")) return;
    const mine = state.teams.filter(t => t.human);
    clearTimeout(live.next); live.between = true;
    mine.forEach(t => { t.human = false; });
    if (state.lot) state.lot.limits = PSL.ai.openLot(state, state.byId[state.lot.playerId]);
    for (let i = 0; i < 1000; i++) { if (!state.lot && !A.openLot(state)) break; A.resolve(state); }
    mine.forEach(t => { t.human = true; }); shownTeam = null; go("squads");
  }

  function signed() {
    if (MP.is() && state.turn < state.humans.length - 1) {
      const why = H.problem(state, A.team(state, state.myTeam));
      return why ? act(why) : MP.turn("retain", state.turn + 1);
    }
    if (!act(H.confirmSigning(state))) go("overview");
  }
  const openSetup = multi => { const s = S.load(); if (s && s.phase !== "done" && !confirm("Starting a new auction replaces your saved one. Continue?")) return; setupMulti = multi; show("setup"); };
  const actions = {
    setupMulti: () => openSetup(true),
    ready: () => { state.handoff = false; go(state.stage); },
    home: () => show("home"),
    brands: () => show("brands"),
    removeImage: el => M.removeImage(el.dataset.kind, item(el.dataset.kind, el.dataset.id)).then(redraw),
    setup: () => openSetup(false),
    restart: () => { if (confirm("Start again from franchise selection?")) { setupMulti = MP.is(); show("setup"); } },
    toRetain: () => { if (state.stage === "intro") H.openRetention(state); go("retain"); },
    keep: el => act(H.retain(state, state.myTeam, el.dataset.id)),
    skipRetain: () => { H.skipRetentions(state, state.myTeam); if (!act(H.confirmRetention(state))) go("sign"); },
    confirmRetain: () => { if (!act(H.confirmRetention(state))) go("sign"); },
    backRetain: () => go("retain"),
    pickSign: el => { pick = el.dataset.id; refresh(); window.scrollTo(0, 0); },
    cancelSign: () => { pick = null; refresh(); },
    doSign: el => { pick = null; act(H.sign(state, state.myTeam, el.dataset.id)); },
    unsign: el => act(H.unsign(state, state.myTeam, el.dataset.id)),
    skipSign: () => {
      for (const x of A.team(state, state.myTeam).squad.filter(x => x.how === "signed" && !x.announced)) H.unsign(state, state.myTeam, x.id);
      signed();
    },
    confirmSign: () => signed(),
    startAuction: () => { M.unlock(); V.reset(); A.start(state); live.paused = false; nextLot(); },
    toXI: () => { if (MP.is()) return MP.turn("xi", 0); if (!state.xi.length) state.xi = R.bestXI(R.squad(state, A.team(state, state.myTeam))).map(p => p.id); go("xi"); },
    backSquads: () => go("squads"),
    xiToggle: el => { const id = el.dataset.id, i = state.xi.indexOf(id); if (i >= 0) state.xi.splice(i, 1); else if (state.xi.length < 11) state.xi.push(id); else U.toast("Eleven already chosen: remove one first"); refresh(); },
    autoXI: () => { state.xi = R.bestXI(R.squad(state, A.team(state, state.myTeam))).map(p => p.id); refresh(); },
    clearXI: () => { state.xi = []; refresh(); },
    confirmXI: () => { const t = A.team(state, state.myTeam); if (R.xiProblems(R.squad(state, t), state.xi.map(id => state.byId[id])).length) return; shownTeam = null;
      if (MP.is()) { state.xis[t.id] = state.xi.slice(); if (state.turn < state.humans.length - 1) return MP.turn("xi", state.turn + 1); shownTeam = A.standings(state)[0].teamId; }
      go("results"); },
    saveOffline: el => { el.disabled = true; const out = $("#photoStatus"); PSL.offline.saveAll((d, n, s) => { out.textContent = `Checked ${d} of ${n}, saved ${s}`; }).then(s => { el.disabled = false; out.textContent = s ? `Saved ${s} photos on this device.` : "No photos could be downloaded. Check the internet connection, or add files yourself."; }); },
    exportPack: () => PSL.offline.exportPack().then(n => U.toast(n ? n + " pictures exported. Put photopack.js in the assets folder." : "There are no saved pictures to export yet")),
    resume: () => {
      state = S.load(); if (!state) return show("home");
      M.enabled = { sound: prefs.sound, voice: prefs.voice }; V.reset(); M.unlock();
      live.paused = true; live.limit = 0;
      resumeStage();
    },
    bid: () => { if (MP.is()) return MP.act("bid"); if (live.between) return; const why = place(state.myTeam); if (why) U.toast(why); },
    jump: () => { if (live.between) return; const n = A.nextPrice(state), why = place(state.myTeam, n + R.increment(n) * 3); if (why) U.toast(why); },
    pass: () => {
      if (MP.is()) return MP.act("pass");
      if (live.between) return;
      if (state.lot.leader === state.myTeam) return U.toast("You hold the highest bid, so you cannot pass");
      live.limit = 0; hammer(A.resolve(state));
    },
    pause: () => { live.paused ? live.paused = false : pause(); U.update(state, live); },
    testVoice: () => {
      if (!V.supported()) return U.toast("This browser has no speech voice");
      M.enabled.voice = true; M.unlock(); V.reset(); V.say("player", V.lines.test());
    },
    proxy: () => {
      if (live.limit) { live.limit = 0; U.update(state, live); return; }
      const v = Math.round(Number($("#limit").value) * 100);
      if (!(v >= A.nextPrice(state))) return U.toast("Enter at least " + A.nextPrice(state) / 100 + " crore");
      live.limit = v; live.proxyAt = 0; live.paused = false; U.update(state, live);
    },
    squads: () => U.showDialog(U.squads(state, state.myTeam)),
    squad: el => U.showDialog(U.squads(state, el.dataset.id)),
    pool: () => U.showDialog(U.pool(state)),
    compare: el => { shownTeam = el.dataset.id; refresh(); },
    mute: () => { prefs.sound = !prefs.sound; M.enabled.sound = prefs.sound; S.savePrefs(prefs); nav(); M.unlock(); },
    voice: () => { prefs.voice = !prefs.voice; M.enabled.voice = prefs.voice; S.savePrefs(prefs); nav(); if (prefs.voice) M.unlock(); V.refresh(); },
    checkPhotos: () => checkPhotos(),
    report: () => downloadReport(),
    finish: autoFinish,
    quit: () => { save(); show("home"); }
  };

  document.addEventListener("click", e => {
    const el = e.target.closest("[data-act]");
    if (el && actions[el.dataset.act]) actions[el.dataset.act](el);
    if (e.target.id === "dialogClose") { const d = $("#dialog"); if (d.close) d.close(); else d.removeAttribute("open"); }
  });
  document.addEventListener("input", e => {
    if (e.target.id !== "search") return;
    const q = e.target.value.toLowerCase();
    document.querySelectorAll("#poolRows tr").forEach(r => { r.hidden = !r.textContent.toLowerCase().includes(q); });
  });
  const item = (kind, id) => kind === "player" ? PSL.PLAYERS.find(p => p.id === id) : PSL.TEAMS.find(t => t.id === id);
  function redraw() {
    const y = window.scrollY;
    if (live.screen === "brands") U.brands();
    else if (live.screen === "room" && state.lot) M.portrait($("#face"), $("#credit"), state.byId[state.lot.playerId], prefs.photos);
    window.scrollTo(0, y);
  }
  async function checkPhotos() {
    const out = $("#photoProgress"); let done = 0;
    $("[data-act=checkPhotos]").disabled = true;
    await Promise.all(PSL.PLAYERS.map(p => M.loadPhoto(p).then(() => { done++; if (out.isConnected) out.textContent = `Checked ${done} of ${PSL.PLAYERS.length}`; })));
    if (live.screen === "brands") { redraw(); }
  }
  function downloadReport() {
    const lines = ["PSL Auction Room asset report, " + new Date().toLocaleString(), ""];
    for (const t of PSL.TEAMS) for (const kind of ["logo", "owner"]) { const r = M.status[kind + ":" + t.id]; lines.push(`${kind}\t${t.name}\t${r ? "loaded: " + r.from : "MISSING"}`); }
    for (const p of PSL.PLAYERS) { const r = M.photoStatus[p.id]; lines.push(`player\t${p.name}\t${!r ? "not checked" : r.url ? "loaded: " + r.from : "MISSING: " + r.why}`); }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/plain" }));
    a.download = "psl-asset-report.txt"; document.body.appendChild(a); a.click(); a.remove();
  }
  document.addEventListener("click", e => { if (e.target.type === "file" && live.screen === "room" && !live.between) { pause(); if (state.lot && !MP.is()) U.update(state, live); } });
  V.onText = text => { const el = $("#announce"); el.textContent = text; el.hidden = !text; };
  document.addEventListener("change", e => {
    const i = e.target;
    if (i.id === "bulk") {
      PSL.offline.addMany(Array.from(i.files)).then(r => { if (live.screen !== "brands") return; redraw(); $("#photoStatus").textContent = `Added ${r.added.length}: ${r.added.join(", ")}.` + (r.unknown.length ? ` Not matched: ${r.unknown.join(", ")}` : ""); });
      return;
    }
    if (i.type !== "file" || !i.dataset.kind || !i.files[0]) return;
    M.addImage(i.dataset.kind, item(i.dataset.kind, i.dataset.id), i.files[0])
      .then(redraw)
      .catch(() => U.toast("That picture could not be saved"));
  });
  document.addEventListener("submit", e => {
    if (e.target.id !== "setup") return;
    e.preventDefault();
    const f = new FormData(e.target), picked = f.getAll("team");
    if (setupMulti && picked.length < 2) return U.toast("Choose at least two franchises");
    prefs = { v: 3, sound: f.has("sound"), voice: f.has("voice"), photos: f.has("photos"), pace: f.get("pace") };
    S.savePrefs(prefs); S.clear(); M.online = prefs.photos;
    M.enabled = { sound: prefs.sound, voice: prefs.voice }; V.reset(); M.unlock();
    state = A.create({ teamId: f.get("team"), difficulty: f.get("difficulty"), blind: f.has("blind"), official: f.get("mode") === "official", stars: f.has("stars"),
      cfg: { squadMin: +f.get("squadMin"), squadMax: +f.get("squadMax"), overseasMax: +f.get("overseasMax") } });
    live.paused = false;
    if (!setupMulti) return go("intro");
    Object.assign(state, { mode: "multi", humans: picked, xis: {}, turn: 0 });
    state.teams.forEach(t => { t.human = picked.includes(t.id); });
    H.openRetention(state); MP.turn("retain", 0);
  });
  document.addEventListener("keydown", e => { if (live.screen === "room" && e.code === "Space" && !MP.is() && !/INPUT|BUTTON|SELECT/.test(e.target.tagName) && !$("#dialog").open) { e.preventDefault(); actions.bid(); } });
  document.addEventListener("visibilitychange", () => { if (document.hidden && live.screen === "room") { if (live.between) live.paused = true; else pause(); save(); if (state.lot && !live.between && !MP.is()) U.update(state, live); } });

  M.online = prefs.photos;
  show("home");
})(globalThis.PSL = globalThis.PSL || {});
