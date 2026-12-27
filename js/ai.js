/* Computer franchises. They see only public information: purses, squads, the current bid and the player pool.
   Your auto-bid limit is kept by the screen controller and is never passed to this file. */
(function (PSL) {
  "use strict";
  const R = PSL.rules;
  const AI = PSL.ai = {};

  AI.LEVELS = {
    easy:   { noise: 0.35, skill: 0.00, strength: 0.85, enforce: 0.00, plan: 0.00 },
    medium: { noise: 0.20, skill: 0.45, strength: 0.95, enforce: 0.00, plan: 0.45 },
    hard:   { noise: 0.11, skill: 0.85, strength: 1.00, enforce: 0.65, plan: 0.80 },
    expert: { noise: 0.06, skill: 1.00, strength: 1.03, enforce: 0.75, plan: 0.95 }
  };

  const PERSONA = {
    kk: { taste: p => R.overseas(p) ? 1.22 : 0.93, aggr: 0.5, cap: 0.28 },
    lq: { taste: p => R.isEmerging(p) ? 1.35 : R.age(p) >= 33 ? 0.82 : 1.0, aggr: 0.5, cap: 0.27 },
    ms: { taste: p => R.quality(p) >= 78 ? 1.12 : 1.02, aggr: 0.9, cap: 0.30 },
    iu: { taste: p => p.role === "All-rounder" ? 1.14 : R.age(p) >= 35 ? 0.85 : 1.0, aggr: 0.3, cap: 0.24 },
    pz: { taste: () => 1.02, aggr: 0.45, cap: 0.27 },
    qg: { taste: p => R.quality(p) >= 86 ? 0.86 : R.quality(p) >= 68 ? 1.10 : 1.0, aggr: 0.2, cap: 0.22 },
    hk: { taste: p => R.quality(p) >= 84 ? 1.28 : 0.90, aggr: 0.8, cap: 0.34 },
    rp: { taste: p => p.role === "All-rounder" ? 1.10 : p.bowling >= 70 ? 1.14 : 0.97, aggr: 0.45, cap: 0.28 }
  };

  /* Repeatable random number from text, so a saved game resumes identically. */
  AI.PERSONA = PERSONA;
  const rand = AI.rand = text => {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  /* How much a player improves this squad's likely XI: 1 = neutral. */
  function fit(state, team, p) {
    const squad = R.squad(state, team), c = R.counts(state, team), q = R.quality(p);
    let f = 1;
    const rivals = squad.filter(x => x.role === p.role).map(R.quality).sort((a, b) => b - a);
    const starters = { "Batter": 5, "Wicketkeeper": 1, "All-rounder": 3, "Bowler": 5 }[p.role];
    if (rivals.length < starters) f *= q >= 75 ? 1.12 : 1.0;
    else if (q > rivals[starters - 1] + 3) f *= 1.0;
    else f *= p.role === "Wicketkeeper" ? 0.45 : 0.68;
    if (c[p.role] < R.ROLE_MIN[p.role] && state.lotIndex > state.order.length * 0.45) f *= 1.18;
    if (R.overseas(p)) {
      const better = squad.filter(x => R.overseas(x) && R.quality(x) >= q).length;
      if (better >= 4) f *= 0.3;                       // would sit on the bench: only 4 overseas play
      else if (better === 3) f *= 0.75;
    }
    return f;
  }

  /* Scarcity: few comparable players left and several rivals still short of this role. */
  function scarcity(state, p) {
    const q = R.quality(p);
    const left = state.order.slice(state.lotIndex + 1).map(id => state.byId[id]).filter(x => x.role === p.role && R.quality(x) >= q - 4).length;
    const short = state.teams.filter(t => R.counts(state, t)[p.role] < R.ROLE_MIN[p.role] + 1).length;
    if (q < 72) return 1;
    return left === 0 ? 1.22 : left < short / 2 ? 1.14 : left < short ? 1.07 : left > 14 ? 0.94 : 1;
  }

  /* Money left in the room compared with the value still to be sold. */
  function inflation(state) {
    let money = 0, slots = 0;
    for (const t of state.teams) { money += t.purse; slots += Math.max(0, state.cfg.squadMin + 1 - t.squad.length); }
    const values = state.order.slice(state.lotIndex).map(id => R.marketValue(state.byId[id], state.scale)).sort((a, b) => b - a).slice(0, slots);
    const worth = values.reduce((a, b) => a + b, 0);
    return worth ? Math.min(1.7, Math.max(0.7, money / worth)) : 1;
  }

  /* Squad planning: split the money across the XI places still open, judged against the players still to come. */
  const worth = R.worth;
  function planned(state, team, p) {
    const squad = R.squad(state, team), q = R.quality(p);
    const starters = squad.filter(x => R.quality(x) >= 75).length;
    const open = Math.max(1, 11 - starters);
    const pool = state.order.slice(state.lotIndex + 1).map(id => worth(R.quality(state.byId[id]))).sort((a, b) => b - a);
    const rivals = state.teams.filter(t => t.squad.length < state.cfg.squadMax && t.purse > 100).length || 1;
    let others = 0;
    for (let k = 0, i = 2; k < open - 1 && i < pool.length; k++, i += rivals) others += pool[i];
    const bench = Math.max(0, 16 - Math.max(team.squad.length, 11)) * 100;
    const spare = Math.max(0, team.purse - bench);
    let gain = worth(q);
    if (starters >= 11) gain = Math.max(1, gain - worth(R.quality(R.bestXI(squad).sort((a, b) => R.quality(a) - R.quality(b))[0])));
    return Math.min(spare * gain / (gain + others + 2), team.purse * 0.36);
  }

  /* The team's secret ceiling for the player now on the block. */
  AI.valuation = (state, team, p) => {
    const lvl = AI.LEVELS[state.difficulty], per = PERSONA[team.id], cfg = state.cfg;
    const market = R.marketValue(p, state.scale);
    const luck = Math.exp((rand(state.seed + team.id + p.id) - 0.5) * 2 * lvl.noise);
    const open = Math.max(1, cfg.squadMin - team.squad.length);
    const roomOpen = state.teams.reduce((n, t) => n + Math.max(1, cfg.squadMin - t.squad.length), 0);
    const mine = team.purse / open, room = state.teams.reduce((n, t) => n + t.purse, 0) / roomOpen;
    let simple = market * (1 + (inflation(state) - 1) * lvl.skill);
    simple *= Math.min(1.35, Math.max(0.6, Math.pow(mine / room, 0.5)));   // rich teams push, poor teams conserve
    simple = Math.min(simple, Math.max(team.purse * per.cap, mine * (1.2 + per.aggr)));
    let v = lvl.plan ? simple * (1 - lvl.plan) + planned(state, team, p) * lvl.plan : simple;
    v *= lvl.strength * per.taste(p) * luck;
    v *= 1 + (fit(state, team, p) - 1) * Math.max(0.35, lvl.skill);
    v *= 1 + (scarcity(state, p) - 1) * lvl.skill;
    /* Unspent money is wasted: from mid-auction, a rich team must start using it. */
    if (state.phase === "accelerated" || state.lotIndex > state.order.length * 0.2) {
      const each = team.purse / Math.max(1, cfg.squadMin + 2 - team.squad.length);
      v = Math.max(v, Math.min(each * (R.quality(p) >= 76 ? 1.2 : 0.5) * lvl.skill * fit(state, team, p), market * 1.7));
    }
    const owed = (cfg.minSpend || 0) - R.spent(team);                    // PSL 12 minimum spend
    if (owed > 0 && team.squad.length >= 8) v = Math.max(v, Math.min(owed / Math.max(1, cfg.squadMin - team.squad.length) * 1.1, market * 1.8) * (fit(state, team, p) >= 0.6 ? 1 : 0.4));
    if (state.phase === "accelerated") v *= 0.92 + (team.squad.length < cfg.squadMin ? 0.3 : 0);
    const squad = R.squad(state, team);
    if (squad.length >= 9 && lvl.skill > 0) {             // strong teams pay for the XI, not the bench
      const enters = R.bestXI(squad.concat(p)).includes(p);
      v *= enters ? 1 + 0.18 * lvl.skill : 1 - 0.12 * lvl.skill;
    }
    if (R.quality(p) >= 88) v *= 1 + 0.06 * lvl.skill;                  // marquee names draw a fight
    if (lvl.skill > 0.8) {                       // Hard and Expert do not let solid players go cheaply
      const each = team.purse / Math.max(1, cfg.squadMin - team.squad.length), q = R.quality(p);
      if (q >= 70 && q < 84 && fit(state, team, p) >= 0.9) v = Math.max(v, Math.min(each * 1.15, market * 1.5));
    }
    return Math.round(Math.min(v, team.purse));
  };

  /* Stars are never left cheap: on Hard and Expert at least two rivals who can use the player will go past his guide
     price, and now and then one team gets carried away. Nobody passes 1.8 times the guide or its purse. */
  function contest(state, p, limits) {
    const lvl = AI.LEVELS[state.difficulty], market = R.marketValue(p, state.scale), q = R.quality(p);
    const able = state.teams.filter(t => !t.human && !R.whyNot(state, t, p, state.lot ? state.lot.base : R.basePrice(p)));
    if (!able.length) return;
    const draw = (tag, t) => rand(tag + state.seed + t.id + p.id);
    if (q >= 82 && lvl.enforce && state.phase === "main") {
      const keen = able.slice().sort((a, b) => b.purse * PERSONA[b.id].taste(p) * (0.6 + draw("c", b)) - a.purse * PERSONA[a.id].taste(p) * (0.6 + draw("c", a))).slice(0, q >= 86 ? 3 : 2);
      for (const t of keen) {
        const slots = Math.max(1, state.cfg.squadMin - t.squad.length);
        const afford = Math.min(t.purse * 0.3, t.purse - (slots - 1) * 45);
        limits[t.id] = Math.max(limits[t.id], Math.round(Math.min(afford, market * lvl.enforce * (1.1 + draw("m", t) * 0.4))));
      }
    }
    if (q >= 74 && rand("s" + state.seed + p.id) < 0.12 * lvl.skill) {       // surprise bidder
      const t = able[Math.floor(rand("t" + state.seed + p.id) * able.length)];
      limits[t.id] = Math.max(limits[t.id], Math.min(Math.round(limits[t.id] * 1.4), Math.round(t.purse * 0.3)));
    }
    for (const t of able) limits[t.id] = Math.round(Math.min(limits[t.id], market * 1.8, t.purse));
  }

  /* Prepare every computer team's limit when a lot opens. */
  AI.openLot = (state, p) => {
    const limits = {};
    for (const t of state.teams) if (!t.human) {
      let max = AI.valuation(state, t, p);
      const lvl = AI.LEVELS[state.difficulty];
      /* Price enforcing: stop rivals getting stars cheaply, at some risk of winning. */
      const floor = R.marketValue(p, state.scale) * lvl.enforce * (0.85 + rand("e" + state.seed + t.id + p.id) * 0.3);
      if (rand("f" + state.seed + t.id + p.id) < 0.35) max = Math.max(max, Math.min(floor, t.purse * 0.2));
      limits[t.id] = max;
    }
    contest(state, p, limits);
    return limits;
  };

  /* In a long war above the guide price, a team may suddenly drop out. Calmer personalities do so more often. */
  const walksAway = (state, t, p, price) => state.lot.bids >= 7 && price > R.marketValue(p, state.scale) * 1.05 &&
    rand("w" + state.seed + t.id + p.id) < 0.35 * (1 - PERSONA[t.id].aggr);

  /* Which computer team bids next, how much, and how long it "thinks". Returns null if none will. */
  AI.nextBid = (state, rng = Math.random) => {
    const lot = state.lot, p = state.byId[lot.playerId];
    const price = PSL.auction.nextPrice(state);
    const keen = state.teams.filter(t => !t.human && t.id !== lot.leader && lot.limits[t.id] >= price && !walksAway(state, t, p, price) && !R.whyNot(state, t, p, price));
    if (!keen.length) return null;
    const weights = keen.map(t => (lot.limits[t.id] - price) / price + 0.15 + PERSONA[t.id].aggr * 0.5);
    let x = rng() * weights.reduce((a, b) => a + b, 0), i = 0;
    while ((x -= weights[i]) > 0 && i < keen.length - 1) i++;
    const team = keen[i], per = PERSONA[team.id], lvl = AI.LEVELS[state.difficulty];
    let amount = price;
    if (rng() < per.aggr * 0.3 && lot.limits[team.id] > price * 1.35) {          // jump bid
      const jump = price + R.increment(price) * (rng() < 0.3 ? 4 : 2);
      if (jump <= lot.limits[team.id] && !R.whyNot(state, team, p, jump)) amount = jump;
    }
    let delay = 700 + rng() * 2200 - per.aggr * 500;
    if (lvl.skill > 0.8 && (team.id === "pz" || team.id === "qg") && rng() < 0.45) delay = 4500 + rng() * 2200;   // late strike
    return { teamId: team.id, amount, delay: Math.max(500, delay) };
  };
})(globalThis.PSL = globalThis.PSL || {});
