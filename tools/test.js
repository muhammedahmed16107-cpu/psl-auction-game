/* Run with:  node tools/test.js [auctions per setting]   Plays complete games and checks that no rule is broken. */
const path = require("path");
for (const f of ["data/teams.js", "data/players.js", "data/psl12.js", "js/rules.js", "js/ai.js", "js/auction.js", "js/phases.js"]) require(path.join(__dirname, "..", f));
const P = globalThis.PSL, R = P.rules, A = P.auction, H = P.phases;
const seeded = n => { let i = 0; return () => P.ai.rand(n + ":" + (i++)); };
let failures = 0, games = 0, belowMin = 0, teamGames = 0;
const check = (ok, msg) => { if (!ok) { failures++; if (failures < 20) console.log("FAIL", msg); } };

/* factor > 0: your seat bids up to guide value x factor. 0: the computer's rules only (you never bid). */
function play(seed, difficulty, teamId, factor, official, keeps) {
  const s = A.create({ teamId, difficulty, seed, official }), rng = seeded(seed), me = A.team(s, teamId);
  H.openRetention(s);
  check(official || me.squad.length === 0, seed + " human was given players without asking");
  check(me.squad.every(x => x.announced), seed + " human had a non-announced player auto-added");
  if (keeps) H.aiRetain(s, teamId);                         // your seat retains and signs as sensibly as a rival
  check(!H.confirmRetention(s), seed + " retention confirm: " + H.problem(s, me));
  if (keeps) { const pick = H.eligible(s).find(p => R.spent(me) + H.signingPrice(p).price <= 3000); if (pick) H.sign(s, teamId, pick.id); if (H.problem(s, me)) H.unsign(s, teamId, pick.id); }
  check(!H.confirmSigning(s), seed + " signing confirm: " + H.problem(s, me));
  for (const t of s.teams) {
    check(t.squad.length <= s.cfg.maxKept, seed + " kept " + t.squad.length);
    check(official || H.directCount(t) <= 1, seed + " direct limit " + t.id);
    check(t.purse >= 0, seed + " pre-auction purse " + t.id);
  }
  const kept = R.taken(s);
  A.start(s);
  check(s.order.every(id => !kept.has(id)), seed + " a kept player is in the auction");
  let lots = 0;
  while (A.openLot(s)) {
    const p = s.byId[s.lot.playerId];
    check(!kept.has(p.id), seed + " kept player on the block " + p.id);
    const want = () => factor && s.lot.leader !== teamId && A.nextPrice(s) <= R.marketValue(p, s.scale) * factor && !R.whyNot(s, me, p, A.nextPrice(s));
    for (let g = 0; g < 500; g++) {
      if (want()) A.bid(s, teamId);
      const n = P.ai.nextBid(s, rng);
      if (!n || A.bid(s, n.teamId, n.amount)) { if (want()) continue; break; }
    }
    A.close(s); check(++lots < 600, "auction did not end");
  }
  games++;
  const seen = new Set();
  for (const t of s.teams) {
    const c = R.counts(s, t), spent = R.spent(t);
    check(t.purse >= 0 && t.purse + spent === t.budget, `${seed} ${t.id} purse ${t.purse} spent ${spent} budget ${t.budget}`);
    check(t.budget === (t.squad.some(x => x.how === "signed" || x.direct) ? 5050 : 4500), `${seed} ${t.id} budget ${t.budget}`);
    check(c.total >= s.cfg.squadMin && c.total <= s.cfg.squadMax, `${seed} ${t.id} squad ${c.total}`);
    check(c.overseas <= s.cfg.overseasMax, `${seed} ${t.id} overseas ${c.overseas}`);
    check(R.deficit(c) === 0, `${seed} ${t.id} roles ${JSON.stringify(c)}`);
    for (const x of t.squad) { check(!seen.has(x.id), "duplicate " + x.id); seen.add(x.id); }
    if (!t.human) { teamGames++; if (spent < s.cfg.minSpend) belowMin++; }
    const xi = R.bestXI(R.squad(s, t));
    check(!R.xiProblems(R.squad(s, t), xi).length, `${seed} ${t.id} auto XI: ${R.xiProblems(R.squad(s, t), xi)}`);
  }
  return s;
}

/* Retention rules */
{
  const s = A.create({ teamId: "pz", seed: "r", official: false }); H.openRetention(s);
  const me = A.team(s, "pz"), ids = H.candidates(s, "pz").filter(c => !c.blocked).sort((a, b) => a.price - b.price).map(c => c.id);
  check(!H.retain(s, "pz", ids[0]) && me.squad.length === 1, "select");
  check(me.purse === 4500 - me.squad[0].price || me.squad[0].direct, "deduction");
  check(!H.retain(s, "pz", ids[0]) && me.squad.length === 0 && me.purse === 4500, "deselect");
  for (const id of ids.slice(0, 7)) H.retain(s, "pz", id);
  check(me.squad.length === 7, "seven kept, got " + me.squad.length);
  check(/No more than 7/.test(H.retain(s, "pz", ids[8])), "eighth refused");
  H.skipRetentions(s, "pz"); check(me.squad.length === 0 && me.purse === 4500, "skip retention");
  const top = ids.filter(id => H.candidates(s, "pz").find(c => c.id === id).previous >= 420);
  for (const id of top.concat(ids).filter((v, i, a) => a.indexOf(v) === i).slice(0, 7)) H.retain(s, "pz", id);
  check(me.squad.length === 7 && /releasing at least one/.test(H.problem(s, me)), "top-tier release rule: " + H.problem(s, me));
  check(H.confirmRetention(s) !== "" && s.stage === "retain", "illegal retention cannot be confirmed");
}
/* Direct signing rules */
{
  const s = A.create({ teamId: "kk", seed: "d", official: false }); H.openRetention(s); H.confirmRetention(s);
  const me = A.team(s, "kk"), list = H.eligible(s);
  check(list.length > 5, "eligible list " + list.length);
  check(!H.sign(s, "kk", list[0].id) && me.budget === 5050 && me.purse === 5050 - H.signingPrice(list[0]).price, "sign + enhanced purse");
  check(/Only 1/.test(H.sign(s, "kk", H.eligible(s)[0].id)), "second signing refused");
  check(!H.unsign(s, "kk", list[0].id) && me.budget === 4500 && me.purse === 4500, "cancel signing");
  check(!H.confirmSigning(s) && me.squad.length === 0, "skip signing");
  check(s.teams.filter(t => !t.human && H.directCount(t) === 1).length >= 4, "computer teams signed");
  A.start(s); const lot = A.openLot(s);
  A.team(s, "kk").purse = lot.base - 5;
  check(A.bid(s, "kk") === "Not enough purse" || /purse|keep/i.test(A.bid(s, "kk")), "over-budget bid refused");
}
const N = Number(process.argv[2] || 24);
for (let i = 0; i < N; i++) play("g" + i, ["easy", "medium", "hard", "expert"][i % 4], P.TEAMS[i % 8].id, 0, i % 2 === 0);
for (let i = 0; i < 16; i++) play("hoard" + i, "hard", P.TEAMS[i % 8].id, 3, i % 2 === 0);
for (const d of ["easy", "medium", "hard", "expert"]) for (const factor of [1.0, 1.1, 1.3]) {
  let rank = 0, wins = 0, stars = 0;
  for (let i = 0; i < N; i++) {
    const id = P.TEAMS[i % 8].id, s = play("b" + i, d, id, factor, false, true);
    const r = A.standings(s).findIndex(x => x.teamId === id) + 1; rank += r; wins += r === 1;
    stars += A.team(s, id).squad.filter(x => x.how === "auction" && R.quality(s.byId[x.id]) >= 86).length;
  }
  console.log(`${d.padEnd(7)} bidder x${factor}: average finish ${(rank / N).toFixed(1)} of 8, wins ${Math.round(100 * wins / N)}%, auction stars won ${(stars / N).toFixed(1)}`);
}
console.log(`${games} complete games. Computer squads below minimum spend: ${belowMin} of ${teamGames}`);
console.log(failures ? failures + " FAILURES" : "ALL RULE CHECKS PASSED");
process.exitCode = failures ? 1 : 0;
