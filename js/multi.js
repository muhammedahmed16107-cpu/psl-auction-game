/* Same-device multiplayer: management turns, hand-over screens and turn-based bidding.
   state.myTeam is always the franchise whose turn it is, so the single-player screens are reused. */
(function (PSL) {
  "use strict";
  const R = PSL.rules, A = PSL.auction, U = PSL.ui;
  PSL.delays = PSL.delays || { ai: 900, lock: 600 };
  PSL.multi = ctx => {
    const $ = U.$, st = ctx.state, is = () => !!st() && st().mode === "multi";
    let timer = null, lockUntil = 0;
    const meta = id => PSL.TEAMS.find(t => t.id === id);
    const card = (id, line) => { const t = meta(id); return `${U.h.frame(id, "small")}<div>${U.h.logo(id, "big")}<h2>${t.name}</h2><p>${U.h.esc(t.owner.name)}</p><p><b>${line}</b></p></div>`; };
    const M = { is };

    M.handoff = () => {
      const s = st(), what = { retain: "choose your retentions", sign: "choose your direct signing", xi: "pick your playing XI" }[s.stage];
      U.h.html($("#app"), `<section class="intro handoff">${card(s.myTeam, "Pass the device: " + what)}<button class="gold paddle" data-act="ready">I am ${meta(s.myTeam).short}, continue</button></section>`);
    };
    /* Gives the device to human number i for a stage. */
    M.turn = (stage, i) => {
      const s = st(); s.turn = i; s.myTeam = s.humans[i]; s.xi = (s.xis[s.myTeam] || []).slice();
      if (stage === "xi" && !s.xi.length) s.xi = R.bestXI(R.squad(s, A.team(s, s.myTeam))).map(p => p.id);
      s.handoff = true; ctx.go(stage);
    };

    const canBid = (s, id) => s.lot.leader !== id && !s.lot.passed[id] && !R.whyNot(s, A.team(s, id), s.byId[s.lot.playerId], A.nextPrice(s));
    /* The next human after the last one who acted; the starting seat rotates with each lot. */
    const nextHuman = s => {
      const n = s.humans.length, from = s.lot.last == null ? s.lotIndex % n : (s.lot.last + 1) % n;
      for (let k = 0; k < n; k++) { const id = s.humans[(from + k) % n]; if (canBid(s, id)) return id; }
      return null;
    };
    function draw() {
      const s = st(), lot = s.lot, id = lot.turn;
      if (id) s.myTeam = id;
      U.update(s, { paused: false, limit: 0, ai: null });
      const next = A.nextPrice(s), bid = $("#bidBtn"), pass = $("#passBtn");
      $(".room").classList.add("multi");
      let bar = $("#turnbar");
      if (!bar) { bar = document.createElement("section"); bar.id = "turnbar"; bar.className = "card turnbar"; $(".stage").prepend(bar); }
      const key = id || "ai";
      if (bar.dataset.key !== key) { bar.dataset.key = key; U.h.html(bar, id ? card(id, "Your turn to bid or pass") : "<h2>Computer franchises are bidding…</h2>"); }
      bid.textContent = id ? `BID ${R.short(next)} (${meta(id).short})` : "Please wait";
      pass.textContent = id ? `PASS (${meta(id).short})` : "PASS";
      bid.disabled = pass.disabled = !id;
      $("#reason").textContent = Object.keys(lot.passed).length ? "Passed on this player: " + Object.keys(lot.passed).map(x => meta(x).short).join(", ") : "";
    }
    /* Decides who acts next from the saved lot, so a refresh carries on exactly here. */
    M.step = () => {
      clearTimeout(timer);
      const s = st(), lot = s && s.lot;
      if (!lot || ctx.live.screen !== "room" || ctx.live.between) return;
      lot.passed = lot.passed || {};
      const human = lot.aiDue ? null : nextHuman(s);
      if (human) { if (lot.turn !== human) lockUntil = Date.now() + PSL.delays.lock; lot.turn = human; ctx.save(); draw(); return; }
      lot.turn = null; ctx.save(); draw();
      timer = setTimeout(() => {
        if (st() !== s || s.lot !== lot || ctx.live.screen !== "room") return;
        if ($("#dialog").open) return M.step();
        const b = PSL.ai.nextBid(s), placed = b && !A.bid(s, b.teamId, b.amount);
        lot.aiDue = false;
        if (placed) { PSL.media.sfx.bid(); PSL.voice.say("bid", PSL.voice.lines.bid(meta(b.teamId).name, lot.bid), `bid:${s.lotIndex}:${s.phase}:${lot.bid}`); }
        if (!placed && !nextHuman(s)) ctx.hammer(A.close(s)); else M.step();
      }, PSL.delays.ai);
    };
    M.act = kind => {
      const s = st(), lot = s.lot;
      if (ctx.live.between || !lot || !lot.turn || Date.now() < lockUntil) return;
      const id = lot.turn; lot.turn = null; lot.last = s.humans.indexOf(id);
      if (kind === "pass") lot.passed[id] = true;
      else {
        const why = A.bid(s, id);
        if (why) U.toast(why);
        else { lot.aiDue = true; PSL.media.sfx.mine(); PSL.voice.say("bid", PSL.voice.lines.bid(meta(id).name, lot.bid), `bid:${s.lotIndex}:${s.phase}:${lot.bid}`); }
      }
      M.step();
    };
    return M;
  };
})(globalThis.PSL = globalThis.PSL || {});
