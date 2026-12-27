/* Retentions and direct signings. No screen code: every change to the squads before the auction happens here. */
(function (PSL) {
  "use strict";
  const R = PSL.rules, H = PSL.phases = {};
  const D = () => PSL.PSL12;
  const team = (state, id) => PSL.auction.team(state, id);
  const rand = t => PSL.ai.rand(t);

  H.previous = id => D().squads[id].split(" ").map(e => { const [pid, price, d] = e.split(":"); return { id: pid, price: Number(price), direct: d === "d" }; });
  const announced = id => (D().announced[id] || []).map(([pid, fee, how]) => ({ id: pid, fee, how }));
  H.announcedOwner = pid => Object.keys(D().announced).find(t => announced(t).some(a => a.id === pid)) || null;

  /* Published fee where there is one; otherwise a game estimate from the rating. */
  H.signingPrice = p => {
    const t = H.announcedOwner(p.id), a = t && announced(t).find(x => x.id === p.id);
    if (a && a.fee) return { price: a.fee, estimate: false };
    const q = R.quality(p);
    return { price: q >= 88 ? 1000 : q >= 82 ? 750 : q >= 78 ? 600 : 450, estimate: true };
  };

  /* Last season's squad, with the price of keeping each player and why a player cannot be kept. */
  H.candidates = (state, id) => H.previous(id).map(x => {
    const p = state.byId[x.id], owner = H.announcedOwner(x.id);
    let blocked = "";
    if (state.official && owner && owner !== id) blocked = "Has signed with " + PSL.TEAMS.find(t => t.id === owner).name;
    const a = owner === id && announced(id).find(y => y.id === x.id);
    const price = state.official && a ? a.fee || (a.how === "signed" ? H.signingPrice(p).price : x.price) : x.price || H.signingPrice(p).price;
    return { id: x.id, p, previous: x.price, price, direct: x.direct, blocked };
  });

  H.directCount = t => t.squad.filter(x => x.how === "signed").length;
  const need = (state, t) => Math.max(0, state.cfg.squadMin - t.squad.length) * R.FILL_PRICE;

  /* Why the squad as it stands is not allowed. Empty string = fine. */
  H.problem = (state, t) => {
    const cfg = state.cfg, c = R.counts(state, t);
    R.recalc(state, t);
    if (t.squad.length > cfg.maxKept) return `No more than ${cfg.maxKept} players can be kept, including direct signings`;
    if (c.overseas > cfg.overseasMax) return "Overseas limit reached";
    if (t.purse < need(state, t)) return "Not enough purse left to complete the squad";
    if (t.squad.length === cfg.maxKept) {
      const top = H.previous(t.id).filter(x => x.price >= cfg.topTier), kept = new Set(t.squad.map(x => x.id));
      if (top.length && top.every(x => kept.has(x.id))) return `Using all ${cfg.maxKept} places means releasing at least one of last season's top-price players (${R.short(cfg.topTier)} or more)`;
    }
    return "";
  };

  /* Adds or removes one player and keeps the money right. Returns "" or the reason it was refused. */
  function toggle(state, t, entry) {
    const i = t.squad.findIndex(x => x.id === entry.id), before = t.squad.slice();
    if (i >= 0) t.squad.splice(i, 1);
    else {
      if (state.teams.some(o => o.squad.some(x => x.id === entry.id))) return "Already in a squad";
      if (t.squad.length >= state.cfg.maxKept) return `No more than ${state.cfg.maxKept} players can be kept, including direct signings`;
      const c = R.counts(state, t);
      if (R.overseas(state.byId[entry.id]) && c.overseas >= state.cfg.overseasMax) return "Overseas limit reached";
      t.squad.push(entry);
    }
    R.recalc(state, t);
    if (i < 0 && t.purse < need(state, t)) { t.squad = before; R.recalc(state, t); return "Not enough purse"; }
    return "";
  }
  H.retain = (state, teamId, pid) => {
    const t = team(state, teamId), had = t.squad.find(x => x.id === pid);
    if (had && had.how === "signed") return toggle(state, t, had);
    const c = H.candidates(state, teamId).find(x => x.id === pid);
    if (!c) return "Not in last season's squad";
    if (c.blocked) return c.blocked;
    return toggle(state, t, { id: pid, price: c.price, how: "retained", direct: c.direct });
  };
  H.skipRetentions = (state, teamId) => { const t = team(state, teamId); t.squad = t.squad.filter(x => x.how !== "retained"); R.recalc(state, t); };

  /* Official mode: the real announced signings and retentions are filled in before anyone chooses. */
  H.applyAnnounced = (state, teamId) => {
    const t = team(state, teamId);
    for (const a of announced(teamId)) {
      if (t.squad.some(x => x.id === a.id)) continue;
      const p = state.byId[a.id], prev = H.previous(teamId).find(x => x.id === a.id);
      const price = a.fee || (a.how === "signed" ? H.signingPrice(p).price : prev.price);
      t.squad.push({ id: a.id, price, how: a.how, direct: !!(prev && prev.direct), announced: true });
    }
    R.recalc(state, t);
  };

  /* Who may be signed directly: announced PSL 12 signings, and overseas stars who were in no PSL 11 squad. */
  H.eligible = state => {
    const taken = R.taken(state), played = new Set();
    for (const id of Object.keys(D().squads)) for (const x of H.previous(id)) played.add(x.id);
    return state.players.filter(p => {
      if (taken.has(p.id) || !R.overseas(p)) return false;
      if (H.announcedOwner(p.id)) return true;
      if (D().stars.includes(p.id) && !state.stars) return false;
      return !played.has(p.id) && R.quality(p) >= 80;
    }).sort((a, b) => R.quality(b) - R.quality(a));
  };
  H.sign = (state, teamId, pid) => {
    const t = team(state, teamId), p = state.byId[pid];
    if (H.directCount(t) >= state.cfg.directLimit) return "Only " + state.cfg.directLimit + " direct signing is allowed";
    if (!H.eligible(state).includes(p)) return "This player is not eligible for a direct signing";
    return toggle(state, t, { id: pid, price: H.signingPrice(p).price, how: "signed" });
  };
  H.unsign = (state, teamId, pid) => { const t = team(state, teamId), e = t.squad.find(x => x.id === pid && x.how === "signed"); return e ? toggle(state, t, e) : ""; };

  const appeal = (state, t, p) => R.worth(R.quality(p)) * PSL.ai.PERSONA[t.id].taste(p) * (0.8 + rand("k" + state.seed + t.id + p.id) * 0.4);

  /* Computer retentions: the best value for its style, a role at a time, keeping about half the purse for the auction. */
  H.aiRetain = (state, teamId) => {
    const t = team(state, teamId);
    const want = Math.max(3 + Math.floor(rand("n" + state.seed + teamId) * 4), t.squad.length + 1 + Math.floor(rand("m" + state.seed + teamId) * 3));
    /* A share of what is left after any signings, on top of what they already cost. */
    const share = { hk: 0.62, ms: 0.6, qg: 0.45, iu: 0.5 }[teamId] || 0.54;
    /* In Custom mode the signings come later, so money is held back for one. */
    const limit = R.spent(t) + (R.budget(state, t) - R.spent(t)) * share - (state.official ? 0 : 450);
    const list = H.candidates(state, teamId).filter(c => !c.blocked && R.quality(c.p) >= 70)
      .map(c => ({ c, v: appeal(state, t, c.p) / Math.pow(c.price + 150, 0.6) })).sort((a, b) => b.v - a.v);
    for (const { c } of list) {
      if (t.squad.length >= Math.min(want, state.cfg.maxKept)) break;
      const counts = R.counts(state, t);
      if (counts[c.p.role] >= (c.p.role === "Wicketkeeper" ? 1 : 3) || R.spent(t) + c.price > limit) continue;
      H.retain(state, teamId, c.id);
    }
    while (H.problem(state, t)) {                                // release the dearest until the squad is legal
      const out = t.squad.filter(x => x.how === "retained").sort((a, b) => b.price - a.price)[0];
      if (!out) break;
      t.squad.splice(t.squad.indexOf(out), 1); R.recalc(state, t);
    }
  };

  /* Computer direct signings (Custom mode): in a random order, one each at most, and some teams pass. */
  H.aiSign = state => {
    const order = state.teams.filter(t => !t.human).sort((a, b) => rand("o" + state.seed + a.id) - rand("o" + state.seed + b.id));
    for (const t of order) {
      if (H.directCount(t) >= state.cfg.directLimit || rand("skip" + state.seed + t.id) < 0.15) continue;
      const pick = H.eligible(state).map(p => ({ p, v: appeal(state, t, p) / Math.pow(H.signingPrice(p).price, 0.4) }))
        .sort((a, b) => b.v - a.v).find(x => R.spent(t) + H.signingPrice(x.p).price <= state.cfg.enhanced * 0.65);
      if (pick && !H.sign(state, t.id, pick.p.id) && H.problem(state, t)) H.unsign(state, t.id, pick.p.id);
    }
  };

  /* Stage changes. Computer teams decide first, so nothing the human does later changes their picks. */
  H.openRetention = state => {
    if (state.official) for (const t of state.teams) H.applyAnnounced(state, t.id);
    for (const t of state.teams) if (!t.human) H.aiRetain(state, t.id);
    state.stage = "retain";
  };
  H.confirmRetention = state => { const why = H.problem(state, team(state, state.myTeam)); if (!why) state.stage = "sign"; return why; };
  H.confirmSigning = state => {
    const why = H.problem(state, team(state, state.myTeam));
    if (why) return why;
    if (!state.official) H.aiSign(state);
    state.stage = "overview";
    return "";
  };
})(globalThis.PSL = globalThis.PSL || {});
