/* Auction rules and squad maths. No screen code here, so it can run on a server later. */
(function (PSL) {
  "use strict";
  const DEFAULTS = Object.assign({}, PSL.PSL12.rules);                                    // money is in lakh (100 lakh = 1 crore)
  const ROLE_MIN = { "Batter": 3, "Wicketkeeper": 1, "All-rounder": 2, "Bowler": 4 };
  const FILL_PRICE = 30;                                                                  // cheapest possible signing
  const YEAR = 2027;

  const R = PSL.rules = { DEFAULTS, ROLE_MIN, FILL_PRICE, YEAR };

  const crore = l => (l / 100).toFixed(2).replace(/\.?0+$/, "");
  R.money = l => "PKR " + crore(l) + " crore";
  R.short = l => crore(l) + " Cr";
  R.increment = p => p < 100 ? 5 : p < 200 ? 10 : p < 500 ? 20 : p < 1000 ? 25 : 50;
  R.age = p => YEAR - p.born;
  R.overseas = p => p.country !== "PAK";
  R.quality = p => {
    if (p.role === "Bowler") return p.bowling;
    if (p.role === "All-rounder") { const hi = Math.max(p.batting, p.bowling), lo = Math.min(p.batting, p.bowling); return Math.min(96, hi + Math.max(0, lo - 55) * 0.25); }
    return p.batting;
  };
  R.isEmerging = p => R.age(p) <= 23;
  R.category = p => { const q = R.quality(p); return q >= 86 ? "Platinum" : q >= 80 ? "Diamond" : q >= 73 ? "Gold" : R.isEmerging(p) ? "Emerging" : "Silver"; };
  R.basePrice = p => p.base || { Platinum: 200, Diamond: 120, Gold: 80, Silver: 50, Emerging: 30 }[R.category(p)];

  R.worth = q => Math.pow(Math.max(0, q - 68), 1.5) + 2;      // value rises faster than the rating
  const rawValue = p => R.worth(R.quality(p));
  /* Scale market values to the money in the room, so prices stay sensible if you edit the database. */
  R.scale = (players, cfg, teamCount) => {
    const bought = players.map(rawValue).sort((a, b) => b - a).slice(0, teamCount * cfg.squadMin + 8);
    return (teamCount * cfg.purse * 0.95) / bought.reduce((a, b) => a + b, 0);
  };
  R.marketValue = (p, scale) => Math.max(R.basePrice(p), Math.round(rawValue(p) * scale / 5) * 5);

  R.squad = (state, team) => team.squad.map(s => state.byId[s.id]);
  R.counts = (state, team) => {
    const c = { total: team.squad.length, overseas: 0, "Batter": 0, "Wicketkeeper": 0, "All-rounder": 0, "Bowler": 0 };
    for (const p of R.squad(state, team)) { c[p.role]++; if (R.overseas(p)) c.overseas++; }
    return c;
  };
  R.deficit = c => Object.keys(ROLE_MIN).reduce((n, r) => n + Math.max(0, ROLE_MIN[r] - c[r]), 0);

  /* Returns "" when the bid is legal, otherwise the reason it is not. */
  R.whyNot = (state, team, p, price) => {
    const cfg = state.cfg, c = R.counts(state, team);
    if (c.total >= cfg.squadMax) return "Squad is full";
    if (R.overseas(p) && c.overseas >= cfg.overseasMax) return "Overseas limit reached";
    if (price > team.purse) return "Not enough purse";
    c.total++; c[p.role]++; if (R.overseas(p)) c.overseas++;
    const roleGap = R.deficit(c);
    if (roleGap > cfg.squadMax - c.total) return "Remaining slots are needed for other roles";
    const stillNeeded = Math.max(roleGap, cfg.squadMin - c.total);
    if (team.purse - price < stillNeeded * FILL_PRICE) return "Must keep " + R.money(stillNeeded * FILL_PRICE) + " to complete the squad";
    /* Keep enough Pakistani players unsold for every other team to finish a legal squad. */
    if (!R.overseas(p)) {
      const taken = R.taken(state);
      const left = state.players.filter(x => !x.extra && !R.overseas(x) && x.id !== p.id && !taken.has(x.id));
      let need = 0, needAny = 0;
      for (const t of state.teams) if (t !== team) {
        const o = R.counts(state, t);
        need += Math.max(0, ROLE_MIN[p.role] - o[p.role]);
        needAny += Math.max(R.deficit(o), cfg.squadMin - o.total - (cfg.overseasMax - o.overseas));
      }
      if (c[p.role] > ROLE_MIN[p.role] && left.filter(x => x.role === p.role).length < need) return "Rivals still need the remaining Pakistani " + p.role.toLowerCase() + "s";
      if (c.total > cfg.squadMin && left.length < needAny) return "Rivals still need the remaining Pakistani players";
    }
    return "";
  };
  R.taken = state => { const s = new Set(); for (const t of state.teams) for (const x of t.squad) s.add(x.id); return s; };

  /* ---------- PSL 12 budgets ---------- */
  const hasDirect = team => team.squad.some(x => x.how === "signed" || x.direct);
  R.budget = (state, team) => state.cfg.enhanced && hasDirect(team) ? state.cfg.enhanced : state.cfg.purse;
  R.spent = team => team.squad.reduce((n, x) => n + x.price, 0);
  R.recalc = (state, team) => { team.budget = R.budget(state, team); team.purse = team.budget - R.spent(team); };

  /* Is this XI legal? Returns the list of problems. A rule the squad cannot possibly meet is not enforced. */
  R.xiProblems = (players, xi) => {
    const out = [], need = Math.min(11, players.length);
    if (xi.length !== need) out.push("Pick " + need + " players (" + xi.length + " chosen)");
    if (xi.filter(R.overseas).length > 4) out.push("No more than 4 overseas players");
    if (players.some(p => p.role === "Wicketkeeper") && !xi.some(p => p.role === "Wicketkeeper")) out.push("Pick a wicketkeeper");
    const best = R.bestXI(players).filter(p => p.bowling >= 60).length;
    if (xi.filter(p => p.bowling >= 60).length < Math.min(5, best)) out.push("Pick at least " + Math.min(5, best) + " bowling options");
    return out;
  };

  /* Best XI: at most 4 overseas, at least 1 keeper and 5 bowling options. */
  R.bestXI = players => {
    const xi = [];
    const canAdd = p => !xi.includes(p) && xi.length < 11 && (!R.overseas(p) || xi.filter(R.overseas).length < 4);
    const take = (list, n) => { for (const p of list) { if (n <= 0) break; if (canAdd(p)) { xi.push(p); n--; } } };
    const by = f => players.slice().sort((a, b) => f(b) - f(a));
    take(by(R.quality).filter(p => p.role === "Wicketkeeper"), 1);
    take(by(p => p.bowling).filter(p => p.bowling >= 60), 5);
    take(by(p => p.batting).filter(p => p.batting >= 60), 6 - xi.filter(p => p.batting >= 70).length);
    take(by(R.quality), 11);
    return xi;
  };

  R.rate = (state, team) => {
    const squad = R.squad(state, team), own = (state.xis && state.xis[team.id]) || (state.mode === "multi" ? null : state.xi), chosen = team.human && own && own.length === Math.min(11, squad.length) && own.every(id => squad.some(p => p.id === id));
    const xi = chosen ? own.map(id => state.byId[id]) : R.bestXI(squad), c = R.counts(state, team);
    const avgTop = (list, f, n) => { const v = list.map(f).sort((a, b) => b - a).slice(0, n); while (v.length < n) v.push(30); return v.reduce((a, b) => a + b, 0) / n; };
    const batting = avgTop(xi, p => p.batting, 7);
    const bowling = avgTop(xi, p => p.bowling, 5);
    const depth = avgTop(squad.filter(p => !xi.includes(p)), R.quality, 5);
    const gap = R.deficit(c) + Math.max(0, state.cfg.squadMin - c.total);
    const balance = Math.max(0, 100 - gap * 12 - (xi.some(p => p.role === "Wicketkeeper") ? 0 : 20) - Math.max(0, 5 - xi.filter(p => p.bowling >= 60).length) * 10);
    const overall = batting * 0.39 + bowling * 0.39 + depth * 0.14 + balance * 0.08;
    return { overall, batting, bowling, depth, balance, xi };
  };
})(globalThis.PSL = globalThis.PSL || {});
