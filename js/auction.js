/* Auction flow: creating a game, opening lots, taking bids, selling. The state is plain data (JSON),
   and every change goes through these functions, which is where online multiplayer would plug in. */
(function (PSL) {
  "use strict";
  const R = PSL.rules, A = PSL.auction = {};

  function shuffle(list, seed) {
    return list.map(x => [PSL.ai.rand(seed + x.id), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  }
  /* Marquee set first, then category by category, with roles mixed inside each set. */
  function buildOrder(players, seed) {
    const sorted = players.slice().sort((a, b) => R.quality(b) - R.quality(a));
    const marquee = shuffle(sorted.slice(0, 16), seed), rest = sorted.slice(16);
    const order = marquee.slice();
    for (const cat of ["Platinum", "Diamond", "Gold", "Emerging", "Silver"]) order.push(...shuffle(rest.filter(p => R.category(p) === cat), seed + cat));
    return order.map(p => p.id);
  }

  A.index = state => { Object.defineProperty(state, "byId", { value: Object.fromEntries(state.players.map(p => [p.id, p])), enumerable: false, writable: true, configurable: true }); return state; };

  A.create = ({ teamId, difficulty = "hard", cfg = {}, blind = false, official = true, stars = false, seed = String(Date.now()), players = PSL.PLAYERS }) => {
    const c = Object.assign({}, R.DEFAULTS, cfg);
    const state = {
      version: 2, seed, difficulty, cfg: c, blind, official, stars,
      players: players.concat(PSL.extraPlayers().filter(x => !players.some(p => p.id === x.id))),
      teams: PSL.TEAMS.map(t => ({ id: t.id, human: t.id === teamId, purse: c.purse, budget: c.purse, squad: [] })),
      order: [], lotIndex: 0, phase: "main", stage: "intro", unsold: [], history: [], feed: [], lot: null, xi: [], myTeam: teamId,
      scale: R.scale(players, Object.assign({}, c, { squadMin: 15 }), PSL.TEAMS.length)
    };
    A.index(state);
    return state;
  };

  /* Called once retentions and direct signings are final: everyone already in a squad is left out. */
  A.start = state => {
    const taken = R.taken(state), stars = PSL.PSL12.stars;
    const released = new Set();
    for (const id of Object.keys(PSL.PSL12.squads)) for (const e of PSL.PSL12.squads[id].split(" ")) released.add(e.split(":")[0]);
    /* The 180-player database, released squad members rated 70+, and (if chosen) the unconfirmed stars. */
    const pool = state.players.filter(p => !taken.has(p.id) && (stars.includes(p.id) ? state.stars : !p.extra || (released.has(p.id) && R.quality(p) >= 70)));
    state.order = buildOrder(pool, state.seed);
    state.lotIndex = 0; state.phase = "main"; state.stage = "auction"; state.unsold = []; state.lot = null;
    return state;
  };

  A.team = (state, id) => state.teams.find(t => t.id === id);
  A.price = (state, p) => state.phase === "accelerated" ? Math.max(R.FILL_PRICE, Math.round(R.basePrice(p) * 0.7 / 5) * 5) : R.basePrice(p);
  A.nextPrice = state => state.lot.leader ? state.lot.bid + R.increment(state.lot.bid) : state.lot.base;

  /* Opens the next lot. Moves to the accelerated round, then to squad completion, when lots run out. */
  A.openLot = state => {
    if (state.phase === "done") return null;
    const full = state.teams.every(t => t.squad.length >= state.cfg.squadMax);
    if (full || state.lotIndex >= state.order.length) {
      if (!full && state.phase === "main" && state.unsold.length) {
        state.phase = "accelerated"; state.order = state.unsold.slice().sort((a, b) => R.quality(state.byId[b]) - R.quality(state.byId[a])); state.unsold = []; state.lotIndex = 0;
      } else { A.complete(state); return null; }
    }
    const p = state.byId[state.order[state.lotIndex]], base = A.price(state, p);
    state.lot = { playerId: p.id, base, bid: base, leader: null, bids: 0, limits: {}, tally: {}, log: [] };
    state.lot.limits = PSL.ai.openLot(state, p);
    return state.lot;
  };

  A.bid = (state, teamId, amount) => {
    const lot = state.lot;
    if (!lot) return "No player on the block";
    if (lot.leader === teamId) return "You are already the highest bidder";
    const min = A.nextPrice(state);
    amount = amount || min;
    if (amount < min) return "Bid must be at least " + R.money(min);
    const team = A.team(state, teamId), why = R.whyNot(state, team, state.byId[lot.playerId], amount);
    if (why) return why;
    lot.bid = amount; lot.leader = teamId; lot.bids++;
    (lot.tally = lot.tally || {})[teamId] = (lot.tally[teamId] || 0) + 1;
    (lot.log = lot.log || []).unshift({ teamId, price: amount });
    state.feed.unshift({ type: "bid", teamId, playerId: lot.playerId, price: amount });
    state.feed.length = Math.min(state.feed.length, 60);
    return "";
  };

  A.close = state => {
    const lot = state.lot; if (!lot) return null;
    const result = { playerId: lot.playerId, teamId: lot.leader, price: lot.leader ? lot.bid : 0, round: state.phase, losers: Object.keys(lot.tally || {}).filter(id => id !== lot.leader) };
    if (lot.leader) {
      const team = A.team(state, lot.leader);
      team.purse -= lot.bid; team.squad.push({ id: lot.playerId, price: lot.bid, how: "auction" });
    } else state.unsold.push(lot.playerId);
    state.history.push(result);
    state.feed.unshift({ type: lot.leader ? "sold" : "unsold", teamId: lot.leader, playerId: lot.playerId, price: result.price });
    state.feed.length = Math.min(state.feed.length, 60);
    state.lot = null; state.lotIndex++;
    return result;
  };

  /* Computer bidding finishes the lot instantly (used when you pass, and by the tests). */
  A.resolve = (state, rng) => {
    for (let guard = 0; guard < 400; guard++) {
      const next = PSL.ai.nextBid(state, rng);
      if (!next || A.bid(state, next.teamId, next.amount)) break;
    }
    return A.close(state);
  };

  /* Teams still short after both rounds sign unsold players at the minimum fee. */
  A.complete = state => {
    state.lot = null;
    for (let pass = 0; pass < 40; pass++) {
      let signed = false;
      for (const t of state.teams.slice().sort((a, b) => a.squad.length - b.squad.length)) {
        const c = R.counts(state, t), gap = R.deficit(c);
        if (!gap && c.total >= state.cfg.squadMin) continue;
        const taken = R.taken(state);
        /* Fringe squad members can be signed here too, so no team is left short of a role. */
        const free = state.players.filter(p => !PSL.PSL12.stars.includes(p.id) && !taken.has(p.id) && !R.whyNot(state, t, p, R.FILL_PRICE)).sort((a, b) => R.quality(a) - R.quality(b));
        const pick = free.find(p => c[p.role] < R.ROLE_MIN[p.role]) || free[0];
        if (!pick) continue;
        t.purse -= R.FILL_PRICE; t.squad.push({ id: pick.id, price: R.FILL_PRICE, how: "completion" });
        state.history.push({ playerId: pick.id, teamId: t.id, price: R.FILL_PRICE, round: "completion" });
        signed = true;
      }
      if (!signed) break;
    }
    state.phase = "done";
  };

  A.standings = state => state.teams.map(t => Object.assign({ teamId: t.id }, R.rate(state, t))).sort((a, b) => b.overall - a.overall);
})(globalThis.PSL = globalThis.PSL || {});
